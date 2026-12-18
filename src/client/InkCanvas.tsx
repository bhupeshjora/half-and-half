import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import type { Stroke } from "../shared/types";
import { applyRedo, applyUndo } from "./history";
import { paintStrokes } from "./strokes";

export type InkHandle = {
  undo: () => void;
  redo: () => void;
  clear: () => void;
  flush: () => void;
};

type Tool = { color: string; size: number; eraser: boolean; fill: boolean };

type Props = {
  tool: Tool;
  disabled: boolean;
  onStrokes: (strokes: Stroke[]) => void;
};

function clamp(n: number): number {
  return Math.max(0, Math.min(1, n));
}

export const InkCanvas = forwardRef<InkHandle, Props>(function InkCanvas({ tool, disabled, onStrokes }, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokesRef = useRef<Stroke[]>([]);
  const redoRef = useRef<Stroke[]>([]);
  const currentRef = useRef<Stroke | null>(null);
  const pointerRef = useRef<number | null>(null);
  const toolRef = useRef(tool);
  const disabledRef = useRef(disabled);
  const sendTimer = useRef(0);
  toolRef.current = tool;
  disabledRef.current = disabled;

  const snapshot = (): Stroke[] => {
    const current = currentRef.current;
    return current && current.points.length > 0 ? [...strokesRef.current, current] : strokesRef.current.slice();
  };

  const paint = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const bw = Math.max(1, Math.round(width * dpr));
    const bh = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    return paintStrokes(ctx, snapshot(), width, height);
  };

  const flushSend = () => {
    window.clearTimeout(sendTimer.current);
    onStrokes(snapshot());
  };

  const scheduleSend = () => {
    window.clearTimeout(sendTimer.current);
    sendTimer.current = window.setTimeout(flushSend, 70);
  };

  useImperativeHandle(ref, () => ({
    undo: () => {
      if (disabledRef.current) return;
      currentRef.current = null;
      const next = applyUndo(strokesRef.current, redoRef.current);
      if (next.strokes === strokesRef.current) return;
      strokesRef.current = next.strokes;
      redoRef.current = next.redo;
      paint();
      flushSend();
    },
    redo: () => {
      if (disabledRef.current) return;
      currentRef.current = null;
      const next = applyRedo(strokesRef.current, redoRef.current);
      if (next.redo === redoRef.current) return;
      strokesRef.current = next.strokes;
      redoRef.current = next.redo;
      paint();
      flushSend();
    },
    clear: () => {
      if (disabledRef.current) return;
      currentRef.current = null;
      redoRef.current = [];
      strokesRef.current = [];
      paint();
      flushSend();
    },
    flush: flushSend,
  }));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() => paint());
    observer.observe(canvas);
    paint();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!disabled) return;
    if (currentRef.current && currentRef.current.points.length > 0) {
      strokesRef.current = [...strokesRef.current, currentRef.current];
      currentRef.current = null;
    }
    pointerRef.current = null;
    paint();
    flushSend();
  }, [disabled]);

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== pointerRef.current) return;
      extendStroke(event);
    };
    const onPointer = (event: PointerEvent) => {
      if (pointerRef.current !== event.pointerId) return;
      endStroke(event.pointerId, event);
    };
    const onBlur = () => {
      if (pointerRef.current !== null) endStroke(pointerRef.current);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onPointer);
    window.addEventListener("pointercancel", onPointer);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onPointer);
      window.removeEventListener("pointercancel", onPointer);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  const pointFrom = (event: { clientX: number; clientY: number }): { x: number; y: number } => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: clamp((event.clientX - rect.left) / rect.width),
      y: clamp((event.clientY - rect.top) / rect.height),
    };
  };

  return (
    <canvas
      ref={canvasRef}
      data-testid="canvas"
      className="absolute inset-0 h-full w-full touch-none overscroll-x-none"
      style={{ touchAction: "none", overscrollBehaviorX: "none" }}
      onContextMenu={(event) => event.preventDefault()}
      onPointerDown={(event) => {
        if (disabledRef.current) return;
        if (pointerRef.current !== null && pointerRef.current !== event.pointerId) endStroke(pointerRef.current);
        const active = toolRef.current;
        if (active.fill) {
          const point = pointFrom(event);
          const op: Stroke = {
            id: crypto.randomUUID(),
            kind: "fill",
            color: active.color,
            size: 0,
            eraser: false,
            points: [point],
          };
          redoRef.current = [];
          strokesRef.current = [...strokesRef.current, op];
          if (!paint()) strokesRef.current = strokesRef.current.slice(0, -1);
          else flushSend();
          return;
        }
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          /* The browser can refuse capture when an edge gesture already owns the touch. */
        }
        pointerRef.current = event.pointerId;
        currentRef.current = {
          id: crypto.randomUUID(),
          color: active.color,
          size: active.size,
          eraser: active.eraser,
          points: [pointFrom(event)],
        };
        paint();
      }}
      onPointerMove={(event) => extendStroke(event.nativeEvent)}
      onPointerUp={(event) => endStroke(event.pointerId, event)}
      onPointerCancel={(event) => endStroke(event.pointerId, event)}
    />
  );

  function extendStroke(event: PointerEvent) {
    if (event.pointerId !== pointerRef.current || !currentRef.current) return;
    const events = event.getCoalescedEvents?.() ?? [event];
    const stroke = currentRef.current;
    for (const item of events) {
      const next = pointFrom(item);
      const prev = stroke.points[stroke.points.length - 1];
      const canvas = canvasRef.current;
      const min = 3 / Math.max(canvas?.clientWidth || 1, 1);
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      if (dx * dx + dy * dy < min * min) continue;
      stroke.points.push(next);
    }
    paint();
    scheduleSend();
  }

  function endStroke(pointerId: number, event?: { clientX: number; clientY: number }) {
    if (pointerId !== pointerRef.current) return;
    pointerRef.current = null;
    const stroke = currentRef.current;
    currentRef.current = null;
    if (stroke && stroke.points.length > 0) {
      if (event) {
        const next = pointFrom(event);
        const prev = stroke.points[stroke.points.length - 1];
        if (!prev || next.x !== prev.x || next.y !== prev.y) stroke.points.push(next);
      }
      redoRef.current = [];
      strokesRef.current = [...strokesRef.current, stroke];
    }
    paint();
    flushSend();
  }
});

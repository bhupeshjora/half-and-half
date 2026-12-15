import type { Stroke } from "../shared/types";

export function applyUndo(strokes: Stroke[], redo: Stroke[]): { strokes: Stroke[]; redo: Stroke[] } {
  const last = strokes[strokes.length - 1];
  if (!last) return { strokes, redo };
  return { strokes: strokes.slice(0, -1), redo: [...redo, last] };
}

export function applyRedo(strokes: Stroke[], redo: Stroke[]): { strokes: Stroke[]; redo: Stroke[] } {
  const last = redo[redo.length - 1];
  if (!last) return { strokes, redo };
  return { strokes: [...strokes, last], redo: redo.slice(0, -1) };
}

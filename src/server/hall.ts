import type { Express } from "express";
import { countryName } from "../shared/countries.js";
import { adminAuthorized } from "./sponsors.js";
import type { Community } from "./community.js";

function flag(code: string): string {
  const safe = code.toLowerCase().replace(/[^a-z]/g, "").slice(0, 2);
  const name = countryName(code) || code;
  if (!safe) return name;
  return `<img src="/flags/${safe}.svg" alt="" width="20" height="14">${name}`;
}

export function attachCommunity(app: Express, community: Community, adminKey: string | undefined): void {
  const guard = (req: import("express").Request, res: import("express").Response): boolean => {
    if (!adminKey) {
      res.status(503).json({ error: "Sponsor admin is not configured." });
      return false;
    }
    if (!adminAuthorized(req, adminKey)) {
      res.status(401).json({ error: "Unauthorized." });
      return false;
    }
    return true;
  };

  app.get("/api/community", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json(community.publicView());
  });

  app.get("/api/admin/community", (req, res) => {
    if (!guard(req, res)) return;
    community.tick();
    res.setHeader("Cache-Control", "no-store");
    res.json(community.snapshot());
  });

  app.get("/api/hall", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json(community.hallView());
  });

  app.get("/api/battle", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json(community.battleView());
  });

  app.post("/api/drawings/:id/card", (req, res) => {
    const image = typeof req.body?.image === "string" ? req.body.image : "";
    if (!community.setImage(req.params.id, image)) {
      res.status(400).json({ error: "Card not stored." });
      return;
    }
    res.json({ ok: true });
  });

  app.post("/api/reports", (req, res) => {
    const body = req.body ?? {};
    const result = community.report({
      drawingId: String(body.drawingId ?? ""),
      image: typeof body.image === "string" ? body.image : "",
      reportedClientId: String(body.reportedClientId ?? ""),
      reporterId: String(body.reporterId ?? ""),
      reason: String(body.reason ?? ""),
    });
    if (!result.ok) {
      res.status(429).json({ error: result.error });
      return;
    }
    res.json({ ok: true, thanks: "Thank you. A person will look at this report." });
  });

  app.get("/api/admin/reports", (req, res) => {
    if (!guard(req, res)) return;
    res.json({ reports: community.listReports() });
  });

  app.post("/api/admin/reports/:id/resolve", (req, res) => {
    if (!guard(req, res)) return;
    if (!community.resolveReport(req.params.id)) {
      res.status(404).json({ error: "Report not found." });
      return;
    }
    res.json({ ok: true });
  });

  app.post("/api/admin/drawings/:id/unhide", (req, res) => {
    if (!guard(req, res)) return;
    if (!community.unhide(req.params.id)) {
      res.status(404).json({ error: "Drawing not found." });
      return;
    }
    res.json({ ok: true });
  });

  app.post("/api/admin/hall/:id/remove", (req, res) => {
    if (!guard(req, res)) return;
    if (!community.removeHall(req.params.id)) {
      res.status(404).json({ error: "Entry not found." });
      return;
    }
    res.json({ ok: true });
  });

  app.get("/hall-of-fame", (_req, res) => {
    const view = community.hallView();
    const cards = view.entries
      .map(
        (entry) => `<article class="card">
        ${entry.image ? `<img src="${entry.image}" alt="">` : `<div class="empty">No image</div>`}
        <p class="prompt">${escapeHtml(entry.prompt)}</p>
        <p class="meta">${flag(entry.leftCountry)} · ${flag(entry.rightCountry)} · ${entry.reactions} reactions</p>
      </article>`,
      )
      .join("");
    const leading = view.leading
      ? `<p class="leading" data-testid="leading-today">Leading today · ${escapeHtml(view.leading.prompt)} · ${view.leading.reactions}</p>`
      : "";
    res.setHeader("content-type", "text/html; charset=utf-8");
    res.setHeader("cache-control", "no-store");
    res.send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Hall of Fame — Half &amp; Half</title>
<style>
  body { margin: 0; background: #f4efe4; color: #1a120b; font: 16px/1.4 ui-sans-serif, system-ui, sans-serif; }
  main { max-width: 920px; margin: 0 auto; padding: 28px 16px 64px; }
  h1 { font: 700 2.4rem/1 ui-serif, Georgia, serif; letter-spacing: -.03em; margin: 0 0 8px; }
  .lede { color: rgba(26,18,11,.7); max-width: 38rem; }
  a { color: inherit; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 16px; margin-top: 24px; }
  .card { background: #fffdf8; border: 1px solid rgba(26,18,11,.12); border-radius: 18px; overflow: hidden; }
  .card img, .empty { display: block; width: 100%; aspect-ratio: 15/16; object-fit: cover; background: #f6f1e7; }
  .prompt { font: 650 1.05rem/1.25 ui-serif, Georgia, serif; margin: 12px 14px 4px; }
  .meta { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin: 0 14px 14px; font-size: 13px; }
  .meta img { height: 14px; width: 20px; object-fit: cover; border-radius: 2px; }
  .leading { margin-top: 18px; font-weight: 650; }
</style></head><body><main>
  <a href="/">← Half &amp; Half</a>
  <h1>Hall of Fame</h1>
  <p class="lede">${view.copy}</p>
  ${leading}
  <div class="grid">${cards || `<p>No drawings have been crowned yet.</p>`}</div>
</main></body></html>`);
  });
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] ?? ch);
}

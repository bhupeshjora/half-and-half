import type { Express } from "express";
import { assetUrl } from "../shared/assets.js";
import { countryName } from "../shared/countries.js";
import { htmlForClient, serverAssetBase } from "./assets.js";
import { adminAuthorized } from "./sponsors.js";
import type { Community } from "./community.js";
import { sendPacked, TimedPacked } from "./static.js";
import { SITE_FOOTER } from "./sitePages.js";

/** Public hall/community payloads include drawing images. Rebuild them at most this often. */
export const COMMUNITY_CACHE_MS = 2_000;
const JSON_TYPE = "application/json; charset=utf-8";
const HTML_TYPE = "text/html; charset=utf-8";
let clearAttachedCache: (() => void) | null = null;

export function clearCommunityResponseCache(): void {
  clearAttachedCache?.();
}

function flag(code: string): string {
  const safe = code.toLowerCase().replace(/[^a-z]/g, "").slice(0, 2);
  const name = countryName(code) || code;
  if (!safe) return name;
  return `<img src="${assetUrl(serverAssetBase(), `/flags/${safe}.svg`)}" alt="" width="20" height="14">${name}`;
}

export function attachCommunity(app: Express, community: Community, adminKey: string | undefined): void {
  const communityJson = new TimedPacked(COMMUNITY_CACHE_MS);
  const hallJson = new TimedPacked(COMMUNITY_CACHE_MS);
  const battleJson = new TimedPacked(COMMUNITY_CACHE_MS);
  const hallPage = new TimedPacked(COMMUNITY_CACHE_MS);
  const clearPublicCache = () => {
    communityJson.clear();
    hallJson.clear();
    battleJson.clear();
    hallPage.clear();
  };
  clearAttachedCache = clearPublicCache;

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

  app.get("/api/community", (req, res) => {
    sendPacked(
      req,
      res,
      communityJson.get(Date.now(), () => ({ body: JSON.stringify(community.publicView()), type: JSON_TYPE })),
      "no-store",
    );
  });

  app.get("/api/admin/community", (req, res) => {
    if (!guard(req, res)) return;
    community.tick();
    res.setHeader("Cache-Control", "no-store");
    res.json(community.snapshot());
  });

  app.get("/api/hall", (req, res) => {
    sendPacked(
      req,
      res,
      hallJson.get(Date.now(), () => ({ body: JSON.stringify(community.hallView()), type: JSON_TYPE })),
      "no-store",
    );
  });

  app.get("/api/battle", (req, res) => {
    sendPacked(
      req,
      res,
      battleJson.get(Date.now(), () => ({ body: JSON.stringify(community.battleView()), type: JSON_TYPE })),
      "no-store",
    );
  });

  app.get("/api/drawings/:id/card", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ stored: community.hasImage(req.params.id) });
  });

  app.post("/api/drawings/:id/card", (req, res) => {
    const image = typeof req.body?.image === "string" ? req.body.image : "";
    const result = community.setImage(req.params.id, image);
    if (result === "rejected") {
      res.status(400).json({ error: "Card not stored." });
      return;
    }
    if (result === "stored") clearPublicCache();
    res.json({ ok: true, stored: true });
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
    clearPublicCache();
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
    clearPublicCache();
    res.json({ ok: true });
  });

  app.post("/api/admin/hall/:id/remove", (req, res) => {
    if (!guard(req, res)) return;
    if (!community.removeHall(req.params.id)) {
      res.status(404).json({ error: "Entry not found." });
      return;
    }
    clearPublicCache();
    res.json({ ok: true });
  });

  app.get("/hall-of-fame", (req, res) => {
    sendPacked(
      req,
      res,
      hallPage.get(Date.now(), () => ({ body: htmlForClient(hallHtml(community)), type: HTML_TYPE })),
      "no-store",
    );
  });
}

function hallHtml(community: Community): string {
  const view = community.hallView();
  const cards = view.entries
    .map((entry) => {
      const caption = `Crowned on ${escapeHtml(entry.day)} for “${escapeHtml(entry.prompt)}”. ${countryName(entry.leftCountry)} drew the left half and ${countryName(entry.rightCountry)} drew the right half. The card received ${entry.reactions} ${entry.reactions === 1 ? "reaction" : "reactions"}.`;
      return `<article class="card">
        ${entry.image ? `<img src="${entry.image}" alt="${escapeHtml(entry.prompt)}">` : `<div class="empty">No image</div>`}
        <p class="prompt">${escapeHtml(entry.prompt)}</p>
        <p class="caption">${caption}</p>
        <p class="meta">${flag(entry.leftCountry)} · ${flag(entry.rightCountry)} · ${entry.reactions} ${entry.reactions === 1 ? "reaction" : "reactions"}</p>
        <button type="button" class="report" data-report="${escapeHtml(entry.id)}">Report</button>
      </article>`;
    })
    .join("");
  const leading = view.leading
    ? `<p class="leading" data-testid="leading-today">Leading today · ${escapeHtml(view.leading.prompt)} · ${view.leading.reactions} ${view.leading.reactions === 1 ? "reaction" : "reactions"}. This card is still in today’s race. It joins the Hall of Fame only if it finishes the UTC day with the most reactions.</p>`
    : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Hall of Fame — Half &amp; Half</title>
<meta name="description" content="The Half & Half Hall of Fame keeps the most-reacted drawing of each day.">
<style>
  body { margin: 0; background: #f4efe4; color: #1a120b; font: 16px/1.4 ui-sans-serif, system-ui, sans-serif; }
  main { max-width: 920px; margin: 0 auto; padding: 28px 16px 64px; }
  h1 { font: 700 2.4rem/1 ui-serif, Georgia, serif; letter-spacing: -.03em; margin: 0 0 8px; }
  .lede, .intro { color: rgba(26,18,11,.7); max-width: 42rem; }
  a { color: inherit; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 16px; margin-top: 24px; }
  .card { background: #fffdf8; border: 1px solid rgba(26,18,11,.12); border-radius: 18px; overflow: hidden; }
  .card img, .empty { display: block; width: 100%; aspect-ratio: 15/16; object-fit: cover; background: #f6f1e7; }
  .prompt { font: 650 1.05rem/1.25 ui-serif, Georgia, serif; margin: 12px 14px 4px; }
  .caption { margin: 0 14px 8px; color: rgba(26,18,11,.72); font-size: 14px; }
  .meta { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin: 0 14px 10px; font-size: 13px; }
  .meta img { height: 14px; width: 20px; object-fit: cover; border-radius: 2px; }
  .leading { margin-top: 18px; font-weight: 650; }
  .report { display: block; margin: 0 14px 14px; border: 1px solid rgba(26,18,11,.18); border-radius: 999px; background: #fff; padding: 7px 12px; font: 650 13px/1 inherit; }
  .report-note { margin: 8px 14px 14px; font-size: 13px; }
  footer { margin-top: 28px; padding-top: 16px; border-top: 1px solid rgba(26,18,11,.14); color: rgba(26,18,11,.68); font-size: .9rem; display: flex; flex-wrap: wrap; gap: .35rem .75rem; }
  footer a { text-decoration: none; }
</style></head><body><main>
  <a href="/">← Half &amp; Half</a>
  <h1>Hall of Fame</h1>
  <p class="lede">${view.copy}</p>
  <p class="intro">Each card below is a finished Half &amp; Half drawing that won its day. Two players, or one player and a drawn partner, each made half of the picture from the same prompt. After the reveal, people reacted with emoji. When the UTC day ended, the card with the most reactions was kept here. Ordinary rounds do not stay on this page. If a crowned drawing breaks the <a href="/terms">content rules</a>, use Report on that card. Three reports from different people hide it.</p>
  ${leading}
  <div class="grid">${cards || `<p>No drawings have been crowned yet. Play a round, react to a card, and the day’s leading drawing can appear here after the UTC day ends.</p>`}</div>
  ${SITE_FOOTER}
</main>
<script>
(function () {
  var reasons = ["Inappropriate drawing", "Hate or harassment", "Sexual content", "Spam", "Other"];
  function reporterId() {
    try {
      var existing = localStorage.getItem("hh-client");
      if (existing) return existing;
      var created = crypto.randomUUID();
      localStorage.setItem("hh-client", created);
      return created;
    } catch (err) {
      return "anon";
    }
  }
  document.querySelectorAll("[data-report]").forEach(function (button) {
    button.addEventListener("click", function () {
      var drawingId = button.getAttribute("data-report") || "";
      var card = button.parentNode;
      if (!drawingId || !card) return;
      var existing = card.querySelector(".report-box");
      if (existing) existing.remove();
      var box = document.createElement("div");
      box.className = "report-box";
      var note = document.createElement("p");
      note.className = "report-note";
      note.textContent = "Why are you reporting this drawing?";
      box.appendChild(note);
      reasons.forEach(function (reason) {
        var pick = document.createElement("button");
        pick.type = "button";
        pick.className = "report";
        pick.textContent = reason;
        pick.addEventListener("click", function () {
          fetch("/api/reports", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ drawingId: drawingId, reportedClientId: "", reporterId: reporterId(), reason: reason })
          }).then(function (res) { return res.json().catch(function () { return {}; }); }).then(function (body) {
            note.textContent = body.thanks || body.error || "Thank you.";
            box.querySelectorAll("button").forEach(function (item) { item.remove(); });
          }).catch(function () {
            note.textContent = "Thank you.";
          });
        });
        box.appendChild(pick);
      });
      card.appendChild(box);
    });
  });
})();
</script>
</body></html>`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] ?? ch);
}

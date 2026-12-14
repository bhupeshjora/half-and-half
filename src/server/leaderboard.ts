import type { Express, Request, Response } from "express";
import { countryName, flagEmoji } from "../shared/countries.js";
import { SITE_HEAD } from "./head.js";
import { sendEncoded } from "./static.js";
import { visitorCountry, type Stats, type StatsSnapshot } from "./stats.js";

const CA = "7rBnpL5RwqKp1HFMwwMQHQsdmyeKrJVLzaYGqSNypump";
const TOP = 50;
const CACHE_MS = 15_000;

export type BoardRow = {
  rank: number;
  code: string;
  name: string;
  flag: string;
  drawings: number;
  players: number;
};

export type LeaderboardLists = {
  date: string;
  timezone: string;
  today: BoardRow[];
  all: BoardRow[];
};

type YouPlace = { rank: number; drawings: number; players: number } | null;

export function rankDrawings(
  entries: { code: string; drawings: number; players: number }[],
): BoardRow[] {
  const sorted = entries
    .filter((row) => row.code !== "unknown" && row.drawings > 0)
    .sort((a, b) => b.drawings - a.drawings || b.players - a.players || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
  return sorted.map((row, index) => ({
    rank: index + 1,
    code: row.code,
    name: countryName(row.code),
    flag: flagEmoji(row.code),
    drawings: row.drawings,
    players: row.players,
  }));
}

export function leaderboardLists(snap: StatsSnapshot): LeaderboardLists {
  const today = rankDrawings(
    Object.entries(snap.today.countries).map(([code, row]) => ({
      code,
      drawings: row.rounds,
      players: row.dau,
    })),
  );
  const all = rankDrawings(
    Object.entries(snap.totalsSinceStart.countries).map(([code, row]) => ({
      code,
      drawings: row.rounds,
      players: row.players,
    })),
  );
  return { date: snap.today.date, timezone: snap.timezone, today, all };
}

function place(rows: BoardRow[], code: string): YouPlace {
  const row = rows.find((item) => item.code === code);
  if (!row) return null;
  return { rank: row.rank, drawings: row.drawings, players: row.players };
}

let cache: { at: number; lists: LeaderboardLists } | null = null;

function listsFor(stats: Stats, at: number): LeaderboardLists {
  if (cache && at - cache.at < CACHE_MS && at >= cache.at) return cache.lists;
  const lists = leaderboardLists(stats.snapshot(0, at));
  cache = { at, lists };
  return lists;
}

/** Test hook so a later round is not hidden behind a warm cache. */
export function clearLeaderboardCache(): void {
  cache = null;
}

function sendJson(req: Request, res: Response, body: unknown): void {
  sendEncoded(req, res, JSON.stringify(body), "application/json; charset=utf-8", "no-store");
}

export function attachLeaderboard(app: Express, stats: Stats): void {
  app.get("/api/leaderboard", (req, res) => {
    const at = Date.now();
    const lists = listsFor(stats, at);
    const code = visitorCountry(req.headers);
    const you =
      code === "unknown"
        ? null
        : {
            code,
            name: countryName(code),
            flag: flagEmoji(code),
            today: place(lists.today, code),
            all: place(lists.all, code),
          };
    sendJson(req, res, {
      date: lists.date,
      timezone: lists.timezone,
      today: lists.today.slice(0, TOP),
      all: lists.all.slice(0, TOP),
      you,
    });
  });

  app.get("/leaderboard", (req, res) => {
    sendEncoded(req, res, LEADERBOARD_HTML, "text/html; charset=utf-8", "no-store");
  });
}

const LEADERBOARD_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#F4EFE4">
<meta name="description" content="Which countries are drawing the most on Half & Half today.">
<title>Country leaderboard — Half &amp; Half</title>
${SITE_HEAD}
<style>
  :root { color-scheme: light; --paper: #f4efe4; --ink: #1a120b; --card: #fffdf8; --verm: #e23a2b; --muted: rgba(26,18,11,.62); --line: #1a120b; }
  * { box-sizing: border-box; }
  html { overflow-x: hidden; }
  body { margin: 0; background: var(--paper); color: var(--ink); font: 16px/1.45 ui-sans-serif, system-ui, sans-serif; }
  a { color: inherit; }
  main { max-width: 40rem; margin: 0 auto; padding: 16px 16px 48px; }
  .back { display: inline-block; margin: 0 0 12px; font-size: .95rem; text-decoration: none; }
  .ca { display: flex; flex-direction: column; gap: 4px; width: 100%; margin: 0 0 16px; padding: 6px 8px; border: 2px solid var(--ink); border-radius: 18px; background: #fff; box-shadow: 3px 3px 0 var(--ink); }
  .ca-row { display: flex; align-items: center; gap: 6px; }
  .badge { border-radius: 999px; background: var(--ink); color: #faf6ee; font-weight: 800; font-size: 11px; padding: 4px 8px; letter-spacing: .04em; }
  .ca code { display: block; text-align: center; font-family: ui-monospace, monospace; font-size: 11px; letter-spacing: -.02em; }
  .copy { margin-left: auto; border: 0; border-radius: 999px; background: var(--ink); color: #faf6ee; font: 700 11px/1 inherit; padding: 7px 10px; }
  h1 { margin: 0; font: 700 clamp(2rem, 8vw, 3rem)/.95 ui-serif, Georgia, serif; letter-spacing: -.03em; }
  h1 span { color: var(--verm); }
  .sub { margin: 6px 0 14px; color: var(--muted); font-size: .92rem; }
  .tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 0 0 14px; }
  .tabs button { height: 42px; border: 2px solid var(--ink); border-radius: 999px; background: #fff; font: 700 .95rem/1 inherit; }
  .tabs button[aria-pressed="true"] { background: var(--ink); color: var(--paper); }
  .you { margin: 0 0 14px; padding: 10px 12px; border: 2px solid var(--ink); border-radius: 16px; background: #fff; box-shadow: 3px 3px 0 var(--verm); font-weight: 700; }
  .podium { display: grid; grid-template-columns: 1fr 1.15fr 1fr; gap: 8px; align-items: end; margin: 0 0 16px; }
  .pod { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 10px 6px 12px; border: 2px solid var(--ink); border-radius: 18px; background: var(--card); box-shadow: 4px 4px 0 var(--ink); text-align: center; }
  .pod.first { background: #fff; transform: translateY(-8px); box-shadow: 4px 4px 0 var(--verm); }
  .pod .flag { font-size: 1.8rem; line-height: 1; }
  .pod.first .flag { font-size: 2.3rem; }
  .pod b { font: 700 1.35rem/1 ui-serif, Georgia, serif; }
  .pod .name { font-size: .78rem; font-weight: 700; }
  .pod .meta { color: var(--muted); font-size: .72rem; }
  .list { display: flex; flex-direction: column; gap: 8px; }
  .row { display: grid; grid-template-columns: 2.2rem 1.6rem 1fr auto; gap: 8px; align-items: center; padding: 8px 10px; border: 2px solid var(--ink); border-radius: 14px; background: #fff; box-shadow: 3px 3px 0 var(--ink); }
  .row.mine { box-shadow: 3px 3px 0 var(--verm); }
  .rank { font-weight: 800; }
  .flag { font-size: 1.25rem; }
  .name { font-weight: 700; }
  .count { text-align: right; }
  .count b { display: block; font: 700 1.15rem/1 ui-serif, Georgia, serif; }
  .count span { color: var(--muted); font-size: .72rem; }
  .empty { padding: 18px; border: 2px dashed rgba(26,18,11,.4); border-radius: 16px; text-align: center; color: var(--muted); }
  footer { margin-top: 22px; color: var(--muted); font-size: .85rem; }
</style>
</head>
<body>
<main>
  <a class="back" href="/">← Back to Half &amp; Half</a>
  <div class="ca">
    <div class="ca-row">
      <span class="badge">$HALF</span>
      <span style="font-size:10px;font-weight:800">CA:</span>
      <button class="copy" type="button" id="copy">Copy</button>
    </div>
    <code>${CA}</code>
  </div>
  <h1>Country <span>leaderboard</span></h1>
  <p class="sub" id="sub">Drawings finished today. A drawing is one completed round.</p>
  <div class="tabs">
    <button type="button" id="tab-today" aria-pressed="true">Today</button>
    <button type="button" id="tab-all" aria-pressed="false" title="Players are the sum of each day's unique players">All-time</button>
  </div>
  <p class="you" id="you" hidden></p>
  <div id="board"></div>
  <footer>Refreshes every 20 seconds. All-time players are the sum of each day's unique players. Times use Asia/Kathmandu.</footer>
</main>
<script>
  var CA = ${JSON.stringify(CA)};
  var state = { range: "today", data: null };
  var board = document.getElementById("board");
  var youEl = document.getElementById("you");
  document.getElementById("copy").onclick = function () {
    var done = function () { document.getElementById("copy").textContent = "Copied"; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(CA).then(done).catch(fallback);
    else fallback();
    function fallback() {
      var field = document.createElement("textarea");
      field.value = CA;
      document.body.appendChild(field);
      field.select();
      document.execCommand("copy");
      field.remove();
      done();
    }
  };
  function setTab(range) {
    state.range = range;
    document.getElementById("tab-today").setAttribute("aria-pressed", range === "today" ? "true" : "false");
    document.getElementById("tab-all").setAttribute("aria-pressed", range === "all" ? "true" : "false");
    document.getElementById("sub").textContent = range === "today"
      ? "Drawings finished today. A drawing is one completed round."
      : "All-time drawings. Players are the sum of each day's unique players.";
    paint();
  }
  document.getElementById("tab-today").onclick = function () { setTab("today"); };
  document.getElementById("tab-all").onclick = function () { setTab("all"); };
  function people(n) { return n + (n === 1 ? " player" : " players"); }
  function placeLine(you, place) {
    if (!you) return "";
    if (!place) return "Your country " + you.flag + " " + you.name + " — no drawings yet";
    return "Your country " + you.flag + " #" + place.rank + " · " + place.drawings + " drawings";
  }
  function paint() {
    var data = state.data;
    board.replaceChildren();
    if (!data) {
      board.textContent = "Loading…";
      return;
    }
    var rows = state.range === "today" ? data.today : data.all;
    var mine = data.you ? (state.range === "today" ? data.you.today : data.you.all) : null;
    if (data.you) {
      youEl.hidden = false;
      youEl.textContent = placeLine(data.you, mine);
    } else youEl.hidden = true;
    if (!rows.length) {
      var empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = "No drawings yet. Be the first country on the board.";
      board.append(empty);
      return;
    }
    var podium = document.createElement("div");
    podium.className = "podium";
    [1, 0, 2].forEach(function (index) {
      var row = rows[index];
      var pod = document.createElement("article");
      pod.className = "pod" + (index === 0 ? " first" : "");
      if (!row) { pod.hidden = true; podium.append(pod); return; }
      pod.innerHTML = '<div class="flag"></div><div class="name"></div><b></b><div class="meta"></div>';
      pod.querySelector(".flag").textContent = row.flag;
      pod.querySelector(".name").textContent = row.name;
      pod.querySelector("b").textContent = String(row.drawings);
      pod.querySelector(".meta").textContent = people(row.players);
      podium.append(pod);
    });
    board.append(podium);
    var list = document.createElement("div");
    list.className = "list";
    rows.slice(3).forEach(function (row) {
      var item = document.createElement("div");
      item.className = "row" + (data.you && data.you.code === row.code ? " mine" : "");
      item.innerHTML = '<span class="rank"></span><span class="flag"></span><span class="name"></span><span class="count"><b></b><span></span></span>';
      item.querySelector(".rank").textContent = String(row.rank);
      item.querySelector(".flag").textContent = row.flag;
      item.querySelector(".name").textContent = row.name;
      item.querySelector("b").textContent = String(row.drawings);
      item.querySelector(".count span").textContent = people(row.players);
      list.append(item);
    });
    board.append(list);
  }
  function load() {
    fetch("/api/leaderboard", { cache: "no-store" }).then(function (res) { return res.json(); }).then(function (data) {
      state.data = data;
      paint();
    }).catch(function () {});
  }
  load();
  setInterval(load, 20000);
</script>
</body>
</html>
`;

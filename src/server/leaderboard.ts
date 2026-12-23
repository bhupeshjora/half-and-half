import type { Express } from "express";
import { countryName, flagEmoji } from "../shared/countries.js";
import { SITE_HEAD } from "./head.js";
import { htmlForClient } from "./assets.js";
import { packText, sendEncoded, sendPacked, type Asset } from "./static.js";
import { visitorCountry, type Stats, type StatsSnapshot } from "./stats.js";

const CA = "7rBnpL5RwqKp1HFMwwMQHQsdmyeKrJVLzaYGqSNypump";
const TOP = 50;
/** Sorted lists are reused briefly so a few-second poll does not rebuild the board every hit. */
export const LEADERBOARD_CACHE_MS = 2_000;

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
const packedByCountry = new Map<string, Asset>();

function listsFor(stats: Stats, at: number): LeaderboardLists {
  if (cache && at - cache.at < LEADERBOARD_CACHE_MS && at >= cache.at) return cache.lists;
  const lists = leaderboardLists(stats.snapshot(0, at));
  cache = { at, lists };
  packedByCountry.clear();
  return lists;
}

/** Same cache the HTTP handler uses. `at` is injectable so tests can expire it without sleeping. */
export function cachedLeaderboard(stats: Stats, at = Date.now()): LeaderboardLists {
  return listsFor(stats, at);
}

/** Test hook so a later round is not hidden behind a warm cache. */
export function clearLeaderboardCache(): void {
  cache = null;
  packedByCountry.clear();
}

function packedLeaderboard(stats: Stats, code: string, at: number): Asset {
  const lists = cachedLeaderboard(stats, at);
  const cached = packedByCountry.get(code);
  if (cached) return cached;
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
  const packed = packText(
    JSON.stringify({
      date: lists.date,
      timezone: lists.timezone,
      today: lists.today.slice(0, TOP),
      all: lists.all.slice(0, TOP),
      you,
    }),
    "application/json; charset=utf-8",
  );
  packedByCountry.set(code, packed);
  return packed;
}

export function attachLeaderboard(app: Express, stats: Stats): void {
  app.get("/api/leaderboard", (req, res) => {
    sendPacked(req, res, packedLeaderboard(stats, visitorCountry(req.headers), Date.now()), "no-store");
  });

  app.get("/leaderboard", (req, res) => {
    sendEncoded(req, res, htmlForClient(LEADERBOARD_HTML), "text/html; charset=utf-8", "no-store");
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
  .topbar { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 0 0 12px; }
  .back { display: inline-block; margin: 0; font-size: .95rem; text-decoration: none; }
  .xlink { display: grid; place-items: center; width: 32px; height: 32px; flex: none; border: 1px solid rgba(26,18,11,.15); border-radius: 999px; background: #fff; color: inherit; }
  .ca { display: flex; flex-direction: column; gap: 4px; width: 100%; margin: 0 0 16px; padding: 6px 8px; border: 2px solid var(--ink); border-radius: 18px; background: #fff; box-shadow: 3px 3px 0 var(--ink); }
  .ca-row { display: flex; align-items: center; gap: 6px; }
  .badge { border-radius: 999px; background: var(--ink); color: #faf6ee; font-weight: 800; font-size: 11px; padding: 4px 8px; letter-spacing: .04em; }
  .ca code { display: block; text-align: center; font-family: ui-monospace, monospace; font-size: 11px; letter-spacing: -.02em; }
  .copy { margin-left: auto; border: 0; border-radius: 999px; background: var(--ink); color: #faf6ee; font: 700 11px/1 inherit; padding: 7px 10px; }
  h1 { margin: 0; font: 700 clamp(2rem, 8vw, 3rem)/.95 ui-serif, Georgia, serif; letter-spacing: -.03em; }
  .intro { margin: 10px 0 14px; color: var(--muted); font-size: .95rem; }
  h1 span { color: var(--verm); }
  .sub { margin: 6px 0 14px; color: var(--muted); font-size: .92rem; }
  .tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 0 0 14px; }
  .tabs button { height: 42px; border: 2px solid var(--ink); border-radius: 999px; background: #fff; font: 700 .95rem/1 inherit; }
  .tabs button[aria-pressed="true"] { background: var(--ink); color: var(--paper); }
  .you { margin: 0 0 14px; padding: 10px 12px; border: 2px solid var(--ink); border-radius: 16px; background: #fff; box-shadow: 3px 3px 0 var(--verm); font-weight: 700; }
  .podium { display: grid; grid-template-columns: 1fr 1.15fr 1fr; gap: 8px; align-items: end; margin: 0 0 16px; }
  .livebar { display: flex; align-items: center; gap: 6px; margin: 0 0 12px; font-size: .78rem; font-weight: 800; letter-spacing: .04em; }
  .livedot { width: 8px; height: 8px; border-radius: 999px; background: #1F9D55; box-shadow: 0 0 0 0 rgba(31,157,85,.55); animation: livepulse 1.4s ease-out infinite; }
  @keyframes livepulse {
    0% { box-shadow: 0 0 0 0 rgba(31,157,85,.55); }
    70% { box-shadow: 0 0 0 7px rgba(31,157,85,0); }
    100% { box-shadow: 0 0 0 0 rgba(31,157,85,0); }
  }
  .ago { margin-left: 4px; color: var(--muted); font-weight: 600; letter-spacing: 0; }
  .pod { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 10px 6px 12px; border: 2px solid var(--ink); border-radius: 18px; background: var(--card); box-shadow: 4px 4px 0 var(--ink); text-align: center; }
  .pod.first { background: #fff; margin-top: -8px; box-shadow: 4px 4px 0 var(--verm); }
  .pod .flag { display: flex; align-items: center; justify-content: center; min-height: 1.8rem; font-size: .75rem; font-weight: 800; line-height: 1; }
  .pod.first .flag { min-height: 2.3rem; }
  .pod .flag img { display: block; height: 1.8rem; width: 2.7rem; object-fit: cover; border-radius: 3px; border: 1px solid rgba(26,18,11,.15); }
  .pod.first .flag img { height: 2.3rem; width: 3.45rem; }
  .pod b { font: 700 1.35rem/1 ui-serif, Georgia, serif; }
  .pod .name { font-size: .78rem; font-weight: 700; }
  .pod .meta { color: var(--muted); font-size: .72rem; }
  .list { display: flex; flex-direction: column; gap: 8px; }
  .row { display: grid; grid-template-columns: 2.2rem 1.6rem 1fr auto; gap: 8px; align-items: center; padding: 8px 10px; border: 2px solid var(--ink); border-radius: 14px; background: #fff; box-shadow: 3px 3px 0 var(--ink); }
  .row.mine { box-shadow: 3px 3px 0 var(--verm); }
  .rank { font-weight: 800; }
  .flag { font-size: .7rem; font-weight: 800; line-height: 1; }
  .row .flag { display: flex; align-items: center; justify-content: center; }
  .row .flag img { display: block; height: 1.15rem; width: 1.55rem; object-fit: cover; border-radius: 2px; border: 1px solid rgba(26,18,11,.15); }
  .you .flag { display: inline-flex; vertical-align: -0.15em; margin: 0 0.15em; }
  .you .flag img { display: block; height: 1rem; width: 1.45rem; object-fit: cover; border-radius: 2px; border: 1px solid rgba(26,18,11,.15); }
  .name { font-weight: 700; }
  .count { text-align: right; }
  .count b { display: block; font: 700 1.15rem/1 ui-serif, Georgia, serif; }
  .count span { color: var(--muted); font-size: .72rem; }
  .empty { padding: 18px; border: 2px dashed rgba(26,18,11,.4); border-radius: 16px; text-align: center; color: var(--muted); }
  footer { margin-top: 22px; color: var(--muted); font-size: .85rem; }
  footer.links { display: flex; flex-wrap: wrap; gap: .35rem .75rem; }
  footer.links a { text-decoration: none; }
</style>
</head>
<body>
<main>
  <div class="topbar">
    <a class="back" href="/">← Back to Half &amp; Half</a>
    <a class="xlink" href="https://x.com/halfandhalfart" target="_blank" rel="noopener noreferrer" aria-label="Follow @halfandhalfart on X">
      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M14.7 10.3 22.4 2h-1.8l-6.7 7.2L8.2 2H2l8.1 11.1L2 22h1.8l7.1-7.6L15.8 22H22l-7.3-11.7Zm-2.5 2.7-.8-1.1L4.5 3.3h2.8l5.2 7 .8 1.1 6.8 9.3h-2.8l-5.1-7.7Z"/></svg>
    </a>
  </div>
  <div class="ca">
    <div class="ca-row">
      <span class="badge">$HALF</span>
      <span style="font-size:10px;font-weight:800">CA:</span>
      <button class="copy" type="button" id="copy">Copy</button>
    </div>
    <code>${CA}</code>
  </div>
  <h1>Country <span>leaderboard</span></h1>
  <p class="intro">This board ranks countries by finished Half &amp; Half drawings. A drawing is one completed round, whether two people played or a drawn partner filled the empty half. Today uses the Asia/Kathmandu calendar. All-time adds those daily totals. The flags are a count of play, not a list of individual artists, and the page does not show the drawings themselves. For crowned cards, see the <a href="/hall-of-fame">Hall of Fame</a>.</p>
  <p class="livebar"><span class="livedot" aria-hidden="true"></span> LIVE <span class="ago" id="ago">updated just now</span></p>
  <p class="sub" id="sub">Drawings finished today. A drawing is one completed round.</p>
  <div class="tabs">
    <button type="button" id="tab-today" aria-pressed="true">Today</button>
    <button type="button" id="tab-all" aria-pressed="false" title="Players are the sum of each day's unique players">All-time</button>
  </div>
  <p class="you" id="you" hidden></p>
  <div id="board"></div>
  <footer>All-time players are the sum of each day's unique players. Times use Asia/Kathmandu. Captions on this page describe the counts: each row is a country, the large number is finished drawings, and the smaller number is players.</footer>
  <footer class="links">
    <a href="/about">About</a>
    <a href="/privacy">Privacy</a>
    <a href="/terms">Terms</a>
    <a href="/contact">Contact</a>
    <a href="/hall-of-fame">Hall of Fame</a>
    <a href="/token">$HALF</a>
  </footer>
</main>
<script>
  var CA = ${JSON.stringify(CA)};
  var state = { range: "today", data: null, animate: false };
  var board = document.getElementById("board");
  var youEl = document.getElementById("you");
  var agoEl = document.getElementById("ago");
  var updatedAt = 0;
  var pollTimer = 0;
  var inflight = false;
  var frames = {};
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function setTab(range) {
    state.range = range;
    document.getElementById("tab-today").setAttribute("aria-pressed", range === "today" ? "true" : "false");
    document.getElementById("tab-all").setAttribute("aria-pressed", range === "all" ? "true" : "false");
    document.getElementById("sub").textContent = range === "today"
      ? "Drawings finished today. A drawing is one completed round."
      : "All-time drawings. Players are the sum of each day's unique players.";
    state.animate = false;
    paint();
  }
  document.getElementById("tab-today").onclick = function () { setTab("today"); };
  document.getElementById("tab-all").onclick = function () { setTab("all"); };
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
  function commas(n) { return String(n).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ","); }
  function people(n) { return commas(n) + (n === 1 ? " player" : " players"); }
  function paintFlag(el, code) {
    var key = String(code || "").toUpperCase();
    if (el.getAttribute("data-flag") === key) return;
    el.setAttribute("data-flag", key);
    while (el.firstChild) el.removeChild(el.firstChild);
    if (!/^[A-Z]{2}$/.test(key)) {
      el.appendChild(document.createTextNode("??"));
      return;
    }
    var img = document.createElement("img");
    img.alt = "";
    img.draggable = false;
    img.src = (window.__HH_ASSET_BASE__ || "") + "/flags/" + key.toLowerCase() + ".svg";
    img.onerror = function () {
      while (el.firstChild) el.removeChild(el.firstChild);
      el.appendChild(document.createTextNode(key));
    };
    el.appendChild(img);
  }
  function paintYou(you, place) {
    if (!you) {
      youEl.hidden = true;
      while (youEl.firstChild) youEl.removeChild(youEl.firstChild);
      return;
    }
    youEl.hidden = false;
    var suffix = !place ? " — no drawings yet" : " #" + place.rank + " · " + commas(place.drawings) + " drawings";
    var mark = youEl.querySelector(".flag");
    if (!mark || youEl.getAttribute("data-you") !== you.code) {
      youEl.setAttribute("data-you", you.code);
      while (youEl.firstChild) youEl.removeChild(youEl.firstChild);
      youEl.appendChild(document.createTextNode("Your country "));
      mark = document.createElement("span");
      mark.className = "flag";
      youEl.appendChild(mark);
      youEl.appendChild(document.createTextNode(""));
    }
    youEl.lastChild.textContent = " " + you.name + suffix;
    paintFlag(mark, you.code);
  }
  function paintAgo() {
    if (!updatedAt) {
      agoEl.textContent = "updated just now";
      return;
    }
    var seconds = Math.max(0, Math.round((Date.now() - updatedAt) / 1000));
    agoEl.textContent = seconds === 0 ? "updated just now" : "updated " + seconds + "s ago";
  }
  function applyCount(el, key, next, format, animate) {
    if (frames[key]) {
      cancelAnimationFrame(frames[key]);
      delete frames[key];
    }
    var has = el.dataset.value != null && el.dataset.value !== "";
    var from = Number(el.dataset.value);
    if (!animate || reduceMotion || !has || from === next) {
      el.dataset.value = String(next);
      el.textContent = format(next);
      return;
    }
    var start = performance.now();
    function step(now) {
      var t = Math.min(1, (now - start) / 1000);
      var eased = 1 - Math.pow(1 - t, 3);
      var value = Math.round(from + (next - from) * eased);
      el.dataset.value = String(value);
      el.textContent = format(value);
      if (t < 1) frames[key] = requestAnimationFrame(step);
      else delete frames[key];
    }
    frames[key] = requestAnimationFrame(step);
  }
  function cell(kind, row) {
    var id = "lb-" + kind + "-" + row.code;
    var el = document.getElementById(id);
    if (!el) {
      el = document.createElement(kind === "pod" ? "article" : "div");
      el.id = id;
      el.dataset.code = row.code;
      if (kind === "pod") el.innerHTML = '<div class="flag"></div><div class="name"></div><b class="draw"></b><div class="meta"></div>';
      else el.innerHTML = '<span class="rank"></span><span class="flag"></span><span class="name"></span><span class="count"><b class="draw"></b><span class="meta"></span></span>';
    }
    el.className = kind === "pod" ? "pod" : "row";
    paintFlag(el.querySelector(".flag"), row.code);
    el.querySelector(".name").textContent = row.name;
    return el;
  }
  function flipInto(parent, elements) {
    var prev = new Map();
    elements.forEach(function (el) {
      if (!el.isConnected) return;
      el.style.transition = "none";
      el.style.transform = "";
      prev.set(el, el.getBoundingClientRect());
    });
    parent.replaceChildren.apply(parent, elements);
    parent.getBoundingClientRect();
    elements.forEach(function (el) {
      var box = prev.get(el);
      if (!box) return;
      var next = el.getBoundingClientRect();
      var dx = box.left - next.left;
      var dy = box.top - next.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      el.style.transition = "none";
      el.style.transform = "translate(" + dx + "px," + dy + "px)";
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          el.style.transition = "transform .6s ease";
          el.style.transform = "";
        });
      });
    });
  }
  function paint() {
    var data = state.data;
    var animate = state.animate && !reduceMotion;
    if (!data) {
      board.textContent = "Loading…";
      return;
    }
    var rows = state.range === "today" ? data.today : data.all;
    var mine = data.you ? (state.range === "today" ? data.you.today : data.you.all) : null;
    paintYou(data.you, mine);
    if (!rows.length) {
      board.replaceChildren();
      var empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = "No drawings yet. Be the first country on the board.";
      board.append(empty);
      state.animate = true;
      return;
    }
    var podium = document.getElementById("podium");
    var list = document.getElementById("list");
    if (!podium || !list) {
      board.replaceChildren();
      podium = document.createElement("div");
      podium.id = "podium";
      podium.className = "podium";
      list = document.createElement("div");
      list.id = "list";
      list.className = "list";
      board.append(podium, list);
    }
    var pods = [];
    [1, 0, 2].forEach(function (index) {
      var row = rows[index];
      if (!row) {
        var gap = document.createElement("div");
        gap.className = "pod-gap";
        pods.push(gap);
        return;
      }
      var pod = cell("pod", row);
      if (row.rank === 1) pod.classList.add("first");
      applyCount(pod.querySelector(".draw"), "pod-draw-" + row.code, row.drawings, commas, animate);
      applyCount(pod.querySelector(".meta"), "pod-play-" + row.code, row.players, people, animate);
      pods.push(pod);
    });
    flipInto(podium, pods);
    var items = rows.slice(3).map(function (row) {
      var item = cell(row.code, row);
      item.className = "row" + (data.you && data.you.code === row.code ? " mine" : "");
      item.querySelector(".rank").textContent = String(row.rank);
      applyCount(item.querySelector(".draw"), "row-draw-" + row.code, row.drawings, commas, animate);
      applyCount(item.querySelector(".meta"), "row-play-" + row.code, row.players, people, animate);
      return item;
    });
    flipInto(list, items);
    state.animate = true;
  }
  function schedule() {
    clearTimeout(pollTimer);
    if (document.hidden) return;
    pollTimer = setTimeout(load, 4000);
  }
  function load() {
    clearTimeout(pollTimer);
    if (document.hidden || inflight) return;
    inflight = true;
    fetch("/api/leaderboard", { cache: "no-store" }).then(function (res) { return res.json(); }).then(function (data) {
      state.data = data;
      updatedAt = Date.now();
      paintAgo();
      paint();
    }).catch(function () {}).then(function () {
      inflight = false;
      schedule();
    });
  }
  document.addEventListener("visibilitychange", function () {
    clearTimeout(pollTimer);
    if (!document.hidden) load();
  });
  setInterval(paintAgo, 1000);
  load();
</script>
</body>
</html>
`;

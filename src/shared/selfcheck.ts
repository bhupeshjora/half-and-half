import assert from "node:assert/strict";
import { Script } from "node:vm";
import { createHash, createSign, generateKeyPairSync } from "node:crypto";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import express from "express";
import { WebSocket, WebSocketServer } from "ws";
import { flagLabel, flagSrc } from "../client/flags.js";
import { rewriteHtmlAssets, rewriteManifestAssets } from "./assets.js";
import { shouldUploadCard } from "./cardUpload.js";
import { applyRedo, applyUndo } from "../client/history.js";
import { filterPromptLangs, PROMPT_LANGS, resolvePromptLang } from "../client/i18n/promptLang.js";
import { detectCountry } from "../server/country.js";
import { COMMUNITY_SAVE_MS, COMMUNITY_TICK_MS, Community, isHallCardImage, MAX_DRAWINGS, MAX_REACTED_DRAWINGS, PENDING_IMAGE_MS } from "../server/community.js";
import { relayCandidateLine, relayIceServers, sanitizeSdp, sanitizeVoicePayload } from "./ice.js";
import { mintIceServers, turnConfigured } from "../server/turn.js";
import { COMMUNITY_CACHE_MS, attachCommunity, clearCommunityResponseCache } from "../server/hall.js";
import { battlePhase, utcDayKey } from "./battle.js";
import { applyStreak, previousDay, visibleStreak } from "./streak.js";
import { canOfferVoice, voiceOfferOpen, voiceRemainingMs, VOICE_CAP_MS } from "./voiceGate.js";
import { COUNTRIES, countryName, flagEmoji, isKnownCountry } from "./countries.js";
import { formatCount } from "./format.js";
import { Hub, type Socket } from "../server/hub.js";
import { LEADERBOARD_CACHE_MS, cachedLeaderboard, clearLeaderboardCache, leaderboardLists, rankDrawings } from "../server/leaderboard.js";
import { MAX_DAILY_VISITORS, STATS_CACHE_MS, Stats, attachStats, clearStatsResponseCache, clientAddress, deviceKind, isHtmlVisit, nepalDateKey, visitorCountry, visitorHash } from "../server/stats.js";
import { AccountStore, attachAccounts, inspectAccountStorage } from "../server/accounts.js";
import { testMailboxPath } from "../server/accountMail.js";
import { verifyGoogleIdToken } from "../server/googleAuth.js";
import { decodeStrokes, MAX_INK_COLORS, MAX_INK_POINTS, MIN_PLAYER_BRUSH, packStrokes, playerInkAllowed } from "./wire.js";
import { BID_INCREMENT_USD, SPONSOR_SLOTS, SponsorBoard, attachSponsors, cleanUrl } from "../server/sponsors.js";
import { ADMIN_HTML, SPONSOR_HTML } from "../server/sponsorPages.js";
import { attachClient, cacheControlFor } from "../server/static.js";
import {
  ABOUT_HTML,
  ADS_TXT,
  ADSENSE_SCRIPT,
  CONTACT_HTML,
  DRAWING_TIPS_HTML,
  HOW_TO_PLAY_HTML,
  PRIVACY_HTML,
  PROMPTS_HTML,
  ROBOTS_TXT,
  SITEMAP_XML,
  TERMS_HTML,
  TOKEN_HTML,
  attachSitePages,
} from "../server/sitePages.js";
import { PROMPTS } from "./recipes.js";
import {
  GHOST_PROMPTS,
  MATCH_PROMPTS,
  emptyRecent,
  hasRecent,
  pickGhostPrompt,
  pickMatchPrompt,
  rememberPrompt,
} from "./prompts.js";
import { botStrokes } from "./doodles.js";
import {
  GOLDEN_PROMPTS,
  GOLDEN_RECIPES,
  GOLDEN_ROUND_ONE_IN,
  goldenRoundOneIn,
  isGoldenPrompt,
  rollGolden,
} from "./golden.js";
import {
  CHRISTMAS_ENDS_AT,
  SECRET_SANTA_PROMPTS,
  christmasOpen,
  isSecretSantaPrompt,
} from "./christmas.js";
import { cleanComment } from "./comment.js";
import { floodFillRGBA } from "./fill.js";
import { looksLikeRebuiltPhoto, measurePlayerInk } from "./photoInk.js";
import { COMMENT_LIMIT, HALF_ASPECT, INK_COLORS, MAX_FILLS, REACTIONS, ROUND_MS, type Role, type ServerMessage, type Stroke } from "./types.js";

function coverage(strokes: Stroke[]) {
  let points = 0;
  let minX = 1;
  let maxX = 0;
  for (const stroke of strokes) {
    points += stroke.points.length;
    for (const point of stroke.points) {
      minX = Math.min(minX, point.x);
      maxX = Math.max(maxX, point.x);
      assert.ok(point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1);
    }
  }
  return { points, span: maxX - minX };
}

const failures: string[] = [];
for (const prompt of PROMPTS) {
  for (const role of ["left", "right"] as Role[]) {
    const strokes = botStrokes(prompt, role, 7);
    const stats = coverage(strokes);
    // Span is measured after the square-authored half is fitted onto HALF_ASPECT.
    const minSpan = 0.35 * (0.5 / HALF_ASPECT) - 0.015;
    if (stats.points < 40 || stats.span < minSpan) {
      failures.push(`${prompt} [${role}] points=${stats.points} span=${stats.span.toFixed(2)}`);
    }
    const packed = decodeStrokes(packStrokes(strokes));
    if (!packed || packed.length !== strokes.length) {
      failures.push(`${prompt} [${role}] bot ink failed to round-trip`);
    }
    if (strokes.length === 0) {
      failures.push(`${prompt} [${role}] bot ink missing`);
    }
  }
}
if (failures.length) {
  console.error(failures.join("\n"));
  throw new Error(`${failures.length} doodle halves are too empty`);
}
console.log(`doodles ok (${PROMPTS.length} prompts)`);

assert.ok(MATCH_PROMPTS.length >= 790, `prompt bank is ${MATCH_PROMPTS.length}`);
assert.equal(new Set(MATCH_PROMPTS).size, MATCH_PROMPTS.length);
for (const prompt of GHOST_PROMPTS) {
  assert.ok((PROMPTS as readonly string[]).includes(prompt), `ghost prompt missing recipe: ${prompt}`);
  assert.ok((MATCH_PROMPTS as readonly string[]).includes(prompt));
}
for (const prompt of MATCH_PROMPTS) {
  if ((PROMPTS as readonly string[]).includes(prompt)) continue;
  const words = prompt.trim().split(/\s+/).length;
  assert.ok(words >= 2 && words <= 5, `prompt length ${words}: ${prompt}`);
}

const recent = emptyRecent();
const seen = new Set<string>();
for (let i = 0; i < 40; i++) {
  const prompt = pickMatchPrompt(Math.random, recent);
  assert.ok(!seen.has(prompt), `repeated ${prompt}`);
  assert.ok(!hasRecent(recent, prompt));
  seen.add(prompt);
  rememberPrompt(recent, prompt);
}

const ghostRecent = emptyRecent();
const ghostSeen = new Set<string>();
for (let i = 0; i < 30; i++) {
  const prompt = pickGhostPrompt(Math.random, ghostRecent);
  assert.ok((PROMPTS as readonly string[]).includes(prompt), prompt);
  assert.ok(!ghostSeen.has(prompt), `ghost repeated ${prompt}`);
  ghostSeen.add(prompt);
  rememberPrompt(ghostRecent, prompt);
}

const blocked = emptyRecent();
rememberPrompt(blocked, MATCH_PROMPTS[0] ?? "a horse");
for (let i = 0; i < 20; i++) {
  assert.notEqual(pickMatchPrompt(Math.random, blocked), MATCH_PROMPTS[0]);
}
console.log(`prompts ok (${MATCH_PROMPTS.length} match, ${GHOST_PROMPTS.length} ghost)`);

assert.equal(detectCountry({ "cf-ipcountry": "jp" }), "JP");
assert.equal(detectCountry({ "x-vercel-ip-country": "br" }), "BR");
assert.equal(detectCountry({ "cloudfront-viewer-country": "ZA" }), "ZA");
assert.equal(detectCountry({ "x-country-code": "UK" }), "GB");
assert.equal(detectCountry({ "cf-ipcountry": "XX", "accept-language": "ja,en;q=0.8" }), "JP");
assert.equal(detectCountry({ "accept-language": "pt-BR,pt;q=0.9" }), "BR");
assert.equal(detectCountry({}), "US");
assert.equal(detectCountry({ "cf-ipcountry": "PS" }), "PS");
assert.equal(detectCountry({ "accept-language": "ar-PS,ar;q=0.9,en;q=0.8" }), "PS");
assert.equal(isKnownCountry("PS"), true);
assert.equal(countryName("ps"), "Palestine");
assert.equal(flagEmoji("PS"), "🇵🇸");

class Fake implements Socket {
  readyState = 1;
  sent: ServerMessage[] = [];
  send(data: string): void {
    this.sent.push(JSON.parse(data) as ServerMessage);
  }
}

function last<T extends ServerMessage["type"]>(socket: Fake, type: T) {
  return [...socket.sent].reverse().find((msg) => msg.type === type);
}

const hub = new Hub(40, 250);
const japan = new Fake();
const africa = new Fake();
const solo = new Fake();
const jp = hub.connect(japan, "JP");
const za = hub.connect(africa, "ZA");
assert.equal(hub.online, 2);
const welcomed = last(japan, "welcome");
assert.ok(welcomed && welcomed.type === "welcome" && welcomed.country === "JP");
hub.handle(jp, { type: "hello", country: "ps" });
hub.handle(jp, { type: "flag", country: "GB" });
hub.handle(jp, { type: "hello", country: "ZZ" });
assert.equal(japan.sent.filter((msg) => msg.type === "country").length, 0);
hub.handle(jp, { type: "queue" });
hub.handle(za, { type: "queue" });
const matchedJp = last(japan, "matched");
const matchedZa = last(africa, "matched");
assert.ok(matchedJp && matchedJp.type === "matched");
assert.ok(matchedZa && matchedZa.type === "matched");
assert.equal(ROUND_MS, 25_000);
assert.equal(matchedJp.durationMs, 250);
assert.equal(matchedJp.prompt, matchedZa.prompt);
assert.notEqual(matchedJp.role, matchedZa.role);
assert.equal(matchedJp.you.country === "JP" ? matchedJp.partner.country : matchedJp.you.country, "ZA");

const stroke: Stroke = {
  id: "s1",
  color: "#2457E6",
  size: 0.04,
  eraser: false,
  points: [
    { x: 0.2, y: 0.2 },
    { x: 0.8, y: 0.8 },
  ],
};
const fills: Stroke[] = Array.from({ length: MAX_FILLS + 6 }, (_, index) => ({
  id: `f${index}`,
  kind: "fill",
  color: "#E23A2B",
  size: 0,
  eraser: false,
  points: [{ x: 0.2, y: 0.3 }],
}));
hub.handle(jp, { type: "strokes", strokes: [stroke, ...fills, { ...stroke, id: "s2", kind: "nope" as "fill" }] });
hub.handle(jp, { type: "strokes", strokes: [stroke, ...fills] });
hub.handle(jp, { type: "done" });
hub.handle(za, { type: "done" });
const reveal = last(japan, "reveal");
const partnerReveal = last(africa, "reveal");
assert.ok(reveal && reveal.type === "reveal" && reveal.chat === true);
assert.ok(partnerReveal && partnerReveal.type === "reveal");
const ownSide = matchedJp.role === "left" ? reveal.left : reveal.right;
const partnerSide = matchedJp.role === "left" ? partnerReveal.left : partnerReveal.right;
assert.equal(ownSide.strokes.length, 0);
const jpInk = decodeStrokes(partnerSide.strokes);
assert.ok(jpInk);
assert.equal(jpInk[0]?.color, "#2457E6");
assert.equal(jpInk.filter((item) => item.kind === "fill").length, MAX_FILLS);
assert.equal(jpInk.find((item) => item.kind === "fill")?.points.length, 1);
hub.handle(jp, { type: "react", emoji: "😂" });
assert.equal(last(africa, "reaction")?.type, "reaction");

assert.equal(cleanComment("  nice\nwork  "), "nice work");
assert.equal(cleanComment("   \n"), null);
assert.equal(cleanComment("look https://example.com"), null);
assert.equal(cleanComment("www.spam.test"), null);
assert.equal(cleanComment("t.me/half"), null);
assert.equal(cleanComment("x".repeat(200))?.length, 120);

for (const text of ["one", "two", "three", "four"]) hub.handle(jp, { type: "comment", text });
hub.handle(za, { type: "comment", text: "  hello\nthere " });
hub.handle(za, { type: "comment", text: "see https://nope.test" });
const jpNotes = japan.sent.filter((msg) => msg.type === "comment");
const zaNotes = africa.sent.filter((msg) => msg.type === "comment");
assert.equal(jpNotes.length, 5);
assert.equal(zaNotes.length, 5);
assert.equal(jpNotes[0]?.type === "comment" && jpNotes[0].text, "one");
assert.equal(jpNotes[3]?.type === "comment" && jpNotes[3].text, "four");
assert.equal(zaNotes[4]?.type === "comment" && zaNotes[4].text, "hello there");
assert.equal(jpNotes.some((msg) => msg.type === "comment" && msg.text.includes("http")), false);
hub.handle(jp, { type: "leave" });
const gone = last(africa, "partner_left");
assert.ok(gone && gone.type === "partner_left" && gone.roomId === matchedJp.roomId);

assert.equal(japan.sent.filter((msg) => msg.type === "matched").length, 1);

const soloId = hub.connect(solo, "US");
hub.handle(soloId, { type: "queue" });
await new Promise((resolve) => setTimeout(resolve, 120));
const soloMatch = last(solo, "matched");
assert.ok(soloMatch && soloMatch.type === "matched");
assert.notEqual(soloMatch.partner.country, "US");
hub.handle(soloId, { type: "done" });
await new Promise((resolve) => setTimeout(resolve, 220));
const soloReveal = last(solo, "reveal");
assert.ok(soloReveal && soloReveal.type === "reveal" && !soloReveal.chat);
const botSide = soloMatch.role === "left" ? soloReveal.right : soloReveal.left;
const botInk = decodeStrokes(botSide.strokes);
assert.ok(botInk && botInk.length > 5);

hub.stop();
console.log("matchmaking ok");

{
  const timed = new Hub(40, ROUND_MS);
  const leftSock = new Fake();
  const rightSock = new Fake();
  const leftId = timed.connect(leftSock, "US");
  const rightId = timed.connect(rightSock, "FR");
  timed.handle(leftId, { type: "queue" });
  timed.handle(rightId, { type: "queue" });
  const matched = last(leftSock, "matched");
  assert.ok(matched && matched.type === "matched");
  assert.equal(matched.durationMs, 25_000);
  timed.handle(leftId, { type: "done" });
  assert.equal(leftSock.sent.filter((msg) => msg.type === "reveal").length, 0);
  assert.equal(rightSock.sent.some((msg) => msg.type === "partner_done"), true);
  const started = Date.now();
  timed.handle(rightId, { type: "done" });
  assert.ok(Date.now() - started < 500);
  assert.equal(leftSock.sent.filter((msg) => msg.type === "reveal").length, 1);
  assert.equal(rightSock.sent.filter((msg) => msg.type === "reveal").length, 1);
  timed.stop();
}

{
  const race = new Hub(40, 40);
  const leftSock = new Fake();
  const rightSock = new Fake();
  const leftId = race.connect(leftSock, "US");
  const rightId = race.connect(rightSock, "JP");
  race.handle(leftId, { type: "queue" });
  race.handle(rightId, { type: "queue" });
  await new Promise((resolve) => setTimeout(resolve, 25));
  race.handle(leftId, { type: "done" });
  race.handle(rightId, { type: "done" });
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(leftSock.sent.filter((msg) => msg.type === "reveal").length, 1);
  assert.equal(rightSock.sent.filter((msg) => msg.type === "reveal").length, 1);
  race.stop();
  console.log("both-done skip ok");
}

{
  const chatHub = new Hub(40, 80);
  const leftSock = new Fake();
  const rightSock = new Fake();
  const leftId = chatHub.connect(leftSock, "US");
  const rightId = chatHub.connect(rightSock, "DE");
  chatHub.handle(leftId, { type: "queue" });
  chatHub.handle(rightId, { type: "queue" });
  chatHub.handle(leftId, { type: "done" });
  chatHub.handle(rightId, { type: "done" });
  const role = last(leftSock, "reveal");
  assert.ok(role && role.type === "reveal");
  for (let i = 0; i < COMMENT_LIMIT + 1; i++) chatHub.handle(leftId, { type: "comment", text: `note ${i}` });
  const mine = leftSock.sent.filter((msg) => msg.type === "comment" && msg.role === role.role);
  assert.equal(COMMENT_LIMIT, 10);
  assert.equal(mine.length, 10);
  assert.equal(mine[0]?.type === "comment" && mine[0].text, "note 0");
  assert.equal(mine[9]?.type === "comment" && mine[9].text, "note 9");
  chatHub.stop();
  console.log("comment limit ok");
}

const friends = new Hub(40, 250);
const hostSock = new Fake();
const guestSock = new Fake();
const hostId = friends.connect(hostSock, "US");
const guestId = friends.connect(guestSock, "JP");
friends.handle(hostId, { type: "host" });
const invite = last(hostSock, "invite");
assert.ok(invite && invite.type === "invite" && invite.code.length === 6);
assert.equal(/[01IO]/.test(invite.code), false);
friends.handle(guestId, { type: "join", code: "ZZZZZZ" });
assert.equal(last(guestSock, "room_error")?.type, "room_error");
friends.handle(guestId, { type: "join", code: invite.code });
const hostMatch = last(hostSock, "matched");
const guestMatch = last(guestSock, "matched");
assert.ok(hostMatch && hostMatch.type === "matched");
assert.ok(guestMatch && guestMatch.type === "matched");
assert.equal(hostMatch.prompt, guestMatch.prompt);
assert.notEqual(hostMatch.role, guestMatch.role);
friends.handle(hostId, { type: "done" });
friends.handle(guestId, { type: "done" });
const friendReveal = last(hostSock, "reveal");
assert.ok(friendReveal && friendReveal.type === "reveal" && friendReveal.chat === true);
friends.handle(hostId, { type: "rematch" });
const waiting = last(hostSock, "rematch");
const offer = last(guestSock, "rematch");
assert.ok(waiting && waiting.type === "rematch" && waiting.status === "waiting");
assert.ok(offer && offer.type === "rematch" && offer.status === "offer");
friends.handle(guestId, { type: "rematch" });
const rematchHost = last(hostSock, "matched");
const rematchGuest = last(guestSock, "matched");
assert.ok(rematchHost && rematchHost.type === "matched");
assert.ok(rematchGuest && rematchGuest.type === "matched");
assert.equal(rematchHost.prompt, rematchGuest.prompt);
assert.notEqual(rematchHost.prompt, hostMatch.prompt);
assert.notEqual(rematchHost.roomId, hostMatch.roomId);
friends.handle(hostId, { type: "done" });
friends.handle(guestId, { type: "done" });
friends.handle(hostId, { type: "leave" });
const friendLeft = last(guestSock, "partner_left");
assert.ok(friendLeft && friendLeft.type === "partner_left");
friends.stop();
console.log("friends ok");

const guard = new Hub(40, 250);
const attacker = new Fake();
const victim = new Fake();
const attackerId = guard.connect(attacker, "US");
const victimId = guard.connect(victim, "GB");
guard.handle(victimId, { type: "host" });
const openInvite = last(victim, "invite");
assert.ok(openInvite && openInvite.type === "invite");
const malformed: unknown[] = [
  { type: "join_invite" },
  { type: "join" },
  { type: "join", code: 123 },
  { type: "join", code: null },
  { type: "join_invite", code: 123 },
  { type: "join_invite", code: null },
  { type: "join", code: { trim() { throw new Error("trim"); } } },
  { type: "comment" },
  { type: "comment", text: 5 },
  { type: "comment", text: null },
  { type: "react" },
  { type: "react", emoji: 123 },
  { type: "react", emoji: null },
  { type: "reaction", emoji: { trim() { return "😂"; } } },
  { type: "strokes" },
  { type: "strokes", strokes: null },
  { type: "strokes", strokes: "nope" },
  { type: "stroke", strokes: [{ color: 1, size: "big", eraser: "yes", points: "none" }] },
  {
    type: "strokes",
    strokes: [{ id: Symbol("x"), color: "#112233", size: Number.POSITIVE_INFINITY, eraser: false, points: [{ x: 0, y: 0 }] }],
  },
  { type: "hello", country: 12 },
  { type: "flag" },
  { type: "rematch", roomId: 1 },
  { type: "create_invite", code: null },
  null,
  [],
  "join",
];
for (const msg of malformed) guard.handle(attackerId, msg);
const raws = [
  "{",
  "null",
  "[]",
  "123",
  '{"type":"join_invite"}',
  '{"type":"join","code":123}',
  '{"type":"join","code":null}',
  '{"type":"comment","text":{"trim":1}}',
  '{"type":"react","emoji":{"length":1}}',
  '{"type":"strokes","strokes":[{"color":"#112233","size":1e999,"eraser":false,"points":[{"x":0,"y":0}]}]}',
  '{"type":"strokes","strokes":[{"color":"#112233","size":0.02,"eraser":false,"points":[{"x":"0","y":0}]}]}',
];
for (const raw of raws) guard.onMessage(attackerId, raw);
assert.ok(attacker.sent.some((msg) => msg.type === "room_error"));
assert.equal(last(victim, "matched"), undefined);
guard.onMessage(attackerId, JSON.stringify({ type: "join", code: openInvite.code }));
const guardedMatch = last(attacker, "matched");
assert.ok(guardedMatch && guardedMatch.type === "matched");
guard.handle(attackerId, { type: "strokes", strokes: [{ color: "#112233", points: [{ x: Number.NaN, y: 0 }] }] });
guard.handle(attackerId, {
  type: "strokes",
  strokes: [{ id: Symbol("x"), color: "#112233", size: 0.02, eraser: false, points: [{ x: 0.2, y: 0.2 }] }],
});
guard.handle(attackerId, { type: "comment", text: 9 });
guard.handle(attackerId, { type: "react", emoji: null });
guard.handle(attackerId, { type: "done" });
guard.handle(victimId, { type: "done" });
const guardedReveal = last(victim, "reveal");
assert.ok(guardedReveal && guardedReveal.type === "reveal");
const guardedSide = guardedMatch.role === "left" ? guardedReveal.left : guardedReveal.right;
const guardedInk = decodeStrokes(guardedSide.strokes);
assert.equal(guardedInk?.length, 1);
assert.equal(guardedInk?.[0]?.color, "#112233");
const roundStrokes = Array.from({ length: 12 }, (_, stroke) => ({
  id: `r${stroke}`,
  color: "#1A120B",
  size: 0.02,
  eraser: false,
  points: Array.from({ length: 150 }, (_, point) => ({ x: (point % 50) / 49, y: ((point + stroke) % 40) / 39 })),
}));
const naiveReveal = JSON.stringify({
  type: "reveal",
  left: { country: "JP", strokes: roundStrokes },
  right: { country: "ZA", strokes: roundStrokes },
});
const compactReveal = JSON.stringify({
  type: "reveal",
  left: { country: "JP", strokes: [] },
  right: { country: "ZA", strokes: packStrokes(roundStrokes) },
});
const beforeRound = naiveReveal.length * 2;
const afterRound = compactReveal.length * 2;
assert.ok(afterRound < beforeRound * 0.35, `reveal shrink ${beforeRound} -> ${afterRound}`);
console.log(`reveal bytes before=${beforeRound} after=${afterRound}`);
guard.stop();
console.log("malformed ws ok");

{
  const paletteStroke: Stroke = {
    id: "p1",
    color: INK_COLORS[3],
    size: MIN_PLAYER_BRUSH,
    eraser: false,
    points: [
      { x: 0.2, y: 0.2 },
      { x: 0.7, y: 0.6 },
    ],
  };
  const paletteFill: Stroke = {
    id: "pf",
    kind: "fill",
    color: INK_COLORS[1],
    size: 0,
    eraser: false,
    points: [{ x: 0.3, y: 0.3 }],
  };
  const packedPalette = decodeStrokes(packStrokes([paletteStroke, paletteFill]));
  assert.equal(packedPalette?.[0]?.color, INK_COLORS[3]);
  assert.equal(packedPalette?.[1]?.kind, "fill");
  assert.equal(playerInkAllowed(packedPalette ?? []), true);

  const custom: Stroke = { ...paletteStroke, id: "c1", color: "#3A7CA5" };
  assert.equal(decodeStrokes([custom])?.[0]?.color, "#3A7CA5");
  assert.equal(playerInkAllowed([custom]), true);

  const photo = Array.from({ length: MAX_INK_COLORS + 8 }, (_, index) => ({
    id: `ph${index}`,
    color: `#${(0x102030 + index * 17).toString(16).padStart(6, "0")}`,
    size: 0.012,
    eraser: false,
    points: [{ x: (index % 10) / 10, y: Math.floor(index / 10) / 10 }],
  }));
  assert.equal(decodeStrokes(photo), null);
  assert.equal(decodeStrokes(packStrokes(photo)), null);

  const dense: Stroke[] = Array.from({ length: 40 }, (_, stroke) => ({
    id: `d${stroke}`,
    color: INK_COLORS[0],
    size: 0.012,
    eraser: false,
    points: Array.from({ length: 2100 }, (_, point) => ({ x: (point % 50) / 49, y: ((point + stroke) % 40) / 39 })),
  }));
  assert.ok(dense.reduce((sum, stroke) => sum + stroke.points.length, 0) > MAX_INK_POINTS);
  assert.equal(decodeStrokes(dense), null);

  const hairline: Stroke = { ...paletteStroke, id: "thin", size: 0.004 };
  assert.equal(decodeStrokes([hairline])?.[0]?.size, 0.004);
  assert.equal(playerInkAllowed([hairline]), false);

  const fullFill: Stroke = {
    id: "full",
    kind: "fill",
    color: INK_COLORS[1],
    size: 0,
    eraser: false,
    points: [{ x: 0.5, y: 0.5 }],
  };
  assert.equal(playerInkAllowed([fullFill]), true);
  assert.equal(looksLikeRebuiltPhoto([fullFill]), false);

  const rebuilt: Stroke[] = [];
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 8; x++) {
      rebuilt.push({
        id: `p${x}-${y}`,
        color: INK_COLORS[(x + y) % 8] ?? INK_COLORS[0],
        size: 0.05,
        eraser: false,
        points: [
          { x: x / 8 + 0.01, y: (y + 0.5) / 24 },
          { x: (x + 1) / 8 - 0.01, y: (y + 0.5) / 24 },
        ],
      });
    }
  }
  assert.ok(rebuilt.length <= 400);
  assert.equal(new Set(rebuilt.map((stroke) => stroke.color)).size <= MAX_INK_COLORS, true);
  assert.ok(decodeStrokes(rebuilt));
  const rebuiltStats = measurePlayerInk(rebuilt);
  assert.ok(rebuiltStats.painted >= 0.1, `rebuilt paint ${rebuiltStats.painted}`);
  assert.ok(rebuiltStats.busyRows >= 20, `rebuilt busy rows ${rebuiltStats.busyRows}`);
  assert.ok(rebuiltStats.boxFill >= 0.7, `rebuilt box fill ${rebuiltStats.boxFill}`);
  assert.equal(looksLikeRebuiltPhoto(rebuilt), true);
  assert.equal(playerInkAllowed(rebuilt), false);

  const twoColor: Stroke[] = [];
  for (let y = 0; y < 30; y++) {
    for (let x = 0; x < 10; x++) {
      twoColor.push({
        id: `t${x}-${y}`,
        color: (x + y) % 2 === 0 ? INK_COLORS[0] : INK_COLORS[1],
        size: 0.056,
        eraser: false,
        points: [
          { x: x / 10 + 0.005, y: (y + 0.5) / 30 },
          { x: (x + 1) / 10 - 0.005, y: (y + 0.5) / 30 },
        ],
      });
    }
  }
  assert.equal(looksLikeRebuiltPhoto(twoColor), true);
  assert.equal(playerInkAllowed(twoColor), false);

  const filledDetails: Stroke[] = [
    fullFill,
    {
      id: "outline",
      color: INK_COLORS[0],
      size: 0.022,
      eraser: false,
      points: Array.from({ length: 40 }, (_, index) => {
        const angle = (index / 39) * Math.PI * 2;
        return { x: 0.5 + Math.cos(angle) * 0.28, y: 0.5 + Math.sin(angle) * 0.22 };
      }),
    },
    { id: "eye-l", color: INK_COLORS[0], size: 0.022, eraser: false, points: [{ x: 0.4, y: 0.45 }, { x: 0.43, y: 0.45 }] },
    { id: "eye-r", color: INK_COLORS[0], size: 0.022, eraser: false, points: [{ x: 0.57, y: 0.45 }, { x: 0.6, y: 0.45 }] },
    { id: "mouth", color: INK_COLORS[1], size: 0.022, eraser: false, points: [{ x: 0.42, y: 0.58 }, { x: 0.5, y: 0.62 }, { x: 0.58, y: 0.58 }] },
    { id: "hair", color: "#3A7CA5", size: 0.036, eraser: false, points: [{ x: 0.35, y: 0.28 }, { x: 0.5, y: 0.18 }, { x: 0.65, y: 0.28 }] },
  ];
  assert.equal(playerInkAllowed(filledDetails), true);
  assert.equal(looksLikeRebuiltPhoto(filledDetails), false);

  const inkHub = new Hub(40, 250);
  const painter = new Fake();
  const partner = new Fake();
  const painterId = inkHub.connect(painter, "JP");
  const partnerId = inkHub.connect(partner, "ZA");
  inkHub.handle(painterId, { type: "queue" });
  inkHub.handle(partnerId, { type: "queue" });
  const inkMatch = last(painter, "matched");
  assert.ok(inkMatch && inkMatch.type === "matched");
  inkHub.handle(painterId, { type: "strokes", strokes: [paletteStroke, paletteFill, custom] });
  inkHub.onMessage(painterId, JSON.stringify({ type: "strokes", strokes: packStrokes(photo) }));
  inkHub.onMessage(painterId, JSON.stringify({ type: "strokes", strokes: packStrokes([hairline]) }));
  inkHub.onMessage(painterId, JSON.stringify({ type: "strokes", strokes: packStrokes(rebuilt) }));
  inkHub.handle(painterId, { type: "done" });
  inkHub.handle(partnerId, { type: "done" });
  const inkReveal = last(partner, "reveal");
  assert.ok(inkReveal && inkReveal.type === "reveal");
  const seen = inkMatch.role === "left" ? inkReveal.left : inkReveal.right;
  const seenInk = decodeStrokes(seen.strokes);
  assert.equal(seenInk?.length, 3);
  assert.equal(seenInk?.[0]?.color, INK_COLORS[3]);
  assert.equal(seenInk?.[1]?.kind, "fill");
  assert.equal(seenInk?.[2]?.color.toUpperCase(), "#3A7CA5");
  inkHub.stop();
  console.log("ink budget ok");
}

const gridW = 12;
const gridH = 8;
const blank = () => new Uint8ClampedArray(gridW * gridH * 4);
const red: [number, number, number] = [226, 58, 43];
const open = blank();
assert.equal(floodFillRGBA(open, gridW, gridH, 2, 2, red), true);
assert.equal(open[0], 226);
assert.equal(open[3], 255);
assert.equal(floodFillRGBA(open, gridW, gridH, 2, 2, red), false);
const split = blank();
for (let y = 0; y < gridH; y++) {
  const o = (y * gridW + 5) * 4;
  split[o] = 0;
  split[o + 1] = 0;
  split[o + 2] = 0;
  split[o + 3] = 255;
}
assert.equal(floodFillRGBA(split, gridW, gridH, 1, 1, red), true);
assert.equal(split[(1 * gridW + 1) * 4], 226);
assert.equal(split[(1 * gridW + 7) * 4 + 3], 0);
assert.equal(HALF_ASPECT > 0, true);
console.log("fill ok");

function fakeReq(options: { xff?: string; ua?: string; remote?: string; country?: string }): IncomingMessage {
  return {
    headers: {
      ...(options.xff === undefined ? {} : { "x-forwarded-for": options.xff }),
      ...(options.country === undefined ? {} : { "cf-ipcountry": options.country }),
      "user-agent": options.ua ?? "",
    },
    socket: { remoteAddress: options.remote ?? "" },
  } as IncomingMessage;
}

assert.equal(isHtmlVisit("GET", "/"), true);
assert.equal(isHtmlVisit("HEAD", "/"), false);
assert.equal(isHtmlVisit("GET", "/api/health"), false);
assert.equal(isHtmlVisit("GET", "/api/stats"), false);
assert.equal(isHtmlVisit("GET", "/stats"), false);
assert.equal(isHtmlVisit("GET", "/assets/index.js"), false);
assert.equal(nepalDateKey(Date.UTC(2026, 0, 1, 18, 14, 59)), "2026-01-01");
assert.equal(nepalDateKey(Date.UTC(2026, 0, 1, 18, 15, 0)), "2026-01-02");

const noon = Date.UTC(2026, 5, 15, 8, 0, 0);
const dateKey = nepalDateKey(noon);
const digest = visitorHash(dateKey, "203.0.113.5", "HalfTest");
assert.equal(digest.length, 16);
assert.equal(digest, createHash("sha256").update(`${dateKey}|203.0.113.5|HalfTest`).digest("hex").slice(0, 16));

const stats = new Stats({ startedAt: noon - 5_000 });
const pageLoad = fakeReq({ xff: "203.0.113.5, 10.0.0.8", ua: "HalfTest" });
const socketOpen = fakeReq({ xff: "203.0.113.5", ua: "HalfTest", remote: "10.9.9.9" });
assert.equal(clientAddress(pageLoad), "203.0.113.5");
assert.equal(clientAddress(socketOpen), "203.0.113.5");
stats.notePage(pageLoad, noon);
stats.noteSocket(socketOpen, noon);
let snap = stats.snapshot(3, noon);
assert.equal(snap.today.dau, 1);
assert.equal(snap.today.visits, 1);
assert.equal(snap.today.wsSessions, 1);
assert.equal(JSON.stringify(snap).includes("203.0.113.5"), false);
assert.equal(JSON.stringify(snap).includes("HalfTest"), false);

stats.notePage(fakeReq({ xff: "198.51.100.7", ua: "HalfTest" }), noon);
stats.noteSocket(fakeReq({ remote: "203.0.113.5", ua: "OtherAgent" }), noon);
stats.noteRound("human", noon);
stats.noteRound("human", noon);
stats.noteRound("bot", noon);
stats.noteOnline(2, noon);
stats.noteOnline(6, noon);
stats.noteOnline(4, noon);
snap = stats.snapshot(4, noon + 2_500);
assert.equal(snap.today.dau, 3);
assert.equal(snap.today.visits, 2);
assert.equal(snap.today.wsSessions, 2);
assert.equal(snap.today.roundsCompleted, 3);
assert.equal(snap.today.humanRounds, 2);
assert.equal(snap.today.botRounds, 1);
assert.equal(snap.today.peakOnline, 6);
assert.equal(snap.peakOnlineSinceStart, 6);
assert.equal(snap.online, 4);
assert.equal(snap.totalsSinceStart.roundsCompleted, 3);
assert.equal(snap.totalsSinceStart.humanRounds, 2);
assert.equal(snap.totalsSinceStart.botRounds, 1);
assert.equal(snap.uptimeSeconds, 7);
assert.equal(snap.timezone, "Asia/Kathmandu (UTC+5:45)");
assert.equal(snap.note, "Daily counters are saved on this server and can be carried across a deploy. New visits keep counting on top.");

const capped = new Stats({ maxVisitors: 2, startedAt: noon });
capped.notePage(fakeReq({ remote: "1", ua: "a" }), noon);
capped.notePage(fakeReq({ remote: "2", ua: "a" }), noon);
capped.noteSocket(fakeReq({ remote: "1", ua: "a" }), noon);
capped.notePage(fakeReq({ remote: "3", ua: "a" }), noon);
const capSnap = capped.snapshot(0, noon);
assert.equal(capSnap.today.dau, 2);
assert.equal(capSnap.today.visits, 3);
assert.equal(capSnap.today.wsSessions, 1);
assert.equal(MAX_DAILY_VISITORS, 500_000);

const history = new Stats({ startedAt: Date.UTC(2026, 0, 1) });
for (let day = 1; day <= 20; day++) {
  history.notePage(fakeReq({ remote: `10.0.0.${day}`, ua: "hist" }), Date.UTC(2026, 0, day, 8, 0, 0));
}
history.noteOnline(11, Date.UTC(2026, 0, 20, 8, 0, 0));
const hist = history.snapshot(11, Date.UTC(2026, 0, 20, 8, 0, 0));
assert.equal(hist.days.length, 14);
assert.equal(hist.days[0]?.date, "2026-01-20");
assert.equal(hist.days[13]?.date, "2026-01-07");
assert.equal(hist.today.dau, 1);
assert.equal(hist.today.peakOnline, 11);
assert.equal(hist.totalsSinceStart.visits, 20);
assert.equal(hist.days.some((day) => day.date === "2026-01-06"), false);

const boundary = new Stats();
const person = fakeReq({ remote: "203.0.113.8", ua: "Same" });
const beforeMidnight = Date.UTC(2026, 0, 1, 18, 14, 0);
const afterMidnight = Date.UTC(2026, 0, 1, 18, 16, 0);
boundary.notePage(person, beforeMidnight);
boundary.noteSocket(person, afterMidnight);
const nextDay = boundary.snapshot(0, afterMidnight);
assert.equal(nextDay.days[0]?.date, "2026-01-02");
assert.equal(nextDay.days[1]?.date, "2026-01-01");
assert.equal(nextDay.days[0]?.dau, 1);
assert.equal(nextDay.days[0]?.wsSessions, 1);
assert.equal(nextDay.days[1]?.dau, 1);
assert.equal(nextDay.days[1]?.visits, 1);

const roundStats = new Stats();
const roundHub = new Hub(30, 200, (kind) => roundStats.noteRound(kind));
const leftSock = new Fake();
const rightSock = new Fake();
const leftId = roundHub.connect(leftSock, "JP");
const rightId = roundHub.connect(rightSock, "ZA");
roundHub.handle(leftId, { type: "queue" });
roundHub.handle(rightId, { type: "queue" });
roundHub.handle(leftId, { type: "done" });
roundHub.handle(rightId, { type: "done" });
assert.equal(roundStats.snapshot(2).totalsSinceStart.humanRounds, 1);
assert.equal(roundStats.snapshot(2).totalsSinceStart.botRounds, 0);
roundHub.handle(leftId, { type: "leave" });
roundHub.handle(rightId, { type: "leave" });
const ghostSock = new Fake();
const ghostId = roundHub.connect(ghostSock, "US");
roundHub.handle(ghostId, { type: "queue" });
await new Promise((resolve) => setTimeout(resolve, 80));
assert.ok(last(ghostSock, "matched"));
roundHub.handle(ghostId, { type: "done" });
await new Promise((resolve) => setTimeout(resolve, 200));
assert.equal(roundStats.snapshot(1).totalsSinceStart.botRounds, 1);
assert.equal(roundStats.snapshot(1).totalsSinceStart.roundsCompleted, 2);
assert.equal(last(ghostSock, "reveal")?.type, "reveal");
roundHub.stop();

const httpStats = new Stats();
httpStats.notePage(fakeReq({ xff: "203.0.113.5, 10.0.0.1", ua: "Browser" }));
httpStats.noteSocket(fakeReq({ xff: "203.0.113.5", ua: "Browser" }));
httpStats.noteRound("human");
httpStats.noteOnline(4);
const statsApp = express();
attachStats(statsApp, httpStats, () => 4);
const statsServer = createServer(statsApp);
await new Promise<void>((resolve) => statsServer.listen(0, "127.0.0.1", resolve));
const statsPort = (statsServer.address() as AddressInfo).port;
const api = await fetch(`http://127.0.0.1:${statsPort}/api/stats`);
assert.equal(api.status, 200);
assert.equal(api.headers.get("cache-control"), "no-store");
const apiBody = (await api.json()) as {
  online: number;
  timezone: string;
  note: string;
  today: { dau: number; visits: number; wsSessions: number; humanRounds: number; date: string };
  days: { date: string }[];
  totalsSinceStart: { visits: number; roundsCompleted: number };
};
assert.equal(apiBody.online, 4);
assert.equal(apiBody.today.dau, 1);
assert.equal(apiBody.today.visits, 1);
assert.equal(apiBody.today.wsSessions, 1);
assert.equal(apiBody.today.humanRounds, 1);
assert.equal(apiBody.totalsSinceStart.visits, 1);
assert.equal(apiBody.totalsSinceStart.roundsCompleted, 1);
assert.equal(apiBody.timezone, "Asia/Kathmandu (UTC+5:45)");
assert.equal(apiBody.note, "Daily counters are saved on this server and can be carried across a deploy. New visits keep counting on top.");
assert.equal(apiBody.days[0]?.date, apiBody.today.date);
assert.equal(JSON.stringify(apiBody).includes("203.0.113.5"), false);
assert.equal(JSON.stringify(apiBody).includes("Browser"), false);
assert.equal(STATS_CACHE_MS, 2_000);
httpStats.notePage(fakeReq({ xff: "203.0.113.9", ua: "Browser" }));
const cachedStats = (await (await fetch(`http://127.0.0.1:${statsPort}/api/stats`)).json()) as { today: { visits: number } };
assert.equal(cachedStats.today.visits, apiBody.today.visits);
clearStatsResponseCache();
const freshStats = (await (await fetch(`http://127.0.0.1:${statsPort}/api/stats`)).json()) as { today: { visits: number } };
assert.equal(freshStats.today.visits, apiBody.today.visits + 1);
const encodedStats = await fetch(`http://127.0.0.1:${statsPort}/api/stats`, { headers: { "accept-encoding": "br" } });
assert.equal(encodedStats.headers.get("content-encoding"), "br");
const statsPage = await fetch(`http://127.0.0.1:${statsPort}/stats`);
assert.equal(statsPage.status, 200);
assert.match(statsPage.headers.get("content-type") ?? "", /text\/html/);
assert.equal(statsPage.headers.get("cache-control"), "no-store");
const html = await statsPage.text();
assert.match(html, /name="robots" content="noindex, nofollow"/);
assert.match(html, /Live Online/);
assert.match(html, /Today's DAU/);
assert.match(html, /Today's Site Visits/);
assert.match(html, /Today's Rounds/);
assert.match(html, /Peak Online/);
assert.match(html, /fetch\("\/api\/stats"/);
assert.match(html, /setInterval\(load, 10000\)/);
assert.match(html, /carried across a deploy/);
assert.match(html, /Today by country/);
assert.match(html, /topCountriesToday/);
assert.equal(html.includes("203.0.113.5"), false);
await new Promise<void>((resolve, reject) => statsServer.close((err) => (err ? reject(err) : resolve())));
console.log("stats ok");

assert.equal(deviceKind("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)"), "mobile");
assert.equal(deviceKind("Mozilla/5.0 (Linux; Android 14; Pixel)"), "mobile");
assert.equal(deviceKind("Mozilla/5.0 (Windows NT 10.0; Win64; x64)"), "desktop");
const deviceStats = new Stats({ startedAt: noon });
deviceStats.notePage(fakeReq({ ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)", remote: "1.1.1.1" }), noon);
deviceStats.notePage(fakeReq({ ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", remote: "2.2.2.2" }), noon);
deviceStats.notePage(fakeReq({ ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", remote: "3.3.3.3" }), noon);
const splitSnap = deviceStats.snapshot(0, noon);
assert.equal(splitSnap.today.mobileVisits, 1);
assert.equal(splitSnap.today.desktopVisits, 2);
assert.equal(splitSnap.today.visits, 3);
assert.equal(splitSnap.totalsSinceStart.mobileVisits, 1);
assert.equal(splitSnap.totalsSinceStart.desktopVisits, 2);

const statsDir = mkdtempSync(path.join(tmpdir(), "hh-stats-"));
const savedStats = new Stats({ dir: statsDir, startedAt: noon - 5_000 });
savedStats.notePage(fakeReq({ ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)", remote: "203.0.113.50" }), noon);
savedStats.notePage(fakeReq({ ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", remote: "203.0.113.51" }), noon);
savedStats.noteRound("human", noon);
savedStats.noteOnline(4, noon);
await savedStats.flush();
const statsFile = await readFile(path.join(statsDir, "stats.json"), "utf8");
assert.equal(statsFile.includes("203.0.113"), false);
assert.equal(statsFile.includes("iPhone"), false);
const reloaded = new Stats({ dir: statsDir });
await reloaded.load();
const reloadedSnap = reloaded.snapshot(1, noon);
assert.equal(reloadedSnap.today.dau, 2);
assert.equal(reloadedSnap.today.visits, 2);
assert.equal(reloadedSnap.today.mobileVisits, 1);
assert.equal(reloadedSnap.today.desktopVisits, 1);
assert.equal(reloadedSnap.today.humanRounds, 1);
assert.equal(reloadedSnap.today.peakOnline, 4);
assert.equal(reloadedSnap.peakOnlineSinceStart, 4);
assert.equal(reloadedSnap.totalsSinceStart.visits, 2);
assert.equal(reloadedSnap.startedAt, new Date(noon - 5_000).toISOString());
reloaded.notePage(fakeReq({ ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", remote: "203.0.113.52" }), noon);
const carried = reloaded.restore({
  today: {
    date: nepalDateKey(noon),
    dau: 10,
    visits: 20,
    wsSessions: 7,
    roundsCompleted: 3,
    humanRounds: 2,
    botRounds: 1,
    peakOnline: 6,
    mobileVisits: 11,
    desktopVisits: 9,
  },
  peakOnlineSinceStart: 12,
  totalsSinceStart: {
    visits: 20,
    wsSessions: 7,
    roundsCompleted: 3,
    humanRounds: 2,
    botRounds: 1,
    mobileVisits: 11,
    desktopVisits: 9,
  },
  days: [
    {
      date: nepalDateKey(noon),
      dau: 99,
      visits: 99,
      wsSessions: 99,
      roundsCompleted: 99,
      humanRounds: 99,
      botRounds: 99,
      peakOnline: 99,
      mobileVisits: 99,
      desktopVisits: 99,
    },
  ],
});
assert.equal(carried.ok, true);
const afterCarry = reloaded.snapshot(2, noon);
assert.equal(afterCarry.today.dau, 13);
assert.equal(afterCarry.today.visits, 23);
assert.equal(afterCarry.today.wsSessions, 7);
assert.equal(afterCarry.today.roundsCompleted, 4);
assert.equal(afterCarry.today.humanRounds, 3);
assert.equal(afterCarry.today.botRounds, 1);
assert.equal(afterCarry.today.peakOnline, 6);
assert.equal(afterCarry.today.mobileVisits, 12);
assert.equal(afterCarry.today.desktopVisits, 11);
assert.equal(afterCarry.peakOnlineSinceStart, 12);
assert.equal(afterCarry.totalsSinceStart.visits, 23);
assert.equal(afterCarry.totalsSinceStart.roundsCompleted, 4);
assert.equal(reloaded.restore({}).ok, false);
rmSync(statsDir, { recursive: true, force: true });

assert.equal(visitorCountry({}), "unknown");
assert.equal(visitorCountry({ "cf-ipcountry": "xx" }), "unknown");
assert.equal(visitorCountry({ "cf-ipcountry": "T1" }), "unknown");
assert.equal(visitorCountry({ "cf-ipcountry": "np" }), "NP");
assert.equal(visitorCountry({ "cf-ipcountry": "US" }), "US");

const geo = new Stats({ startedAt: noon });
geo.notePage(fakeReq({ country: "NP", ua: "GeoNP", remote: "198.51.100.10" }), noon);
geo.notePage(fakeReq({ country: "np", ua: "GeoNP", remote: "198.51.100.10" }), noon);
geo.noteSocket(fakeReq({ country: "NP", ua: "GeoNP", remote: "198.51.100.10" }), noon);
geo.notePage(fakeReq({ country: "US", ua: "GeoUS", remote: "198.51.100.11" }), noon);
geo.noteSocket(fakeReq({ country: "BR", ua: "GeoBR", remote: "198.51.100.12" }), noon);
geo.notePage(fakeReq({ ua: "GeoMissing", remote: "198.51.100.13" }), noon);
geo.notePage(fakeReq({ country: "XX", ua: "GeoXX", remote: "198.51.100.14" }), noon);
geo.notePage(fakeReq({ country: "T1", ua: "GeoT1", remote: "198.51.100.15" }), noon);
geo.noteRound("human", noon, ["NP", "US"]);
geo.noteRound("human", noon, ["BR"]);
geo.noteRound("bot", noon, ["NP"]);
const geoSnap = geo.snapshot(0, noon);
assert.equal(geoSnap.today.visits, 6);
assert.equal(geoSnap.today.dau, 6);
assert.equal(geoSnap.today.wsSessions, 2);
assert.equal(geoSnap.today.roundsCompleted, 3);
assert.deepEqual(geoSnap.today.countries.NP, { visits: 2, dau: 1, rounds: 2 });
assert.deepEqual(geoSnap.today.countries.US, { visits: 1, dau: 1, rounds: 1 });
assert.deepEqual(geoSnap.today.countries.BR, { visits: 0, dau: 1, rounds: 1 });
assert.deepEqual(geoSnap.today.countries.unknown, { visits: 3, dau: 3, rounds: 0 });
assert.deepEqual(geoSnap.totalsSinceStart.countries.NP, { visits: 2, rounds: 2, players: 1 });
assert.deepEqual(geoSnap.totalsSinceStart.countries.US, { visits: 1, rounds: 1, players: 1 });
assert.deepEqual(geoSnap.totalsSinceStart.countries.BR, { visits: 0, rounds: 1, players: 1 });
assert.equal(geoSnap.totalsSinceStart.countries.BR?.visits, 0);
assert.equal(geoSnap.totalsSinceStart.countries.BR?.rounds, 1);
assert.equal(geoSnap.topCountriesToday[0]?.code, "unknown");
assert.equal(geoSnap.topCountriesToday.find((row) => row.code === "NP")?.name, "Nepal");
assert.equal(geoSnap.topCountriesToday.find((row) => row.code === "NP")?.flag, "🇳🇵");
assert.equal(geoSnap.topCountriesToday.find((row) => row.code === "US")?.name, "United States");
assert.equal(geoSnap.topCountriesToday.find((row) => row.code === "BR")?.name, "Brazil");
assert.equal(geoSnap.topCountriesToday.find((row) => row.code === "unknown")?.name, "Unknown");
assert.ok(geoSnap.topCountriesToday.length <= 20);
assert.equal(JSON.stringify(geoSnap).includes("198.51.100"), false);

const geoHub = new Hub(30, 200, (kind, countries) => geo.noteRound(kind, noon, countries));
const npSock = new Fake();
const usSock = new Fake();
const npId = geoHub.connect(npSock, "JP", "NP");
const usId = geoHub.connect(usSock, "ZA", "us");
geoHub.handle(npId, { type: "queue" });
geoHub.handle(usId, { type: "queue" });
geoHub.handle(npId, { type: "done" });
geoHub.handle(usId, { type: "done" });
const afterMatch = geo.snapshot(2, noon);
assert.equal(afterMatch.today.countries.NP?.rounds, 3);
assert.equal(afterMatch.today.countries.US?.rounds, 2);
assert.equal(afterMatch.totalsSinceStart.humanRounds, geoSnap.today.humanRounds + 1);
geoHub.stop();

const wireStats = new Stats({ startedAt: noon });
const wireHub = new Hub(30, 200, (kind, countries) => wireStats.noteRound(kind, noon, countries));
const wireApp = express();
wireApp.use((req, _res, next) => {
  if (isHtmlVisit(req.method, req.path)) wireStats.notePage(req, noon);
  next();
});
wireApp.get("/", (_req, res) => {
  res.end("ok");
});
wireApp.get("/api/stats", (_req, res) => {
  res.json(wireStats.snapshot(wireHub.online, noon));
});
const wireServer = createServer(wireApp);
const wireWss = new WebSocketServer({ server: wireServer, path: "/ws" });
wireWss.on("connection", (socket, req) => {
  wireStats.noteSocket(req, noon);
  const id = wireHub.connect(socket, detectCountry(req.headers), visitorCountry(req.headers));
  socket.on("message", (data) => {
    try {
      wireHub.onMessage(id, typeof data === "string" ? data : data.toString());
    } catch {
      /* malformed frames stay off the process */
    }
  });
  socket.on("close", () => wireHub.disconnect(id));
});
await new Promise<void>((resolve) => wireServer.listen(0, "127.0.0.1", resolve));
const wirePort = (wireServer.address() as AddressInfo).port;
async function visit(country: string | undefined, ua: string): Promise<void> {
  const headers: Record<string, string> = { "user-agent": ua };
  if (country !== undefined) headers["cf-ipcountry"] = country;
  const res = await fetch(`http://127.0.0.1:${wirePort}/`, { headers });
  assert.equal(res.status, 200);
}
await visit("NP", "http-np");
await visit("US", "http-us");
await visit("BR", "http-br");
await visit(undefined, "http-missing");
await visit("XX", "http-xx");
await visit("T1", "http-t1");
function openPlayer(country: string, ua: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`ws://127.0.0.1:${wirePort}/ws`, {
      headers: { "cf-ipcountry": country, "user-agent": ua },
    });
    const onMessage = (data: WebSocket.RawData) => {
      if (!String(data).includes('"welcome"')) return;
      socket.off("message", onMessage);
      resolve(socket);
    };
    socket.on("message", onMessage);
    socket.once("error", reject);
  });
}
const wsNp = await openPlayer("NP", "ws-np");
const wsUs = await openPlayer("US", "ws-us");
const waitFor = (socket: WebSocket, needle: string) =>
  new Promise<void>((resolve) => {
    const onMessage = (data: WebSocket.RawData) => {
      if (!String(data).includes(needle)) return;
      socket.off("message", onMessage);
      resolve();
    };
    socket.on("message", onMessage);
  });
const matched = Promise.all([waitFor(wsNp, '"type":"matched"'), waitFor(wsUs, '"type":"matched"')]);
wsNp.send(JSON.stringify({ type: "queue" }));
wsUs.send(JSON.stringify({ type: "queue" }));
await matched;
const revealed = Promise.all([waitFor(wsNp, '"type":"reveal"'), waitFor(wsUs, '"type":"reveal"')]);
wsNp.send(JSON.stringify({ type: "done" }));
wsUs.send(JSON.stringify({ type: "done" }));
await revealed;
const wireApi = (await (await fetch(`http://127.0.0.1:${wirePort}/api/stats`)).json()) as {
  today: {
    visits: number;
    dau: number;
    roundsCompleted: number;
    countries: Record<string, { visits: number; dau: number; rounds: number }>;
  };
};
assert.equal(wireApi.today.visits, 6);
assert.equal(wireApi.today.dau, 8);
assert.equal(wireApi.today.roundsCompleted, 1);
assert.deepEqual(wireApi.today.countries.NP, { visits: 1, dau: 2, rounds: 1 });
assert.deepEqual(wireApi.today.countries.US, { visits: 1, dau: 2, rounds: 1 });
assert.deepEqual(wireApi.today.countries.BR, { visits: 1, dau: 1, rounds: 0 });
assert.deepEqual(wireApi.today.countries.unknown, { visits: 3, dau: 3, rounds: 0 });
assert.equal(JSON.stringify(wireApi).includes("127.0.0.1"), false);
wsNp.close();
wsUs.close();
wireHub.stop();
wireWss.close();
await new Promise<void>((resolve, reject) => wireServer.close((err) => (err ? reject(err) : resolve())));

const liveShape = {
  startedAt: new Date(noon).toISOString(),
  uptimeSeconds: 4,
  online: 2,
  peakOnlineSinceStart: 8,
  timezone: "Asia/Kathmandu (UTC+5:45)",
  today: {
    date: nepalDateKey(noon),
    dau: 4,
    visits: 9,
    wsSessions: 3,
    roundsCompleted: 2,
    humanRounds: 1,
    botRounds: 1,
    peakOnline: 5,
    mobileVisits: 4,
    desktopVisits: 5,
  },
  totalsSinceStart: {
    visits: 9,
    wsSessions: 3,
    roundsCompleted: 2,
    humanRounds: 1,
    botRounds: 1,
    mobileVisits: 4,
    desktopVisits: 5,
  },
  days: [
    {
      date: nepalDateKey(noon),
      dau: 4,
      visits: 9,
      wsSessions: 3,
      roundsCompleted: 2,
      humanRounds: 1,
      botRounds: 1,
      peakOnline: 5,
      mobileVisits: 4,
      desktopVisits: 5,
    },
  ],
  note: "Daily counters are saved on this server and can be carried across a deploy. New visits keep counting on top.",
};
const restoreApp = express();
restoreApp.use(express.json({ limit: "64kb" }));
const restoreStats = new Stats({ startedAt: noon });
restoreApp.post("/api/admin/stats/restore", (req, res) => {
  const result = restoreStats.restore(req.body);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({ ok: true, stats: restoreStats.snapshot(1, noon) });
});
const restoreServer = createServer(restoreApp);
await new Promise<void>((resolve) => restoreServer.listen(0, "127.0.0.1", resolve));
const restorePort = (restoreServer.address() as AddressInfo).port;
const oldRestore = await fetch(`http://127.0.0.1:${restorePort}/api/admin/stats/restore`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(liveShape),
});
assert.equal(oldRestore.status, 200);
const oldBody = (await oldRestore.json()) as {
  stats: {
    today: {
      dau: number;
      visits: number;
      wsSessions: number;
      roundsCompleted: number;
      humanRounds: number;
      botRounds: number;
      mobileVisits: number;
      desktopVisits: number;
      countries: Record<string, { visits: number; dau: number; rounds: number }>;
    };
    totalsSinceStart: {
      visits: number;
      roundsCompleted: number;
      players: number;
      countries: Record<string, { visits: number; rounds: number; players: number }>;
    };
    peakOnlineSinceStart: number;
  };
};
assert.equal(oldBody.stats.today.dau, 4);
assert.equal(oldBody.stats.today.visits, 9);
assert.equal(oldBody.stats.today.roundsCompleted, 2);
assert.equal(oldBody.stats.today.wsSessions, 3);
assert.equal(oldBody.stats.today.humanRounds, 1);
assert.equal(oldBody.stats.today.botRounds, 1);
assert.equal(oldBody.stats.today.mobileVisits, 4);
assert.equal(oldBody.stats.today.desktopVisits, 5);
assert.equal(oldBody.stats.totalsSinceStart.visits, 9);
assert.equal(oldBody.stats.totalsSinceStart.roundsCompleted, 2);
assert.equal(oldBody.stats.peakOnlineSinceStart, 8);
assert.deepEqual(oldBody.stats.today.countries, {});
assert.deepEqual(oldBody.stats.totalsSinceStart.countries, {});
const withCountries = {
  ...liveShape,
  today: {
    ...liveShape.today,
    countries: { NP: { visits: 3, dau: 2, rounds: 1 }, US: { visits: 1, dau: 1, rounds: 4 } },
  },
  totalsSinceStart: {
    ...liveShape.totalsSinceStart,
    countries: { NP: { visits: 3, rounds: 1 }, BR: { visits: 2, rounds: 5 } },
  },
  days: liveShape.days,
};
const nextRestore = await fetch(`http://127.0.0.1:${restorePort}/api/admin/stats/restore`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(withCountries),
});
assert.equal(nextRestore.status, 200);
const nextBody = (await nextRestore.json()) as typeof oldBody;
assert.equal(nextBody.stats.today.dau, 8);
assert.equal(nextBody.stats.today.visits, 18);
assert.equal(nextBody.stats.today.roundsCompleted, 4);
assert.equal(nextBody.stats.totalsSinceStart.visits, 18);
assert.equal(nextBody.stats.totalsSinceStart.roundsCompleted, 4);
assert.deepEqual(nextBody.stats.today.countries.NP, { visits: 3, dau: 2, rounds: 1 });
assert.deepEqual(nextBody.stats.today.countries.US, { visits: 1, dau: 1, rounds: 4 });
assert.deepEqual(nextBody.stats.totalsSinceStart.countries.NP, { visits: 3, rounds: 1, players: 2 });
assert.deepEqual(nextBody.stats.totalsSinceStart.countries.US, { visits: 0, rounds: 0, players: 1 });
assert.deepEqual(nextBody.stats.totalsSinceStart.countries.BR, { visits: 2, rounds: 5, players: 0 });
assert.ok(nextBody.stats.totalsSinceStart.players >= nextBody.stats.today.dau);
for (const [code, row] of Object.entries(nextBody.stats.totalsSinceStart.countries)) {
  const today = nextBody.stats.today.countries[code]?.dau ?? 0;
  assert.ok(row.players >= today, `${code} all-time ${row.players} < today ${today}`);
}
assert.equal(JSON.stringify(nextBody).includes("203.0.113"), false);
await new Promise<void>((resolve, reject) => restoreServer.close((err) => (err ? reject(err) : resolve())));

const yesterday = Date.UTC(2026, 5, 14, 8, 0, 0);
const shortPlayers = {
  startedAt: new Date(noon).toISOString(),
  peakOnlineSinceStart: 2,
  totalsSinceStart: {
    visits: 80,
    wsSessions: 0,
    roundsCompleted: 5,
    humanRounds: 5,
    botRounds: 0,
    mobileVisits: 20,
    desktopVisits: 60,
    players: 3,
    countries: {
      NP: { visits: 50, rounds: 3, players: 1 },
      JP: { visits: 20, rounds: 1, players: 0 },
      FR: { visits: 10, rounds: 1, players: 40 },
    },
  },
  days: [
    {
      date: nepalDateKey(yesterday),
      dau: 12,
      visits: 12,
      wsSessions: 0,
      roundsCompleted: 2,
      humanRounds: 2,
      botRounds: 0,
      peakOnline: 1,
      mobileVisits: 4,
      desktopVisits: 8,
      countries: {
        NP: { visits: 8, dau: 7, rounds: 1 },
        JP: { visits: 4, dau: 5, rounds: 1 },
      },
    },
    {
      date: nepalDateKey(noon),
      dau: 40,
      visits: 40,
      wsSessions: 0,
      roundsCompleted: 3,
      humanRounds: 3,
      botRounds: 0,
      peakOnline: 2,
      mobileVisits: 10,
      desktopVisits: 30,
      countries: {
        NP: { visits: 30, dau: 25, rounds: 2 },
        JP: { visits: 10, dau: 15, rounds: 1 },
      },
    },
  ],
};
function assertCarriedPlayers(stats: Stats, label: string): void {
  const snap = stats.snapshot(0, noon);
  assert.ok(snap.totalsSinceStart.players >= snap.today.dau, `${label} global`);
  assert.equal(snap.totalsSinceStart.players, 52, label);
  assert.equal(snap.totalsSinceStart.countries.NP?.players, 32, label);
  assert.equal(snap.totalsSinceStart.countries.JP?.players, 20, label);
  assert.equal(snap.totalsSinceStart.countries.FR?.players, 40, label);
  for (const [code, row] of Object.entries(snap.totalsSinceStart.countries)) {
    const today = snap.today.countries[code]?.dau ?? 0;
    assert.ok(row.players >= today, `${label} ${code} all-time ${row.players} < today ${today}`);
  }
  for (const [code, row] of Object.entries(snap.today.countries)) {
    const allTime = snap.totalsSinceStart.countries[code]?.players ?? 0;
    assert.ok(allTime >= row.dau, `${label} today ${code}`);
  }
}
const repaired = new Stats({ startedAt: noon });
const todayRow = shortPlayers.days[1];
assert.ok(todayRow);
assert.equal(
  repaired.restore({
    today: todayRow,
    peakOnlineSinceStart: shortPlayers.peakOnlineSinceStart,
    totalsSinceStart: shortPlayers.totalsSinceStart,
    days: shortPlayers.days,
  }).ok,
  true,
);
assertCarriedPlayers(repaired, "restore");
const bootDir = mkdtempSync(path.join(tmpdir(), "hh-players-"));
await writeFile(path.join(bootDir, "stats.json"), JSON.stringify(shortPlayers));
const booted = new Stats({ dir: bootDir, startedAt: noon });
await booted.load();
assertCarriedPlayers(booted, "boot");
rmSync(bootDir, { recursive: true, force: true });
const kept = new Stats({ startedAt: noon });
assert.equal(
  kept.restore({
    today: todayRow,
    peakOnlineSinceStart: shortPlayers.peakOnlineSinceStart,
    totalsSinceStart: { ...shortPlayers.totalsSinceStart, players: 500 },
    days: shortPlayers.days,
  }).ok,
  true,
);
assert.equal(kept.snapshot(0, noon).totalsSinceStart.players, 500);
console.log("player totals ok");

assert.equal(SPONSOR_SLOTS.length, 11);
assert.equal(SPONSOR_SLOTS.filter((slot) => slot.id.startsWith("card-")).length, 6);
assert.deepEqual(
  SPONSOR_SLOTS.map((slot) => [slot.id, slot.startingUsd]),
  [
    ["top-ribbon", 250],
    ["png-watermark", 250],
    ["reveal-card", 200],
    ["landing-pill", 125],
    ["card-1", 60],
    ["card-2", 60],
    ["card-3", 60],
    ["card-4", 60],
    ["card-5", 60],
    ["card-6", 60],
    ["footer-credit", 50],
  ],
);
assert.equal(BID_INCREMENT_USD, 25);
assert.equal(cleanUrl("javascript:alert(1)"), null);
assert.equal(cleanUrl("data:text/html,hi"), null);
assert.equal(cleanUrl("https://halfandhalf.art/sponsor")?.startsWith("https://halfandhalf.art/"), true);
assert.equal(cleanUrl("http://example.com/studio"), "http://example.com/studio");

let sponsorNow = Date.UTC(2026, 5, 1, 12);
const sponsorDir = mkdtempSync(path.join(tmpdir(), "hh-sponsors-"));
const book = new SponsorBoard({ dir: sponsorDir, now: () => sponsorNow });
const secret = "secret@studio.test";
function sponsorBid(slotId: string, amountUsd: number, brandName = "Acme") {
  return {
    slotId,
    brandName,
    tagline: "Draw the other half",
    url: "https://acme.test/studio",
    amountUsd,
    paymentMethod: "crypto" as const,
    contact: secret,
  };
}
const tooLow = book.placeBid("203.0.113.4", sponsorBid("footer-credit", 49), sponsorNow);
assert.equal(tooLow.ok, false);
const first = book.placeBid("203.0.113.4", sponsorBid("footer-credit", 50), sponsorNow);
assert.equal(first.ok, true);
const shortStep = book.placeBid("203.0.113.4", sponsorBid("footer-credit", 74, "Other"), sponsorNow);
assert.equal(shortStep.ok, false);
if (!shortStep.ok) assert.match(shortStep.error, /\$75/);
const raised = book.placeBid("203.0.113.8", sponsorBid("footer-credit", 75, "Other"), sponsorNow);
assert.equal(raised.ok, true);
const messy = book.placeBid("203.0.113.4", { ...sponsorBid("landing-pill", 125, "<b>Hi</b>"), url: "javascript:alert(1)" }, sponsorNow);
assert.equal(messy.ok, false);
const safeBrand = book.placeBid("203.0.113.4", sponsorBid("landing-pill", 125, "<b>Hi</b>"), sponsorNow);
assert.equal(safeBrand.ok, true);
if (safeBrand.ok) assert.equal(safeBrand.bid.brandName.includes("<"), false);
const publicBody = JSON.stringify(book.publicSnapshot(sponsorNow));
assert.equal(publicBody.includes(secret), false);
assert.equal(publicBody.includes("javascript:"), false);
assert.match(publicBody, /Open|highestUsd/);
const approved = book.approve(first.ok ? first.bid.id : "", 24, sponsorNow);
assert.equal(approved.ok, true);
const live = book.publicSnapshot(sponsorNow);
assert.equal(live.active.length, 1);
assert.equal(live.active[0]?.slotId, "footer-credit");
assert.equal(Date.parse(live.active[0]?.expiresAt ?? "") - sponsorNow, 24 * 60 * 60 * 1000);
sponsorNow += 24 * 60 * 60 * 1000;
assert.equal(book.publicSnapshot(sponsorNow).active.length, 0);
sponsorNow = Date.UTC(2026, 5, 2, 12);
const again = book.placeBid("203.0.113.7", sponsorBid("png-watermark", 250, "Ink Co"), sponsorNow);
assert.equal(again.ok, true);
if (again.ok) book.approve(again.bid.id, 24, sponsorNow);
assert.equal(book.clearSlot("png-watermark", sponsorNow).ok, true);
assert.equal(book.publicSnapshot(sponsorNow).active.some((slot) => slot.slotId === "png-watermark"), false);
for (let i = 0; i < 10; i++) {
  const result = book.placeBid("198.51.100.20", sponsorBid("top-ribbon", 250 + i * 25, `Ribbon ${i}`), sponsorNow);
  assert.equal(result.ok, true);
}
const limited = book.placeBid("198.51.100.20", sponsorBid("top-ribbon", 250 + 10 * 25, "Ribbon 10"), sponsorNow);
assert.equal(limited.ok, false);
if (!limited.ok) assert.equal(limited.status, 429);
await book.flushed();
const restored = new SponsorBoard({ dir: sponsorDir, now: () => sponsorNow });
await restored.load();
assert.equal(restored.adminSnapshot(sponsorNow).bids.some((bid) => bid.contact === secret), true);
assert.equal(JSON.stringify(restored.publicSnapshot(sponsorNow)).includes(secret), false);
rmSync(sponsorDir, { recursive: true, force: true });

const sponsorApp = express();
const httpBook = new SponsorBoard({ now: () => sponsorNow });
attachSponsors(sponsorApp, httpBook, { adminKey: "test-admin-key" });
const openApp = express();
attachSponsors(openApp, new SponsorBoard({ now: () => sponsorNow }));
const sponsorServer = createServer(sponsorApp);
const openServer = createServer(openApp);
await new Promise<void>((resolve) => sponsorServer.listen(0, "127.0.0.1", resolve));
await new Promise<void>((resolve) => openServer.listen(0, "127.0.0.1", resolve));
const sponsorPort = (sponsorServer.address() as AddressInfo).port;
const openPort = (openServer.address() as AddressInfo).port;
const placed = await fetch(`http://127.0.0.1:${sponsorPort}/api/sponsors/bid`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(sponsorBid("reveal-card", 200, "Reveal Co")),
});
assert.equal(placed.status, 201);
const placedBody = (await placed.json()) as { bid: { id: string; contact?: string } };
assert.equal(placedBody.bid.contact, undefined);
assert.equal(JSON.stringify(placedBody).includes(secret), false);
const locked = await fetch(`http://127.0.0.1:${openPort}/api/admin/sponsors`);
assert.equal(locked.status, 503);
const denied = await fetch(`http://127.0.0.1:${sponsorPort}/api/admin/sponsors`, { headers: { "x-admin-key": "nope" } });
assert.equal(denied.status, 401);
const allowed = await fetch(`http://127.0.0.1:${sponsorPort}/api/admin/sponsors`, {
  headers: { authorization: "Bearer test-admin-key" },
});
assert.equal(allowed.status, 200);
const adminBody = (await allowed.json()) as { bids: { contact: string; id: string }[] };
assert.equal(adminBody.bids.some((bid) => bid.contact === secret), true);
const approvedHttp = await fetch(`http://127.0.0.1:${sponsorPort}/api/admin/sponsors/${placedBody.bid.id}/approve`, {
  method: "POST",
  headers: { "content-type": "application/json", authorization: "Bearer test-admin-key" },
  body: JSON.stringify({ durationHours: 24 }),
});
assert.equal(approvedHttp.status, 200);
const catalog = await fetch(`http://127.0.0.1:${sponsorPort}/api/sponsors`);
assert.equal(catalog.headers.get("cache-control"), "no-store");
const catalogBody = (await catalog.json()) as { active: { slotId: string }[]; slots: { id: string }[] };
assert.equal(catalogBody.slots.length, 11);
assert.equal(catalogBody.slots.filter((slot) => slot.id.startsWith("card-")).length, 6);
assert.equal(catalogBody.active.some((slot) => slot.slotId === "reveal-card"), true);
assert.equal(JSON.stringify(catalogBody).includes(secret), false);
const page = await fetch(`http://127.0.0.1:${sponsorPort}/sponsor`);
const sponsorHtml = await page.text();
assert.equal(page.headers.get("cache-control"), "no-store");
assert.match(sponsorHtml, /E81vuXe3iddgBkm3eoATyKPUhKyk4VreJxeKZhiZJ2cg/);
assert.match(sponsorHtml, /0x3CD9d4B445B486B3997EffE350356Eabf08B0Af6/);
assert.match(sponsorHtml, /Pay only after your bid is accepted/);
assert.match(sponsorHtml, /setInterval\(loadStats, 15000\)/);
assert.match(sponsorHtml, /Open — be first!/);
assert.match(sponsorHtml, /Where your ad appears/);
assert.match(sponsorHtml, /sponsor-previews\/landing-web\.png/);
assert.match(sponsorHtml, /sponsor-previews\/reveal-web\.png/);
assert.match(sponsorHtml, /sponsor-previews\/mobile-web\.png/);
assert.equal(SPONSOR_HTML.includes(secret), false);
const adminPage = await fetch(`http://127.0.0.1:${sponsorPort}/sponsor-admin`);
const adminHtml = await adminPage.text();
assert.equal(adminPage.headers.get("cache-control"), "no-store");
assert.match(adminHtml, /noindex, nofollow/);
assert.match(adminHtml, /Approve &amp; Go Live \(24h\)|Approve & Go Live \(24h\)/);
assert.match(ADMIN_HTML, /sessionStorage/);
await new Promise<void>((resolve, reject) => sponsorServer.close((err) => (err ? reject(err) : resolve())));
await new Promise<void>((resolve, reject) => openServer.close((err) => (err ? reject(err) : resolve())));
console.log("sponsors ok");

const indexHtml = await readFile(path.resolve("index.html"), "utf8");
const indexHead = indexHtml.slice(0, indexHtml.toLowerCase().indexOf("</head>"));
assert.ok(indexHead.includes(ADSENSE_SCRIPT), "AdSense script missing from index.html head");
assert.match(indexHtml, /id="root"/);
assert.match(indexHtml, /How it works/);
assert.match(indexHtml, /Example prompts/);
assert.match(indexHtml, /contact@halfandhalf\.art/);
assert.equal(indexHtml.includes("7rBnpL5RwqKp1HFMwwMQHQsdmyeKrJVLzaYGqSNypump"), false);
const homeCopy = indexHtml.slice(indexHtml.indexOf('id="home-copy"'), indexHtml.indexOf('<nav class="home-links"'));
const homeWords = homeCopy.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").trim().split(/\s+/).filter(Boolean);
assert.ok(homeWords.length >= 300 && homeWords.length <= 500, `homepage copy is ${homeWords.length} words`);
const adsFile = await readFile(path.resolve("public/ads.txt"), "utf8");
assert.equal(adsFile, ADS_TXT);
assert.equal(ADS_TXT.trim(), "google.com, pub-7906239180061611, DIRECT, f08c47fec0942fa0");
const robotsFile = await readFile(path.resolve("public/robots.txt"), "utf8");
assert.equal(robotsFile, ROBOTS_TXT);
assert.match(ROBOTS_TXT, /Sitemap: https:\/\/halfandhalf\.art\/sitemap\.xml/);
assert.equal(ROBOTS_TXT.includes("Disallow:"), false);
for (const html of [ABOUT_HTML, PRIVACY_HTML, TERMS_HTML, CONTACT_HTML, HOW_TO_PLAY_HTML, PROMPTS_HTML, DRAWING_TIPS_HTML, TOKEN_HTML]) {
  const head = html.slice(0, html.toLowerCase().indexOf("</head>"));
  assert.ok(head.includes(ADSENSE_SCRIPT), "AdSense script missing from a site page");
  assert.match(html, /← Back to Half &amp; Half/);
  assert.match(html, /href="\/contact"/);
  assert.equal(html.includes("Content-Security-Policy"), false);
}
assert.match(ABOUT_HTML, new RegExp(`${MATCH_PROMPTS.length} drawing prompts`));
assert.match(ABOUT_HTML, /https:\/\/t\.me\/halfandhalfupdates/);
assert.match(ABOUT_HTML, /https:\/\/tally\.so\/r\/rDlJ9p/);
assert.match(ABOUT_HTML, /ten short notes/);
assert.match(ABOUT_HTML, /Hall of Fame/);
assert.equal(ABOUT_HTML.includes("three notes"), false);
assert.equal(ABOUT_HTML.includes("no moderator"), false);
assert.equal(ABOUT_HTML.includes("does not keep a public gallery"), false);
assert.match(PRIVACY_HTML, /https:\/\/adssettings\.google\.com\//);
assert.match(PRIVACY_HTML, /https:\/\/policies\.google\.com\/technologies\/ads/);
assert.match(PRIVACY_HTML, /raw IP address is not stored/);
assert.match(PRIVACY_HTML, /Hall of Fame/);
assert.equal(PRIVACY_HTML.includes("not written into a drawing archive"), false);
assert.match(TERMS_HTML, /Acceptable use/);
assert.match(TERMS_HTML, /sexual content involving minors/);
assert.match(TERMS_HTML, /Content rules/);
assert.match(TERMS_HTML, /Hall of Fame/);
assert.equal(TERMS_HTML.includes("three-note"), false);
assert.equal(TERMS_HTML.includes("do not keep a public gallery"), false);
assert.match(CONTACT_HTML, /contact@halfandhalf\.art/);
assert.match(CONTACT_HTML, /https:\/\/t\.me\/halfandhalfupdates/);
assert.match(TOKEN_HTML, /7rBnpL5RwqKp1HFMwwMQHQsdmyeKrJVLzaYGqSNypump/);
assert.match(SITEMAP_XML, /<loc>https:\/\/halfandhalf\.art\/contact<\/loc>/);
assert.match(SITEMAP_XML, /<loc>https:\/\/halfandhalf\.art\/hall-of-fame<\/loc>/);
assert.equal(SITEMAP_XML.includes("/sitemap.xml"), false);

const siteApp = express();
attachSitePages(siteApp);
const siteServer = createServer(siteApp);
await new Promise<void>((resolve) => siteServer.listen(0, "127.0.0.1", resolve));
const sitePort = (siteServer.address() as AddressInfo).port;
const adsRes = await fetch(`http://127.0.0.1:${sitePort}/ads.txt`);
assert.equal(adsRes.status, 200);
assert.equal(adsRes.headers.get("content-type"), "text/plain; charset=utf-8");
assert.equal(await adsRes.text(), ADS_TXT);
assert.equal(adsRes.headers.get("content-security-policy"), null);
const aboutRes = await fetch(`http://127.0.0.1:${sitePort}/about`);
assert.equal(aboutRes.status, 200);
assert.equal(aboutRes.headers.get("content-type"), "text/html; charset=utf-8");
assert.match(await aboutRes.text(), /About <span>Half &amp; Half<\/span>/);
const contactRes = await fetch(`http://127.0.0.1:${sitePort}/contact`);
assert.equal(contactRes.status, 200);
assert.match(await contactRes.text(), /contact@halfandhalf\.art/);
const sitemapRes = await fetch(`http://127.0.0.1:${sitePort}/sitemap.xml`);
assert.equal(sitemapRes.status, 200);
assert.equal(sitemapRes.headers.get("content-type"), "application/xml; charset=utf-8");
assert.match(await sitemapRes.text(), /<urlset /);
const robotsRes = await fetch(`http://127.0.0.1:${sitePort}/robots.txt`);
assert.equal(robotsRes.status, 200);
assert.match(await robotsRes.text(), /Sitemap: https:\/\/halfandhalf\.art\/sitemap\.xml/);
await new Promise<void>((resolve, reject) => siteServer.close((err) => (err ? reject(err) : resolve())));
console.log("site pages ok");

const boardStats = new Stats({ startedAt: noon });
boardStats.noteRound("human", noon, ["NP", "NP"]);
boardStats.noteRound("human", noon, ["US"]);
boardStats.noteRound("bot", noon, ["BR"]);
boardStats.noteRound("human", noon, ["unknown", "FR"]);
const board = leaderboardLists(boardStats.snapshot(0, noon));
assert.equal(board.today[0]?.code, "NP");
assert.equal(board.today[0]?.drawings, 2);
assert.equal(board.today[0]?.flag, "🇳🇵");
assert.equal(board.today.find((row) => row.code === "unknown"), undefined);
assert.equal(board.today.find((row) => row.code === "US")?.rank, 4);
assert.deepEqual(
  rankDrawings([
    { code: "ZZ", drawings: 1, players: 1 },
    { code: "NP", drawings: 3, players: 1 },
  ]).map((row) => row.code),
  ["NP", "ZZ"],
);
boardStats.noteRound("human", Date.now(), ["FR"]);
const boardApp = express();
const { attachLeaderboard } = await import("../server/leaderboard.js");
attachLeaderboard(boardApp, boardStats);
const boardServer = createServer(boardApp);
await new Promise<void>((resolve) => boardServer.listen(0, "127.0.0.1", resolve));
const boardPort = (boardServer.address() as AddressInfo).port;
const boardRes = await fetch(`http://127.0.0.1:${boardPort}/api/leaderboard`, { headers: { "cf-ipcountry": "fr" } });
const boardBody = (await boardRes.json()) as {
  today: { code: string; rank: number }[];
  you: { code: string; flag: string; today: { rank: number } | null } | null;
};
assert.equal(boardBody.you?.code, "FR");
assert.equal(boardBody.you?.flag, "🇫🇷");
assert.equal(boardBody.you?.today?.rank, 1);
assert.equal(boardBody.today.some((row) => row.code === "unknown"), false);
const boardPage = await fetch(`http://127.0.0.1:${boardPort}/leaderboard`);
const boardHtml = await boardPage.text();
assert.equal(boardPage.headers.get("content-type"), "text/html; charset=utf-8");
assert.match(boardHtml, /Country <span>leaderboard<\/span>/);
assert.match(boardHtml, /This board ranks countries by finished Half &amp; Half drawings/);
assert.match(boardHtml, /7rBnpL5RwqKp1HFMwwMQHQsdmyeKrJVLzaYGqSNypump/);
new Script(boardHtml.slice(boardHtml.lastIndexOf("<script>") + "<script>".length, boardHtml.lastIndexOf("</script>")));
assert.match(boardHtml, /setTimeout\(load, 4000\)/);
assert.match(boardHtml, /visibilitychange/);
assert.match(boardHtml, /requestAnimationFrame/);
assert.match(boardHtml, /\/flags\//);
assert.equal(boardHtml.includes("textContent = row.flag"), false);
assert.equal(boardHtml.includes("you.flag"), false);
assert.match(boardHtml, /https:\/\/x.com\/halfandhalfart/);
assert.match(boardHtml, /noopener/);
assert.match(boardHtml, /LIVE/);
assert.match(boardHtml, /updated /);
assert.equal(boardHtml.includes("setInterval(load, 20000)"), false);
assert.match(boardHtml, /n === 1 \? " player" : " players"/);
assert.match(boardHtml, /sum of each day.s unique players/);
assert.equal(formatCount(999), "999");
assert.equal(formatCount(1000), "1,000");
assert.equal(formatCount(835003), "835,003");
assert.equal(formatCount(12709875), "12,709,875");
assert.match(boardHtml, /function commas\(n\)/);
assert.match(boardHtml, /commas\(place\.drawings\)/);
assert.equal(boardHtml.includes("return String(n);"), false);
assert.equal(boardHtml.includes("toLocaleString"), false);
assert.equal(boardHtml.includes("Intl.NumberFormat"), false);
const commasStart = boardHtml.indexOf("function commas(n)");
const commasEnd = boardHtml.indexOf("function people(n)");
assert.ok(commasStart >= 0 && commasEnd > commasStart);
const pageCommas = new Function(`${boardHtml.slice(commasStart, commasEnd)}; return commas;`)() as (n: number) => string;
assert.equal(pageCommas(999), formatCount(999));
assert.equal(pageCommas(1000), "1,000");
assert.equal(pageCommas(835003), "835,003");
assert.equal(pageCommas(12709875), "12,709,875");
clearLeaderboardCache();
const cachedFirst = (await (await fetch(`http://127.0.0.1:${boardPort}/api/leaderboard`)).json()) as {
  today: { code: string; drawings: number }[];
};
const frDrawings = cachedFirst.today.find((row) => row.code === "FR")?.drawings ?? 0;
boardStats.noteRound("human", Date.now(), ["FR"]);
const cachedSecond = (await (await fetch(`http://127.0.0.1:${boardPort}/api/leaderboard`)).json()) as typeof cachedFirst;
assert.equal(cachedSecond.today.find((row) => row.code === "FR")?.drawings, frDrawings);
assert.equal(LEADERBOARD_CACHE_MS, 2_000);
const expired = cachedLeaderboard(boardStats, Date.now() + LEADERBOARD_CACHE_MS);
assert.equal(expired.today.find((row) => row.code === "FR")?.drawings, frDrawings + 1);
const packedBoard = await fetch(`http://127.0.0.1:${boardPort}/api/leaderboard`, {
  headers: { "cf-ipcountry": "fr", "accept-encoding": "gzip" },
});
assert.equal(packedBoard.headers.get("content-encoding"), "gzip");
assert.equal(((await packedBoard.json()) as { today: { code: string; drawings: number }[] }).today.find((row) => row.code === "FR")?.drawings, frDrawings + 1);
const landingSrc = await readFile(path.resolve("src/client/screens.tsx"), "utf8");
assert.match(landingSrc, /setTimeout\(load, 20000\)/);
assert.match(landingSrc, /document\.hidden/);
assert.match(landingSrc, /visibilitychange/);
assert.match(landingSrc, /requestAnimationFrame/);
assert.match(landingSrc, /formatCount\(n\)/);
assert.equal(landingSrc.includes("toLocaleString"), false);
await new Promise<void>((resolve, reject) => boardServer.close((err) => (err ? reject(err) : resolve())));
console.log("leaderboard ok");

assert.equal(flagLabel("sa"), "SA");
assert.equal(flagLabel("PS"), "PS");
assert.equal(flagLabel("unknown"), "??");
assert.equal(flagSrc("PS"), "/flags/ps.svg");
assert.equal(flagSrc("sa"), "/flags/sa.svg");
assert.equal(flagSrc("GB"), "/flags/gb.svg");
assert.equal(flagSrc("unknown"), undefined);
assert.equal(flagSrc("U"), undefined);
for (const country of COUNTRIES) {
  const file = path.resolve("public/flags", `${country.code.toLowerCase()}.svg`);
  assert.equal(existsSync(file), true, file);
  const svg = await readFile(file, "utf8");
  assert.match(svg, /^<svg width="[^"]+" height="[^"]+"/, country.code);
  assert.match(svg, /viewBox="/, country.code);
}
const flagMark = await readFile(path.resolve("src/client/FlagMark.tsx"), "utf8");
assert.match(flagMark, /<img/);
assert.match(flagMark, /onError/);
assert.equal(flagMark.includes("🌐"), false);
const cardSrc = await readFile(path.resolve("src/client/card.ts"), "utf8");
assert.match(cardSrc, /loadFlag/);
assert.match(cardSrc, /fillText\(flagLabel\(code\)/);
assert.equal(existsSync(path.resolve("src/client/i18n/locale.ts")), false);
assert.equal(existsSync(path.resolve("src/client/i18n/promptLang.ts")), true);
assert.equal(landingSrc.includes("useLocale"), false);
assert.equal(landingSrc.includes("cf-ipcountry"), false);
assert.equal(landingSrc.includes("navigator.language"), false);
assert.equal(landingSrc.includes("{row.flag}"), false);
assert.equal(landingSrc.includes("lang-toggle"), false);
assert.match(landingSrc, /<Flag code=\{row\.code\}/);
assert.match(landingSrc, /<span>Draw <\/span>/);
assert.match(landingSrc, /Golden round/);
assert.match(landingSrc, /FollowXButton/);
assert.match(landingSrc, /<FollowPrompt \/>/);
const followSrc = await readFile(path.resolve("src/client/xFollow.tsx"), "utf8");
assert.match(followSrc, /https:\/\/x\.com\/halfandhalfart/);
assert.match(followSrc, /noopener/);
assert.match(followSrc, /hh-x-follow/);
assert.match(followSrc, /Follow @halfandhalfart on X/);
assert.match(followSrc, /Follow @halfandhalfart for updates & new prompts/);
assert.match(followSrc, /Follow for updates/);
const drawSrc = landingSrc.slice(landingSrc.indexOf("export function DrawScreen"), landingSrc.indexOf("export function RevealScreen"));
assert.equal(drawSrc.includes("FollowPrompt"), false);
assert.match(drawSrc, /<ScreenHeader /);
assert.match(landingSrc, /function ScreenHeader[\s\S]*your-flag[\s\S]*OnlineDot[\s\S]*PromptLangChip[\s\S]*XHeaderLink/);
assert.match(drawSrc, /match\.you\.country/);
assert.equal(resolvePromptLang(null), "en");
assert.equal(resolvePromptLang(""), "en");
assert.equal(resolvePromptLang("JP"), "en");
assert.equal(resolvePromptLang("ja-JP"), "en");
assert.equal(resolvePromptLang("ja"), "ja");
assert.equal(resolvePromptLang("ar"), "ar");
assert.equal(PROMPT_LANGS.find((lang) => lang.id === "ar")?.dir, "rtl");
assert.equal(PROMPT_LANGS.find((lang) => lang.id === "he")?.dir, "rtl");
assert.equal(PROMPT_LANGS.find((lang) => lang.id === "fa")?.dir, "rtl");
assert.equal(PROMPT_LANGS.find((lang) => lang.id === "ur")?.dir, "rtl");
assert.ok(PROMPT_LANGS.length >= 50, `languages ${PROMPT_LANGS.length}`);
assert.equal(filterPromptLangs("jap").some((lang) => lang.id === "ja"), true);
assert.equal(filterPromptLangs("日本").some((lang) => lang.id === "ja"), true);
assert.equal(filterPromptLangs("jap").some((lang) => lang.id === "fr"), false);
assert.ok(REACTIONS.includes("🤡"));
assert.ok(REACTIONS.includes("💩"));
assert.equal(REACTIONS.length, 10);
{
  const stroke = { id: "a", color: "#000000", size: 0.02, eraser: false, points: [{ x: 0, y: 0 }] };
  const undone = applyUndo([stroke], []);
  assert.equal(undone.strokes.length, 0);
  assert.equal(undone.redo.length, 1);
  const redone = applyRedo(undone.strokes, undone.redo);
  assert.equal(redone.strokes.length, 1);
  assert.equal(redone.redo.length, 0);
  assert.equal(redone.strokes[0]?.id, "a");
  const filled = packStrokes([{ id: "f", kind: "fill", color: "#E23A2B", size: 0, eraser: false, points: [{ x: 0.2, y: 0.3 }] }]);
  const decodedFill = decodeStrokes(filled);
  assert.equal(decodedFill?.[0]?.kind, "fill");
  assert.equal(decodedFill?.[0]?.color.toUpperCase(), "#E23A2B");
}
const promptLangSrc = await readFile(path.resolve("src/client/i18n/promptLang.ts"), "utf8");
assert.equal(promptLangSrc.includes("cf-ipcountry"), false);
assert.equal(promptLangSrc.includes("navigator"), false);
assert.equal(promptLangSrc.includes("accept-language"), false);
assert.match(await readFile(path.resolve("src/client/i18n/promptPacks.ts"), "utf8"), /import\.meta\.glob\("\.\/prompts\/\*\.json"\)/);
for (const lang of PROMPT_LANGS) {
  if (lang.id === "en") continue;
  const id = lang.id;
  const pack = JSON.parse(await readFile(path.resolve(`src/client/i18n/prompts/${id}.json`), "utf8")) as Record<string, string>;
  for (const prompt of MATCH_PROMPTS) {
    assert.equal(typeof pack[prompt], "string", `${id} missing ${prompt}`);
    assert.ok(pack[prompt].trim().length > 0, `${id} empty ${prompt}`);
  }
}
console.log("english and flags ok");

{
const today = "2026-06-15";
const first = applyStreak(null, today);
assert.equal(first.state.count, 1);
assert.equal(first.milestone, null);
const same = applyStreak(first.state, today);
assert.equal(same.state.count, 1);
const next = applyStreak(first.state, "2026-06-16");
assert.equal(next.state.count, 2);
const third = applyStreak(next.state, "2026-06-17");
assert.equal(third.state.count, 3);
assert.equal(third.milestone, 3);
const week = applyStreak({ count: 6, lastDay: previousDay("2026-07-01") }, "2026-07-01");
assert.equal(week.state.count, 7);
assert.equal(week.milestone, 7);
const skipped = applyStreak({ count: 9, lastDay: "2026-06-01" }, "2026-06-04");
assert.equal(skipped.state.count, 1);
assert.equal(visibleStreak({ count: 4, lastDay: "2026-06-01" }, "2026-06-03"), 0);
assert.equal(visibleStreak({ count: 4, lastDay: "2026-06-02" }, "2026-06-03"), 4);

assert.equal(battlePhase(Date.UTC(2026, 5, 15, 13, 59)), "after");
assert.equal(battlePhase(Date.UTC(2026, 5, 15, 14, 0)), "before");
assert.equal(battlePhase(Date.UTC(2026, 5, 15, 14, 59)), "before");
assert.equal(battlePhase(Date.UTC(2026, 5, 15, 15, 0)), "live");
assert.equal(battlePhase(Date.UTC(2026, 5, 15, 15, 59)), "live");
assert.equal(battlePhase(Date.UTC(2026, 5, 15, 16, 0)), "after");
assert.equal(utcDayKey(Date.UTC(2026, 5, 15, 23, 30)), "2026-06-15");
assert.equal(utcDayKey(Date.UTC(2026, 5, 16, 0, 5)), "2026-06-16");

const fame = new Community();
const noon = Date.UTC(2026, 0, 2, 12);
fame.openDrawing({ id: "early", prompt: "a cat", leftCountry: "jp", rightCountry: "za", human: true, clientIds: ["a", "b"], at: noon });
fame.openDrawing({ id: "later", prompt: "a dog", leftCountry: "us", rightCountry: "fr", human: true, clientIds: ["c", "d"], at: noon + 1000 });
fame.react("later", "p1", "🔥");
fame.react("later", "p1", "🔥");
fame.react("early", "p1", "❤️");
fame.react("early", "p2", "❤️");
fame.tick(Date.UTC(2026, 0, 3, 1));
const hall = fame.hallView(Date.UTC(2026, 0, 3, 1));
assert.equal(hall.entries[0]?.id, "early");
assert.equal(hall.entries[0]?.reactions, 2);
fame.report({ drawingId: "later", reportedClientId: "c", reporterId: "r1", reason: "Spam", at: noon });
fame.report({ drawingId: "later", reportedClientId: "c", reporterId: "r1", reason: "Spam", at: noon });
fame.report({ drawingId: "later", reportedClientId: "c", reporterId: "r2", reason: "Spam", at: noon });
const hidden = fame.report({ drawingId: "later", reportedClientId: "c", reporterId: "r3", reason: "Spam", at: noon });
assert.equal(hidden.ok, true);
assert.equal(fame.hallView(Date.UTC(2026, 0, 3, 1)).entries.some((row) => row.id === "later"), false);
assert.equal(fame.voiceCooled("c", noon), true);
assert.equal(fame.resolveReport(hidden.ok ? hidden.id : ""), true);
assert.equal(fame.unhide("later"), true);
assert.equal(fame.removeHall("early"), true);

const tinyJpeg =
  "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/wAALCAABAAEBAREA/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAABEA/8QAtREA/8QAtREA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AVN//2Q==";
const tinyPng =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
assert.equal(isHallCardImage(tinyJpeg), true);
assert.equal(isHallCardImage(tinyPng), true);
assert.equal(isHallCardImage("data:image/png;base64,aaaa"), false);
assert.equal(isHallCardImage("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'></svg>"), false);
assert.equal(isHallCardImage("data:image/jpeg;base64,aaaa"), false);
const cardStore = new Community();
cardStore.openDrawing({ id: "card-1", prompt: "a cat", leftCountry: "jp", rightCountry: "za", human: true, clientIds: [], at: noon });
assert.equal(cardStore.setImage("card-1", "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'></svg>"), "rejected");
assert.equal(cardStore.setImage("card-1", tinyPng), "stored");
const jpegStore = new Community();
jpegStore.openDrawing({ id: "card-2", prompt: "a dog", leftCountry: "us", rightCountry: "fr", human: true, clientIds: [], at: noon });
assert.equal(jpegStore.setImage("card-2", tinyJpeg), "stored");
assert.equal(jpegStore.setImage("card-2", tinyJpeg), "exists");

const battle = new Community();
const live = Date.UTC(2026, 5, 15, 15, 10);
battle.noteDrawings(["jp", "jp"], live);
battle.noteDrawings(["za"], live);
battle.noteDrawings(["jp"], live);
const during = battle.battleView(Date.UTC(2026, 5, 15, 15, 30));
assert.equal(during.phase, "live");
assert.equal(during.top[0]?.country, "JP");
assert.equal(during.top[0]?.drawings, 2);
const after = battle.battleView(Date.UTC(2026, 5, 15, 16, 5));
assert.equal(after.phase, "after");
assert.equal(after.winner?.country, "JP");
const restored = new Community();
const snap = battle.snapshot();
assert.equal(restored.restore(snap).ok, true);
assert.equal(restored.battleView(Date.UTC(2026, 5, 15, 16, 5)).winner?.country, "JP");
assert.equal(restored.restore(null).ok, true);

assert.equal(canOfferVoice({ human: false, confirmed18: true, cooled: false }), false);
assert.equal(canOfferVoice({ human: true, confirmed18: false, cooled: false }), false);
assert.equal(canOfferVoice({ human: true, confirmed18: true, cooled: true }), false);
assert.equal(canOfferVoice({ human: true, confirmed18: true, cooled: false }), true);
assert.equal(voiceOfferOpen(1_000, 1_000 + 20_000), true);
assert.equal(voiceOfferOpen(1_000, 1_000 + 20_001), false);
assert.equal(voiceRemainingMs(5_000, 5_000 + VOICE_CAP_MS), 0);
assert.equal(voiceRemainingMs(5_000, 5_000 + 1_000), VOICE_CAP_MS - 1_000);
console.log("community features ok");
}

{
  const secretClient = "client-secret-aaa";
  const otherClient = "client-secret-bbb";
  const secretReporter = "reporter-secret-1";
  const secrets = [secretClient, otherClient, secretReporter, "reporter-secret-2", "reporter-secret-3"];
  const forbidden = ["reports", "voiceCool", "clientIds", "clientId", "seen", "reporterId", "reportedClientId", "blocks", "partnerClientId"];
  const walk = (value: unknown, path: string): void => {
    if (Array.isArray(value)) {
      value.forEach((item, index) => walk(item, `${path}[${index}]`));
      return;
    }
    if (value && typeof value === "object") {
      for (const [key, child] of Object.entries(value)) {
        assert.equal(forbidden.includes(key), false, `${path}.${key}`);
        walk(child, `${path}.${key}`);
      }
      return;
    }
    if (typeof value === "string") {
      for (const secret of secrets) assert.equal(value.includes(secret), false, path);
    }
  };
  const store = new Community();
  const liveAt = Date.UTC(2026, 5, 15, 15, 20);
  store.openDrawing({
    id: "fame-drawing",
    prompt: "a public cat",
    leftCountry: "jp",
    rightCountry: "za",
    human: true,
    clientIds: [secretClient, otherClient],
    at: Date.UTC(2026, 5, 14, 18),
  });
  store.react("fame-drawing", secretClient, "🔥");
  store.react("fame-drawing", otherClient, "🔥");
  store.openDrawing({
    id: "today-drawing",
    prompt: "a public dog",
    leftCountry: "us",
    rightCountry: "fr",
    human: true,
    clientIds: [secretClient],
    at: liveAt,
  });
  store.react("today-drawing", secretReporter, "❤️");
  store.noteDrawings(["jp", "za"], liveAt);
  for (const reporter of ["reporter-secret-1", "reporter-secret-2", "reporter-secret-3"]) {
    const filed = store.report({
      drawingId: "today-drawing",
      reportedClientId: secretClient,
      reporterId: reporter,
      reason: "Spam",
      at: liveAt,
    });
    assert.equal(filed.ok, true);
  }
  assert.equal(store.voiceCooled(secretClient, liveAt), true);
  store.battleView(Date.UTC(2026, 5, 15, 16, 5));
  const view = store.publicView(Date.UTC(2026, 5, 15, 16, 10));
  assert.equal(view.hall[0]?.prompt, "a public cat");
  assert.equal(view.hall[0]?.reactions, 2);
  assert.equal(typeof view.hall[0]?.date, "string");
  assert.equal(view.winners[0]?.country, "JP");
  assert.ok(view.hour);
  assert.equal(view.battle.phase, "after");
  assert.equal(view.battle.winner?.country, "JP");
  assert.equal(view.leading, null);
  walk(view, "public");

  const app = express();
  attachCommunity(app, store, "privacy-key");
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  const base = `http://127.0.0.1:${port}`;
  for (const path of ["/api/community", "/api/hall", "/api/battle"]) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200, path);
    const body: unknown = await response.json();
    walk(body, path);
  }
  assert.equal(COMMUNITY_CACHE_MS, 2_000);
  assert.equal(COMMUNITY_TICK_MS, 30_000);
  assert.equal(COMMUNITY_SAVE_MS, 120_000);
  store.openDrawing({
    id: "cache-today",
    prompt: "cache me",
    leftCountry: "us",
    rightCountry: "np",
    human: true,
    clientIds: [],
    at: Date.now(),
  });
  store.react("cache-today", "cache-a", "🔥");
  clearCommunityResponseCache();
  const hallBefore = (await (await fetch(`${base}/api/hall`)).json()) as { leading: { reactions: number } | null };
  assert.equal(hallBefore.leading?.reactions, 1);
  store.react("cache-today", "cache-b", "😂");
  const hallCached = (await (await fetch(`${base}/api/hall`)).json()) as { leading: { reactions: number } | null };
  assert.equal(hallCached.leading?.reactions, 1);
  clearCommunityResponseCache();
  const hallFresh = (await (await fetch(`${base}/api/hall`)).json()) as { leading: { reactions: number } | null };
  assert.equal(hallFresh.leading?.reactions, 2);
  const page = await fetch(`${base}/hall-of-fame`);
  assert.equal(page.status, 200);
  const html = await page.text();
  for (const secret of secrets) assert.equal(html.includes(secret), false);
  assert.match(html, /Each card below is a finished Half/);
  assert.match(html, /Hall of Fame/);
  const locked = await fetch(`${base}/api/admin/community`);
  assert.equal(locked.status, 401);
  assert.equal((await locked.text()).includes(secretClient), false);
  const admin = await fetch(`${base}/api/admin/community`, { headers: { authorization: "Bearer privacy-key" } });
  assert.equal(admin.status, 200);
  const backup = (await admin.json()) as {
    reports: unknown[];
    voiceCool: { id: string }[];
    drawings: { clientIds: string[] }[];
  };
  assert.ok(backup.reports.length >= 3);
  assert.ok(backup.voiceCool.some((row) => row.id === secretClient));
  assert.ok(backup.drawings.some((row) => row.clientIds.includes(secretClient)));

  const fresh = new Community();
  const restoreApp = express();
  restoreApp.use(express.json({ limit: "1mb" }));
  restoreApp.post("/api/admin/stats/restore", (req, res) => {
    const restored = fresh.restore((req.body as { community?: unknown }).community);
    if (!restored.ok) {
      res.status(400).json(restored);
      return;
    }
    res.json({ ok: true });
  });
  const restoreServer = createServer(restoreApp);
  await new Promise<void>((resolve) => restoreServer.listen(0, "127.0.0.1", resolve));
  const restorePort = (restoreServer.address() as AddressInfo).port;
  const posted = await fetch(`http://127.0.0.1:${restorePort}/api/admin/stats/restore`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ today: {}, community: backup }),
  });
  assert.equal(posted.status, 200);
  assert.equal(JSON.stringify(fresh.snapshot()), JSON.stringify(backup));
  server.close();
  restoreServer.close();
  console.log("community privacy ok");
}

{
  const host = "candidate:1 1 UDP 2122252543 203.0.113.8 50000 typ host";
  const relay = "candidate:2 1 UDP 41885439 198.51.100.2 3478 typ relay raddr 203.0.113.8 rport 50000";
  assert.equal(relayCandidateLine(host), null);
  assert.equal(relayCandidateLine(`a=${host}`), null);
  const kept = relayCandidateLine(relay);
  assert.ok(kept);
  assert.equal(kept.includes("typ relay"), true);
  assert.equal(kept.includes("203.0.113.8"), false);
  assert.equal(kept.includes("raddr"), false);
  assert.equal(kept.includes("rport"), false);
  const sdp = [
    "v=0",
    "c=IN IP4 203.0.113.8",
    "a=rtcp:9 IN IP4 203.0.113.9",
    `a=${host}`,
    `a=${relay}`,
    "a=end-of-candidates",
    "",
  ].join("\r\n");
  const clean = sanitizeSdp(sdp);
  assert.equal(clean.includes("203.0.113"), false);
  assert.equal(clean.includes("typ host"), false);
  assert.equal(clean.includes("typ relay"), true);
  assert.equal(clean.includes("c=IN IP4 0.0.0.0"), true);
  assert.equal(clean.includes("a=end-of-candidates"), true);
  const dropped = sanitizeVoicePayload({
    candidate: { candidate: host, sdpMid: "0", sdpMLineIndex: 0, address: "203.0.113.8", relatedAddress: "198.51.100.1" },
  });
  assert.equal(dropped, null);
  const forwarded = sanitizeVoicePayload({
    candidate: { candidate: relay, sdpMid: "0", sdpMLineIndex: 0, address: "203.0.113.8" },
    description: { type: "offer", sdp },
  });
  assert.ok(forwarded);
  const packed = JSON.stringify(forwarded);
  assert.equal(packed.includes("203.0.113"), false);
  assert.equal(packed.includes("address"), false);
  assert.equal(packed.includes("typ relay"), true);
  const servers = relayIceServers({
    urls: ["stun:stun.l.google.com:19302", "turn:turn.cloudflare.com:3478?transport=udp", "turns:turn.cloudflare.com:5349?transport=tcp"],
    username: "user",
    credential: "secret",
  });
  assert.deepEqual(servers, [{ urls: ["turn:turn.cloudflare.com:3478?transport=udp", "turns:turn.cloudflare.com:5349?transport=tcp"], username: "user", credential: "secret" }]);
  assert.deepEqual(relayIceServers({ urls: ["stun:stun.cloudflare.com:3478"], username: "user", credential: "secret" }), []);

  const savedKey = process.env.CLOUDFLARE_TURN_KEY_ID;
  const savedToken = process.env.CLOUDFLARE_TURN_API_TOKEN;
  delete process.env.CLOUDFLARE_TURN_KEY_ID;
  delete process.env.CLOUDFLARE_TURN_API_TOKEN;
  assert.equal(turnConfigured(), false);
  assert.equal(await mintIceServers(), null);
  process.env.CLOUDFLARE_TURN_KEY_ID = "key-1";
  assert.equal(await mintIceServers(), null);
  process.env.CLOUDFLARE_TURN_API_TOKEN = "token-1";
  assert.equal(turnConfigured(), true);
  let requested = "";
  let requestBody = "";
  const failed = await mintIceServers({
    fetchImpl: async (url, init) => {
      requested = url;
      requestBody = String(init?.body ?? "");
      return { ok: false, status: 401, json: async () => ({}) };
    },
  });
  assert.equal(failed, null);
  assert.match(requested, /\/v1\/turn\/keys\/key-1\/credentials\/generate-ice-servers$/);
  assert.equal(JSON.parse(requestBody).ttl, 300);
  const thrown = await mintIceServers({
    fetchImpl: async () => {
      throw new Error("network");
    },
  });
  assert.equal(thrown, null);
  const minted = await mintIceServers({
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        iceServers: {
          urls: ["stun:stun.cloudflare.com:3478", "turn:turn.cloudflare.com:3478?transport=udp"],
          username: "user",
          credential: "secret",
        },
      }),
    }),
  });
  assert.deepEqual(minted, [{ urls: ["turn:turn.cloudflare.com:3478?transport=udp"], username: "user", credential: "secret" }]);
  const stunOnly = await mintIceServers({
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ iceServers: [{ urls: ["stun:stun.cloudflare.com:3478"], username: "user", credential: "secret" }] }),
    }),
  });
  assert.equal(stunOnly, null);
  if (savedKey === undefined) delete process.env.CLOUDFLARE_TURN_KEY_ID;
  else process.env.CLOUDFLARE_TURN_KEY_ID = savedKey;
  if (savedToken === undefined) delete process.env.CLOUDFLARE_TURN_API_TOKEN;
  else process.env.CLOUDFLARE_TURN_API_TOKEN = savedToken;

  const openVoice = new Hub(40, 30_000, undefined, { voiceEnabled: () => true });
  const leftSock = new Fake();
  const rightSock = new Fake();
  const leftId = openVoice.connect(leftSock, "JP");
  const rightId = openVoice.connect(rightSock, "ZA");
  openVoice.handle(leftId, { type: "queue", clientId: "c-left" });
  openVoice.handle(rightId, { type: "queue", clientId: "c-right" });
  openVoice.handle(leftId, { type: "done" });
  openVoice.handle(rightId, { type: "done" });
  assert.equal(last(leftSock, "reveal")?.type, "reveal");
  openVoice.handle(leftId, { type: "voice_join" });
  openVoice.handle(rightId, { type: "voice_join" });
  assert.equal(last(leftSock, "voice_start")?.type, "voice_start");
  const before = rightSock.sent.length;
  openVoice.handle(leftId, { type: "voice_signal", payload: { candidate: { candidate: host, sdpMid: "0", sdpMLineIndex: 0, address: "203.0.113.8" } } });
  assert.equal(rightSock.sent.length, before);
  openVoice.handle(leftId, { type: "voice_signal", payload: { description: { type: "offer", sdp }, candidate: { candidate: relay, sdpMid: "0", sdpMLineIndex: 0 } } });
  const signal = last(rightSock, "voice_signal");
  assert.ok(signal && signal.type === "voice_signal");
  const signalText = JSON.stringify(signal);
  assert.equal(signalText.includes("203.0.113"), false);
  assert.equal(signalText.includes("typ host"), false);
  assert.equal(signalText.includes("typ relay"), true);
  openVoice.stop();

  const closedVoice = new Hub(40, 30_000);
  const aSock = new Fake();
  const bSock = new Fake();
  const aId = closedVoice.connect(aSock, "US");
  const bId = closedVoice.connect(bSock, "FR");
  closedVoice.handle(aId, { type: "queue" });
  closedVoice.handle(bId, { type: "queue" });
  closedVoice.handle(aId, { type: "done" });
  closedVoice.handle(bId, { type: "done" });
  closedVoice.handle(aId, { type: "voice_join" });
  assert.equal(last(aSock, "voice_denied")?.type, "voice_denied");
  assert.equal(last(bSock, "voice_start"), undefined);
  closedVoice.stop();
  console.log("voice relay ok");
}

{
  const gameSrc = await readFile(path.resolve("src/client/useGame.ts"), "utf8");
  assert.match(gameSrc, /setTimeout\(connect, 700 \+ Math\.floor\(Math\.random\(\) \* 800\)\)/);
  console.log("reconnect jitter ok");
}

{
  const tinyJpeg =
    "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/wAALCAABAAEBAREA/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAABEA/8QAtREA/8QAtREA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AVN//2Q==";
  assert.equal(shouldUploadCard({ role: "left", chat: true }), true);
  assert.equal(shouldUploadCard({ role: "right", chat: true }), false);
  assert.equal(shouldUploadCard({ role: "right" }), true);
  assert.equal(shouldUploadCard({ role: "left" }), true);
  const flagsSrc = await readFile(path.resolve("src/client/flags.ts"), "utf8");
  assert.match(flagsSrc, /crossOrigin = "anonymous"/);
  const revealSrc = await readFile(path.resolve("src/client/screens.tsx"), "utf8");
  assert.match(revealSrc, /shouldUploadCard/);
  assert.match(revealSrc, /CARD_FALLBACK_MS/);
  const rewritten = rewriteHtmlAssets(
    `<!doctype html><html><head><link rel="icon" href="/favicon.ico"><link rel="manifest" href="/site.webmanifest"><script type="module" src="/assets/index.js"></script></head><body><img src="/flags/jp.svg"></body></html>`,
    "https://cdn.halfandhalf.art",
  );
  assert.match(rewritten, /https:\/\/cdn\.halfandhalf\.art\/favicon\.ico/);
  assert.match(rewritten, /https:\/\/cdn\.halfandhalf\.art\/assets\/index\.js/);
  assert.match(rewritten, /https:\/\/cdn\.halfandhalf\.art\/flags\/jp\.svg/);
  assert.match(rewritten, /href="\/site\.webmanifest"/);
  assert.match(rewritten, /window\.__HH_ASSET_BASE__="https:\/\/cdn\.halfandhalf\.art"/);
  assert.equal(rewriteHtmlAssets(`<img src="/flags/jp.svg">`, ""), `<img src="/flags/jp.svg">`);
  const leaderboardish = rewriteHtmlAssets(
    `<html><head></head><script>img.src = (window.__HH_ASSET_BASE__ || "") + "/flags/jp.svg";</script></html>`,
    "https://cdn.halfandhalf.art",
  );
  assert.match(leaderboardish, /window\.__HH_ASSET_BASE__="https:\/\/cdn\.halfandhalf\.art"/);
  const manifest = rewriteManifestAssets(
    JSON.stringify({ start_url: "/", icons: [{ src: "/favicon-48x48.png" }] }),
    "https://cdn.halfandhalf.art",
  );
  assert.match(manifest, /"start_url": "\/"/);
  assert.match(manifest, /https:\/\/cdn\.halfandhalf\.art\/favicon-48x48\.png/);
  assert.equal(cacheControlFor("/assets/index.js"), "public, max-age=31536000, immutable");
  assert.match(cacheControlFor("/flags/jp.svg"), /max-age=604800/);

  const cardStore = new Community();
  const opened = Date.now();
  cardStore.openDrawing({
    id: "late-card",
    prompt: "a kite",
    leftCountry: "jp",
    rightCountry: "za",
    human: true,
    clientIds: ["a", "b"],
    at: opened,
  });
  for (let i = 0; i < MAX_DRAWINGS; i++) {
    const id = `filled-${i}`;
    cardStore.openDrawing({
      id,
      prompt: "a filled card",
      leftCountry: "us",
      rightCountry: "fr",
      human: true,
      clientIds: [],
      at: opened + i + 1,
    });
    assert.equal(cardStore.setImage(id, tinyJpeg), "stored");
  }
  assert.equal(cardStore.hasImage("late-card"), false);
  assert.equal(cardStore.setImage("late-card", tinyJpeg), "stored");
  assert.equal(cardStore.setImage(`filled-${MAX_DRAWINGS - 1}`, tinyJpeg), "exists");
  assert.equal(PENDING_IMAGE_MS, 120_000);
  assert.equal(MAX_DRAWINGS, 300);
  assert.equal(MAX_REACTED_DRAWINGS, 400);

  const cardApp = express();
  cardApp.use("/api/drawings", express.json({ limit: "256kb" }));
  attachCommunity(cardApp, cardStore, "card-key");
  const cardServer = createServer(cardApp);
  await new Promise<void>((resolve) => cardServer.listen(0, "127.0.0.1", resolve));
  const cardPort = (cardServer.address() as AddressInfo).port;
  const cardBase = `http://127.0.0.1:${cardPort}`;
  const keepId = `filled-${MAX_DRAWINGS - 1}`;
  const first = await fetch(`${cardBase}/api/drawings/${keepId}/card`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ image: "data:image/jpeg;base64,dup" }),
  });
  assert.equal(first.status, 200);
  const second = await fetch(`${cardBase}/api/drawings/${keepId}/card`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ image: "data:image/jpeg;base64,dup" }),
  });
  assert.equal(second.status, 200);
  const stored = (await (await fetch(`${cardBase}/api/drawings/${keepId}/card`)).json()) as { stored: boolean };
  assert.equal(stored.stored, true);
  const missing = await fetch(`${cardBase}/api/drawings/missing/card`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ image: "data:image/jpeg;base64,nope" }),
  });
  assert.equal(missing.status, 400);
  await new Promise<void>((resolve, reject) => cardServer.close((err) => (err ? reject(err) : resolve())));

  const clientRoot = mkdtempSync(path.join(tmpdir(), "hh-cdn-"));
  await writeFile(path.join(clientRoot, "index.html"), `<!doctype html><html><head><script type="module" src="/assets/app.js"></script></head></html>`);
  await writeFile(path.join(clientRoot, "site.webmanifest"), JSON.stringify({ start_url: "/", icons: [{ src: "/favicon-48x48.png" }] }));
  const assetDir = path.join(clientRoot, "assets");
  const flagDir = path.join(clientRoot, "flags");
  const { mkdirSync, writeFileSync } = await import("node:fs");
  mkdirSync(assetDir);
  mkdirSync(flagDir);
  writeFileSync(path.join(assetDir, "app.js"), "console.log(1)");
  writeFileSync(path.join(flagDir, "jp.svg"), "<svg></svg>");
  const savedAssetBase = process.env.ASSET_BASE_URL;
  process.env.ASSET_BASE_URL = "https://cdn.halfandhalf.art";
  const cdnApp = express();
  attachClient(cdnApp, clientRoot);
  const cdnServer = createServer(cdnApp);
  await new Promise<void>((resolve) => cdnServer.listen(0, "127.0.0.1", resolve));
  const cdnPort = (cdnServer.address() as AddressInfo).port;
  const cdnOrigin = `http://127.0.0.1:${cdnPort}`;
  const flagRes = await fetch(`${cdnOrigin}/flags/jp.svg`);
  assert.equal(flagRes.status, 200);
  assert.equal(flagRes.headers.get("access-control-allow-origin"), "*");
  assert.equal(flagRes.headers.get("access-control-allow-headers"), "*");
  const preflight = await fetch(`${cdnOrigin}/assets/app.js`, {
    method: "OPTIONS",
    headers: { origin: "https://halfandhalf.art", "access-control-request-headers": "cf-ipcountry" },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("access-control-allow-origin"), "*");
  assert.equal(preflight.headers.get("access-control-allow-headers"), "*");
  assert.match(flagRes.headers.get("cache-control") ?? "", /max-age=604800/);
  const jsRes = await fetch(`${cdnOrigin}/assets/app.js`);
  assert.equal(jsRes.headers.get("access-control-allow-origin"), "*");
  assert.equal(jsRes.headers.get("cache-control"), "public, max-age=31536000, immutable");
  const indexRes = await fetch(`${cdnOrigin}/`);
  const indexHtml = await indexRes.text();
  assert.match(indexHtml, /https:\/\/cdn\.halfandhalf\.art\/assets\/app\.js/);
  assert.match(indexHtml, /__HH_ASSET_BASE__/);
  assert.equal(indexRes.headers.get("cache-control"), "no-cache");
  const manifestRes = await fetch(`${cdnOrigin}/site.webmanifest`);
  const manifestBody = await manifestRes.text();
  assert.match(manifestBody, /"start_url":"\/"|"start_url": "\/"/);
  assert.match(manifestBody, /https:\/\/cdn\.halfandhalf\.art\/favicon-48x48\.png/);
  const healthSkip = await fetch(`${cdnOrigin}/api/health`);
  assert.equal(healthSkip.status, 404);
  await new Promise<void>((resolve, reject) => cdnServer.close((err) => (err ? reject(err) : resolve())));
  if (savedAssetBase === undefined) delete process.env.ASSET_BASE_URL;
  else process.env.ASSET_BASE_URL = savedAssetBase;
  rmSync(clientRoot, { recursive: true, force: true });
  console.log("cdn assets and card uploads ok");
}

{
  assert.equal(GOLDEN_ROUND_ONE_IN, 500);
  assert.equal(goldenRoundOneIn(undefined), 500);
  assert.equal(goldenRoundOneIn(""), 500);
  assert.equal(goldenRoundOneIn("nope"), 500);
  assert.equal(goldenRoundOneIn("-3"), 500);
  assert.equal(goldenRoundOneIn("1"), 1);
  assert.equal(goldenRoundOneIn("0"), 0);
  assert.equal(goldenRoundOneIn("250"), 250);
  assert.equal(rollGolden(() => 0, 500), true);
  assert.equal(rollGolden(() => 0.5, 500), false);
  assert.equal(rollGolden(() => 0, 0), false);
  assert.equal(rollGolden(() => 0.99, 1), true);
  assert.equal(new Set(GOLDEN_PROMPTS).size, GOLDEN_PROMPTS.length);
  for (const prompt of GOLDEN_PROMPTS) {
    const words = prompt.trim().split(/\s+/).length;
    assert.ok(words >= 2 && words <= 5, `golden prompt length ${words}: ${prompt}`);
    assert.equal((MATCH_PROMPTS as readonly string[]).includes(prompt), false, `golden prompt leaked into match bank: ${prompt}`);
    assert.equal(typeof GOLDEN_RECIPES[prompt], "function", `missing golden recipe: ${prompt}`);
    assert.equal(isGoldenPrompt(prompt), true);
    for (const role of ["left", "right"] as Role[]) {
      const strokes = botStrokes(prompt, role, 11);
      const stats = coverage(strokes);
      const minSpan = 0.35 * (0.5 / HALF_ASPECT) - 0.015;
      assert.ok(stats.points >= 40 && stats.span >= minSpan, `${prompt} [${role}] points=${stats.points} span=${stats.span.toFixed(2)}`);
    }
  }
  const indexSrc = await readFile(path.resolve("src/server/index.ts"), "utf8");
  assert.match(indexSrc, /goldenRoundOneIn\(\)/);
  assert.match(indexSrc, /oneIn: goldenOneIn/);
  const cardSrcGolden = await readFile(path.resolve("src/client/card.ts"), "utf8");
  assert.match(cardSrcGolden, /Golden:/);
  assert.match(cardSrcGolden, /@halfandhalfart/);
  assert.match(cardSrcGolden, /\$HALF/);
  assert.equal(cardSrcGolden.includes("connect wallet"), false);
  const screensGolden = await readFile(path.resolve("src/client/screens.tsx"), "utf8");
  assert.match(screensGolden, /match\.golden === true/);
  assert.match(screensGolden, /reveal\.golden === true/);
  assert.match(screensGolden, /GOLDEN_REWARD_COPY/);
  assert.equal(screensGolden.includes("TOKEN_CA"), false);
  const landingHtml = await readFile(path.resolve("index.html"), "utf8");
  assert.equal(landingHtml.includes("Golden round"), false);

  const ordinary = new Hub(40, 250);
  const leftSock = new Fake();
  const rightSock = new Fake();
  const leftId = ordinary.connect(leftSock, "US");
  const rightId = ordinary.connect(rightSock, "JP");
  ordinary.handle(leftId, { type: "queue", golden: true });
  ordinary.handle(rightId, { type: "queue", golden: true });
  const ordinaryLeft = last(leftSock, "matched");
  const ordinaryRight = last(rightSock, "matched");
  assert.ok(ordinaryLeft && ordinaryLeft.type === "matched");
  assert.ok(ordinaryRight && ordinaryRight.type === "matched");
  assert.equal(ordinaryLeft.golden, undefined);
  assert.equal(ordinaryRight.golden, undefined);
  assert.equal(isGoldenPrompt(ordinaryLeft.prompt), false);
  ordinary.handle(leftId, { type: "done", golden: true });
  ordinary.handle(rightId, { type: "done", golden: true });
  const ordinaryReveal = last(leftSock, "reveal");
  assert.ok(ordinaryReveal && ordinaryReveal.type === "reveal");
  assert.equal(ordinaryReveal.golden, undefined);
  ordinary.stop();

  const forced = new Hub(40, 250, undefined, undefined, { oneIn: 1 });
  const goldA = new Fake();
  const goldB = new Fake();
  const goldAId = forced.connect(goldA, "US");
  const goldBId = forced.connect(goldB, "FR");
  forced.handle(goldAId, { type: "queue" });
  forced.handle(goldBId, { type: "queue" });
  const goldMatchA = last(goldA, "matched");
  const goldMatchB = last(goldB, "matched");
  assert.ok(goldMatchA && goldMatchA.type === "matched" && goldMatchA.golden === true);
  assert.ok(goldMatchB && goldMatchB.type === "matched" && goldMatchB.golden === true);
  assert.equal(goldMatchA.prompt, goldMatchB.prompt);
  assert.equal(isGoldenPrompt(goldMatchA.prompt), true);
  forced.handle(goldAId, { type: "done" });
  forced.handle(goldBId, { type: "done" });
  const goldReveal = last(goldA, "reveal");
  assert.ok(goldReveal && goldReveal.type === "reveal" && goldReveal.golden === true);
  forced.stop();

  const soloGold = new Hub(30, 200, undefined, undefined, { oneIn: 1 });
  const soloSock = new Fake();
  const soloGoldId = soloGold.connect(soloSock, "US");
  soloGold.handle(soloGoldId, { type: "queue" });
  await new Promise((resolve) => setTimeout(resolve, 80));
  const soloGoldMatch = last(soloSock, "matched");
  assert.ok(soloGoldMatch && soloGoldMatch.type === "matched" && soloGoldMatch.golden === true);
  assert.equal(isGoldenPrompt(soloGoldMatch.prompt), true);
  soloGold.handle(soloGoldId, { type: "done" });
  await new Promise((resolve) => setTimeout(resolve, 220));
  const soloGoldReveal = last(soloSock, "reveal");
  assert.ok(soloGoldReveal && soloGoldReveal.type === "reveal" && soloGoldReveal.golden === true);
  const soloBotSide = soloGoldMatch.role === "left" ? soloGoldReveal.right : soloGoldReveal.left;
  const soloBotInk = decodeStrokes(soloBotSide.strokes);
  assert.ok(soloBotInk && soloBotInk.length > 5);
  soloGold.stop();

  const rare = new Hub(40, 250, undefined, undefined, { oneIn: 500, rand: () => 0.5 });
  const rareSock = new Fake();
  const rarePeer = new Fake();
  const rareId = rare.connect(rareSock, "US");
  const rarePeerId = rare.connect(rarePeer, "DE");
  rare.handle(rareId, { type: "queue" });
  rare.handle(rarePeerId, { type: "queue" });
  const rareMatch = last(rareSock, "matched");
  assert.ok(rareMatch && rareMatch.type === "matched");
  assert.equal(rareMatch.golden, undefined);
  rare.stop();
  console.log("golden rounds ok");
}

{
  const dir = mkdtempSync(path.join(tmpdir(), "hh-accounts-"));
  const mailbox = path.join(dir, "mailbox.jsonl");
  process.env.ACCOUNT_TEST_MAILBOX = mailbox;
  const runtime = {
    available: true,
    reason: null,
    googleClientId: "test-client.apps.googleusercontent.com",
    emailSignup: true,
  };
  const store = new AccountStore(dir, runtime);
  await store.load();
  const today = "2026-12-23";
  const password = "correct-horse";
  const started = await store.startSignup(
    "Painter@Example.com",
    password,
    { clientId: "client-aaaa", roundsPlayed: 4, streak: { count: 3, lastDay: "2026-12-22" } },
  );
  assert.equal(started.ok, true);
  if (!started.ok || !started.code) throw new Error("signup start failed");
  assert.equal(store.savedSnapshot().includes(password), false);
  assert.equal(store.savedSnapshot().includes(started.code), false);
  const unverified = await store.login("painter@example.com", password, null, today);
  assert.equal(unverified.ok, false);

  store.expirePending("painter@example.com", Date.now() - 1);
  const expired = await store.verifySignup("painter@example.com", started.code, null, today);
  assert.equal(expired.ok, false);

  const restarted = await store.startSignup("painter@example.com", password, {
    clientId: "client-aaaa",
    roundsPlayed: 4,
    streak: { count: 3, lastDay: "2026-12-22" },
  });
  assert.equal(restarted.ok, true);
  if (!restarted.ok || !restarted.code) throw new Error("signup restart failed");
  for (let i = 0; i < 5; i += 1) {
    const wrong = await store.verifySignup("painter@example.com", "000000", null, today);
    assert.equal(wrong.ok, false);
  }
  const locked = await store.verifySignup("painter@example.com", restarted.code, null, today);
  assert.equal(locked.ok, false);

  const fresh = await store.startSignup("painter@example.com", password, {
    clientId: "client-aaaa",
    roundsPlayed: 4,
    streak: { count: 3, lastDay: "2026-12-22" },
  });
  if (!fresh.ok || !fresh.code) throw new Error("fresh code missing");
  const created = await store.verifySignup(
    "painter@example.com",
    fresh.code,
    { clientId: "client-aaaa", roundsPlayed: 4, streak: { count: 3, lastDay: "2026-12-22" } },
    today,
  );
  assert.equal(created.ok, true);
  if (!created.ok) throw new Error("verify failed");
  assert.equal(created.progress.roundsPlayed, 4);
  assert.equal(created.progress.visibleStreak, 3);
  const reused = await store.verifySignup("painter@example.com", fresh.code, null, today);
  assert.equal(reused.ok, false);

  const again = await store.login(
    "painter@example.com",
    password,
    { clientId: "client-aaaa", roundsPlayed: 4, streak: { count: 3, lastDay: "2026-12-22" } },
    today,
  );
  assert.equal(again.ok, true);
  if (!again.ok) throw new Error("login failed");
  assert.equal(again.progress.roundsPlayed, 4);

  const round = store.recordRound(again.token, today, "client-aaaa", Date.now());
  assert.equal(round.ok, true);
  if (!round.ok) throw new Error("round failed");
  assert.equal(round.progress.roundsPlayed, 5);
  await store.flush();
  const saved = await readFile(path.join(dir, "accounts.json"), "utf8");
  assert.equal(saved.includes(password), false);
  assert.equal(saved.includes(fresh.code), false);
  assert.match(saved, /scrypt\$/);

  const reloaded = new AccountStore(dir, runtime);
  await reloaded.load();
  const me = reloaded.me(again.token, today);
  assert.ok(me);
  assert.equal(me?.progress.roundsPlayed, 5);
  const later = await reloaded.login(
    "painter@example.com",
    password,
    { clientId: "client-aaaa", roundsPlayed: 5, streak: { count: 4, lastDay: today } },
    today,
  );
  assert.equal(later.ok, true);
  if (!later.ok) throw new Error("second login failed");
  assert.equal(later.progress.roundsPlayed, 5);

  const resetUnknown = await reloaded.startReset("nobody@example.com");
  assert.equal(resetUnknown.ok, true);
  if (!resetUnknown.ok) throw new Error("unknown reset failed");
  assert.equal(resetUnknown.code, null);
  const resetStart = await reloaded.startReset("painter@example.com");
  assert.equal(resetStart.ok, true);
  if (!resetStart.ok || !resetStart.code) throw new Error("reset start failed");
  assert.equal(reloaded.savedSnapshot().includes(resetStart.code), false);
  reloaded.expireReset("painter@example.com", Date.now() - 1);
  const resetExpired = await reloaded.finishReset("painter@example.com", resetStart.code, "new-horse-password");
  assert.equal(resetExpired.ok, false);
  const resetAgain = await reloaded.startReset("painter@example.com");
  if (!resetAgain.ok || !resetAgain.code) throw new Error("reset restart failed");
  for (let i = 0; i < 5; i += 1) {
    const wrong = await reloaded.finishReset("painter@example.com", "000000", "new-horse-password");
    assert.equal(wrong.ok, false);
  }
  const resetLocked = await reloaded.finishReset("painter@example.com", resetAgain.code, "new-horse-password");
  assert.equal(resetLocked.ok, false);
  const resetFresh = await reloaded.startReset("painter@example.com");
  if (!resetFresh.ok || !resetFresh.code) throw new Error("reset fresh failed");
  assert.ok(reloaded.sessionCount("painter@example.com") >= 1);
  const resetDone = await reloaded.finishReset("painter@example.com", resetFresh.code, "new-horse-password");
  assert.equal(resetDone.ok, true);
  assert.equal(reloaded.sessionCount("painter@example.com"), 0);
  const resetReuse = await reloaded.finishReset("painter@example.com", resetFresh.code, "another-password");
  assert.equal(resetReuse.ok, false);
  assert.equal((await reloaded.login("painter@example.com", password, null, today)).ok, false);
  assert.equal((await reloaded.login("painter@example.com", "new-horse-password", null, today)).ok, true);

  reloaded.plantUnverified("taken@example.com", "scrypt$16384$8$1$c2FsdHNhbHQ$aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
  const takeover = reloaded.googleSignIn(
    { sub: "google-sub-1", email: "taken@example.com", emailVerified: true },
    null,
    today,
  );
  assert.equal(takeover.ok, false);

  const linked = reloaded.googleSignIn(
    { sub: "google-sub-2", email: "painter@example.com", emailVerified: true },
    null,
    today,
  );
  assert.equal(linked.ok, true);

  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = publicKey.export({ format: "jwk" });
  jwk.kid = "test-key";
  jwk.alg = "RS256";
  const signToken = (payload: Record<string, unknown>, kid = "test-key") => {
    const header = Buffer.from(JSON.stringify({ alg: "RS256", kid, typ: "JWT" })).toString("base64url");
    const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const signer = createSign("RSA-SHA256");
    signer.update(`${header}.${body}`);
    return `${header}.${body}.${signer.sign(privateKey).toString("base64url")}`;
  };
  const goodPayload = {
    iss: "https://accounts.google.com",
    aud: runtime.googleClientId,
    exp: Math.floor(Date.now() / 1000) + 600,
    iat: Math.floor(Date.now() / 1000),
    sub: "google-sub-9",
    email: "google-user@example.com",
    email_verified: true,
  };
  const good = await verifyGoogleIdToken(signToken(goodPayload), runtime.googleClientId, [jwk]);
  assert.equal(good?.email, "google-user@example.com");
  assert.equal(await verifyGoogleIdToken(signToken({ ...goodPayload, aud: "other-client" }), runtime.googleClientId, [jwk]), null);
  assert.equal(await verifyGoogleIdToken(signToken({ ...goodPayload, iss: "https://evil.example" }), runtime.googleClientId, [jwk]), null);
  assert.equal(await verifyGoogleIdToken(signToken({ ...goodPayload, exp: Math.floor(Date.now() / 1000) - 120 }), runtime.googleClientId, [jwk]), null);
  assert.equal(await verifyGoogleIdToken(signToken({ ...goodPayload, email_verified: false }), runtime.googleClientId, [jwk]), null);
  assert.equal(await verifyGoogleIdToken(signToken(goodPayload, "other-key"), runtime.googleClientId, [jwk]), null);
  const tampered = `${signToken(goodPayload).slice(0, -4)}abcd`;
  assert.equal(await verifyGoogleIdToken(tampered, runtime.googleClientId, [jwk]), null);

  const previousNodeEnv = process.env.NODE_ENV;
  const previousDataDir = process.env.DATA_DIR;
  process.env.NODE_ENV = "production";
  delete process.env.DATA_DIR;
  const blocked = await inspectAccountStorage(dir, process.env);
  assert.equal(blocked.durable, false);
  process.env.DATA_DIR = dir;
  const ephemeral = await inspectAccountStorage(dir, process.env);
  assert.equal(ephemeral.durable, false);
  process.env.NODE_ENV = previousNodeEnv;
  if (previousDataDir == null) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = previousDataDir;
  process.env.NODE_ENV = "production";
  assert.equal(testMailboxPath(), null);
  process.env.NODE_ENV = previousNodeEnv;

  const app = express();
  attachAccounts(app, reloaded);
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  const base = `http://127.0.0.1:${port}`;
  const guest = await fetch(`${base}/api/account/me`);
  assert.equal(guest.status, 200);
  assert.deepEqual(await guest.json(), { signedIn: false });
  const startRes = await fetch(`${base}/api/account/signup/start`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base },
    body: JSON.stringify({
      email: "other@example.com",
      password: "another-secret",
      today,
      clientId: "client-bbbb",
      roundsPlayed: 2,
      streak: { count: 2, lastDay: today },
    }),
  });
  assert.equal(startRes.status, 200);
  const startBody = (await startRes.json()) as { pending?: boolean; code?: string };
  assert.equal(startBody.pending, true);
  assert.equal(startBody.code, undefined);
  const mail = await readFile(mailbox, "utf8");
  const mailed = JSON.parse(mail.trim().split("\n").at(-1) ?? "{}") as { email?: string; code?: string };
  assert.equal(mailed.email, "other@example.com");
  assert.equal(typeof mailed.code, "string");
  const verifyRes = await fetch(`${base}/api/account/signup/verify`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base },
    body: JSON.stringify({ email: "other@example.com", code: mailed.code, today, clientId: "client-bbbb", roundsPlayed: 2, streak: { count: 2, lastDay: today } }),
  });
  assert.equal(verifyRes.status, 200);
  const cookie = verifyRes.headers.get("set-cookie") ?? "";
  assert.match(cookie, /hh_session=/);
  assert.match(cookie, /HttpOnly/);
  const signed = await fetch(`${base}/api/account/me?today=${today}`, { headers: { cookie: cookie.split(";")[0] ?? "" } });
  const signedBody = (await signed.json()) as { signedIn: boolean; email?: string; progress?: { roundsPlayed: number } };
  assert.equal(signedBody.signedIn, true);
  assert.equal(signedBody.email, "other@example.com");
  assert.equal(signedBody.progress?.roundsPlayed, 2);
  const noOrigin = await fetch(`${base}/api/account/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "other@example.com", password: "another-secret", today }),
  });
  assert.equal(noOrigin.status, 403);
  let limited = false;
  for (let i = 0; i < 12; i += 1) {
    const attempt = await fetch(`${base}/api/account/login`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: base },
      body: JSON.stringify({ email: "other@example.com", password: "nope-nope", today }),
    });
    if (attempt.status === 429) limited = true;
  }
  assert.equal(limited, true);
  await reloaded.flush();
  const limitsFile = await readFile(path.join(dir, "account-limits.json"), "utf8");
  assert.equal(limitsFile.includes("other@example.com"), false);
  assert.equal(limitsFile.includes("203.0.113"), false);
  const limitedReload = new AccountStore(dir, runtime);
  await limitedReload.load();
  assert.equal(limitedReload.limits.allow("auth:email:other@example.com", Date.now(), 8, 15 * 60 * 1000), false);

  const resetHttp = await fetch(`${base}/api/account/reset/start`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base },
    body: JSON.stringify({ email: "missing@example.com" }),
  });
  const resetHttpBody = (await resetHttp.json()) as { pending?: boolean; code?: string; message?: string };
  assert.equal(resetHttp.status, 200);
  assert.equal(resetHttpBody.pending, true);
  assert.equal(resetHttpBody.code, undefined);
  assert.match(resetHttpBody.message ?? "", /If that email can be used/);
  await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  delete process.env.ACCOUNT_TEST_MAILBOX;
  rmSync(dir, { recursive: true, force: true });
  console.log("accounts ok");
}

{
  assert.equal(CHRISTMAS_ENDS_AT, Date.UTC(2026, 11, 27, 0, 0, 0));
  assert.equal(christmasOpen(Date.UTC(2026, 11, 23, 12, 0, 0)), true);
  assert.equal(christmasOpen(Date.UTC(2026, 11, 26, 23, 59, 59, 999)), true);
  assert.equal(christmasOpen(Date.UTC(2026, 11, 27, 0, 0, 0)), false);
  assert.equal(christmasOpen(Date.UTC(2027, 0, 1)), false);
  assert.equal(new Set(SECRET_SANTA_PROMPTS).size, SECRET_SANTA_PROMPTS.length);
  for (const prompt of SECRET_SANTA_PROMPTS) {
    const words = prompt.trim().split(/\s+/).length;
    assert.ok(words >= 2 && words <= 5, `secret santa prompt length ${words}: ${prompt}`);
    assert.equal((MATCH_PROMPTS as readonly string[]).includes(prompt), false, `secret santa prompt leaked into match bank: ${prompt}`);
    assert.equal(isSecretSantaPrompt(prompt), true);
  }

  const screensSrc = await readFile(path.resolve("src/client/screens.tsx"), "utf8");
  const drawStart = screensSrc.indexOf("export function DrawScreen");
  const revealStart = screensSrc.indexOf("export function RevealScreen");
  assert.ok(drawStart > 0 && revealStart > drawStart);
  assert.equal(screensSrc.slice(drawStart, revealStart).includes("ChristmasSnow"), false);
  assert.match(screensSrc, /data-testid="christmas-snow"|ChristmasSnow/);
  assert.match(screensSrc, /Create Secret Santa room/);
  const cardSrc = await readFile(path.resolve("src/client/card.ts"), "utf8");
  assert.match(cardSrc, /Secret Santa:/);
  assert.match(cardSrc, /CONTRACT_FOOTER/);
  assert.match(cardSrc, /paintSantaWrap/);
  const clientClock = await readFile(path.resolve("src/client/christmas.ts"), "utf8");
  assert.match(clientClock, /christmasOpen\(christmasNow\(\)\)/);
  assert.match(clientClock, /Date\.now\(\)/);
  const landingHtmlNow = await readFile(path.resolve("index.html"), "utf8");
  assert.equal(landingHtmlNow.includes("christmasOpen"), false);

  const during = Date.UTC(2026, 11, 23, 15, 0, 0);
  const after = Date.UTC(2026, 11, 27, 0, 0, 0);

  const santaHub = new Hub(40, 250, undefined, { now: () => during }, { oneIn: 1 });
  const santaHostSock = new Fake();
  const santaGuestSock = new Fake();
  const santaHostId = santaHub.connect(santaHostSock, "US");
  const santaGuestId = santaHub.connect(santaGuestSock, "JP");
  santaHub.handle(santaHostId, { type: "host", secretSanta: true });
  const santaInvite = last(santaHostSock, "invite");
  assert.ok(santaInvite && santaInvite.type === "invite" && santaInvite.secretSanta === true);
  santaHub.handle(santaGuestId, { type: "join", code: santaInvite.code });
  const santaHostMatch = last(santaHostSock, "matched");
  const santaGuestMatch = last(santaGuestSock, "matched");
  assert.ok(santaHostMatch && santaHostMatch.type === "matched" && santaHostMatch.secretSanta === true);
  assert.ok(santaGuestMatch && santaGuestMatch.type === "matched" && santaGuestMatch.secretSanta === true);
  assert.equal(santaHostMatch.golden, undefined);
  assert.equal(santaHostMatch.prompt, santaGuestMatch.prompt);
  assert.equal(isSecretSantaPrompt(santaHostMatch.prompt), true);
  assert.notEqual(santaHostMatch.role, santaGuestMatch.role);
  santaHub.handle(santaHostId, { type: "done" });
  santaHub.handle(santaGuestId, { type: "done" });
  const santaReveal = last(santaHostSock, "reveal");
  assert.ok(santaReveal && santaReveal.type === "reveal" && santaReveal.secretSanta === true && santaReveal.chat === true);
  santaHub.handle(santaHostId, { type: "rematch" });
  santaHub.handle(santaGuestId, { type: "rematch" });
  const santaRematch = last(santaHostSock, "matched");
  assert.ok(santaRematch && santaRematch.type === "matched" && santaRematch.secretSanta === true);
  assert.equal(isSecretSantaPrompt(santaRematch.prompt), true);
  santaHub.stop();

  const plainHub = new Hub(40, 250, undefined, { now: () => during });
  const plainHostSock = new Fake();
  const plainGuestSock = new Fake();
  const plainHostId = plainHub.connect(plainHostSock, "US");
  const plainGuestId = plainHub.connect(plainGuestSock, "DE");
  plainHub.handle(plainHostId, { type: "host" });
  const plainInvite = last(plainHostSock, "invite");
  assert.ok(plainInvite && plainInvite.type === "invite");
  assert.equal(plainInvite.secretSanta, undefined);
  plainHub.handle(plainGuestId, { type: "join", code: plainInvite.code });
  const plainMatch = last(plainHostSock, "matched");
  assert.ok(plainMatch && plainMatch.type === "matched");
  assert.equal(plainMatch.secretSanta, undefined);
  assert.equal(isSecretSantaPrompt(plainMatch.prompt), false);
  plainHub.stop();

  const strangerHub = new Hub(40, 250, undefined, { now: () => during });
  const strangerA = new Fake();
  const strangerB = new Fake();
  const strangerAId = strangerHub.connect(strangerA, "US");
  const strangerBId = strangerHub.connect(strangerB, "FR");
  strangerHub.handle(strangerAId, { type: "queue", secretSanta: true });
  strangerHub.handle(strangerBId, { type: "queue", secretSanta: true });
  const strangerMatch = last(strangerA, "matched");
  assert.ok(strangerMatch && strangerMatch.type === "matched");
  assert.equal(strangerMatch.secretSanta, undefined);
  assert.equal(isSecretSantaPrompt(strangerMatch.prompt), false);
  strangerHub.stop();

  const closedHub = new Hub(40, 250, undefined, { now: () => after });
  const closedHostSock = new Fake();
  const closedGuestSock = new Fake();
  const closedHostId = closedHub.connect(closedHostSock, "US");
  const closedGuestId = closedHub.connect(closedGuestSock, "JP");
  closedHub.handle(closedHostId, { type: "host", secretSanta: true });
  const closedInvite = last(closedHostSock, "invite");
  assert.ok(closedInvite && closedInvite.type === "invite");
  assert.equal(closedInvite.secretSanta, undefined);
  closedHub.handle(closedGuestId, { type: "join", code: closedInvite.code });
  const closedMatch = last(closedHostSock, "matched");
  assert.ok(closedMatch && closedMatch.type === "matched");
  assert.equal(closedMatch.secretSanta, undefined);
  assert.equal(isSecretSantaPrompt(closedMatch.prompt), false);
  closedHub.stop();

  let clock = during;
  const crossing = new Hub(40, 250, undefined, { now: () => clock });
  const crossHostSock = new Fake();
  const crossGuestSock = new Fake();
  const crossHostId = crossing.connect(crossHostSock, "US");
  const crossGuestId = crossing.connect(crossGuestSock, "GB");
  crossing.handle(crossHostId, { type: "host", secretSanta: true });
  const crossInvite = last(crossHostSock, "invite");
  assert.ok(crossInvite && crossInvite.type === "invite" && crossInvite.secretSanta === true);
  clock = after;
  crossing.handle(crossGuestId, { type: "join", code: crossInvite.code });
  const crossMatch = last(crossHostSock, "matched");
  assert.ok(crossMatch && crossMatch.type === "matched");
  assert.equal(crossMatch.secretSanta, undefined);
  crossing.stop();
  console.log("christmas and secret santa ok");
}

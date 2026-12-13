import assert from "node:assert/strict";
import { detectCountry } from "../server/country.js";
import { countryName, flagEmoji, isKnownCountry } from "./countries.js";
import { Hub, type Socket } from "../server/hub.js";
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
import { cleanComment } from "./comment.js";
import { floodFillRGBA } from "./fill.js";
import { HALF_ASPECT, MAX_FILLS, type Role, type ServerMessage, type Stroke } from "./types.js";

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
  }
}
if (failures.length) {
  console.error(failures.join("\n"));
  throw new Error(`${failures.length} doodle halves are too empty`);
}
console.log(`doodles ok (${PROMPTS.length} prompts)`);

assert.ok(MATCH_PROMPTS.length >= 350, `prompt bank is ${MATCH_PROMPTS.length}`);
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
hub.handle(jp, { type: "hello", country: "ps" });
const chosen = last(japan, "country");
assert.ok(chosen && chosen.type === "country" && chosen.country === "PS");
hub.handle(jp, { type: "hello", country: "UK" });
const gb = last(japan, "country");
assert.ok(gb && gb.type === "country" && gb.country === "GB");
hub.handle(jp, { type: "hello", country: "ZZ" });
assert.equal(japan.sent.filter((msg) => msg.type === "country").length, 2);
hub.handle(jp, { type: "hello", country: "JP" });
hub.handle(jp, { type: "queue" });
hub.handle(za, { type: "queue" });
const matchedJp = last(japan, "matched");
const matchedZa = last(africa, "matched");
assert.ok(matchedJp && matchedJp.type === "matched");
assert.ok(matchedZa && matchedZa.type === "matched");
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
assert.ok(reveal && reveal.type === "reveal" && reveal.chat === true);
const jpSide = matchedJp.role === "left" ? reveal.left : reveal.right;
assert.equal(jpSide.strokes[0]?.color, "#2457E6");
assert.equal(jpSide.strokes.filter((item) => item.kind === "fill").length, MAX_FILLS);
assert.equal(jpSide.strokes.find((item) => item.kind === "fill")?.points.length, 1);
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
assert.equal(jpNotes.length, 4);
assert.equal(zaNotes.length, 4);
assert.equal(jpNotes[0]?.type === "comment" && jpNotes[0].text, "one");
assert.equal(zaNotes[3]?.type === "comment" && zaNotes[3].text, "hello there");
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
assert.ok(botSide.strokes.length > 5);

hub.stop();
console.log("matchmaking ok");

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
const guardedReveal = last(attacker, "reveal");
assert.ok(guardedReveal && guardedReveal.type === "reveal");
const guardedSide = guardedMatch.role === "left" ? guardedReveal.left : guardedReveal.right;
assert.equal(guardedSide.strokes.length, 1);
assert.equal(guardedSide.strokes[0]?.color, "#112233");
guard.stop();
console.log("malformed ws ok");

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

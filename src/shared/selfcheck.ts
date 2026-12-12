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
import { HALF_ASPECT, type Role, type ServerMessage, type Stroke } from "./types.js";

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
hub.handle(jp, { type: "strokes", strokes: [stroke] });
hub.handle(jp, { type: "done" });
hub.handle(za, { type: "done" });
const reveal = last(japan, "reveal");
assert.ok(reveal && reveal.type === "reveal");
const jpSide = matchedJp.role === "left" ? reveal.left : reveal.right;
assert.equal(jpSide.strokes[0]?.color, "#2457E6");
hub.handle(jp, { type: "react", emoji: "😂" });
assert.equal(last(africa, "reaction")?.type, "reaction");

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
assert.ok(soloReveal && soloReveal.type === "reveal");
const botSide = soloMatch.role === "left" ? soloReveal.right : soloReveal.left;
assert.ok(botSide.strokes.length > 5);

hub.stop();
console.log("matchmaking ok");

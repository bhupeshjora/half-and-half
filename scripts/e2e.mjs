import { spawn } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { WebSocket } from "ws";

const PORT = 3099;
const BASE = `http://127.0.0.1:${PORT}`;
const ARTIFACTS = "/opt/cursor/artifacts";

const server = spawn("node", ["dist/server.js"], {
  env: { ...process.env, PORT: String(PORT), NODE_ENV: "production", GOLDEN_ROUND_ONE_IN: "0" },
  stdio: ["ignore", "pipe", "pipe"],
});
server.stdout.on("data", (chunk) => process.stdout.write(chunk));
server.stderr.on("data", (chunk) => process.stderr.write(chunk));

try {
  await waitFor(`${BASE}/api/health`);
  await mkdir(ARTIFACTS, { recursive: true });
  const browser = await chromium.launch({
    executablePath: "/usr/bin/google-chrome",
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
  });

  await runHumanMatch(browser);
  await runHome(browser);
  await runFill(browser);
  await runToken(browser);
  await runChat(browser);
  await runFriends(browser);
  await runRematchVisibility(browser);
  await runSolo(browser);
  await runDesktopLanding(browser);
  await runLandingOverlap(browser);
  await runSitePages(browser);
  await runContractShots(browser);
  await runLeaderboardAndLang(browser);
  await runPromptLang(browser);
  await runDesktopShots(browser);
  await runGallery(browser);
  await runFeatures(browser);
  await browser.close();
  console.log("e2e ok");
} finally {
  server.kill("SIGTERM");
  await new Promise((resolve) => server.once("exit", resolve));
}

async function runHumanMatch(browser) {
  const left = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    extraHTTPHeaders: { "cf-ipcountry": "JP" },
  });
  const right = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    extraHTTPHeaders: { "cf-ipcountry": "ZA" },
  });
  const p1 = await left.newPage();
  const p2 = await right.newPage();
  await Promise.all([p1.goto(BASE), p2.goto(BASE)]);
  await p1.getByTestId("start").waitFor();
  await p1.waitForTimeout(400);
  await p1.screenshot({ path: `${ARTIFACTS}/landing.png` });

  const matchedAt = Date.now();
  await Promise.all([p1.getByTestId("start").click(), p2.getByTestId("start").click()]);
  await p1.getByTestId("role").waitFor({ timeout: 1500 });
  await p2.getByTestId("role").waitFor({ timeout: 1500 });
  const humanWait = Date.now() - matchedAt;
  if (humanWait > 700) throw new Error(`human match took ${humanWait}ms`);
  if (await p1.getByText("Finding a stranger").count()) throw new Error("search screen shown");
  const role1 = (await p1.getByTestId("role").textContent())?.trim();
  const role2 = (await p2.getByTestId("role").textContent())?.trim();
  const prompt1 = (await p1.getByTestId("prompt").textContent())?.trim();
  const prompt2 = (await p2.getByTestId("prompt").textContent())?.trim();
  if (role1 === role2) throw new Error(`roles should differ, both ${role1}`);
  if (!prompt1 || prompt1 !== prompt2) throw new Error(`prompts diverged: ${prompt1} vs ${prompt2}`);
  if (!(await p1.getByTestId("seam").count())) throw new Error("missing seam");
  if (!(await p1.getByTestId("home").count())) throw new Error("logo missing while drawing");
  const touch = await p1.getByTestId("canvas").evaluate((node) => getComputedStyle(node).touchAction);
  if (touch !== "none") throw new Error(`touch-action is ${touch}`);

  await p1.getByRole("button", { name: "Ink #2457E6" }).click();
  await p2.getByRole("button", { name: "Ink #E23A2B" }).click();
  await squiggle(p1, 0.18, 0.25, 0.82, 0.72);
  await squiggle(p2, 0.2, 0.7, 0.78, 0.28);
  await p1.screenshot({ path: `${ARTIFACTS}/drawing.png` });

  const hi = await p1.getByTestId("canvas").evaluate((node) => node.width > node.clientWidth);
  if (!hi) throw new Error("canvas is not backing up for device pixels");

  await Promise.all([p1.getByTestId("done").click(), p2.getByTestId("done").click()]);
  await p1.getByTestId("reveal").waitFor({ timeout: 8000 });
  await p2.getByTestId("reveal").waitFor({ timeout: 8000 });
  if (!(await p1.getByTestId("home").count())) throw new Error("logo missing on reveal");
  await p1.waitForTimeout(800);
  await p1.getByTestId("react-😂").click();
  await p2.getByTestId("floater").waitFor({ timeout: 4000 });
  await p1.screenshot({ path: `${ARTIFACTS}/reveal.png` });

  const summary = await p1.getByTestId("reveal-summary").textContent();
  if (!summary?.includes("JP") || !summary.includes("ZA")) throw new Error(`flags missing in summary: ${summary}`);
  if (!summary.includes(barePrompt(prompt1))) throw new Error("prompt missing from reveal");

  const colors = await p1.getByTestId("card").evaluate((canvas) => {
    const ctx = canvas.getContext("2d");
    if (!ctx) return { blueLeft: 0, blueRight: 0, redLeft: 0, redRight: 0 };
    const { width, height } = canvas;
    const cardH = Number(canvas.dataset.cardH);
    const frameY = Number(canvas.dataset.frameY);
    const frameH = Number(canvas.dataset.frameH);
    const y0 = Math.floor((height * (frameY + 6)) / cardH);
    const y1 = Math.floor((height * (frameY + frameH - 6)) / cardH);
    const data = ctx.getImageData(0, 0, width, height).data;
    const counts = { blueLeft: 0, blueRight: 0, redLeft: 0, redRight: 0 };
    for (let y = y0; y < y1; y += 3) {
      for (let x = 0; x < width; x += 3) {
        const i = (y * width + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const blue = b > 150 && r < 90 && g < 140;
        const red = r > 170 && g < 100 && b < 90;
        if (blue) counts[x < width / 2 ? "blueLeft" : "blueRight"] += 1;
        if (red) counts[x < width / 2 ? "redLeft" : "redRight"] += 1;
      }
    }
    return counts;
  });
  const blueOnLeft = colors.blueLeft > colors.blueRight;
  const redOnRight = colors.redRight > colors.redLeft;
  const blueOnRight = colors.blueRight > colors.blueLeft;
  const redOnLeft = colors.redLeft > colors.redRight;
  const stitched =
    (role1 === "left" && blueOnLeft && redOnRight) || (role1 === "right" && blueOnRight && redOnLeft);
  if (!stitched) throw new Error(`stitch mismatch role=${role1} ${JSON.stringify(colors)}`);

  const href = await p1.getByTestId("post-x").getAttribute("href");
  if (!href?.includes("x.com/intent/post")) throw new Error(`bad share link ${href}`);
  if (!decodeURIComponent(href).includes(barePrompt(prompt1))) throw new Error("caption missing prompt");

  const [download] = await Promise.all([p1.waitForEvent("download"), p1.getByTestId("download").click()]);
  const pngPath = `${ARTIFACTS}/half-and-half-card.png`;
  await download.saveAs(pngPath);
  const buf = await readFile(pngPath);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const expectW = Number(await p1.getByTestId("card").getAttribute("data-png-w")) * 2;
  const expectH = Number(await p1.getByTestId("card").getAttribute("data-png-h")) * 2;
  if (width !== expectW || height !== expectH) throw new Error(`png ${width}x${height}, expected ${expectW}x${expectH}`);
  if (buf.length < 20_000) throw new Error(`png too small (${buf.length})`);

  const nextAt = Date.now();
  await Promise.all([p1.getByTestId("next").click(), p2.getByTestId("next").click()]);
  await p1.getByTestId("role").waitFor({ timeout: 1500 });
  await p2.getByTestId("role").waitFor({ timeout: 1500 });
  const nextWait = Date.now() - nextAt;
  if (nextWait > 700) throw new Error(`next stranger took ${nextWait}ms`);
  const nextPrompt1 = (await p1.getByTestId("prompt").textContent())?.trim();
  const nextPrompt2 = (await p2.getByTestId("prompt").textContent())?.trim();
  if (!nextPrompt1 || nextPrompt1 !== nextPrompt2) throw new Error(`rematch prompts diverged: ${nextPrompt1} vs ${nextPrompt2}`);
  console.log(`human match ok ${role1}/${role2} in ${humanWait}ms, next in ${nextWait}ms, png ${width}x${height}`);
  await left.close();
  await right.close();
}

async function runHome(browser) {
  const left = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const right = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p1 = await left.newPage();
  const p2 = await right.newPage();
  await Promise.all([p1.goto(BASE), p2.goto(BASE)]);
  await p1.getByTestId("home").waitFor();
  if (await p1.getByText(/ghost|bot/i).count()) throw new Error("fallback mentioned on the landing page");
  const start = await p1.getByTestId("start").boundingBox();
  const footer = await p1.getByTestId("landing-footer").boundingBox();
  if (!start || !footer || start.y + start.height > footer.y) throw new Error("landing button overlaps the footer");
  await Promise.all([p1.getByTestId("start").click(), p2.getByTestId("start").click()]);
  await p1.getByTestId("role").waitFor({ timeout: 1500 });
  await p2.getByTestId("role").waitFor({ timeout: 1500 });
  await p1.getByTestId("home").click();
  await p1.getByTestId("start").waitFor({ timeout: 2000 });
  await p2.getByText("vanished").waitFor({ timeout: 2000 });
  await p2.getByTestId("home").click();
  await p2.getByTestId("start").waitFor({ timeout: 2000 });
  console.log("home logo leaves the round");
  await left.close();
  await right.close();
}

async function runFill(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await page.goto(BASE);
  await page.getByTestId("start").click();
  await page.getByTestId("canvas").waitFor({ timeout: 2500 });
  const fillInBar = await page.getByRole("button", { name: "Fill" }).boundingBox();
  const doneBox = await page.getByTestId("done").boundingBox();
  if (!fillInBar || !doneBox || Math.abs(fillInBar.y - doneBox.y) > 12) {
    throw new Error(`fill is not in the main toolbar ${JSON.stringify({ fillInBar, doneBox })}`);
  }
  await page.setViewportSize({ width: 320, height: 700 });
  const narrowFill = await page.getByRole("button", { name: "Fill" }).boundingBox();
  if (!narrowFill || narrowFill.width < 40 || narrowFill.height < 44) {
    throw new Error(`fill tap target ${JSON.stringify(narrowFill)}`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId("palette-more").click();
  const tools = await page.evaluate(() => {
    const names = ["Fine brush", "Thin brush", "Medium brush", "Thick brush", "Brush", "Fill", "Eraser", "Undo", "Redo", "Clear"];
    const boxes = names.map((name) => {
      const el = document.querySelector(`[aria-label="${name}"]`);
      const r = el.getBoundingClientRect();
      return { name, right: r.right, bottom: r.bottom };
    });
    const done = document.querySelector("[data-testid=done]").getBoundingClientRect();
    return { boxes, doneRight: done.right, vw: innerWidth, vh: innerHeight };
  });
  for (const box of tools.boxes) {
    if (box.right > tools.vw + 1 || box.bottom > tools.vh + 1) {
      throw new Error(`tool overflow ${box.name} ${box.right},${box.bottom} in ${tools.vw}x${tools.vh}`);
    }
  }
  if (tools.doneRight > tools.vw + 1) throw new Error(`done overflow ${tools.doneRight}`);

  await page.getByRole("button", { name: "Fill" }).click();
  await page.getByRole("button", { name: "Ink #E23A2B" }).click();
  if ((await page.getByRole("button", { name: "Fill" }).getAttribute("aria-pressed")) !== "true") {
    throw new Error("fill did not stay active after picking a color");
  }
  await page.screenshot({ path: `${ARTIFACTS}/draw-390-bucket.png` });
  const box = await page.getByTestId("canvas").boundingBox();
  if (!box) throw new Error("canvas missing");
  const countRed = () =>
    page.getByTestId("canvas").evaluate((canvas) => {
      const ctx = canvas.getContext("2d");
      const { width, height } = canvas;
      const data = ctx.getImageData(0, 0, width, height).data;
      let red = 0;
      for (let i = 0; i < data.length; i += 16) {
        if (data[i] > 180 && data[i + 1] < 90 && data[i + 2] < 90) red += 1;
      }
      return red;
    });
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
  const filled = await countRed();
  if (filled < 80) throw new Error(`fill too small (${filled})`);
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.52);
  const again = await countRed();
  if (again < filled * 0.8) throw new Error(`second fill cleared the first (${filled} -> ${again})`);
  await page.getByRole("button", { name: "Undo" }).click();
  const undone = await countRed();
  if (undone > 8) throw new Error(`undo left fill pixels (${undone})`);
  await page.getByRole("button", { name: "Thick brush" }).click();
  await page.mouse.move(box.x + box.width * 0.5, box.y + 1);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height - 1, { steps: 24 });
  await page.mouse.up();
  await page.getByRole("button", { name: "Fill" }).click();
  await page.mouse.click(box.x + box.width * 0.2, box.y + box.height * 0.5);
  const sides = await page.getByTestId("canvas").evaluate((canvas) => {
    const ctx = canvas.getContext("2d");
    const { width, height } = canvas;
    const data = ctx.getImageData(0, 0, width, height).data;
    let left = 0;
    let right = 0;
    const mid = Math.floor(width / 2);
    for (let y = 8; y < height - 8; y += 4) {
      for (let x = 8; x < width - 8; x += 4) {
        const i = (y * width + x) * 4;
        const isRed = data[i] > 180 && data[i + 1] < 90 && data[i + 2] < 90;
        if (!isRed) continue;
        if (x < mid - 14) left += 1;
        if (x > mid + 14) right += 1;
      }
    }
    return { left, right };
  });
  if (sides.left < 30 || sides.right > Math.max(4, sides.left * 0.08)) {
    throw new Error(`fill crossed the stroke ${JSON.stringify(sides)}`);
  }
  await page.getByRole("button", { name: "Thin brush" }).click();
  if ((await page.getByRole("button", { name: "Fill" }).getAttribute("aria-pressed")) !== "false") {
    throw new Error("brush did not leave fill mode");
  }
  await page.getByTestId("done").click();
  await page.getByTestId("reveal").waitFor({ timeout: 8000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${ARTIFACTS}/reveal-390-fill.png` });
  const cardRed = await page.getByTestId("card").evaluate((canvas) => {
    const ctx = canvas.getContext("2d");
    const { width, height } = canvas;
    const data = ctx.getImageData(0, 0, width, height).data;
    let red = 0;
    for (let i = 0; i < data.length; i += 16) {
      if (data[i] > 180 && data[i + 1] < 100 && data[i + 2] < 100) red += 1;
    }
    return red;
  });
  if (cardRed < 30) throw new Error(`reveal card missing fill (${cardRed})`);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("download").click()]);
  await download.path();
  console.log(`fill ok pixels=${filled} card=${cardRed}`);
  await context.close();
}

async function runToken(browser) {
  const ca = "7rBnpL5RwqKp1HFMwwMQHQsdmyeKrJVLzaYGqSNypump";
  const home = await fetch(`${BASE}/`);
  const homeHtml = await home.text();
  if (!homeHtml.includes("How it works") || !homeHtml.includes('id="root"')) {
    throw new Error("homepage HTML missing server-rendered copy or app mount");
  }
  if (homeHtml.includes(ca)) throw new Error("homepage HTML still contains the contract address");
  const context = await browser.newContext({ viewport: { width: 375, height: 667 } });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const page = await context.newPage();
  await page.goto(BASE);
  await page.getByTestId("start").waitFor();
  const shown = await page.getByTestId("ca-strip-address").innerText();
  if (shown !== ca) throw new Error(`strip CA mismatch: ${shown}`);
  const title = await page.getByTestId("ca-strip-address").getAttribute("data-full");
  if (title !== ca) throw new Error(`title CA mismatch: ${title}`);
  const pump = page.getByTestId("ca-strip-pump");
  if ((await pump.getAttribute("href")) !== `https://pump.fun/coin/${ca}`) throw new Error("pump url mismatch");
  if ((await pump.getAttribute("target")) !== "_blank") throw new Error("pump target mismatch");
  const rel = await pump.getAttribute("rel");
  if (!rel?.includes("noopener") || !rel.includes("noreferrer")) throw new Error(`pump rel mismatch: ${rel}`);
  const fit = await page.evaluate(() => {
    const pill = document.querySelector("[data-testid=ca-strip]");
    const box = pill.getBoundingClientRect();
    return {
      position: getComputedStyle(pill).position,
      top: box.top,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    };
  });
  if (fit.position === "fixed" || fit.position === "absolute") throw new Error(`token pill out of flow ${fit.position}`);
  if (fit.top < 0) throw new Error(`token pill clipped ${JSON.stringify(fit)}`);
  if (fit.scrollWidth > fit.clientWidth + 1) throw new Error(`horizontal overflow ${JSON.stringify(fit)}`);
  await page.getByTestId("ca-strip-copy").click();
  await page.getByText("Copied").waitFor();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  if (copied !== ca) throw new Error(`copied ${copied}`);
  await page.keyboard.press("Escape");
  await page.getByTestId("start").click();
  await page.getByTestId("canvas").waitFor({ timeout: 2500 });
  const drawFit = await page.evaluate(() => {
    const pill = document.querySelector("[data-testid=ca-strip]").getBoundingClientRect();
    const board = document.querySelector("[data-testid=board]").getBoundingClientRect();
    const done = document.querySelector("[data-testid=done]").getBoundingClientRect();
    const you = document.querySelector("[data-testid=you-label]").getBoundingClientRect();
    const partner = document.querySelector("[data-testid=partner-status]").getBoundingClientRect();
    const separated = you.bottom <= partner.top + 0.5 || partner.bottom <= you.top + 0.5 || you.right <= partner.left + 0.5 || partner.right <= you.left + 0.5;
    return {
      address: document.querySelector("[data-testid=ca-strip-address]").getAttribute("data-full"),
      clipped: false,
      title: document.querySelector("[data-testid=ca-strip-address]").getAttribute("data-full"),
      pillBottom: pill.bottom,
      boardTop: board.top,
      doneBottom: done.bottom,
      vw: innerWidth,
      vh: innerHeight,
      pillRight: pill.right,
      separated,
      you: document.querySelector("[data-testid=you-label]").textContent,
    };
  });
  if (drawFit.address !== ca || drawFit.clipped) throw new Error(`draw CA not fully visible ${JSON.stringify(drawFit)}`);
  if (drawFit.title !== ca) throw new Error(`draw CA title ${drawFit.title}`);
  if (!/left|right/i.test(drawFit.you || "")) throw new Error(`half label missing ${drawFit.you}`);
  if (!drawFit.separated) throw new Error(`player row overlaps ${JSON.stringify(drawFit)}`);
  if (drawFit.pillBottom > drawFit.boardTop - 1) throw new Error(`CA covers the canvas ${JSON.stringify(drawFit)}`);
  if (drawFit.doneBottom > drawFit.vh + 1) throw new Error(`done clipped by CA strip ${JSON.stringify(drawFit)}`);
  if (drawFit.pillRight > drawFit.vw + 1) throw new Error(`CA strip wider than the phone ${JSON.stringify(drawFit)}`);
  await page.getByTestId("done").click();
  await page.getByTestId("reveal").waitFor({ timeout: 8000 });
  const revealFit = await page.evaluate(() => {
    const pill = document.querySelector("[data-testid=ca-strip]").getBoundingClientRect();
    const card = document.querySelector("[data-testid=card]").getBoundingClientRect();
    return {
      address: document.querySelector("[data-testid=ca-strip-address]").getAttribute("data-full"),
      clipped: false,
      title: document.querySelector("[data-testid=ca-strip-address]").getAttribute("data-full"),
      pillBottom: pill.bottom,
      cardTop: card.top,
    };
  });
  if (revealFit.address !== ca || revealFit.clipped) throw new Error(`reveal CA not fully visible ${JSON.stringify(revealFit)}`);
  if (revealFit.title !== ca) throw new Error(`reveal CA title ${revealFit.title}`);
  if (revealFit.pillBottom > revealFit.cardTop - 1) throw new Error(`reveal CA overlaps the card ${JSON.stringify(revealFit)}`);
  await page.goto(`${BASE}/token`);
  await page.getByRole("heading", { name: "$HALF token" }).waitFor();
  const tokenHtml = await page.content();
  if (!tokenHtml.includes(ca)) throw new Error("token page missing the contract address");
  console.log("token ca ok");
  await context.close();
}

async function runChat(browser) {
  const left = await browser.newContext({ viewport: { width: 375, height: 667 } });
  const right = await browser.newContext({ viewport: { width: 375, height: 667 } });
  const p1 = await left.newPage();
  const p2 = await right.newPage();
  await Promise.all([p1.goto(BASE), p2.goto(BASE)]);
  await Promise.all([p1.getByTestId("start").click(), p2.getByTestId("start").click()]);
  await p1.getByTestId("role").waitFor({ timeout: 2000 });
  await p2.getByTestId("role").waitFor({ timeout: 2000 });
  await Promise.all([p1.getByTestId("done").click(), p2.getByTestId("done").click()]);
  await p1.getByTestId("chat").waitFor({ timeout: 8000 });
  await p2.getByTestId("chat").waitFor({ timeout: 8000 });
  const say = async (page, text) => {
    await page.getByTestId("chat-input").fill(text);
    await page.getByTestId("chat-input").press("Enter");
  };
  await say(p1, "nice halves");
  await p2.getByText("nice halves").waitFor({ timeout: 3000 });
  for (let i = 2; i <= 10; i++) await say(p1, `note ${i}`);
  await p1.getByText("0 left").waitFor({ timeout: 3000 });
  if (await p1.getByTestId("chat-input").isEnabled()) throw new Error("input still enabled after 10 comments");
  await say(p2, "see https://example.com");
  await p2.waitForTimeout(300);
  if (await p1.getByText("example.com").count()) throw new Error("link comment was delivered");
  const lines = await p2.getByTestId("chat-line").count();
  if (lines !== 10) throw new Error(`expected 10 lines on partner, got ${lines}`);
  await p1.getByTestId("home").click();
  await p2.getByTestId("partner-left").waitFor({ timeout: 3000 });
  if (await p2.getByTestId("chat-input").isEnabled()) throw new Error("input enabled after partner left");
  const fit = await p2.evaluate(() => {
    const reveal = document.querySelector("[data-testid=reveal]");
    const chat = document.querySelector("[data-testid=chat]").getBoundingClientRect();
    const next = document.querySelector("[data-testid=next]").getBoundingClientRect();
    const overlap = chat.top < next.bottom - 1 && next.top < chat.bottom - 1 && chat.left < next.right - 1 && next.left < chat.right - 1;
    return { overflowY: getComputedStyle(reveal).overflowY, overlap, chatTop: chat.top, nextBottom: next.bottom };
  });
  if (fit.overflowY === "hidden") throw new Error(`reveal is not scrollable ${JSON.stringify(fit)}`);
  if (fit.overlap) throw new Error(`reveal chat overlapped controls ${JSON.stringify(fit)}`);
  console.log("chat ok");
  await left.close();
  await right.close();
}

async function expectRematch(page, enabled, label) {
  const button = page.getByTestId("rematch");
  await button.waitFor({ timeout: 8000 });
  const isEnabled = await button.isEnabled();
  if (isEnabled !== enabled) throw new Error(`rematch enabled ${isEnabled}, expected ${enabled}`);
  const text = (await button.innerText()).replace(/\s+/g, " ").trim();
  if (!text.includes(label)) throw new Error(`rematch label ${text}, expected ${label}`);
}

async function pairStrangers(browser) {
  const left = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const right = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p1 = await left.newPage();
  const p2 = await right.newPage();
  await Promise.all([p1.goto(BASE), p2.goto(BASE)]);
  await Promise.all([p1.getByTestId("start").click(), p2.getByTestId("start").click()]);
  await p1.getByTestId("canvas").waitFor({ timeout: 2500 });
  await p2.getByTestId("canvas").waitFor({ timeout: 2500 });
  return { left, right, p1, p2 };
}

async function runRematchVisibility(browser) {
  {
    const { left, right, p1, p2 } = await pairStrangers(browser);
    await Promise.all([p1.getByTestId("done").click(), p2.getByTestId("done").click()]);
    await p1.getByTestId("reveal").waitFor({ timeout: 8000 });
    await expectRematch(p1, true, "Rematch");
    await expectRematch(p2, true, "Rematch");
    await p1.screenshot({ path: `${ARTIFACTS}/reveal-rematch-390.png` });
    await left.close();
    await right.close();
  }
  {
    const { left, right, p1, p2 } = await pairStrangers(browser);
    await p2.getByTestId("home").click();
    await p1.getByText("Your stranger vanished").waitFor({ timeout: 3000 });
    await p1.getByTestId("done").click();
    await p1.getByTestId("reveal").waitFor({ timeout: 8000 });
    await expectRematch(p1, false, "Partner left");
    await left.close();
    await right.close();
  }
  {
    const { left, right, p1, p2 } = await pairStrangers(browser);
    await Promise.all([p1.getByTestId("done").click(), p2.getByTestId("done").click()]);
    await p1.getByTestId("reveal").waitFor({ timeout: 8000 });
    await expectRematch(p1, true, "Rematch");
    await p2.getByTestId("home").click();
    await expectRematch(p1, false, "Partner left");
    await p1.screenshot({ path: `${ARTIFACTS}/reveal-partner-left-390.png` });
    await left.close();
    await right.close();
  }
  {
    const { left, right, p1, p2 } = await pairStrangers(browser);
    await p1.getByTestId("done").click();
    await p2.getByTestId("home").click();
    await p1.getByTestId("reveal").waitFor({ timeout: 8000 });
    await expectRematch(p1, false, "Partner left");
    await left.close();
    await right.close();
  }
  console.log("rematch button stays visible");
}

async function runFriends(browser) {
  const hostCtx = await browser.newContext({ viewport: { width: 375, height: 800 } });
  const guestCtx = await browser.newContext({ viewport: { width: 375, height: 800 } });
  const host = await hostCtx.newPage();
  const guest = await guestCtx.newPage();
  await host.goto(BASE);
  await host.getByTestId("friend").click();
  await host.getByRole("button", { name: "Create private room" }).click();
  await host.getByTestId("room-code-display").waitFor({ timeout: 2000 });
  const code = (await host.getByTestId("room-code-display").innerText()).trim();
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) throw new Error(`bad room code ${code}`);
  await guest.goto(`${BASE}/?room=${code}`);
  await host.getByTestId("role").waitFor({ timeout: 2500 });
  await guest.getByTestId("role").waitFor({ timeout: 2500 });
  const firstPrompt = (await host.getByTestId("prompt").innerText()).trim();
  const guestPrompt = (await guest.getByTestId("prompt").innerText()).trim();
  if (!firstPrompt || firstPrompt !== guestPrompt) throw new Error(`friend prompts diverged ${firstPrompt} vs ${guestPrompt}`);
  await Promise.all([host.getByTestId("done").click(), guest.getByTestId("done").click()]);
  await host.getByTestId("chat").waitFor({ timeout: 8000 });
  await guest.getByTestId("rematch").waitFor({ timeout: 8000 });
  await host.getByTestId("rematch").click();
  await host.getByText("Waiting…").waitFor({ timeout: 2000 });
  await guest.getByTestId("rematch-offer").waitFor({ timeout: 2000 });
  await guest.getByTestId("rematch").click();
  await host.getByTestId("role").waitFor({ timeout: 2500 });
  await guest.getByTestId("role").waitFor({ timeout: 2500 });
  const nextPrompt = (await host.getByTestId("prompt").innerText()).trim();
  const nextGuest = (await guest.getByTestId("prompt").innerText()).trim();
  if (!nextPrompt || nextPrompt === firstPrompt || nextPrompt !== nextGuest) {
    throw new Error(`rematch prompt ${firstPrompt} -> ${nextPrompt} / ${nextGuest}`);
  }
  await Promise.all([host.getByTestId("done").click(), guest.getByTestId("done").click()]);
  await host.getByTestId("chat").waitFor({ timeout: 8000 });
  if ((await host.getByTestId("chat-left").innerText()).trim() !== "10 left") throw new Error("chat did not reset");
  await host.getByTestId("home").click();
  await guest.getByTestId("partner-left").waitFor({ timeout: 3000 });
  if (await guest.getByTestId("rematch").isEnabled()) throw new Error("rematch still enabled after partner left");
  await guest.close();
  const stranger = await guestCtx.newPage();
  await stranger.goto(`${BASE}/?room=ZZZZZZ`);
  await stranger.getByTestId("room-error").waitFor({ timeout: 3000 });
  const note = await stranger.getByTestId("room-error").innerText();
  if (!note.includes("expired or is already full")) throw new Error(note);
  if (stranger.url().includes("room=")) throw new Error(`stale query left in ${stranger.url()}`);
  await stranger.getByTestId("start").waitFor();
  await stranger.getByTestId("friend").waitFor();
  console.log(`friends ok code=${code}`);
  await hostCtx.close();
  await guestCtx.close();
}

async function runSolo(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await page.goto(BASE);
  const soloAt = Date.now();
  await page.getByTestId("start").click();
  await page.getByTestId("role").waitFor({ timeout: 1500 });
  const soloWait = Date.now() - soloAt;
  if (soloWait < 250 || soloWait > 1000) throw new Error(`ghost fallback took ${soloWait}ms`);
  if (await page.getByText("Finding a stranger").count()) throw new Error("search screen shown");
  const role = (await page.getByTestId("role").textContent())?.trim();
  await page.getByTestId("done").click();
  await page.getByTestId("reveal").waitFor({ timeout: 8000 });
  await page.waitForTimeout(500);
  const ink = await page.getByTestId("card").evaluate((canvas, playerRole) => {
    const ctx = canvas.getContext("2d");
    const { width, height } = canvas;
    const cardH = Number(canvas.dataset.cardH);
    const frameY = Number(canvas.dataset.frameY);
    const frameH = Number(canvas.dataset.frameH);
    const y0 = Math.floor((height * frameY) / cardH);
    const y1 = Math.floor((height * (frameY + frameH)) / cardH);
    const data = ctx.getImageData(0, 0, width, height).data;
    let left = 0;
    let right = 0;
    for (let y = y0; y < y1; y += 4) {
      for (let x = 40; x < width - 40; x += 4) {
        const i = (y * width + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const paper = r > 236 && g > 230 && b > 220;
        if (paper) continue;
        if (x < width / 2) left += 1;
        else right += 1;
      }
    }
    return { left, right, playerRole };
  }, role);
  const partner = role === "left" ? ink.right : ink.left;
  if (partner < 30) throw new Error(`ghost half looks empty ${JSON.stringify(ink)}`);
  await page.screenshot({ path: `${ARTIFACTS}/solo-reveal.png` });
  console.log(`solo ok in ${soloWait}ms partnerInk=${partner}`);
  await context.close();
}

async function runDesktopLanding(browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await page.goto(BASE);
  await page.getByTestId("start").waitFor();
  const start = await page.getByTestId("start").boundingBox();
  const footer = await page.getByTestId("landing-footer").boundingBox();
  if (!start || !footer || start.y + start.height > footer.y) throw new Error("desktop landing button overlaps the footer");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${ARTIFACTS}/landing-desktop.png` });
  await context.close();
}

async function runLandingOverlap(browser) {
  const viewports = [
    { width: 1280, height: 680, name: "1280x680" },
    { width: 390, height: 560, name: "390x560" },
    { width: 390, height: 844, name: "390x844" },
    { width: 360, height: 640, name: "360x640" },
  ];
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    const page = await context.newPage();
    await page.goto(BASE);
    await page.getByTestId("landing").waitFor();
    await page.evaluate(() => document.fonts.ready);
    const report = await page.evaluate(() => {
      const landing = document.querySelector("[data-testid=landing]");
      const style = getComputedStyle(landing);
      const ids = ["landing-top", "landing-header", "landing-hero", "landing-footer"];
      const sections = ids.map((id) => {
        const rect = document.querySelector(`[data-testid=${id}]`).getBoundingClientRect();
        return { id, top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right };
      });
      const gaps = [];
      for (let i = 0; i < sections.length - 1; i += 1) {
        gaps.push({
          from: sections[i].id,
          to: sections[i + 1].id,
          gap: sections[i + 1].top - sections[i].bottom,
        });
      }
      const visible = [...landing.querySelectorAll("[data-testid]")].flatMap((el) => {
        const computed = getComputedStyle(el);
        if (computed.display === "none" || computed.visibility === "hidden") return [];
        if (computed.pointerEvents === "none") return [];
        const rect = el.getBoundingClientRect();
        if (rect.width < 1 || rect.height < 1) return [];
        return [{ el, id: el.getAttribute("data-testid"), top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right }];
      });
      const hits = [];
      for (let i = 0; i < visible.length; i += 1) {
        for (let j = i + 1; j < visible.length; j += 1) {
          const a = visible[i];
          const b = visible[j];
          if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
          const separated = a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5 || a.right <= b.left + 0.5 || b.right <= a.left + 0.5;
          if (separated) continue;
          hits.push(`${a.id} ∩ ${b.id}`);
        }
      }
      const pinned = ["landing-top", "landing-header", "landing-hero", "landing-footer", "ca-strip", "open-ribbon", "open-landing", "open-footer"]
        .flatMap((id) => {
          const el = document.querySelector(`[data-testid=${id}]`);
          if (!el) return [];
          const position = getComputedStyle(el).position;
          return position === "fixed" || position === "absolute" ? [`${id}:${position}`] : [];
        });
      return {
        overflowY: style.overflowY,
        height: style.height,
        minHeight: style.minHeight,
        gaps,
        hits,
        pinned,
        overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    if (report.pinned.length) throw new Error(`${vp.name} pinned landing chrome: ${report.pinned.join(", ")}`);
    if (report.overflowY === "hidden") throw new Error(`${vp.name} landing cannot scroll`);
    if (report.overflowX > 1) throw new Error(`${vp.name} horizontal overflow ${report.overflowX}`);
    for (const gap of report.gaps) {
      if (gap.gap < 1) throw new Error(`${vp.name} ${gap.from} overlaps ${gap.to} by ${-gap.gap}px`);
    }
    if (report.hits.length) throw new Error(`${vp.name} overlapping elements: ${report.hits.join(", ")}`);
    const gapText = report.gaps.map((gap) => `${gap.from}->${gap.to} ${gap.gap.toFixed(1)}px`).join("; ");
    console.log(`overlap ${vp.name} ${gapText}; overflowX=${report.overflowX}`);
    await context.close();
  }
}

async function runSitePages(browser) {
  const adsense = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-7906239180061611";
  const line = "google.com, pub-7906239180061611, DIRECT, f08c47fec0942fa0";
  const ads = await fetch(`${BASE}/ads.txt`);
  const adsBody = await ads.text();
  if (ads.status !== 200) throw new Error(`ads.txt status ${ads.status}`);
  if (ads.headers.get("content-type") !== "text/plain; charset=utf-8") {
    throw new Error(`ads.txt type ${ads.headers.get("content-type")}`);
  }
  if (adsBody.trim() !== line) throw new Error(`ads.txt body ${JSON.stringify(adsBody)}`);
  if (ads.headers.get("content-security-policy")) throw new Error("unexpected CSP on ads.txt");

  const home = await fetch(`${BASE}/`);
  const homeHtml = await home.text();
  assertAdsenseHead(home, homeHtml, adsense, "/");
  if (!homeHtml.includes("How it works") || !homeHtml.includes("Example prompts") || !homeHtml.includes("contact@halfandhalf.art")) {
    throw new Error("homepage HTML missing crawler-visible copy");
  }
  if (homeHtml.includes("7rBnpL5RwqKp1HFMwwMQHQsdmyeKrJVLzaYGqSNypump")) {
    throw new Error("homepage HTML still contains the contract address");
  }

  const sitemap = await fetch(`${BASE}/sitemap.xml`);
  const sitemapBody = await sitemap.text();
  if (sitemap.status !== 200) throw new Error(`sitemap status ${sitemap.status}`);
  if (!(sitemap.headers.get("content-type") || "").includes("xml")) {
    throw new Error(`sitemap type ${sitemap.headers.get("content-type")}`);
  }
  if (!sitemapBody.includes("<urlset") || !sitemapBody.includes("https://halfandhalf.art/contact")) {
    throw new Error("sitemap missing contact");
  }
  const robots = await fetch(`${BASE}/robots.txt`);
  const robotsBody = await robots.text();
  if (!robotsBody.includes("Sitemap: https://halfandhalf.art/sitemap.xml") || robotsBody.includes("Disallow:")) {
    throw new Error(`robots.txt ${JSON.stringify(robotsBody)}`);
  }

  const expect = {
    "/about": ["drawing prompts", "https://t.me/halfandhalfupdates", "https://tally.so/r/rDlJ9p", "Back to Half", "Hall of Fame"],
    "/privacy": ["https://adssettings.google.com/", "https://policies.google.com/technologies/ads", "raw IP address is not stored", "Hall of Fame"],
    "/terms": ["Acceptable use", "sexual content involving minors", "third parties", "Content rules"],
    "/contact": ["contact@halfandhalf.art", "https://t.me/halfandhalfupdates"],
    "/how-to-play": ["Draw with a Stranger", "25 seconds"],
    "/prompts": ["a cat in boots", "Example"],
    "/drawing-tips": ["fill tool", "seam"],
    "/token": ["7rBnpL5RwqKp1HFMwwMQHQsdmyeKrJVLzaYGqSNypump", "does not connect a wallet"],
  };
  for (const [path, needles] of Object.entries(expect)) {
    const res = await fetch(`${BASE}${path}`);
    const html = await res.text();
    if (res.status !== 200) throw new Error(`${path} status ${res.status}`);
    if (res.headers.get("content-type") !== "text/html; charset=utf-8") {
      throw new Error(`${path} type ${res.headers.get("content-type")}`);
    }
    assertAdsenseHead(res, html, adsense, path);
    for (const needle of needles) {
      if (!html.includes(needle)) throw new Error(`${path} missing ${needle}`);
    }
    if (html.includes("https://buymeacoffee.com/dharanshi") || html.includes("Buy me a coffee")) {
      throw new Error(`${path} still has a Buy Me a Coffee footer link`);
    }
  }

  const context = await browser.newContext({ viewport: { width: 360, height: 640 } });
  const page = await context.newPage();
  await page.goto(BASE);
  await page.getByTestId("about-link").waitFor();
  await page.getByTestId("coffee-mug").waitFor();
  const hrefs = await page.evaluate(() => {
    const coffee = document.querySelector("[data-testid=coffee-mug]");
    const mug = coffee?.querySelector("svg");
    return {
      about: document.querySelector("[data-testid=about-link]")?.getAttribute("href"),
      privacy: document.querySelector("[data-testid=privacy-link]")?.getAttribute("href"),
      terms: document.querySelector("[data-testid=terms-link]")?.getAttribute("href"),
      contact: document.querySelector("[data-testid=contact-link]")?.getAttribute("href"),
      coffee: coffee?.getAttribute("href"),
      coffeeTarget: coffee?.getAttribute("target"),
      coffeeRel: coffee?.getAttribute("rel"),
      coffeeName: coffee?.getAttribute("aria-label"),
      coffeeVisible: coffee ? coffee.getClientRects().length > 0 : false,
      coffeeHasMug: Boolean(mug),
      footerCoffee: Boolean(document.querySelector("[data-testid=coffee-link]")),
      footerCoffeeText: document.querySelector("footer")?.textContent?.includes("Buy me a coffee") ?? false,
      donate: Boolean(document.querySelector("[data-testid=donate]")),
      overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  if (hrefs.about !== "/about" || hrefs.privacy !== "/privacy" || hrefs.terms !== "/terms" || hrefs.contact !== "/contact") {
    throw new Error(`footer hrefs ${JSON.stringify(hrefs)}`);
  }
  if (
    hrefs.coffee !== "https://buymeacoffee.com/dharanshi" ||
    hrefs.coffeeTarget !== "_blank" ||
    hrefs.coffeeRel !== "noopener noreferrer" ||
    hrefs.coffeeName !== "Buy me a coffee" ||
    !hrefs.coffeeVisible ||
    !hrefs.coffeeHasMug ||
    hrefs.footerCoffee ||
    hrefs.footerCoffeeText ||
    !hrefs.donate
  ) {
    throw new Error(`coffee mug ${JSON.stringify(hrefs)}`);
  }
  const coffeeBox = await page.getByTestId("coffee-mug").boundingBox();
  const startBox = await page.getByTestId("start").boundingBox();
  const friendBox = await page.getByTestId("friend").boundingBox();
  const boardBox = await page.getByTestId("leaderboard-link").boundingBox();
  if (!coffeeBox || !startBox || !friendBox || !boardBox) throw new Error("landing coffee mug layout missing");
  const overlaps = (a, b) => !(a.y + a.height <= b.y + 0.5 || b.y + b.height <= a.y + 0.5 || a.x + a.width <= b.x + 0.5 || b.x + b.width <= a.x + 0.5);
  if (overlaps(coffeeBox, startBox) || overlaps(coffeeBox, friendBox) || overlaps(coffeeBox, boardBox)) {
    throw new Error("coffee mug covers a play control or the leaderboard");
  }
  if (hrefs.overflowX > 1) throw new Error(`footer horizontal overflow ${hrefs.overflowX}`);
  await page.getByTestId("about-link").click();
  await page.getByRole("link", { name: "← Back to Half & Half" }).waitFor();
  await page.getByRole("heading", { name: "About Half & Half" }).waitFor();
  const pageOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (pageOverflow > 1) throw new Error(`about page horizontal overflow ${pageOverflow}`);
  await page.goto(`${BASE}/privacy`);
  await page.getByRole("heading", { name: "Privacy policy" }).waitFor();
  await page.goto(`${BASE}/terms`);
  await page.getByRole("heading", { name: "Terms of use" }).waitFor();
  await page.goto(`${BASE}/contact`);
  await page.getByRole("heading", { name: "Contact" }).waitFor();
  await page.getByText("contact@halfandhalf.art").waitFor();
  console.log("ads.txt and site pages ok");
  await context.close();
}

function assertAdsenseHead(res, html, src, path) {
  const csp = res.headers.get("content-security-policy");
  if (csp && !/pagead2\.googlesyndication\.com/.test(csp)) throw new Error(`${path} CSP blocks AdSense: ${csp}`);
  const head = html.slice(0, html.toLowerCase().indexOf("</head>"));
  if (!head.includes(src) || !head.includes('crossorigin="anonymous"')) {
    throw new Error(`${path} missing AdSense head script`);
  }
}

async function assertCaStrip(page, where) {
  const ca = "7rBnpL5RwqKp1HFMwwMQHQsdmyeKrJVLzaYGqSNypump";
  const fit = await page.evaluate(() => {
    const address = document.querySelector("[data-testid=ca-strip-address]");
    const strip = document.querySelector("[data-testid=ca-strip]");
    const copy = document.querySelector("[data-testid=ca-strip-copy]");
    const pump = document.querySelector("[data-testid=ca-strip-pump]");
    const style = getComputedStyle(address);
    const box = strip.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(address);
    const text = range.getBoundingClientRect();
    const copyBox = copy.getBoundingClientRect();
    const pumpBox = pump.getBoundingClientRect();
    return {
      text: address.textContent,
      lines: address.getClientRects().length,
      overflow: address.scrollWidth > address.clientWidth + 1,
      fontSize: parseFloat(style.fontSize),
      letterSpacing: style.letterSpacing,
      transform: style.transform,
      whiteSpace: style.whiteSpace,
      right: box.right,
      left: box.left,
      height: box.height,
      vw: innerWidth,
      before: text.left - box.left,
      after: copyBox.left - text.right,
      between: pumpBox.left - copyBox.right,
      end: box.right - pumpBox.right,
    };
  });
  if (fit.text !== ca) throw new Error(`${where} strip CA ${fit.text}`);
  if (fit.lines !== 1 || fit.whiteSpace !== "nowrap") throw new Error(`${where} strip wrapped ${JSON.stringify(fit)}`);
  if (fit.overflow) throw new Error(`${where} strip clipped ${JSON.stringify(fit)}`);
  if (fit.fontSize < 9) throw new Error(`${where} strip font ${fit.fontSize}`);
  if (fit.letterSpacing !== "normal" && parseFloat(fit.letterSpacing) !== 0) throw new Error(`${where} strip tracking ${fit.letterSpacing}`);
  if (fit.transform !== "none") throw new Error(`${where} strip transform ${fit.transform}`);
  const inset = fit.vw >= 360 ? 12 : 10;
  if (fit.left < inset - 0.5 || fit.vw - fit.right < inset - 0.5) throw new Error(`${where} strip inset ${JSON.stringify(fit)}`);
  if (fit.before < 8) throw new Error(`${where} strip left pad ${JSON.stringify(fit)}`);
  if (fit.after < 8) throw new Error(`${where} strip right gap ${JSON.stringify(fit)}`);
  if (fit.between < 3.5 || fit.between > 6) throw new Error(`${where} strip button gap ${JSON.stringify(fit)}`);
  if (fit.end < 4) throw new Error(`${where} strip end pad ${JSON.stringify(fit)}`);
  if (fit.height > 36) throw new Error(`${where} strip tall ${fit.height}`);
}

async function runContractShots(browser) {
  const ca = "7rBnpL5RwqKp1HFMwwMQHQsdmyeKrJVLzaYGqSNypump";
  const widths = [
    { width: 320, height: 568 },
    { width: 360, height: 640 },
    { width: 375, height: 667 },
    { width: 390, height: 664 },
    { width: 390, height: 560 },
    { width: 430, height: 800 },
  ];
  const context = await browser.newContext({ viewport: widths[0], deviceScaleFactor: 2 });
  const page = await context.newPage();
  await page.goto(BASE);
  for (const size of widths) {
    await page.setViewportSize(size);
    await assertCaStrip(page, `landing ${size.width}`);
    const chrome = await page.evaluate(() => {
      function rect(id) {
        const el = document.querySelector(`[data-testid=${id}]`);
        if (!el) return null;
        const box = el.getBoundingClientRect();
        return { top: box.top, bottom: box.bottom, left: box.left, right: box.right };
      }
      function hit(a, b) {
        if (!a || !b) return false;
        return !(a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5 || a.right <= b.left + 0.5 || b.right <= a.left + 0.5);
      }
      const icon = rect("x-header");
      const hits = [];
      if (!icon) hits.push("missing");
      else {
        if (icon.right > innerWidth + 1 || icon.left < -1 || icon.top < -1) hits.push("offscreen");
        for (const id of ["your-flag", "online-compact", "home", "prompt-lang"]) {
          if (hit(icon, rect(id))) hits.push(id);
        }
      }
      const chip = rect("prompt-lang");
      const logo = rect("home");
      if (!chip) hits.push("chip-missing");
      else {
        if (chip.right > innerWidth + 1 || chip.left < -1) hits.push("chip-offscreen");
        for (const id of ["home", "x-header", "your-flag", "online-compact"]) {
          if (hit(chip, rect(id))) hits.push(`chip-${id}`);
        }
        const mid = (box) => (box.top + box.bottom) / 2;
        if (logo && chip.top < logo.top - 2) hits.push("header-wrap");
      }
      return { hits, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    if (chrome.hits.length) throw new Error(`${size.width} landing X icon ${JSON.stringify(chrome)}`);
    if (chrome.overflow > 1) throw new Error(`${size.width} landing overflow ${chrome.overflow}`);
  }
  await page.setViewportSize({ width: 390, height: 664 });
  const started = Date.now();
  await page.getByTestId("start").click();
  await page.getByTestId("canvas").waitFor({ timeout: 2500 });
  const wait = Date.now() - started;
  if (wait < 250 || wait > 1200) throw new Error(`contract shot match took ${wait}ms`);
  for (const size of widths) {
    await page.setViewportSize(size);
    await page.waitForTimeout(100);
    await assertCaStrip(page, `draw ${size.width}`);
    const fit = await page.evaluate(() => {
      const pill = document.querySelector("[data-testid=ca-strip]").getBoundingClientRect();
      const board = document.querySelector("[data-testid=board]").getBoundingClientRect();
      const done = document.querySelector("[data-testid=done]").getBoundingClientRect();
      const you = document.querySelector("[data-testid=you-label]").getBoundingClientRect();
      const partner = document.querySelector("[data-testid=partner-status]").getBoundingClientRect();
      const separated =
        you.bottom <= partner.top + 0.5 ||
        partner.bottom <= you.top + 0.5 ||
        you.right <= partner.left - 1 ||
        partner.right <= you.left - 1;
      function rect(id) {
        const el = document.querySelector(`[data-testid=${id}]`);
        if (!el) return null;
        const box = el.getBoundingClientRect();
        return { top: box.top, bottom: box.bottom, left: box.left, right: box.right };
      }
      function hit(a, b) {
        if (!a || !b) return false;
        return !(a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5 || a.right <= b.left + 0.5 || b.right <= a.left + 0.5);
      }
      const icon = rect("x-header");
      const hits = [];
      if (!icon) hits.push("missing");
      else {
        if (icon.right > innerWidth + 1 || icon.left < -1) hits.push("offscreen");
        for (const id of ["prompt-lang", "you-label", "partner-status", "you-flag"]) {
          if (hit(icon, rect(id))) hits.push(id);
        }
        for (const img of document.querySelectorAll("[data-testid=match-bar] img")) {
          if (hit(icon, img.getBoundingClientRect())) hits.push("flag");
        }
      }
      const swatches = [...document.querySelectorAll("[data-testid=palette] button")].map((el) => el.getBoundingClientRect());
      const palette = {
        count: swatches.length,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        off: swatches.filter((box) => box.left < -1 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1).length,
        intoCanvas: swatches.filter((box) => box.top < board.bottom - 1 && box.bottom > board.top + 1).length,
      };
      return {
        address: document.querySelector("[data-testid=ca-strip-address]").getAttribute("data-full"),
        clipped: false,
        lines: 1,
        gap: board.top - pill.bottom,
        doneBottom: done.bottom,
        vh: innerHeight,
        pillRight: pill.right,
        vw: innerWidth,
        separated,
        you: document.querySelector("[data-testid=you-label]").innerText,
        hits,
        palette,
      };
    });
    if (fit.hits.length) throw new Error(`${size.width} X icon overlap ${JSON.stringify(fit.hits)}`);
    if (fit.palette.count !== 7) throw new Error(`${size.width} palette ${fit.palette.count}`);
    if (fit.palette.overflow > 1 || fit.palette.off || fit.palette.intoCanvas) {
      throw new Error(`${size.width} palette fit ${JSON.stringify(fit.palette)}`);
    }
    if (fit.address !== ca || fit.clipped || fit.lines !== 1) throw new Error(`${size.width} draw CA ${JSON.stringify(fit)}`);
    if (fit.gap < 1) throw new Error(`${size.width} CA covers the canvas ${JSON.stringify(fit)}`);
    if (fit.doneBottom > fit.vh + 1) throw new Error(`${size.width} tools clipped ${JSON.stringify(fit)}`);
    if (fit.pillRight > fit.vw + 1) throw new Error(`${size.width} CA wider than the phone ${JSON.stringify(fit)}`);
    if (!fit.separated || !/left|right/i.test(fit.you || "")) throw new Error(`${size.width} player row ${JSON.stringify(fit)}`);
    if (size.width === 320) await page.screenshot({ path: `${ARTIFACTS}/draw-320.png` });
    if (size.width === 375) await page.screenshot({ path: `${ARTIFACTS}/draw-375.png` });
  }
  await page.setViewportSize({ width: 390, height: 664 });
  await page.getByTestId("done").click();
  await page.getByTestId("reveal").waitFor({ timeout: 8000 });
  await page.waitForTimeout(400);
  const reveal = await page.evaluate(() => {
    const pill = document.querySelector("[data-testid=ca-strip]").getBoundingClientRect();
    const card = document.querySelector("[data-testid=card]").getBoundingClientRect();
    return { gap: card.top - pill.bottom, pillTop: pill.top, vh: innerHeight };
  });
  if (reveal.gap < 1) throw new Error(`390 reveal CA overlaps the card ${JSON.stringify(reveal)}`);
  if (reveal.pillTop < 0 || reveal.pillTop > reveal.vh) throw new Error(`390 CA not in the screenshot ${JSON.stringify(reveal)}`);
  await page.screenshot({ path: `${ARTIFACTS}/reveal-390.png` });
  console.log("contract address visible at 320–430");
  await context.close();
}

async function runLeaderboardAndLang(browser) {
  const psFlag = await fetch(`${BASE}/flags/ps.svg`);
  if (psFlag.status !== 200) throw new Error(`ps flag status ${psFlag.status}`);
  if (!(psFlag.headers.get("content-type") || "").includes("svg")) throw new Error(`ps flag type ${psFlag.headers.get("content-type")}`);
  if (!(await psFlag.text()).includes("<svg")) throw new Error("ps flag is not svg");
  const saFlag = await fetch(`${BASE}/flags/sa.svg`);
  if (saFlag.status !== 200) throw new Error(`sa flag status ${saFlag.status}`);
  const ico = await fetch(`${BASE}/favicon.ico`, { method: "HEAD" });
  if (ico.status !== 200) throw new Error(`favicon.ico status ${ico.status}`);
  const icoType = ico.headers.get("content-type") || "";
  if (!icoType.includes("icon")) throw new Error(`favicon content-type ${icoType}`);
  const robots = await fetch(`${BASE}/robots.txt`);
  const robotsText = await robots.text();
  if (/disallow:\s*\/favicon/i.test(robotsText)) throw new Error("robots blocks favicon");
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await page.goto(BASE);
  const href = await page.getByTestId("leaderboard-link").getAttribute("href");
  if (href !== "/leaderboard") throw new Error(`landing leaderboard href ${href}`);
  if (await page.getByTestId("flag-button").count()) throw new Error("country picker is still on the landing page");
  const follow = page.getByTestId("follow-x");
  if ((await follow.getAttribute("href")) !== "https://x.com/halfandhalfart") throw new Error("follow href");
  if ((await follow.getAttribute("target")) !== "_blank") throw new Error("follow target");
  if (!(await follow.getAttribute("rel"))?.includes("noopener")) throw new Error("follow rel");
  if (!(await follow.innerText()).includes("Follow @halfandhalfart on X")) throw new Error("follow label");
  const headerX = page.getByTestId("x-header");
  if ((await headerX.getAttribute("href")) !== "https://x.com/halfandhalfart") throw new Error("header x href");
  if ((await headerX.getAttribute("target")) !== "_blank") throw new Error("header x target");
  if (!(await headerX.getAttribute("rel"))?.includes("noopener")) throw new Error("header x rel");
  const slot = await page.getByTestId("sponsor-slot").getAttribute("href");
  if (slot !== "/sponsor") throw new Error(`sponsor slot href ${slot}`);
  const placements = await page.evaluate(() => document.body.innerText);
  if (placements.includes("Your Brand") || placements.includes("Featured:") || placements.includes("Sponsored")) {
    throw new Error("sponsor placements still visible");
  }
  await page.getByTestId("start").click();
  await page.getByTestId("canvas").waitFor({ timeout: 2500 });
  if (await page.getByTestId("leaderboard-link").count()) throw new Error("leaderboard link on the drawing screen");
  if (await page.getByTestId("x-follow-card").count()) throw new Error("follow card during drawing");
  const drawingPrompt = (await page.getByTestId("prompt").innerText()).trim();
  if (!/^Draw\b/.test(drawingPrompt) || drawingPrompt.includes("\n")) throw new Error(`prompt not English ${drawingPrompt}`);
  await page.getByTestId("done").click();
  await page.getByTestId("reveal").waitFor({ timeout: 8000 });
  if ((await page.getByTestId("leaderboard-link").getAttribute("href")) !== "/leaderboard") {
    throw new Error("reveal missing leaderboard link");
  }
  const updates = page.getByTestId("follow-updates");
  if ((await updates.getAttribute("href")) !== "https://x.com/halfandhalfart") throw new Error("updates href");
  if ((await updates.getAttribute("target")) !== "_blank") throw new Error("updates target");
  if (!(await updates.getAttribute("rel"))?.includes("noopener")) throw new Error("updates rel");
  if (!(await updates.innerText()).includes("halfandhalfart")) throw new Error("updates label");
  await page.getByTestId("x-follow-card").waitFor();
  if (!(await page.getByTestId("x-follow-card").innerText()).includes("Follow @halfandhalfart for updates & new prompts")) {
    throw new Error("follow card copy");
  }
  if ((await page.getByTestId("x-follow-card-link").getAttribute("target")) !== "_blank") throw new Error("card target");
  if (!(await page.getByTestId("x-follow-card-link").getAttribute("rel"))?.includes("noopener")) throw new Error("card rel");
  await page.getByTestId("x-follow-dismiss").click();
  await page.getByTestId("x-follow-card").waitFor({ state: "hidden" });
  await page.getByTestId("next").click();
  await page.getByTestId("prompt").waitFor({ timeout: 2500 });
  if (await page.getByTestId("x-follow-card").count()) throw new Error("follow card during the next drawing");
  await page.getByTestId("done").click();
  await page.getByTestId("reveal").waitFor({ timeout: 8000 });
  if (await page.getByTestId("x-follow-card").count()) throw new Error("follow card showed again");

  async function drawIn(lang, country) {
    const shot = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: lang,
      extraHTTPHeaders: { "cf-ipcountry": country, "accept-language": lang },
    });
    await shot.addInitScript((code) => localStorage.setItem("hh-lang", code), lang);
    const view = await shot.newPage();
    await view.goto(BASE);
    await view.getByTestId("start").click();
    await view.getByTestId("prompt").waitFor({ timeout: 2500 });
    await view.waitForTimeout(300);
    if (await view.getByTestId("x-follow-card").count()) throw new Error(`${lang} follow card during drawing`);
    if (await view.getByTestId("lang-toggle").count()) throw new Error(`${lang} language toggle still shown`);
    const shown = (await view.getByTestId("prompt").innerText()).trim();
    if (!/^Draw\b/.test(shown) || shown.includes("\n")) throw new Error(`${lang} prompt not English ${shown}`);
    if ((await view.getByTestId("done").innerText()).trim() !== "Done") throw new Error(`${lang} done label`);
    const srcs = await view.locator("[data-testid=match-bar] img").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("src")));
    if (!srcs.includes(`/flags/${country.toLowerCase()}.svg`)) throw new Error(`${lang} flag imgs ${JSON.stringify(srcs)}`);
    if ((await view.getByTestId("x-header").getAttribute("target")) !== "_blank") throw new Error(`${lang} header target`);
    if (!(await view.getByTestId("x-header").getAttribute("rel"))?.includes("noopener")) throw new Error(`${lang} header rel`);
    await shot.close();
  }
  await drawIn("ja-JP", "JP");
  await drawIn("ar", "SA");

  const broken = await browser.newContext({
    viewport: { width: 375, height: 667 },
    extraHTTPHeaders: { "cf-ipcountry": "SA" },
  });
  await broken.route("**/flags/sa.svg", (route) => route.abort());
  const brokenPage = await broken.newPage();
  await brokenPage.goto(BASE);
  await brokenPage.getByTestId("start").click();
  await brokenPage.getByTestId("you-flag").waitFor({ timeout: 2500 });
  await brokenPage.waitForTimeout(300);
  const fallback = (await brokenPage.getByTestId("you-flag").innerText()).trim();
  if (fallback !== "SA") throw new Error(`flag fallback ${fallback}`);
  await broken.close();

  const board = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const boardPage = await board.newPage();
  const pair = async (leftCountry, rightCountry) => {
    const open = (country, ua) =>
      new Promise((resolve, reject) => {
        const socket = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, {
          headers: { "cf-ipcountry": country, "user-agent": ua },
        });
        socket.on("message", (data) => {
          const text = String(data);
          if (text.includes('"type":"welcome"')) socket.send(JSON.stringify({ type: "queue" }));
          if (text.includes('"type":"matched"')) socket.send(JSON.stringify({ type: "done" }));
          if (text.includes('"type":"reveal"')) resolve(socket);
        });
        socket.once("error", reject);
      });
    const [left, right] = await Promise.all([
      open(leftCountry, `board-${leftCountry}-a`),
      open(rightCountry, `board-${rightCountry}-b`),
    ]);
    left.close();
    right.close();
  };
  await pair("NP", "JP");
  await pair("NP", "BR");
  await page.goto(BASE);
  await page.getByTestId("friend").waitFor();
  await page.waitForFunction(() => document.body.innerText.includes("Nepal"));
  if ((await page.locator("body").innerText()).includes("नेपाल")) throw new Error("landing translated Nepal");
  const podiumSrc = await page.locator("[data-testid=leaderboard-link] img").first().getAttribute("src");
  if (!/^\/flags\/[a-z]{2}\.svg$/.test(podiumSrc || "")) throw new Error(`podium flag ${podiumSrc}`);
  const fold = await page.evaluate(() => {
    const friend = document.querySelector("[data-testid=friend]");
    return { bottom: friend ? friend.getBoundingClientRect().bottom : 9999, vh: window.innerHeight };
  });
  if (fold.bottom > fold.vh) throw new Error(`friend button below the fold ${JSON.stringify(fold)}`);
  await page.screenshot({ path: `${ARTIFACTS}/landing-390.png`, fullPage: true });
  await boardPage.goto(`${BASE}/leaderboard`);
  await boardPage.getByRole("heading", { name: "Country leaderboard" }).waitFor();
  await boardPage.waitForFunction(() => document.querySelector("img[src^='/flags/']"));
  const boardSrc = await boardPage.locator("img[src^='/flags/']").first().getAttribute("src");
  if (!/^\/flags\/[a-z]{2}\.svg$/.test(boardSrc || "")) throw new Error(`board flag ${boardSrc}`);
  const boardText = await boardPage.locator("body").innerText();
  if (!boardText.includes("Nepal")) throw new Error("leaderboard missing Nepal");
  if (boardText.includes("नेपाल")) throw new Error("leaderboard translated Nepal");
  if (/[\u{1F1E6}-\u{1F1FF}]/u.test(boardText)) throw new Error("leaderboard rendered a flag emoji");
  if (/\b1 players\b/.test(boardText)) throw new Error("leaderboard says 1 players");
  await boardPage.screenshot({ path: `${ARTIFACTS}/leaderboard-today.png`, fullPage: true });
  console.log("leaderboard and language shots ok");
  await board.close();
  await context.close();
}

async function runPromptLang(browser) {
  const context = await browser.newContext({
    viewport: { width: 375, height: 667 },
    locale: "ja-JP",
    extraHTTPHeaders: { "cf-ipcountry": "JP", "accept-language": "ja" },
  });
  const page = await context.newPage();
  await page.goto(BASE);
  await page.getByTestId("prompt-lang").waitFor();
  if (!(await page.getByTestId("prompt-lang").innerText()).includes("EN")) {
    throw new Error("prompt language was chosen from the browser");
  }
  await page.screenshot({ path: `${ARTIFACTS}/landing-375-lang-closed.png` });
  await page.getByTestId("prompt-lang").click();
  await page.getByRole("option", { name: "Bahasa Indonesia" }).waitFor();
  if ((await page.getByRole("option").count()) < 50) throw new Error("language menu is short");
  await page.getByTestId("prompt-lang-search").fill("jap");
  await page.getByRole("option", { name: "日本語" }).waitFor();
  if ((await page.getByRole("option").count()) !== 1) throw new Error("jap search was not exact");
  await page.getByTestId("prompt-lang-search").fill("日本");
  await page.getByRole("option", { name: "日本語" }).waitFor();
  if ((await page.getByRole("option").count()) !== 1) throw new Error("日本 search was not exact");
  await page.screenshot({ path: `${ARTIFACTS}/landing-375-lang-open.png` });
  await page.getByTestId("prompt-lang-search").fill("");
  await page.getByRole("option", { name: "العربية" }).click();
  if (!(await page.getByTestId("prompt-lang").innerText()).includes("AR")) throw new Error("chip did not switch to AR");
  await page.getByTestId("start").click();
  await page.getByTestId("prompt").waitFor({ timeout: 2500 });
  await page.waitForFunction(() => {
    const node = document.querySelector("[data-testid=prompt] span[lang=ar]");
    return node && /[\u0600-\u06FF]/.test(node.textContent || "");
  });
  const meta = await page.locator("[data-testid=prompt] span").nth(1).evaluate((el) => ({
    dir: el.getAttribute("dir"),
    lang: el.getAttribute("lang"),
  }));
  if (meta.dir !== "rtl" || meta.lang !== "ar") throw new Error(`arabic prompt ${JSON.stringify(meta)}`);
  if ((await page.locator("[data-testid=prompt] span").nth(0).innerText()).trim() !== "Draw") {
    throw new Error("Draw label was translated");
  }
  if ((await page.getByTestId("done").innerText()).trim() !== "Done") throw new Error("Done label was translated");
  const swatches = await page.locator("[data-testid=palette] button").count();
  if (swatches !== 7) throw new Error(`palette count ${swatches}`);
  await page.screenshot({ path: `${ARTIFACTS}/draw-palette-375.png` });
  await page.getByTestId("done").click();
  await page.getByTestId("reveal").waitFor({ timeout: 8000 });
  await page.screenshot({ path: `${ARTIFACTS}/reveal-375.png`, fullPage: true });
  const reactFit = await page.evaluate(() => {
    const column = document.querySelector("[data-testid=reveal-column]").getBoundingClientRect();
    const boxes = [...document.querySelectorAll("[data-testid^=react-]")].map((el) => el.getBoundingClientRect());
    return {
      count: boxes.length,
      off: boxes.filter((box) => box.right > column.right + 1 || box.left < column.left - 1 || box.right > innerWidth + 1 || box.left < -1).length,
    };
  });
  if (reactFit.count !== 10 || reactFit.off) throw new Error(`reactions overflow ${JSON.stringify(reactFit)}`);
  await context.close();

  const stored = await browser.newContext({ viewport: { width: 375, height: 667 }, locale: "ar-SA" });
  await stored.addInitScript(() => localStorage.setItem("hh-prompt-lang", "ja"));
  const again = await stored.newPage();
  await again.goto(BASE);
  if (!(await again.getByTestId("prompt-lang").innerText()).includes("JA")) throw new Error("stored prompt language was not restored");
  await stored.close();

  const narrow = await browser.newContext({ viewport: { width: 320, height: 568 } });
  const phone = await narrow.newPage();
  await phone.goto(BASE);
  await phone.getByTestId("prompt-lang").waitFor();
  await phone.screenshot({ path: `${ARTIFACTS}/landing-320-lang-closed.png` });
  await phone.getByTestId("prompt-lang").click();
  await phone.getByRole("option", { name: "English" }).waitFor();
  await phone.screenshot({ path: `${ARTIFACTS}/landing-320-lang-open.png` });
  const narrowFit = await phone.evaluate(() => {
    const ids = ["home", "x-header", "your-flag", "online-compact", "prompt-lang"];
    const boxes = ids.map((id) => {
      const el = document.querySelector(`[data-testid=${id}]`);
      const box = el.getBoundingClientRect();
      return { id, top: box.top, bottom: box.bottom, left: box.left, right: box.right };
    });
    const hits = [];
    const visible = boxes.filter((box) => box.right - box.left > 1 && box.bottom - box.top > 1);
    for (let i = 0; i < visible.length; i += 1) {
      for (let j = i + 1; j < visible.length; j += 1) {
        const a = visible[i];
        const b = visible[j];
        const separated = a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5 || a.right <= b.left + 0.5 || b.right <= a.left + 0.5;
        if (!separated) hits.push(`${a.id} ∩ ${b.id}`);
      }
    }
    const pills = ["your-flag", "online-compact", "prompt-lang"].map((id) => boxes.find((box) => box.id === id));
    const mids = pills.map((box) => (box.top + box.bottom) / 2);
    return {
      hits,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      wrapped: Math.max(...mids) - Math.min(...mids) > 8,
    };
  });
  if (narrowFit.hits.length || narrowFit.overflow > 1 || narrowFit.wrapped) {
    throw new Error(`320 header ${JSON.stringify(narrowFit)}`);
  }
  await narrow.close();
  console.log("prompt language ok");
}

async function runDesktopShots(browser) {
  const left = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const right = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const p1 = await left.newPage();
  const p2 = await right.newPage();
  await Promise.all([p1.goto(BASE), p2.goto(BASE)]);
  await Promise.all([p1.getByTestId("start").click(), p2.getByTestId("start").click()]);
  await p1.getByTestId("canvas").waitFor({ timeout: 2500 });
  const drawFit = await p1.evaluate(() => {
    const board = document.querySelector("[data-testid=board]").getBoundingClientRect();
    const tools = document.querySelector("[data-testid=draw-tools]").getBoundingClientRect();
    const palette = document.querySelector("[data-testid=palette]").getBoundingClientRect();
    const ids = ["ca-strip", "draw-column", "draw-tools", "palette", "done"];
    const past = ids.filter((id) => {
      const box = document.querySelector(`[data-testid=${id}]`).getBoundingClientRect();
      return box.left < -1 || box.right > innerWidth + 1;
    });
    return {
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      past,
      boardLeft: board.left,
      boardRight: board.right,
      toolsLeft: tools.left,
      toolsRight: tools.right,
      paletteLeft: palette.left,
      paletteRight: palette.right,
    };
  });
  if (drawFit.overflow > 1 || drawFit.past.length) throw new Error(`desktop draw overflow ${JSON.stringify(drawFit)}`);
  if (Math.abs(drawFit.toolsLeft - drawFit.boardLeft) > 2 || Math.abs(drawFit.toolsRight - drawFit.boardRight) > 2) {
    throw new Error(`desktop toolbar is not the canvas width ${JSON.stringify(drawFit)}`);
  }
  if (drawFit.paletteLeft < drawFit.boardLeft - 1 || drawFit.paletteRight > drawFit.boardRight + 1) {
    throw new Error(`desktop palette overhangs the canvas ${JSON.stringify(drawFit)}`);
  }
  await p1.screenshot({ path: `${ARTIFACTS}/draw-toolbar-1280.png` });
  await Promise.all([p1.getByTestId("done").click(), p2.getByTestId("done").click()]);
  await p1.getByTestId("chat").waitFor({ timeout: 8000 });
  await p1.waitForFunction(() => {
    const card = document.querySelector("[data-testid=card]");
    const chat = document.querySelector("[data-testid=chat]");
    if (!card || !chat) return false;
    return Math.abs(card.getBoundingClientRect().top - chat.getBoundingClientRect().top) <= 2;
  }, { timeout: 3000 });
  const side = await p1.evaluate(() => {
    const card = document.querySelector("[data-testid=card]").getBoundingClientRect();
    const chat = document.querySelector("[data-testid=chat]").getBoundingClientRect();
    const stage = document.querySelector("[data-testid=reveal-stage]").getBoundingClientRect();
    const column = document.querySelector("[data-testid=reveal-column]").getBoundingClientRect();
    const reactions = [...document.querySelectorAll("[data-testid^=react-]")].map((el) => el.getBoundingClientRect());
    return {
      cardTop: card.top,
      chatTop: chat.top,
      cardHeight: card.height,
      chatHeight: chat.height,
      gap: chat.left - card.right,
      stageLeft: stage.left,
      stageRight: innerWidth - stage.right,
      columnLeft: column.left,
      columnRight: column.right,
      reactionLeft: Math.min(...reactions.map((box) => box.left)),
      reactionRight: Math.max(...reactions.map((box) => box.right)),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  if (side.overflow > 1) throw new Error(`desktop reveal overflow ${JSON.stringify(side)}`);
  if (side.chatLeft < side.cardRight - 8) throw new Error(`desktop chat is not beside the card ${JSON.stringify(side)}`);
  if (Math.abs(side.chatTop - side.cardTop) > 2) throw new Error(`desktop chat top ${JSON.stringify(side)}`);
  if (Math.abs(side.chatHeight - side.cardHeight) > 2) throw new Error(`desktop chat height ${JSON.stringify(side)}`);
  if (Math.abs(side.gap - 24) > 2) throw new Error(`desktop chat gap ${JSON.stringify(side)}`);
  if (Math.abs(side.stageLeft - side.stageRight) > 2) throw new Error(`desktop reveal group is off center ${JSON.stringify(side)}`);
  if (side.reactionLeft < side.columnLeft - 1 || side.reactionRight > side.columnRight + 1) {
    throw new Error(`desktop reactions overhang the column ${JSON.stringify(side)}`);
  }
  await p1.screenshot({ path: `${ARTIFACTS}/reveal-chat-1280.png` });
  await left.close();
  await right.close();
  console.log("desktop shots ok");
}

async function runGallery(browser) {
  const landing = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await landing.newPage();
  await page.goto(BASE);
  await page.getByTestId("start").waitFor();
  await page.screenshot({ path: `${ARTIFACTS}/landing-390x844.png` });
  await page.screenshot({ path: `${ARTIFACTS}/landing-390-half-open.png` });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.screenshot({ path: `${ARTIFACTS}/landing-320.png` });
  const narrow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (narrow > 1) throw new Error(`320 landing overflow ${narrow}`);
  await landing.close();

  const draw = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const drawing = await draw.newPage();
  await drawing.goto(BASE);
  await drawing.getByTestId("start").click();
  await drawing.getByTestId("canvas").waitFor({ timeout: 2500 });
  const fit = () =>
    drawing.evaluate(() => {
      const done = document.querySelector("[data-testid=done]").getBoundingClientRect();
      const board = document.querySelector("[data-testid=board]").getBoundingClientRect();
      const prompt = document.querySelector("[data-testid=prompt]").getBoundingClientRect();
      const palette = document.querySelector("[data-testid=palette]").getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        doneBottom: done.bottom,
        boardH: board.height,
        vh: innerHeight,
        above: Math.round(board.top - prompt.bottom),
        below: Math.round(palette.top - board.bottom),
      };
    });
  let closed = await fit();
  if (closed.overflow > 1 || closed.doneBottom > closed.vh + 1 || closed.boardH < 80 || closed.above < 8 || closed.above > 20 || closed.below < 4 || closed.below > 28) {
    throw new Error(`390x844 draw fit ${JSON.stringify(closed)}`);
  }
  await drawing.screenshot({ path: `${ARTIFACTS}/draw-390x844.png` });
  await drawing.getByTestId("palette-more").click();
  const opened = await fit();
  if (opened.overflow > 1 || opened.doneBottom > opened.vh + 1) throw new Error(`390x844 tray ${JSON.stringify(opened)}`);
  await drawing.screenshot({ path: `${ARTIFACTS}/draw-390x844-tray.png` });
  await drawing.setViewportSize({ width: 375, height: 667 });
  await drawing.getByTestId("palette-more").click();
  const phone = await fit();
  if (phone.overflow > 1 || phone.doneBottom > phone.vh + 1 || phone.above < 8 || phone.above > 20 || phone.below < 4 || phone.below > 28) {
    throw new Error(`375 draw fit ${JSON.stringify(phone)}`);
  }
  await drawing.screenshot({ path: `${ARTIFACTS}/draw-375.png` });
  await drawing.setViewportSize({ width: 320, height: 568 });
  const narrowDraw = await fit();
  if (narrowDraw.overflow > 1 || narrowDraw.doneBottom > narrowDraw.vh + 1 || narrowDraw.above < 8 || narrowDraw.above > 20) {
    throw new Error(`320 draw fit ${JSON.stringify(narrowDraw)}`);
  }
  await assertCaStrip(drawing, "draw 320");
  await drawing.screenshot({ path: `${ARTIFACTS}/draw-320.png` });
  await drawing.setViewportSize({ width: 390, height: 560 });
  const squat = await fit();
  if (squat.overflow > 1 || squat.doneBottom > squat.vh + 1 || squat.boardH < 48 || squat.above < 8 || squat.above > 20 || squat.below < 4 || squat.below > 28) {
    throw new Error(`390x560 draw fit ${JSON.stringify(squat)}`);
  }
  await draw.close();

  const left = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const right = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p1 = await left.newPage();
  const p2 = await right.newPage();
  await Promise.all([p1.goto(BASE), p2.goto(BASE)]);
  await Promise.all([p1.getByTestId("start").click(), p2.getByTestId("start").click()]);
  await p1.getByTestId("canvas").waitFor({ timeout: 2500 });
  await Promise.all([p1.getByTestId("done").click(), p2.getByTestId("done").click()]);
  await p1.getByTestId("card").waitFor({ timeout: 8000 });
  await p1.waitForTimeout(400);
  const cardFit = async (label) => {
    const fit = await p1.evaluate(() => {
      const card = document.querySelector("[data-testid=card]").getBoundingClientRect();
      const next = document.querySelector("[data-testid=next]").getBoundingClientRect();
      return {
        cardRight: card.right,
        cardLeft: card.left,
        nextRight: next.right,
        nextLeft: next.left,
        vw: innerWidth,
        overflow: document.documentElement.scrollWidth - innerWidth,
      };
    });
    if (fit.overflow > 1 || fit.cardRight > fit.nextRight + 1 || fit.cardLeft < fit.nextLeft - 1 || fit.cardRight > fit.vw - 6) {
      throw new Error(`${label} reveal card ${JSON.stringify(fit)}`);
    }
  };
  await cardFit("390");
  await assertCaStrip(p1, "reveal 390");
  await p1.screenshot({ path: `${ARTIFACTS}/reveal-390x844.png` });
  await p1.setViewportSize({ width: 320, height: 700 });
  await cardFit("320");
  await assertCaStrip(p1, "reveal 320");
  await p1.screenshot({ path: `${ARTIFACTS}/reveal-320.png` });
  await p1.setViewportSize({ width: 390, height: 844 });
  await p2.getByTestId("home").click();
  await p1.getByTestId("partner-left").waitFor({ timeout: 3000 });
  await p1.screenshot({ path: `${ARTIFACTS}/reveal-partner-left.png` });
  await left.close();
  await right.close();

  const wide = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const mate = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const d1 = await wide.newPage();
  const d2 = await mate.newPage();
  await Promise.all([d1.goto(BASE), d2.goto(BASE)]);
  await Promise.all([d1.getByTestId("start").click(), d2.getByTestId("start").click()]);
  await d1.getByTestId("canvas").waitFor({ timeout: 2500 });
  await Promise.all([d1.getByTestId("done").click(), d2.getByTestId("done").click()]);
  await d1.getByTestId("chat").waitFor({ timeout: 8000 });
  await assertCaStrip(d1, "reveal 1280");
  await d1.screenshot({ path: `${ARTIFACTS}/reveal-1280.png` });
  await wide.close();
  await mate.close();

  const desk = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const home = await desk.newPage();
  await home.goto(BASE);
  await home.getByTestId("start").waitFor();
  await home.screenshot({ path: `${ARTIFACTS}/landing-1280.png` });
  await desk.close();
  console.log("gallery shots ok");
}

async function runFeatures(browser) {
  const battle = {
    phase: "live",
    copy: "A one-hour competition where countries go head-to-head. The country with the most drawings wins.",
    top: [
      { country: "JP", drawings: 4 },
      { country: "ZA", drawings: 3 },
      { country: "US", drawings: 2 },
    ],
    winner: { day: "2026-12-15", country: "ZA", drawings: 9 },
  };
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await page.route("**/api/battle", (route) => route.fulfill({ json: battle }));
  await page.goto(BASE);
  await page.getByTestId("start").click();
  await page.getByTestId("role").waitFor({ timeout: 1500 });
  await page.getByTestId("done").click();
  await page.getByTestId("reveal").waitFor({ timeout: 8000 });
  await page.getByTestId("streak").waitFor({ timeout: 3000 });
  await page.getByTestId("report").waitFor();
  if (await page.getByTestId("talk").count()) throw new Error("voice offered against the fallback partner");
  await page.screenshot({ path: `${ARTIFACTS}/reveal-390-streak-report.png` });
  await page.getByTestId("report").click();
  await page.getByTestId("report-sheet").waitFor();
  await page.screenshot({ path: `${ARTIFACTS}/report-sheet-390.png` });
  await page.getByTestId("report-sheet").getByRole("button", { name: "Close" }).click();
  await page.getByTestId("home").click();
  await page.getByTestId("landing").waitFor();
  await page.getByTestId("streak").waitFor();
  await page.getByTestId("battle-banner").waitFor();
  await page.getByTestId("hall-link").waitFor();
  await page.screenshot({ path: `${ARTIFACTS}/home-390-streak-battle.png` });
  await page.setViewportSize({ width: 320, height: 700 });
  await page.screenshot({ path: `${ARTIFACTS}/home-320.png` });
  const hall = await page.goto(`${BASE}/hall-of-fame`);
  if (!hall?.ok()) throw new Error("hall page failed");
  if (!(await page.getByRole("heading", { name: "Hall of Fame" }).count())) throw new Error("hall heading missing");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${ARTIFACTS}/hall-390.png` });
  await context.close();

  const left = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const right = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p1 = await left.newPage();
  const p2 = await right.newPage();
  await Promise.all([p1.goto(BASE), p2.goto(BASE)]);
  await Promise.all([p1.getByTestId("start").click(), p2.getByTestId("start").click()]);
  await p1.getByTestId("role").waitFor({ timeout: 1500 });
  await p2.getByTestId("role").waitFor({ timeout: 1500 });
  await Promise.all([p1.getByTestId("done").click(), p2.getByTestId("done").click()]);
  await p1.getByTestId("reveal").waitFor({ timeout: 8000 });
  await p2.getByTestId("reveal").waitFor({ timeout: 8000 });
  await p1.waitForTimeout(400);
  if (await p1.getByTestId("talk").count()) throw new Error("voice shown without TURN");
  const voiceStatus = await p1.evaluate(async () => {
    const available = await fetch("/api/voice", { cache: "no-store" });
    const ice = await fetch("/api/voice/ice", { cache: "no-store" });
    return { available: available.status, body: await available.json(), ice: ice.status };
  });
  if (voiceStatus.available !== 200 || voiceStatus.body.available !== false || voiceStatus.ice !== 503) {
    throw new Error(`voice fail-open ${JSON.stringify(voiceStatus)}`);
  }
  await left.close();
  await right.close();
  console.log("features ok");
}

function barePrompt(text) {
  return text.replace(/^Draw:?\s*/, "").replace(/\.$/, "");
}

async function squiggle(page, x0, y0, x1, y1) {
  const box = await page.getByTestId("canvas").boundingBox();
  if (!box) throw new Error("canvas missing");
  await page.mouse.move(box.x + box.width * x0, box.y + box.height * y0);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * x1, box.y + box.height * y1, { steps: 14 });
  await page.mouse.up();
}

async function waitFor(url) {
  const started = Date.now();
  while (Date.now() - started < 15000) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      /* server still booting */
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`timed out waiting for ${url}`);
}

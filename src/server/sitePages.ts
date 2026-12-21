import type { Express, Request, Response } from "express";
import { MATCH_PROMPTS } from "../shared/prompts.js";
import { SITE_HEAD } from "./head.js";
import { sendEncoded } from "./static.js";

/** Google's AdSense loader. Kept identical in index.html and these pages. */
export const ADSENSE_SCRIPT = `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-7906239180061611"
     crossorigin="anonymous"></script>`;

export const ADS_TXT = "google.com, pub-7906239180061611, DIRECT, f08c47fec0942fa0\n";

const PROMPT_COUNT = MATCH_PROMPTS.length;

const STYLE = `
:root { color-scheme: light; --paper: #f4efe4; --ink: #1a120b; --card: #fffdf8; --verm: #e23a2b; --muted: rgba(26,18,11,.68); --line: rgba(26,18,11,.14); }
* { box-sizing: border-box; }
html { overflow-x: hidden; }
body { margin: 0; background: var(--paper); color: var(--ink); font: 17px/1.65 ui-sans-serif, system-ui, sans-serif; }
a { color: inherit; }
main { max-width: 42rem; margin: 0 auto; padding: 28px 20px 72px; }
.back { display: inline-block; margin: 0 0 22px; font-size: .95rem; text-decoration: none; }
.back:hover { text-decoration: underline; text-underline-offset: 3px; }
h1 { margin: 0 0 14px; font: 700 clamp(2.15rem, 6vw, 3.4rem)/.95 ui-serif, Georgia, "Times New Roman", serif; letter-spacing: -.035em; }
h1 span { color: var(--verm); }
h2 { margin: 2rem 0 .45rem; font: 650 1.45rem/1.2 ui-serif, Georgia, "Times New Roman", serif; letter-spacing: -.02em; }
.lede { margin-top: 0; font-size: 1.08rem; color: var(--muted); }
p { margin: .7rem 0; }
ul, ol { margin: .5rem 0 0; padding-left: 1.2rem; }
li + li { margin-top: .4rem; }
.note { background: var(--card); border: 1px solid var(--line); border-radius: 18px; padding: 14px 16px; margin: 16px 0; }
.updated { margin-top: 2rem; color: var(--muted); font-size: .88rem; }
footer { margin-top: 28px; padding-top: 16px; border-top: 1px solid var(--line); color: var(--muted); font-size: .9rem; display: flex; flex-wrap: wrap; gap: .35rem .75rem; }
footer a { text-decoration: none; }
footer a:hover { color: var(--ink); }
`;

function page(title: string, description: string, path: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#F4EFE4">
<meta name="description" content="${description}">
<link rel="canonical" href="https://halfandhalf.art${path}">
<title>${title}</title>
${SITE_HEAD}
${ADSENSE_SCRIPT}
<style>${STYLE}</style>
</head>
<body>
<main>
  <a class="back" href="/">← Back to Half &amp; Half</a>
  ${body}
  <footer>
    <a href="/about">About</a>
    <a href="/privacy">Privacy</a>
    <a href="/terms">Terms</a>
    <a href="https://t.me/halfandhalfupdates">Telegram</a>
    <a href="https://buymeacoffee.com/dharanshi" target="_blank" rel="noopener noreferrer">Buy me a coffee</a>
  </footer>
</main>
</body>
</html>
`;
}

export const ABOUT_HTML = page(
  "About Half &amp; Half",
  "How Half & Half works: a 25-second blind drawing game with strangers or a friend, a large prompt bank, and no account.",
  "/about",
  `<h1>About <span>Half &amp; Half</span></h1>
  <p class="lede">Half &amp; Half is a drawing game on halfandhalf.art. Two people share one picture. Each of you draws only your half, and neither of you can see the other side until the timer runs out.</p>
  <h2>A round</h2>
  <p>You get a prompt, a blank half of the card, and 25 seconds. The seam down the middle is the only hint of the other player. Draw with the brushes, fill a shape, erase, undo, or clear your side. When the time is up, both halves are shown together as one card. If you both press Done, the reveal starts right away.</p>
  <p>After the reveal you can react with an emoji, download a PNG, or post the card. If you were paired with another person, you can also leave up to ten short notes. Messages that look like links are not delivered, so the chat stays a comment and not an address book.</p>
  <h2>Strangers and friends</h2>
  <p><strong>Draw with a Stranger</strong> puts you in a queue with whoever else is waiting. You do not make an account, and you do not pick your partner. If nobody is waiting, the round still starts after a brief moment and the other half is drawn for you, so you get a finished card instead of a spinner.</p>
  <p><strong>Play with a friend</strong> opens a private room. You get a short code and an invite link. The round begins when your friend joins. A private room can rematch, so the two of you can draw again without going back to the public queue. The room is unlisted: only someone with the code can enter, and it holds two players.</p>
  <div class="note">
    <p>Nothing here asks you to sign up. Pick a country flag if you want one on your half. That choice stays in your browser.</p>
  </div>
  <h2>The prompt bank</h2>
  <p>Live matches draw from ${PROMPT_COUNT} drawing prompts: animals in odd jobs, objects doing something they should not, small scenes you can suggest in a few strokes. The game remembers prompts you have seen recently so the next card is less likely to repeat. Simple subjects work best. Twenty-five seconds is enough for a cat in a hat, and not quite enough for a city skyline.</p>
  <h2>Tips for a good collab</h2>
  <ul>
    <li>Draw large. Tiny detail disappears when the two halves meet.</li>
    <li>Use the fill tool when you want a solid shape instead of an outline.</li>
    <li>Leave the idea readable from your side only. Your partner is inventing the other side at the same time.</li>
    <li>In a friend room, rematch if the first card is funny and you want another pass at the same person.</li>
    <li>Keep the three notes kind. There is no moderator sitting in the round with you.</li>
  </ul>
  <h2>Questions</h2>
  <p><strong>Do I need an account?</strong> No. There is no login, email, or password.</p>
  <p><strong>How long is a drawing?</strong> 25 seconds, then the reveal. If both players press Done, it ends sooner.</p>
  <p><strong>Can I save the picture?</strong> Yes. Download the PNG from the reveal screen. Posting to X is optional and leaves this site.</p>
  <p><strong>Where do the drawings go?</strong> They live in the round while you are playing. Half &amp; Half does not keep a public gallery. See the <a href="/privacy">privacy policy</a> for what is stored, and the <a href="/terms">terms of use</a> for how to play fairly.</p>
  <h2>Contact and community</h2>
  <p>Updates and questions: <a href="https://t.me/halfandhalfupdates">Telegram</a>.</p>
  <p>Want a sponsor slot on the table: <a href="https://tally.so/r/rDlJ9p">the sponsor form</a>.</p>`,
);

export const PRIVACY_HTML = page(
  "Privacy Policy — Half &amp; Half",
  "Privacy policy for halfandhalf.art: no accounts, in-memory drawing rooms, aggregate daily counts, and Google AdSense.",
  "/privacy",
  `<h1>Privacy policy</h1>
  <p class="lede">This policy describes what halfandhalf.art actually does with information when you play Half &amp; Half. It is written to match the game, not a generic template.</p>
  <p class="updated">Last updated December 13, 2026.</p>
  <h2>No account</h2>
  <p>You can play without signing up. We do not ask for your name, email address, phone number, or a password. There is no profile to edit and no friend list stored on the server.</p>
  <h2>What a live round holds</h2>
  <p>While a round is in progress, the server keeps that room in memory: the prompt, both halves of the drawing, the country flags on the card, and up to ten short comments from each person. Comments are capped in length, and anything that looks like a link is dropped.</p>
  <p>That room state is temporary. It is discarded when the round ends and the players leave, and it is not written into a drawing archive. Restarting the server clears rooms that were only in memory. If you want a copy of a card, download it yourself from the reveal screen. Sharing a card to X, or opening any other outbound link, is your choice and is handled by that other site.</p>
  <h2>On your device</h2>
  <p>If you pick a country flag, the choice is saved in this browser so the next visit can reuse it. We do not receive a separate account record of that choice. The game also remembers recent prompts in the session so it can avoid repeating them.</p>
  <h2>Country guess</h2>
  <p>The first flag we offer comes from a country header your host or network may already send (for example a CDN country code), or from your browser language if no country header is present. You can change the flag before you play. We use it to label your half of the card. We do not build a location history from it.</p>
  <h2>Daily counts</h2>
  <p>The home page and a game connection increment aggregate counters: visits, rounds played, and whether the browser looks like a phone or a desktop. To count unique visitors once per day, the server hashes the calendar date (Asia/Kathmandu), the IP address, and the user-agent, and keeps the first 16 hex characters of that SHA-256 hash in memory. The raw IP address is not stored. The hash is only there so the same visitor is not counted twice that day.</p>
  <p>The stats file saved on disk stores the totals — how many unique visitors, visits, and rounds — and does not include those hashes or raw IP addresses. Hashes still in memory are dropped when that day rolls out of a 14-day window, or when the process restarts. After a restart, the saved unique-visitor total remains and new visits are counted on top.</p>
  <h2>Advertising and Google AdSense</h2>
  <p>We use Google AdSense to show ads. Google and its partners may use cookies, mobile identifiers, and similar technologies to serve and measure ads, including ads based on your visits to this site and other sites. Those technologies are set by Google, not by a Half &amp; Half account.</p>
  <p>You can control ad personalization in <a href="https://adssettings.google.com/">Google’s Ad Settings</a>. How Google uses data for advertising is described in <a href="https://policies.google.com/technologies/ads">Google’s advertising technologies policy</a>.</p>
  <h2>Sponsors and other sites</h2>
  <p>Some placements on the game are sponsor links. Telegram, the sponsor form, pump.fun, and X are separate sites. If you follow a link, their policies apply. We do not sell personal information. We do not have accounts we could sell.</p>
  <h2>Contact</h2>
  <p>Questions about this policy: <a href="https://t.me/halfandhalfupdates">https://t.me/halfandhalfupdates</a>.</p>`,
);

export const TERMS_HTML = page(
  "Terms of Use — Half &amp; Half",
  "Terms of use for halfandhalf.art: acceptable play, drawings you make, availability, and third-party links.",
  "/terms",
  `<h1>Terms of use</h1>
  <p class="lede">These terms cover the public game at halfandhalf.art. Playing means you agree to them. If you do not, do not use the site.</p>
  <p class="updated">Last updated December 13, 2026.</p>
  <h2>The game</h2>
  <p>Half &amp; Half lets you draw one half of a card in about 25 seconds, either with a stranger in the public queue or with a friend in a private room. When the public queue is empty, the other half may be drawn for you so the card can still be revealed. We do not promise that a stranger is always waiting, that a private code stays open, or that a round will finish if a connection drops.</p>
  <h2>Acceptable use</h2>
  <p>Do not draw or write anything illegal. Do not threaten, harass, or abuse another player. Do not create or share sexual content involving minors. Do not use the three-note chat to dump slurs, scams, or anything you would not say if the other person were sitting at the same table.</p>
  <p>Do not attack the service, flood rooms, probe other people’s sessions, or use the site in a way that gets in the way of ordinary play. We may end a session that breaks these rules. There is no separate account to suspend because there are no accounts.</p>
  <h2>Your drawings</h2>
  <p>You draw your half. The other half is drawn by the other player, or filled in for you when no stranger is waiting. The reveal shows both sides together. You may download the PNG and share it. When you share a card, you are sharing the whole card, including the half you did not draw. Half &amp; Half does not claim ownership of your strokes, and we do not keep a public gallery of finished cards.</p>
  <p>You are responsible for what you draw and what you type. Do not upload or depict someone else’s private material.</p>
  <h2>Availability</h2>
  <p>The game is offered as it runs today. It can be slow, interrupted, or taken offline for a fix or a quiet period. We do not promise that a drawing will still be on the server later. Download it if you want to keep it.</p>
  <h2>Third-party links and sponsors</h2>
  <p>Sponsor placements, Telegram, the sponsor form, pump.fun, X, and Google ads are third parties. A link or an ad on the page is not a promise that we endorse everything that site says or sells. Their terms and privacy practices are their own. Advertising on the site is described in the <a href="/privacy">privacy policy</a>.</p>
  <h2>Changes</h2>
  <p>We may update these terms by editing this page. The date at the top is the current version. Continuing to play after an update means you accept the revised terms.</p>
  <h2>Contact</h2>
  <p>Questions: <a href="https://t.me/halfandhalfupdates">https://t.me/halfandhalfupdates</a>.</p>`,
);

function sendHtml(_req: Request, res: Response, html: string): void {
  sendEncoded(_req, res, html, "text/html; charset=utf-8", "public, max-age=300");
}

export function attachSitePages(app: Express): void {
  app.get("/ads.txt", (req, res) => {
    sendEncoded(req, res, ADS_TXT, "text/plain; charset=utf-8", "public, max-age=3600");
  });
  app.get("/about", (req, res) => sendHtml(req, res, ABOUT_HTML));
  app.get("/privacy", (req, res) => sendHtml(req, res, PRIVACY_HTML));
  app.get("/terms", (req, res) => sendHtml(req, res, TERMS_HTML));
}

import type { Express, Request, Response } from "express";
import { MATCH_PROMPTS } from "../shared/prompts.js";
import { SITE_HEAD } from "./head.js";
import { htmlForClient } from "./assets.js";
import { sendEncoded } from "./static.js";

/** Google's AdSense loader. Kept identical in index.html and these pages. */
export const ADSENSE_SCRIPT = `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-7906239180061611"
     crossorigin="anonymous"></script>`;

export const ADS_TXT = "google.com, pub-7906239180061611, DIRECT, f08c47fec0942fa0\n";

export const TOKEN_CA = "7rBnpL5RwqKp1HFMwwMQHQsdmyeKrJVLzaYGqSNypump";
export const CONTACT_EMAIL = "contact@halfandhalf.art";
export const TELEGRAM_URL = "https://t.me/halfandhalfupdates";

const PROMPT_COUNT = MATCH_PROMPTS.length;

const PUBLIC_PATHS = [
  "/",
  "/about",
  "/how-to-play",
  "/prompts",
  "/drawing-tips",
  "/leaderboard",
  "/hall-of-fame",
  "/contact",
  "/privacy",
  "/terms",
  "/token",
] as const;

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
code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: .92em; word-break: break-all; }
footer { margin-top: 28px; padding-top: 16px; border-top: 1px solid var(--line); color: var(--muted); font-size: .9rem; display: flex; flex-wrap: wrap; gap: .35rem .75rem; }
footer a { text-decoration: none; }
footer a:hover { color: var(--ink); }
`;

export const SITE_FOOTER = `<footer>
    <a href="/about">About</a>
    <a href="/privacy">Privacy</a>
    <a href="/terms">Terms</a>
    <a href="/contact">Contact</a>
    <a href="/how-to-play">How to play</a>
    <a href="/prompts">Prompts</a>
    <a href="/drawing-tips">Drawing tips</a>
    <a href="/leaderboard">Leaderboard</a>
    <a href="/hall-of-fame">Hall of Fame</a>
    <a href="${TELEGRAM_URL}">Telegram</a>
    <a href="/token">$HALF</a>
  </footer>`;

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
  ${SITE_FOOTER}
</main>
</body>
</html>
`;
}

export const ABOUT_HTML = page(
  "About Half &amp; Half",
  "How Half & Half works: a 25-second blind drawing game with strangers or a friend, a large prompt bank, and a daily Hall of Fame.",
  "/about",
  `<h1>About <span>Half &amp; Half</span></h1>
  <p class="lede">Half &amp; Half is a drawing game on halfandhalf.art. Two people share one picture. Each of you draws only your half, and neither of you can see the other side until the timer runs out.</p>
  <h2>A round</h2>
  <p>You get a prompt, a blank half of the card, and 25 seconds. The seam down the middle is the only hint of the other player. Draw with the brushes, fill a shape, erase, undo, or clear your side. When the time is up, both halves are shown together as one card. If you both press Done, the reveal starts right away.</p>
  <p>After the reveal you can react with an emoji, download a PNG, or post the card. If you were paired with another person, you can also leave up to ten short notes. Messages that look like links are not delivered, so the chat stays a comment and not an address book.</p>
  <h2>Strangers and friends</h2>
  <p><strong>Draw with a Stranger</strong> puts you in a queue with whoever else is waiting. You do not need an account, and you do not pick your partner. If nobody is waiting, the round still starts after a brief moment and the other half is drawn for you, so you get a finished card instead of a spinner.</p>
  <p><strong>Play with a friend</strong> opens a private room. You get a short code and an invite link. The round begins when your friend joins. A private room can rematch, so the two of you can draw again without going back to the public queue. The room is unlisted: only someone with the code can enter, and it holds two players.</p>
  <div class="note">
    <p>Play is free without an account. Login is optional and only saves your streak and rounds. Pick a country flag if you want one on your half. That choice stays in your browser.</p>
  </div>
  <h2>The prompt bank</h2>
  <p>Live matches draw from ${PROMPT_COUNT} drawing prompts: animals in odd jobs, objects doing something they should not, small scenes you can suggest in a few strokes. The game remembers prompts you have seen recently so the next card is less likely to repeat. Simple subjects work best. Twenty-five seconds is enough for a cat in a hat, and not quite enough for a city skyline.</p>
  <h2>Tips for a good collab</h2>
  <ul>
    <li>Draw large. Tiny detail disappears when the two halves meet.</li>
    <li>Use the fill tool when you want a solid shape instead of an outline.</li>
    <li>Leave the idea readable from your side only. Your partner is inventing the other side at the same time.</li>
    <li>In a friend room, rematch if the first card is funny and you want another pass at the same person.</li>
    <li>Keep the ten notes kind. Use Report on the reveal screen if a drawing or a player breaks the <a href="/terms">content rules</a>.</li>
  </ul>
  <h2>Hall of Fame and leaderboard</h2>
  <p>Most finished cards stay on the server only for a short time, long enough for reactions and a possible crown. At the end of each UTC day, the most-reacted drawing of that day can take a permanent spot in the <a href="/hall-of-fame">Hall of Fame</a>. The <a href="/leaderboard">country leaderboard</a> counts finished drawings. Those two pages are the public record. There is no gallery of every round.</p>
  <h2>Questions</h2>
  <p><strong>Do I need an account?</strong> No. Play is free without one. Login is optional if you want your streak and rounds saved.</p>
  <p><strong>How long is a drawing?</strong> 25 seconds, then the reveal. If both players press Done, it ends sooner.</p>
  <p><strong>Can I save the picture?</strong> Yes. Download the PNG from the reveal screen. Posting to X is optional and leaves this site.</p>
  <p><strong>Where do the drawings go?</strong> A live round is temporary. Recent cards can stay on the server so people can react. The Hall of Fame keeps the crowned drawing of the day. See the <a href="/privacy">privacy policy</a> for what is stored, and the <a href="/terms">terms of use</a> for how to play fairly.</p>
  <h2>Contact and community</h2>
  <p>Email <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a> or write on <a href="${TELEGRAM_URL}">Telegram</a>. The <a href="/contact">contact page</a> has both.</p>
  <p>Want a sponsor slot on the table: <a href="https://tally.so/r/rDlJ9p">the sponsor form</a>.</p>
  <p>Guides: <a href="/how-to-play">How to play</a>, <a href="/prompts">example prompts</a>, and <a href="/drawing-tips">drawing tips</a>.</p>`,
);

export const HOW_TO_PLAY_HTML = page(
  "How to play — Half &amp; Half",
  "How to play Half & Half: queue with a stranger or a friend, draw your half in 25 seconds, then see the joined card.",
  "/how-to-play",
  `<h1>How to <span>play</span></h1>
  <p class="lede">Half &amp; Half is a short drawing round. You make one half of a picture. Someone else makes the other half. The fun is seeing how the two sides meet.</p>
  <h2>Start a round</h2>
  <p>Open the <a href="/">home page</a> and press Draw with a Stranger. You join a public queue. You do not pick the other player, and you do not need an account. If a second person is waiting, you are paired at once. If nobody is waiting, the round still starts after a brief moment and the empty half is drawn for you, so you still leave with a finished card. Login is optional and only saves your streak and rounds.</p>
  <p>Play with a Friend is the private path. You get a short room code and an invite link. Send that link to one person. The round begins when they join. Only someone with the code can enter. After the reveal, a friend room can rematch without sending you back to the public queue.</p>
  <h2>During the 25 seconds</h2>
  <p>You see the prompt, your half of the canvas, and a timer. The other half stays hidden. Draw large shapes first. A readable silhouette beats a tiny, careful sketch when the clock is short. You can change ink, fill a closed shape, erase, undo, or clear your side and start again. Press Done if you finish early. If both players press Done, the reveal starts before the timer ends.</p>
  <h2>The reveal</h2>
  <p>When time is up, both halves appear as one card. You can react with an emoji, download a PNG, or share the card. If you played with another person, a small chat opens. Each of you may send up to ten short notes. Links are not delivered.</p>
  <p>If a drawing or a player should not stay in the round, use Report on the reveal screen. Three separate reports hide a drawing from public community views, including the Hall of Fame.</p>
  <h2>After the round</h2>
  <p>The country <a href="/leaderboard">leaderboard</a> counts finished drawings. The <a href="/hall-of-fame">Hall of Fame</a> keeps the most-reacted drawing of each day. Read <a href="/drawing-tips">drawing tips</a> if you want a stronger half next time, or browse <a href="/prompts">example prompts</a> to see the kind of subjects the game uses.</p>
  <h2>A fair table</h2>
  <p>Do not draw illegal or sexual content, and do not harass the other player. The full list is in the <a href="/terms">terms of use</a>. Questions go to <a href="/contact">Contact</a>.</p>`,
);

export const PROMPTS_HTML = page(
  "Example prompts — Half &amp; Half",
  "Example Half & Half drawing prompts: short subjects that work when two people each draw half a card in 25 seconds.",
  "/prompts",
  `<h1>Example <span>prompts</span></h1>
  <p class="lede">Live matches draw from ${PROMPT_COUNT} prompts. The lines below are examples of the kind of subject that fits a 25-second half. They are not a full dump of the bank, and they are not a record of past winners.</p>
  <h2>Why the prompts stay short</h2>
  <p>Each prompt is a few words on purpose. You only see your half of the card, so the subject has to be guessable from a handful of strokes. A cat in boots can survive a messy seam. A crowded city cannot. The game also remembers prompts you have seen recently, so the next card is less likely to repeat.</p>
  <h2>Animals with a job or a costume</h2>
  <ul>
    <li>a cat in boots</li>
    <li>a dog on a skateboard</li>
    <li>a frog in a tuxedo</li>
    <li>a penguin eating spaghetti</li>
    <li>a llama in pajamas</li>
    <li>a crab playing drums</li>
    <li>a bear on a bicycle</li>
    <li>a fox stealing socks</li>
  </ul>
  <h2>Small scenes</h2>
  <ul>
    <li>a lighthouse in a storm</li>
    <li>a castle made of cake</li>
    <li>a haunted teacup shop</li>
    <li>a tiny library on wheels</li>
    <li>a mushroom cottage</li>
    <li>a playground on the moon</li>
    <li>a teapot pouring stars</li>
    <li>a house with chicken legs</li>
  </ul>
  <h2>How to use a prompt</h2>
  <p>Read the whole line, then pick the one shape that makes the idea obvious. If the prompt is a penguin eating spaghetti, the penguin matters more than every noodle. Leave room at the seam. Your partner is solving the same line from the other side, and the two halves will not line up like a planned mural.</p>
  <p>You can change the prompt language chip in the game if you want the same English prompt shown in another language. The site itself stays in English unless you choose otherwise. Country is used for the flag on your half, not to pick a language for you.</p>
  <p>When you are ready, start a round from the <a href="/">home page</a>. For the drawing tools, see <a href="/how-to-play">How to play</a> and <a href="/drawing-tips">drawing tips</a>.</p>`,
);

export const DRAWING_TIPS_HTML = page(
  "Drawing tips — Half &amp; Half",
  "Drawing tips for Half & Half: large shapes, a readable silhouette, the fill tool, and a kind reveal.",
  "/drawing-tips",
  `<h1>Drawing <span>tips</span></h1>
  <p class="lede">Twenty-five seconds is enough to make a half that reads, and not enough to finish a detailed illustration. These notes are about that clock, not about becoming a different kind of artist.</p>
  <h2>Draw the idea, not the decoration</h2>
  <p>Start with the largest shape that names the prompt. A round body and two ears can be a cat before you add whiskers. If you spend the first ten seconds on eyelashes, the other player will reveal a finished half next to a sketch that never found its outline.</p>
  <h2>Use the fill tool</h2>
  <p>An outline on a cream canvas can disappear at phone size. Close a shape, then fill it. A solid colour reads faster than a careful hatch. The eraser and undo are there if the fill spills. Clearing the half is allowed; you still have whatever time remains.</p>
  <h2>Leave the seam alone</h2>
  <p>The middle of the card is a hard edge. Strokes that depend on crossing that edge will be cut. Keep the subject inside your half, and let the join be a surprise. That surprise is the game. Trying to guess the other player’s plan usually wastes the clock.</p>
  <h2>Think about the reveal, not a contest</h2>
  <p>You are not scored on realism. After the card appears, other people can react. The Hall of Fame keeps the most-reacted drawing of the day, not the most polished one. A funny mismatch often travels further than two halves that tried to draw the same pose.</p>
  <h2>Keep the notes short and kind</h2>
  <p>If you played with another person, you may send up to ten short notes after the reveal. Treat them as a comment on the card. Do not paste links, slurs, or anything you would not say at the same table. If a drawing or a message is abusive, use Report. The <a href="/terms">terms of use</a> list the content rules.</p>
  <h2>Play again while the idea is warm</h2>
  <p>A friend room can rematch. The public queue can start another stranger round. Either way, the next prompt will be different. For the steps of a round, read <a href="/how-to-play">How to play</a>. For sample subjects, see the <a href="/prompts">prompt list</a>.</p>`,
);

export const CONTACT_HTML = page(
  "Contact — Half &amp; Half",
  "Contact Half & Half by email at contact@halfandhalf.art or on Telegram.",
  "/contact",
  `<h1>Contact</h1>
  <p class="lede">Half &amp; Half is a small drawing game. There is no account desk and no ticket number. Use email or Telegram if you need a person to read a question, a privacy request, or a report that the in-game Report button cannot cover.</p>
  <h2>Email</h2>
  <p>Write to <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>. That mailbox is the address for the site. Include the page you were on, and if you are writing about a drawing, the prompt and the approximate time of the round. Do not send passwords. The game does not use them.</p>
  <h2>Telegram</h2>
  <p>Updates and a public channel live at <a href="${TELEGRAM_URL}">${TELEGRAM_URL}</a>. Telegram is a separate site. Their rules apply once you leave halfandhalf.art.</p>
  <h2>Reports inside the game</h2>
  <p>On a reveal, and on each Hall of Fame card, Report sends a note to the site. Three reports from different people hide that drawing from public community views. Email is the better path if you cannot use that button, or if the issue is about the site itself rather than one card.</p>
  <h2>Sponsors</h2>
  <p>Sponsor slots use <a href="https://tally.so/r/rDlJ9p">the sponsor form</a>, not the contact mailbox.</p>
  <p>Policies: <a href="/privacy">Privacy</a> and <a href="/terms">Terms</a>.</p>`,
);

export const TOKEN_HTML = page(
  "$HALF token — Half &amp; Half",
  "The official $HALF token contract address for Half & Half on pump.fun. This page does not connect a wallet.",
  "/token",
  `<h1>$HALF <span>token</span></h1>
  <p class="lede">This page lists the official $HALF contract address. Half &amp; Half does not connect a wallet, and it does not ask you to buy anything in order to play.</p>
  <div class="note">
    <p><strong>Contract address</strong></p>
    <p><code id="token-ca">${TOKEN_CA}</code></p>
    <p><a href="https://pump.fun/coin/${TOKEN_CA}" target="_blank" rel="noopener noreferrer">View $HALF on pump.fun</a></p>
  </div>
  <p>Copy the address only from this page or from the pump.fun listing above. Other addresses are not the Half &amp; Half token. Playing the drawing game does not require a token, a wallet, or a purchase.</p>
  <p>pump.fun is a separate site. If you open that link, their terms and privacy practices apply. Questions about the game itself belong on the <a href="/contact">contact page</a>.</p>`,
);

export const PRIVACY_HTML = page(
  "Privacy Policy — Half &amp; Half",
  "Privacy policy for halfandhalf.art: optional accounts, temporary drawing rooms, Hall of Fame cards, aggregate daily counts, and Google AdSense.",
  "/privacy",
  `<h1>Privacy policy</h1>
  <p class="lede">This policy describes what halfandhalf.art actually does with information when you play Half &amp; Half. It is written to match the game, not a generic template.</p>
  <p class="updated">Last updated December 23, 2026.</p>
  <h2>Optional account</h2>
  <p>Play is free without an account. If you choose to save a streak and rounds, you can sign up with Google or with an email address and password. Email signup sends a one-time code to verify the address before the account can sign in. We store the email, a password hash when you use a password, a Google account id when you use Google, and the saved streak and round count. We do not store the password or the one-time code itself. The session cookie is HttpOnly. Account emails are not shown on public pages. If you write to ${CONTACT_EMAIL}, that message lives in the mailbox.</p>
  <h2>What a live round holds</h2>
  <p>While a round is in progress, the server keeps that room in memory: the prompt, both halves of the drawing, the country flags on the card, and up to ten short comments from each person. Comments are capped in length, and anything that looks like a link is dropped.</p>
  <p>Room state for an ordinary round is temporary. It is discarded when the round ends and the players leave. Restarting the server clears rooms that were only in memory. If you want a copy of a card, download it yourself from the reveal screen. Sharing a card to X, or opening any other outbound link, is your choice and is handled by that other site.</p>
  <h2>Community cards, reactions, and the Hall of Fame</h2>
  <p>After a reveal, the site can keep a small card image, the prompt, the two country flags, and emoji reaction counts so other people can react and so a daily winner can be chosen. Those recent drawings are capped. Older ordinary cards drop off that list.</p>
  <p>The Hall of Fame is different. At the end of each UTC day, the most-reacted drawing of that day can be stored permanently with its prompt, flags, reaction count, and card image. That is a public page of crowned cards, not a gallery of every round. A drawing hidden after reports is removed from that public view.</p>
  <h2>Reports</h2>
  <p>If you report a drawing, the server stores the drawing id, the reason, a reporter id kept in your browser, and the time. Reports are used to hide a drawing after three reports from different people and to review abuse. They are not shown on the public pages.</p>
  <h2>On your device</h2>
  <p>If you pick a country flag, the choice is saved in this browser so the next visit can reuse it. We do not receive a separate account record of that choice. The game also remembers recent prompts in the session so it can avoid repeating them. A reporter id is stored in the browser so the same person cannot flood reports.</p>
  <h2>Country guess</h2>
  <p>The first flag we offer comes from a country header your host or network may already send (for example a CDN country code), or from your browser language if no country header is present. You can change the flag before you play. We use it to label your half of the card. We do not build a location history from it. The site language stays English unless you change the prompt language chip yourself. We do not switch the site language from your country.</p>
  <h2>Daily counts</h2>
  <p>The home page and a game connection increment aggregate counters: visits, rounds played, and whether the browser looks like a phone or a desktop. To count unique visitors once per day, the server hashes the calendar date (Asia/Kathmandu), the IP address, and the user-agent, and keeps the first 16 hex characters of that SHA-256 hash in memory. The raw IP address is not stored. The hash is only there so the same visitor is not counted twice that day.</p>
  <p>The stats file saved on disk stores the totals — how many unique visitors, visits, and rounds — and does not include those hashes or raw IP addresses. Hashes still in memory are dropped when that day rolls out of a 14-day window, or when the process restarts. After a restart, the saved unique-visitor total remains and new visits are counted on top.</p>
  <h2>Advertising and Google AdSense</h2>
  <p>We use Google AdSense to show ads. Google and its partners may use cookies, mobile identifiers, and similar technologies to serve and measure ads, including ads based on your visits to this site and other sites. Those technologies are set by Google, not by a Half &amp; Half account. The AdSense script is on the pages. Auto ads placement, including any exclusion of game screens, is controlled in the AdSense dashboard when that product is in use.</p>
  <p>You can control ad personalization in <a href="https://adssettings.google.com/">Google’s Ad Settings</a>. How Google uses data for advertising is described in <a href="https://policies.google.com/technologies/ads">Google’s advertising technologies policy</a>.</p>
  <h2>Sponsors and other sites</h2>
  <p>Some placements on the game are sponsor links. Telegram, the sponsor form, pump.fun, X, and Google sign-in are separate sites. If you follow a link or use Google sign-in, their policies apply. We do not sell personal information.</p>
  <h2>Contact</h2>
  <p>Questions about this policy: <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a> or <a href="${TELEGRAM_URL}">${TELEGRAM_URL}</a>. See also the <a href="/contact">contact page</a>.</p>`,
);

export const TERMS_HTML = page(
  "Terms of Use — Half &amp; Half",
  "Terms of use for halfandhalf.art: acceptable play, content rules, drawings you make, the Hall of Fame, and third-party links.",
  "/terms",
  `<h1>Terms of use</h1>
  <p class="lede">These terms cover the public game at halfandhalf.art. Playing means you agree to them. If you do not, do not use the site.</p>
  <p class="updated">Last updated December 22, 2026.</p>
  <h2>The game</h2>
  <p>Half &amp; Half lets you draw one half of a card in about 25 seconds, either with a stranger in the public queue or with a friend in a private room. When the public queue is empty, the other half may be drawn for you so the card can still be revealed. We do not promise that a stranger is always waiting, that a private code stays open, or that a round will finish if a connection drops.</p>
  <h2>Acceptable use</h2>
  <p>Do not draw or write anything illegal. Do not threaten, harass, or abuse another player. Do not create or share sexual content involving minors. Do not use the ten-note chat to dump slurs, scams, or anything you would not say if the other person were sitting at the same table.</p>
  <p>Do not attack the service, flood rooms, probe other people’s sessions, or use the site in a way that gets in the way of ordinary play. We may end a session that breaks these rules, and we may close an optional account used for abuse.</p>
  <h2>Content rules</h2>
  <p>Drawings, notes, and reports must follow these rules:</p>
  <ul>
    <li>No sexual content, and no sexual content involving minors.</li>
    <li>No hate, harassment, threats, or graphic violence aimed at a person or a group.</li>
    <li>No illegal activity, scams, or attempts to collect someone else’s private information.</li>
    <li>No spam, malware, or drawings that are only an advertisement or a link.</li>
    <li>No impersonation of another player or of the site.</li>
  </ul>
  <p>Use Report on the reveal screen or on a Hall of Fame card if you see a drawing that breaks these rules. Three reports from different people hide that drawing from public community views, including the Hall of Fame. You can also write to <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.</p>
  <h2>Your drawings</h2>
  <p>You draw your half. The other half is drawn by the other player, or filled in for you when no stranger is waiting. The reveal shows both sides together. You may download the PNG and share it. When you share a card, you are sharing the whole card, including the half you did not draw. Half &amp; Half does not claim ownership of your strokes.</p>
  <p>Most cards are kept only briefly so reactions can be counted. The most-reacted drawing of each UTC day can be stored in the public Hall of Fame. That page is a daily crown, not a gallery of every finished card. We may hide or remove a card that breaks these terms.</p>
  <p>You are responsible for what you draw and what you type. Do not upload or depict someone else’s private material.</p>
  <h2>Availability</h2>
  <p>The game is offered as it runs today. It can be slow, interrupted, or taken offline for a fix or a quiet period. Ordinary round data may not still be on the server later. Download a card if you want to keep it. Hall of Fame cards can remain until they are removed.</p>
  <h2>Third-party links and sponsors</h2>
  <p>Sponsor placements, Telegram, the sponsor form, pump.fun, X, and Google ads are third parties. A link or an ad on the page is not a promise that we endorse everything that site says or sells. Their terms and privacy practices are their own. Advertising on the site is described in the <a href="/privacy">privacy policy</a>. The $HALF contract address is listed on the <a href="/token">token page</a>. The game does not connect a wallet.</p>
  <h2>Changes</h2>
  <p>We may update these terms by editing this page. The date at the top is the current version. Continuing to play after an update means you accept the revised terms.</p>
  <h2>Contact</h2>
  <p>Questions: <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a> or <a href="${TELEGRAM_URL}">${TELEGRAM_URL}</a>.</p>`,
);

export const SITEMAP_XML = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${PUBLIC_PATHS.map((path) => `  <url><loc>https://halfandhalf.art${path === "/" ? "/" : path}</loc></url>`).join("\n")}
</urlset>
`;

export const ROBOTS_TXT = `User-agent: *
Allow: /
Sitemap: https://halfandhalf.art/sitemap.xml
`;

function sendHtml(_req: Request, res: Response, html: string): void {
  sendEncoded(_req, res, htmlForClient(html), "text/html; charset=utf-8", "public, max-age=300");
}

export function attachSitePages(app: Express): void {
  app.get("/ads.txt", (req, res) => {
    sendEncoded(req, res, ADS_TXT, "text/plain; charset=utf-8", "public, max-age=3600");
  });
  app.get("/robots.txt", (req, res) => {
    sendEncoded(req, res, ROBOTS_TXT, "text/plain; charset=utf-8", "public, max-age=3600");
  });
  app.get("/sitemap.xml", (req, res) => {
    sendEncoded(req, res, SITEMAP_XML, "application/xml; charset=utf-8", "public, max-age=3600");
  });
  app.get("/about", (req, res) => sendHtml(req, res, ABOUT_HTML));
  app.get("/how-to-play", (req, res) => sendHtml(req, res, HOW_TO_PLAY_HTML));
  app.get("/prompts", (req, res) => sendHtml(req, res, PROMPTS_HTML));
  app.get("/drawing-tips", (req, res) => sendHtml(req, res, DRAWING_TIPS_HTML));
  app.get("/contact", (req, res) => sendHtml(req, res, CONTACT_HTML));
  app.get("/token", (req, res) => sendHtml(req, res, TOKEN_HTML));
  app.get("/privacy", (req, res) => sendHtml(req, res, PRIVACY_HTML));
  app.get("/terms", (req, res) => sendHtml(req, res, TERMS_HTML));
}

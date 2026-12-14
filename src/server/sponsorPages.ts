import { SITE_HEAD } from "./head.js";

const SOL = "E81vuXe3iddgBkm3eoATyKPUhKyk4VreJxeKZhiZJ2cg";
const EVM = "0x3CD9d4B445B486B3997EffE350356Eabf08B0Af6";

export const SPONSOR_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sponsor Half &amp; Half</title>
${SITE_HEAD}
<style>
  :root { color-scheme: light; --paper: #FAF6EE; --ink: #1a120b; --card: #fffdf8; --verm: #e23a2b; --muted: rgba(26,18,11,.58); --line: rgba(26,18,11,.12); }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--paper); color: var(--ink); font: 16px/1.45 ui-sans-serif, system-ui, sans-serif; }
  a { color: inherit; }
  main { max-width: 1080px; margin: 0 auto; padding: 28px 20px 72px; }
  header { display: flex; justify-content: space-between; gap: 16px; align-items: end; }
  h1 { margin: 0; font: 700 clamp(2.2rem, 5vw, 3.6rem)/.92 ui-serif, Georgia, serif; letter-spacing: -.04em; }
  h1 span { color: var(--verm); }
  .lede { max-width: 38rem; color: var(--muted); }
  .proof { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; margin: 22px 0 8px; }
  .proof article, .slot, form, .preview, .pay { background: var(--card); border: 1px solid var(--line); border-radius: 18px; }
  .proof article { padding: 14px 14px 12px; }
  .proof b { display: block; font: 700 1.7rem/1 ui-serif, Georgia, serif; letter-spacing: -.03em; }
  .proof em, .slot .where, .hint { font-style: normal; color: var(--muted); font-size: .78rem; }
  .split { margin: 0 0 22px; color: var(--muted); font-size: .85rem; }
  h2 { margin: 8px 0 12px; font: 650 1.35rem/1.2 ui-serif, Georgia, serif; }
  .showcase { display: grid; grid-template-columns: 1.15fr 1.15fr .85fr; gap: 12px; margin: 0 0 28px; }
  .shot { display: block; width: 100%; padding: 0; overflow: hidden; text-align: left; background: var(--card); border: 1px solid var(--line); border-radius: 18px; cursor: zoom-in; }
  .shot img { display: block; width: 100%; height: 220px; object-fit: cover; object-position: top center; background: #f4efe4; }
  .shot span { display: block; padding: 10px 12px 12px; font-size: .85rem; font-weight: 650; }
  .badge { display: inline-flex; align-self: flex-start; margin: 0; padding: 3px 8px; border-radius: 999px; background: #f4efe4; color: var(--ink); font-size: .72rem; letter-spacing: .04em; text-transform: uppercase; }
  .see { background: transparent; color: var(--ink); border: 1px solid var(--line); padding: 8px 12px; }
  #lightbox { position: fixed; inset: 0; z-index: 40; display: grid; place-items: center; padding: 24px; background: rgba(26,18,11,.72); }
  #lightbox[hidden] { display: none; }
  #lightbox img { max-width: min(1100px, 100%); max-height: 86vh; border-radius: 12px; background: #f4efe4; }
  #lightbox-close { position: absolute; top: 16px; right: 16px; background: #fffdf8; color: var(--ink); padding: 8px 12px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
  .slot { padding: 16px; display: flex; flex-direction: column; gap: 8px; }
  .slot h3 { margin: 0; font: 650 1.05rem/1.25 ui-serif, Georgia, serif; }
  .price { font-variant-numeric: tabular-nums; font-weight: 700; }
  .open { color: var(--verm); }
  .live { color: #1f7a45; font-size: .85rem; }
  button, .ghost { border: 0; border-radius: 999px; cursor: pointer; font: 650 .9rem/1 ui-sans-serif, system-ui, sans-serif; }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: auto; }
  .bid { align-self: flex-start; background: var(--ink); color: var(--paper); padding: 10px 14px; }
  form { margin-top: 22px; padding: 18px; display: grid; gap: 12px; }
  label { display: grid; gap: 6px; font-size: .85rem; font-weight: 650; }
  input, select { width: 100%; height: 44px; border-radius: 12px; border: 1px solid var(--line); background: var(--paper); padding: 0 12px; font: 16px/1.2 ui-sans-serif, system-ui, sans-serif; color: var(--ink); }
  .row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .preview { padding: 14px; }
  .ribbon { background: var(--ink); color: var(--paper); border-radius: 999px; padding: 8px 12px; font-size: .85rem; }
  .pill { display: inline-flex; gap: 8px; border: 1px solid var(--line); border-radius: 999px; padding: 6px 10px; font-size: .85rem; }
  .pay { padding: 12px; display: none; }
  .pay.show { display: block; }
  code { display: block; margin-top: 6px; word-break: break-all; font-size: .82rem; }
  .copy { margin-top: 6px; background: var(--ink); color: var(--paper); padding: 8px 12px; }
  .submit { height: 48px; background: var(--verm); color: white; }
  .note { color: var(--muted); font-size: .82rem; }
  #toast { min-height: 1.2em; font-weight: 650; }
  @media (max-width: 800px) { .row, .showcase { grid-template-columns: 1fr; } header { display: block; } .shot img { height: auto; max-height: 420px; } }
</style>
</head>
<body>
<main>
  <header>
    <div>
      <p class="hint"><a href="/">Half &amp; Half</a></p>
      <h1>Sponsor the <span>20-second</span> drawing table.</h1>
    </div>
  </header>
  <p class="lede">Placements on desktop and on the phone. A day on the site goes to the highest approved bid, in $25 steps. Nothing goes live until we accept it.</p>
  <section class="proof" id="proof">
    <article><b id="online">–</b><em>Live online players</em></article>
    <article><b id="dau">–</b><em>Today's unique visitors</em></article>
    <article><b id="visits">–</b><em>Today's visits</em></article>
    <article><b id="rounds">–</b><em>Today's completed rounds</em></article>
  </section>
  <p class="split" id="split">Mobile and desktop split loads with the traffic.</p>
  <h2>Where your ad appears</h2>
  <p class="hint">Real screens from Half &amp; Half, with sample sponsors in place. Click a picture to open it full size.</p>
  <div class="showcase">
    <button type="button" class="shot" data-full="/sponsor-previews/landing-web.png">
      <img src="/sponsor-previews/landing-web.png" alt="Desktop landing with the top ribbon, landing pill, and footer credit marked">
      <span>Desktop landing</span>
    </button>
    <button type="button" class="shot" data-full="/sponsor-previews/reveal-web.png">
      <img src="/sponsor-previews/reveal-web.png" alt="Desktop reveal with the top ribbon, reveal card, and PNG watermark marked">
      <span>Desktop reveal</span>
    </button>
    <button type="button" class="shot" data-full="/sponsor-previews/mobile-web.png">
      <img src="/sponsor-previews/mobile-web.png" alt="Mobile landing and mobile reveal side by side, with the same five slots marked">
      <span>Mobile landing + reveal</span>
    </button>
  </div>
  <h2>The slots</h2>
  <section class="grid" id="slots"></section>
  <form id="bid-form">
    <h2>Place a bid</h2>
    <div class="preview" id="preview">
      <p class="hint" id="preview-where">Pick a slot to preview it.</p>
      <div class="ribbon" id="preview-ribbon">Featured · Your brand — tagline →</div>
    </div>
    <label>Slot
      <select id="slot" name="slotId" required></select>
    </label>
    <div class="row">
      <label>Brand name
        <input id="brand" name="brandName" maxlength="32" required placeholder="Acme">
      </label>
      <label>Tagline
        <input id="tagline" name="tagline" maxlength="56" placeholder="Draw the other half">
      </label>
    </div>
    <label>Website
      <input id="url" name="url" type="url" required placeholder="https://example.com">
    </label>
    <div class="row">
      <label>Bid amount (USD)
        <input id="amount" name="amountUsd" inputmode="numeric" required>
      </label>
      <label>Payment
        <select id="pay" name="paymentMethod">
          <option value="crypto">Crypto (SOL / USDC / ETH)</option>
          <option value="card">Card / Stripe (we'll DM you a link)</option>
        </select>
      </label>
    </div>
    <div class="pay show" id="crypto">
      <p class="note">Pay only after your bid is accepted.</p>
      <p>Solana <code id="sol">${SOL}</code><button class="copy" type="button" id="copy-sol">Copy SOL</button></p>
      <p>EVM <code id="evm">${EVM}</code><button class="copy" type="button" id="copy-evm">Copy EVM</button></p>
    </div>
    <label>Contact (@handle or email)
      <input id="contact" name="contact" maxlength="80" required placeholder="@you or you@studio.com">
    </label>
    <button class="submit" type="submit">Submit bid</button>
    <p id="toast" class="note"></p>
  </form>
</main>
<div id="lightbox" hidden>
  <button type="button" id="lightbox-close">Close</button>
  <img id="lightbox-img" alt="">
</div>
<script>
  var slots = [];
  function text(id, value) {
    var node = document.getElementById(id);
    if (node) node.textContent = value;
  }
  function el(tag, className, value) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (value != null) node.textContent = value;
    return node;
  }
  function money(n) { return "$" + n; }
  function remaining(iso) {
    var ms = Date.parse(iso) - Date.now();
    if (!Number.isFinite(ms) || ms <= 0) return "ending now";
    var hours = Math.floor(ms / 3600000);
    var mins = Math.floor((ms % 3600000) / 60000);
    if (hours >= 1) return hours + "h " + mins + "m left";
    return Math.max(1, mins) + "m left";
  }
  function selected() {
    return slots.filter(function (slot) { return slot.id === document.getElementById("slot").value; })[0] || null;
  }
  function paintPreview() {
    var slot = selected();
    var brand = document.getElementById("brand").value.trim() || "Your brand";
    var tagline = document.getElementById("tagline").value.trim();
    var ribbon = document.getElementById("preview-ribbon");
    var where = document.getElementById("preview-where");
    if (!slot) {
      where.textContent = "Pick a slot to preview it.";
      ribbon.textContent = "Featured · " + brand + (tagline ? " — " + tagline : "") + " →";
      return;
    }
    where.textContent = slot.name + " · " + slot.where;
    if (slot.id === "png-watermark") ribbon.textContent = "halfandhalf.art · sponsored by " + brand;
    else if (slot.id === "landing-pill") ribbon.textContent = brand + (tagline ? " — " + tagline : "");
    else if (slot.id === "footer-credit") ribbon.textContent = "Sponsored by " + brand;
    else ribbon.textContent = "Featured · " + brand + (tagline ? " — " + tagline : "") + " →";
  }
  function fillAmount(force) {
    var slot = selected();
    var input = document.getElementById("amount");
    if (!slot) return;
    var next = slot.minimumUsd;
    if (force || !input.value || Number(input.value) < next) input.value = String(next);
    input.min = String(next);
  }
  function renderSlots() {
    var root = document.getElementById("slots");
    var select = document.getElementById("slot");
    var current = select.value;
    root.replaceChildren();
    select.replaceChildren();
    slots.forEach(function (slot) {
      var card = el("article", "slot");
      card.append(el("p", "badge", slot.badge || "Desktop + Mobile"));
      card.append(el("h3", "", slot.name));
      card.append(el("p", "where", slot.where));
      card.append(el("p", "price", "Starts at " + money(slot.startingUsd)));
      card.append(el("p", slot.highestUsd ? "price" : "price open", slot.highestUsd ? "Highest bid " + money(slot.highestUsd) : "Open — be first!"));
      if (slot.active) card.append(el("p", "live", "Live · " + slot.active.brandName + " · " + remaining(slot.active.expiresAt)));
      var button = el("button", "bid", "Place Bid");
      button.type = "button";
      button.addEventListener("click", function () {
        select.value = slot.id;
        fillAmount(true);
        paintPreview();
        document.getElementById("bid-form").scrollIntoView({ behavior: "smooth", block: "start" });
      });
      var see = el("button", "see", "See placement");
      see.type = "button";
      var shot = slot.id === "reveal-card" || slot.id === "png-watermark" ? "/sponsor-previews/reveal-web.png" : "/sponsor-previews/landing-web.png";
      see.addEventListener("click", function () { openShot(shot, slot.name); });
      var actions = el("div", "actions");
      actions.append(button, see);
      card.append(actions);
      root.append(card);
      select.append(el("option", "", slot.name + " · from " + money(slot.minimumUsd)));
      select.lastChild.value = slot.id;
    });
    if (current) select.value = current;
    if (!select.value && slots[0]) select.value = slots[0].id;
    fillAmount(true);
    paintPreview();
  }
  function loadSponsors() {
    return fetch("/api/sponsors", { cache: "no-store" }).then(function (res) { return res.json(); }).then(function (data) {
      slots = Array.isArray(data.slots) ? data.slots : [];
      renderSlots();
    }).catch(function () {});
  }
  function loadStats() {
    fetch("/api/stats", { cache: "no-store" }).then(function (res) { return res.json(); }).then(function (data) {
      var today = data.today || {};
      text("online", String(data.online ?? 0));
      text("dau", String(today.dau ?? 0));
      text("visits", String(today.visits ?? 0));
      text("rounds", String(today.roundsCompleted ?? 0));
      var mobile = today.mobileVisits || 0;
      var desktop = today.desktopVisits || 0;
      var total = mobile + desktop;
      var line = "Mobile vs desktop: ";
      if (!total) line += "no split yet today.";
      else line += Math.round((mobile / total) * 100) + "% mobile · " + Math.round((desktop / total) * 100) + "% desktop";
      text("split", line);
    }).catch(function () {});
  }
  function copy(id, button) {
    var value = document.getElementById(id).textContent;
    var done = function () { button.textContent = "Copied!"; setTimeout(function () { button.textContent = id === "sol" ? "Copy SOL" : "Copy EVM"; }, 1200); };
    if (navigator.clipboard) navigator.clipboard.writeText(value).then(done).catch(done);
    else done();
  }
  document.getElementById("copy-sol").addEventListener("click", function () { copy("sol", this); });
  document.getElementById("copy-evm").addEventListener("click", function () { copy("evm", this); });
  document.getElementById("pay").addEventListener("change", function () {
    document.getElementById("crypto").className = this.value === "crypto" ? "pay show" : "pay";
  });
  ["slot", "brand", "tagline"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", function () {
      if (id === "slot") fillAmount(false);
      paintPreview();
    });
    document.getElementById(id).addEventListener("change", function () {
      if (id === "slot") fillAmount(true);
      paintPreview();
    });
  });
  document.getElementById("bid-form").addEventListener("submit", function (event) {
    event.preventDefault();
    var toast = document.getElementById("toast");
    var amount = Number(document.getElementById("amount").value);
    var payload = {
      slotId: document.getElementById("slot").value,
      brandName: document.getElementById("brand").value,
      tagline: document.getElementById("tagline").value,
      url: document.getElementById("url").value,
      amountUsd: amount,
      paymentMethod: document.getElementById("pay").value,
      contact: document.getElementById("contact").value
    };
    toast.textContent = "Sending…";
    fetch("/api/sponsors/bid", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload)
    }).then(function (res) { return res.json().then(function (body) { return { ok: res.ok, body: body }; }); }).then(function (result) {
      if (!result.ok) {
        toast.textContent = (result.body && result.body.error) || "Could not place that bid.";
        return;
      }
      toast.textContent = "Bid received. It is pending until we approve it. Pay only after your bid is accepted.";
      document.getElementById("brand").value = "";
      document.getElementById("tagline").value = "";
      loadSponsors();
    }).catch(function () { toast.textContent = "Network error. Try again."; });
  });
  function openShot(src, alt) {
    var box = document.getElementById("lightbox");
    var image = document.getElementById("lightbox-img");
    image.src = src;
    image.alt = alt || "";
    box.hidden = false;
  }
  document.querySelectorAll(".shot").forEach(function (button) {
    button.addEventListener("click", function () { openShot(button.getAttribute("data-full"), button.querySelector("span").textContent); });
  });
  document.getElementById("lightbox-close").addEventListener("click", function () { document.getElementById("lightbox").hidden = true; });
  document.getElementById("lightbox").addEventListener("click", function (event) {
    if (event.target === this) this.hidden = true;
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") document.getElementById("lightbox").hidden = true;
  });
  loadSponsors();
  loadStats();
  setInterval(loadStats, 15000);
</script>
</body>
</html>
`;

export const ADMIN_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Sponsor admin · Half &amp; Half</title>
${SITE_HEAD}
<style>
  :root { color-scheme: light; --paper: #FAF6EE; --ink: #1a120b; --card: #fffdf8; --verm: #e23a2b; --muted: rgba(26,18,11,.58); --line: rgba(26,18,11,.12); }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--paper); color: var(--ink); font: 15px/1.45 ui-sans-serif, system-ui, sans-serif; }
  main { max-width: 960px; margin: 0 auto; padding: 28px 18px 64px; }
  h1 { font: 700 2rem/1 ui-serif, Georgia, serif; letter-spacing: -.03em; }
  form, article, .login { background: var(--card); border: 1px solid var(--line); border-radius: 16px; padding: 14px; }
  .login { display: flex; gap: 8px; }
  input { flex: 1; height: 42px; border-radius: 12px; border: 1px solid var(--line); background: var(--paper); padding: 0 12px; font: inherit; }
  button { border: 0; border-radius: 999px; background: var(--ink); color: #FAF6EE; padding: 8px 12px; cursor: pointer; font: 650 .82rem/1 inherit; }
  button.reject { background: transparent; color: var(--verm); border: 1px solid var(--verm); }
  button.clear { background: transparent; color: var(--ink); border: 1px solid var(--line); }
  h2 { margin: 26px 0 10px; font: 650 1.15rem/1.2 ui-serif, Georgia, serif; }
  article { margin-bottom: 10px; }
  .meta { color: var(--muted); font-size: .82rem; }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
  #msg { min-height: 1.2em; color: var(--verm); }
</style>
</head>
<body>
<main>
  <h1>Sponsor admin</h1>
  <p class="meta">The key stays in this browser tab. Bids do not go live until you approve them.</p>
  <div class="login">
    <input id="key" type="password" placeholder="Admin key" autocomplete="current-password">
    <button id="unlock" type="button">Unlock</button>
  </div>
  <p id="msg"></p>
  <h2>Live slots</h2>
  <div id="live"></div>
  <h2>Bids</h2>
  <div id="bids"></div>
</main>
<script>
  var storageKey = "hh-sponsor-admin";
  function text(id, value) { document.getElementById(id).textContent = value; }
  function el(tag, className, value) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (value != null) node.textContent = value;
    return node;
  }
  function key() { return sessionStorage.getItem(storageKey) || ""; }
  function headers() {
    return { "content-type": "application/json", "authorization": "Bearer " + key(), "x-admin-key": key() };
  }
  function say(message) { text("msg", message || ""); }
  function post(url, body) {
    return fetch(url, { method: "POST", headers: headers(), body: body ? JSON.stringify(body) : "{}" }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (payload) {
        if (res.status === 503) throw new Error("Admin key is not configured on the server.");
        if (res.status === 401) throw new Error("That key was refused.");
        if (!res.ok) throw new Error(payload.error || "Request failed.");
        return payload;
      });
    });
  }
  function render(data) {
    var live = document.getElementById("live");
    var bids = document.getElementById("bids");
    live.replaceChildren();
    bids.replaceChildren();
    var active = Array.isArray(data.active) ? data.active : [];
    if (!active.length) live.append(el("p", "meta", "No slot is live."));
    active.forEach(function (slot) {
      var card = el("article");
      card.append(el("strong", "", slot.slotId + " · " + slot.brandName));
      card.append(el("p", "meta", (slot.tagline || "No tagline") + " · until " + slot.expiresAt));
      var actions = el("div", "actions");
      var clear = el("button", "clear", "Clear Slot");
      clear.type = "button";
      clear.addEventListener("click", function () {
        post("/api/admin/sponsors/slots/" + encodeURIComponent(slot.slotId) + "/clear").then(load).catch(function (error) { say(error.message); });
      });
      actions.append(clear);
      card.append(actions);
      live.append(card);
    });
    var rows = Array.isArray(data.bids) ? data.bids.slice().reverse() : [];
    if (!rows.length) bids.append(el("p", "meta", "No bids yet."));
    rows.forEach(function (bid) {
      var card = el("article");
      card.append(el("strong", "", bid.brandName + " · $" + bid.amountUsd + " · " + bid.status));
      card.append(el("p", "meta", bid.slotId + " · " + bid.tagline));
      card.append(el("p", "meta", bid.url));
      card.append(el("p", "meta", bid.contact + " · " + bid.paymentMethod + " · " + bid.createdAt));
      var actions = el("div", "actions");
      if (bid.status !== "approved") {
        var approve = el("button", "", "Approve & Go Live (24h)");
        approve.type = "button";
        approve.addEventListener("click", function () {
          post("/api/admin/sponsors/" + encodeURIComponent(bid.id) + "/approve", { durationHours: 24 }).then(load).catch(function (error) { say(error.message); });
        });
        actions.append(approve);
      }
      if (bid.status !== "rejected") {
        var reject = el("button", "reject", "Reject");
        reject.type = "button";
        reject.addEventListener("click", function () {
          post("/api/admin/sponsors/" + encodeURIComponent(bid.id) + "/reject").then(load).catch(function (error) { say(error.message); });
        });
        actions.append(reject);
      }
      card.append(actions);
      bids.append(card);
    });
  }
  function load() {
    say("");
    return fetch("/api/admin/sponsors", { headers: headers(), cache: "no-store" }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (payload) {
        if (res.status === 503) throw new Error("Admin key is not configured on the server.");
        if (res.status === 401) throw new Error("That key was refused.");
        if (!res.ok) throw new Error(payload.error || "Could not load bids.");
        render(payload);
      });
    }).catch(function (error) { say(error.message); });
  }
  document.getElementById("unlock").addEventListener("click", function () {
    var value = document.getElementById("key").value.trim();
    if (!value) { say("Enter the admin key."); return; }
    sessionStorage.setItem(storageKey, value);
    load();
  });
  if (key()) {
    document.getElementById("key").value = key();
    load();
  }
</script>
</body>
</html>
`;

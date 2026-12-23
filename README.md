# Half & Half

Two strangers. One drawing. 20 seconds.

You draw the left or right half. A stranger draws the other. Neither of you can see across the seam until the timer ends, the halves stitch together, and you get a card worth posting.

Play is free without an account. If nobody else is waiting, a ghost artist takes the empty half so the game is still fun with one person online. Optional Google or email login can save a player's streak and rounds. Email signup verifies the address with a one-time code.

## Local

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Use two browsers (or a normal window and a private window) and press **Draw with a Stranger** in both. They match immediately, with no searching screen. With one window, a ghost artist joins in under half a second.

The flag chip in the corner overrides the country used for your half. Handy when you are testing locally and every request looks the same.

## Production

```bash
npm install
npm run build
npm start
```

The server listens on `PORT` (default `3000`) and serves the built site and the WebSocket on the same port.

| Variable | Default | |
| --- | --- | --- |
| `PORT` | `3000` | HTTP and WebSocket port |
| `MATCH_TIMEOUT_MS` | `420` | How long to wait for a human before a ghost artist joins |
| `ROUND_MS` | `20000` | Drawing time |
| `GOLDEN_ROUND_ONE_IN` | unset | Unset or any value other than `0` or `1` awards at most one site-wide golden round per Nepal calendar day (Asia/Kathmandu, UTC+5:45). The window resets at midnight Nepal time. `1` forces every eligible match golden. `0` turns golden rounds off. The server chooses the round; a client cannot mark its own round golden. Daily state is saved in `golden.json` on `DATA_DIR`. |
| `ASSET_BASE_URL` | unset | Optional CDN origin for static files, for example `https://cdn.halfandhalf.art`. Leave unset for same-origin `/assets`, `/flags`, and icons. API calls and `/ws` always stay on the page host. |
| `DATA_DIR` | `/tmp/halfandhalf-data` | Directory for `stats.json`, `community.json`, `golden.json`, sponsor data, and optional account records in `accounts.json`. In production, accounts stay disabled unless `DATA_DIR` is set and sits on a different filesystem from `/`, which is what a Render persistent disk mount looks like. A durable `DATA_DIR` also keeps the daily golden ticket from being awarded twice after a restart. |
| `GOOGLE_CLIENT_ID` | unset | Google OAuth client ID. The server verifies Google ID tokens against this audience. If unset, the Google button stays hidden or disabled. |
| `RESEND_API_KEY` | unset | Resend API key used only to send email verification codes. |
| `ACCOUNT_EMAIL_FROM` | unset | From address for verification mail, for example `Half & Half <login@halfandhalf.art>`. Email signup stays disabled unless this and `RESEND_API_KEY` are both set. |
| `ACCOUNT_DURABLE_STORAGE` | unset | Set to `1` only when `DATA_DIR` is durable but the host does not expose a separate mount device. Do not set this for `/tmp`. |
| `ACCOUNT_TEST_MAILBOX` | unset | Local test-only mailbox file. Ignored whenever `NODE_ENV=production`. Never enable this in production. |

### Static files on a CDN subdomain

The apex host `halfandhalf.art` has to keep serving HTML, `/api/*`, and `wss://halfandhalf.art/ws`. hashed JS/CSS, flags, and icons can be cached on a separate hostname:

1. Point `cdn.halfandhalf.art` at the same Render service (CNAME to the `onrender.com` host) and proxy it through Cloudflare.
2. Add a Cloudflare cache rule for `cdn.halfandhalf.art` covering `/assets/*`, `/flags/*`, favicons, and other static images. Do not cache `/`, `/api/*`, or `/ws`.
3. Set the Render runtime env var `ASSET_BASE_URL=https://cdn.halfandhalf.art` and restart. The Docker image does not need a rebuild: the server rewrites HTML at boot and injects the origin for flag URLs.
4. Leave `halfandhalf.art` DNS as it is. `site.webmanifest` stays on the apex so `start_url` remains the app. Open Graph images stay on `https://halfandhalf.art/...`.

The CDN responses send `Access-Control-Allow-Origin: *` so module scripts, fonts, and canvas flag draws work from `https://halfandhalf.art`.

Rooms live in memory. Run a single instance so two players always hit the same process.

## Deploy

Any Node 20+ host that runs one process works.

- **Railway / Render:** build `npm run build`, start `npm start`. They set `PORT` for you.
- **Fly.io:** the included `Dockerfile` builds and starts the app. `fly launch` then `fly deploy`.
- **Docker:** `docker build -t half-and-half . && docker run -p 3000:3000 half-and-half`

Country flags are read from the request headers, in order: `cf-ipcountry`, `x-vercel-ip-country`, `cloudfront-viewer-country`, `x-country-code`, `x-appengine-country`, `fly-client-country`. If none of those are present, the server uses `Accept-Language`, then falls back to the US. Players can still switch flags in the corner.

## Checks

```bash
npm test
npm run typecheck
```

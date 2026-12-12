# Half & Half

Two strangers. One drawing. 20 seconds.

You draw the left or right half. A stranger draws the other. Neither of you can see across the seam until the timer ends, the halves stitch together, and you get a card worth posting.

No signup. If nobody else is waiting, a ghost artist takes the empty half so the game is still fun with one person online.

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

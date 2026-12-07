# Porkour online server

`hub.js` = the logic (dependency `jose`), with two fronts: **`worker.js` = Cloudflare Workers** (one Durable Object
holds every room; the main server since 2026-12-07) and **`server.js` = Node 20+** (`ws`; Render, local tests). It does
three things and **never runs the game**:

1. **Who you are** — a Google account (the browser sends Google's ID token once, the server verifies its signature
   against Google's public keys) or a guest with a name.
2. **Rooms** — 4-letter codes, public room list, quick play, host controls (start, public/private, kick), lobby chat.
3. **Relay** — forwards game data between the host and the players when their browsers can't connect directly.
   Usually they *do* connect directly (WebRTC peer-to-peer, the server only passes the handshake), which is faster.

The game itself runs in the **host's browser** (host-authoritative, like Human: Fall Flat / Gang Beasts): players send
their controls, the host sends back compact snapshots of the world 30×/s. Code: `web/src/net/`.

## Run locally

    cd server && npm install && npm start        # ws://localhost:8080  (DEBUG=1 for logs)
    npm test                                      # protocol smoke test

The game on `localhost` uses `ws://localhost:8080` automatically (`?server=` overrides it).

## Put it online (free) — Cloudflare (main)

Deployed by `.github/workflows/server-cf.yml` on every push to `main` that touches `server/` (or Actions → "Deploy
server (Cloudflare)" → Run workflow). It runs both tests first (`npm test` + `TARGET=worker npm test` = the same test
in Cloudflare's local runtime), then `wrangler deploy` → `wss://porkour-server.ohav88.workers.dev` (first in
`BUILT_IN_SERVERS`, `web/src/net/config.ts`; Render stays as the fallback).

One-time setup — GitHub → the Porkour repo → **Settings → Secrets and variables → Actions → New repository secret**:
- `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` — the same two values as in the Chaotic Food Truck repo.
- optional `TURN_KEY_ID` + `TURN_KEY_API_TOKEN` (see TURN below): the workflow puts them on the Worker.

Free plan: 100,000 requests / day (resets 00:00 UTC). An incoming WebSocket message counts 1/20, outgoing ones are
free: players linked directly (⚡ / TURN) cost almost nothing; a player through the relay (☁) ≈ 3 requests / s
(4 players, 4 hours, everyone on the relay ≈ 130,000 → past the limit; then the game falls back to Render).
Local: `npx wrangler dev --var EARLY_ACCESS:0` (port 8787).

## Fallback — Render.com

1. Sign in at https://render.com with GitHub.
2. **New → Blueprint** → choose the `Porkour` repo → **Apply**. Render reads `render.yaml` and creates
   `porkour-server` (free plan, `server/` folder). Every push to `main` redeploys it.
3. When it shows **Live**, copy its address, e.g. `https://porkour-server-xxxx.onrender.com`.
   The game needs it as `wss://porkour-server-xxxx.onrender.com` → `BUILT_IN_SERVER` in `web/src/net/config.ts`
   (or the `VITE_SERVER_URL` build variable).

`render.yaml` defines two copies of the server: `porkour-server-eu` (Frankfurt, nearest to the players) and
`porkour-server` (Oregon). The game tries Frankfurt first and uses Oregon only if Frankfurt refuses at once
(`BUILT_IN_SERVERS` in `web/src/net/config.ts`). A service's region can't be changed after it's created: to move, add a
new service with a new name; to delete one, remove its block from `render.yaml` first (or the Blueprint recreates it).

## Early access

Online play needs a tester code (`ACCESS` in `server.js` = the same list as `web/src/net/access.ts`, only SHA-256
fingerprints; `npm test` checks they match) or the owner's Google account. Set the env var `EARLY_ACCESS=0` to open it to
everyone (and `EARLY_ACCESS = false` in access.ts for the game's own code screen). Local tests: `EARLY_ACCESS=0 npm start`.

The free plan sleeps after ~15 minutes without players; the first connection then waits up to a minute (the lobby
says so). Any Node host with WebSockets works the same way (Railway, Fly.io, a VPS: `PORT=80 node server.js`).

## TURN (optional) — players behind strict routers

Most players connect to the host directly (⚡, peer-to-peer). Some routers / mobile networks don't allow that; those
players go through this server (☁ relay: slower, and it uses the free server's traffic). A TURN server fixes that.
Cloudflare's is free up to 1,000 GB / month:

1. https://dash.cloudflare.com → sign up (free) → left menu **Realtime** → **TURN Server** → **Create** (any name).
2. It shows a **Turn Token ID** and an **API Token** (copy both; the API token is shown once).
3. GitHub repo secrets `TURN_KEY_ID` + `TURN_KEY_API_TOKEN` (Cloudflare server, see above), and for the Render
   fallback: Render → **porkour-server-eu** → **Environment** → **Add Environment Variable**:
   `TURN_KEY_ID` = the Turn Token ID, `TURN_KEY_API_TOKEN` = the API token → **Save, rebuild and deploy**.
   Do the same on **porkour-server**.
4. Check: open https://porkour-server-eu.onrender.com — it says `"turn": true`.

The server mints 24-hour credentials and hands them to each browser; nothing else to change in the game.

## Sign in with Google — the Client ID

1. https://console.cloud.google.com → create a project (e.g. "Porkour").
2. **APIs & Services → OAuth consent screen**: External, app name "Porkour", your email → save
   (only the basic profile is used: name + picture; no review needed).
3. **APIs & Services → Credentials → Create credentials → OAuth client ID** → type **Web application**.
   **Authorized JavaScript origins**: `https://ohavs.github.io` (where the game is published),
   plus `http://localhost:5173` and `http://localhost:4173` for testing. No redirect URIs needed.
4. Copy the **Client ID** (`…apps.googleusercontent.com`). It is public, not a secret. It goes in two places:
   `BUILT_IN_GOOGLE_CLIENT_ID` in `web/src/net/config.ts` and in `server/server.js` (or the server's `GOOGLE_CLIENT_ID` env var).

Without a Client ID everything still works: players are guests with a name.

## Protocol

Text frames are JSON `{op: …}`: `hello` → `welcome`, `list` → `rooms`, `create` / `join` / `quick` → `joined`,
`room` (host: state / public / name), `kick`, `chat`, `outfit`, `name`, `signal` (WebRTC handshake), `ping` → `pong`.
Server pushes `peer_join`, `peer_leave`, `peer_update`, `room`, `closed` (host left), `kicked`, `error`.

**Connection drops** (Wi-Fi blip, a phone switching networks, a laptop lid, this server restarting): a connection that
closes without a `leave` keeps its seat for `GRACE_MS` (40 s) — the others get `peer_away`, the game goes on (players
connected peer-to-peer keep playing, the host included). The browser reconnects by itself and sends
`rejoin {code, pid, slot, host, …}`: the same tab takes its seat back (same id + slot → `joined {back: true}`, the others
get `peer_back`). If the server restarted (the room is gone), the host's `rejoin` brings the room back with the same code
and state, and the players' `rejoin`s retry until it's there. A player whose connection can't keep up gets relayed game
data dropped past a 256 kB backlog (it asks for a full snapshot once it catches up) instead of piling up lag.

Binary frames: `[u8 target peer id (0 = everyone else)] + payload`, delivered as `[u8 sender id] + payload`.
Payloads are defined in `web/src/net/sync.ts` (snapshots, inputs, keyframe requests, pings).

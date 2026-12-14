// Porkour online server on Cloudflare (Workers + one Durable Object): the same logic as the Node server (hub.js).
// Every connection goes to ONE Durable Object ("main") that holds every room, so the public room list, quick play and
// the owner's player list work as before. It is created in Western Europe (LOCATION, nearest to the players) and
// never sleeps the way free Render does: the first player doesn't wait for a wake-up.
// Free plan: 100,000 requests / day, incoming WebSocket messages count 1/20 each (outgoing are free) — players on a
// direct (peer-to-peer / TURN) link cost almost nothing; the relay ~3 requests / s per relayed player.
// Deploy: .github/workflows/server-cf.yml (wrangler.toml). Secrets: TURN_KEY_ID, TURN_KEY_API_TOKEN (wrangler secret).
import { createHub } from './hub.js';

export default {
  async fetch(req, env) {
    const origins = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (origins.length && req.headers.get('Upgrade') === 'websocket' && !origins.includes(req.headers.get('Origin') || '')) {
      return new Response('origin not allowed', { status: 403 });
    }
    const stub = env.HUB.get(env.HUB.idFromName('main'), { locationHint: env.LOCATION || 'weur' });
    return stub.fetch(req);
  },
};

/** A connection that sent nothing for this long is gone (the game pings every 3 s). */
const IDLE = 25000;

export class Hub {
  constructor(state, env) {
    this.env = env;
    // friends' accounts live in this Durable Object's own storage (one key per account), loaded once at start
    this.hub = null;
    state.blockConcurrencyWhile(async () => {
      const all = await state.storage.list({ prefix: 'a:' });
      // (the key that signs sign-in passes: made once, kept, so passes outlive deploys and restarts)
      let PASS_KEY = await state.storage.get('passKey');
      if (!PASS_KEY) { PASS_KEY = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join(''); await state.storage.put('passKey', PASS_KEY); }
      this.hub = createHub({ ...env, PASS_KEY }, { load: () => [...all.values()], put: (a) => { state.storage.put('a:' + a.uid, a); } });
    });
    // (no protocol-level pings from a Worker: a closed laptop shows up as silence instead)
    this.sweep = setInterval(() => {
      const now = Date.now();
      if (this.hub) for (const c of [...this.hub.conns]) if (now - c.seen > IDLE) { c.kill(); this.hub.closed(c, 1006); }
    }, 5000);
  }

  async fetch(req) {
    const url = new URL(req.url);
    if (req.headers.get('Upgrade') !== 'websocket') {
      const body = url.pathname.startsWith('/rooms') ? this.hub.publicRooms() : this.hub.status(this.env.AT || 'cloudflare');
      return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' } });
    }
    const [client, ws] = Object.values(new WebSocketPair());
    ws.accept();
    const c = {
      out: (d) => ws.send(d),
      isOpen: () => ws.readyState === 1,
      backlog: () => 0,
      end: (code, reason) => { try { ws.close(code, reason); } catch { /* gone */ } },
      kill: () => { try { ws.close(4000, 'gone'); } catch { /* gone */ } },
    };
    this.hub.open(c, req.headers.get('Origin') || '');
    ws.addEventListener('message', (e) => this.hub.message(c, typeof e.data === 'string' ? e.data : new Uint8Array(e.data)));
    ws.addEventListener('close', (e) => { this.hub.closed(c, e.code); try { ws.close(1000, 'bye'); } catch { /* */ } });
    ws.addEventListener('error', () => this.hub.closed(c, 1006));
    return new Response(null, { status: 101, webSocket: client });
  }
}

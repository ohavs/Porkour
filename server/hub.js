// The Porkour online server's logic, shared by both hosts: Node (server.js: Render, local tests) and the Cloudflare
// Worker (worker.js: a Durable Object). It only matches and forwards: the game runs in the host's browser.
// A connection ("conn") is any object with: out(string | Uint8Array), isOpen(), backlog() (bytes queued),
// end(code, reason) (polite close), kill() (drop now). The hub keeps its own fields on it (pid, room, user…).
//
// Protocol (WebSocket, see README.md):
//   text frames   JSON control messages {op: ...}
//   binary frames [u8 target peer id (0 = everyone else)] + payload  →  delivered as [u8 sender id] + payload
//
// Env (E): GOOGLE_CLIENT_ID (enables verified Google accounts), EARLY_ACCESS=0 (anyone may play online, no tester code
//      needed), TURN_KEY_ID + TURN_KEY_API_TOKEN (Cloudflare Realtime TURN: players behind strict routers still connect
//      directly), PASS_KEY (signs sign-in passes; the Worker keeps one in its storage, else random per start),
//      OWNER_EMAIL_SHA256, GRACE_MS, SWITCH_MS, TURN_API, DEBUG.
import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { createFriends, memoryStore } from './friends.js';

export const VERSION = 1;
const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

export function createHub(E = {}, store = memoryStore()) {
// Public value (not a secret): the OAuth client id the game uses for "Sign in with Google" (web/src/net/config.ts).
const BUILT_IN_GOOGLE_CLIENT_ID = '186251969828-09ngofot9gbr3p951dmm2ad88oo9upum.apps.googleusercontent.com';
const GOOGLE_CLIENT_ID = (E.GOOGLE_CLIENT_ID || BUILT_IN_GOOGLE_CLIENT_ID).trim();
const MAX_PLAYERS = 4;
// The owner account(s) (all coins / levels, can give coins to anyone): only the SHA-256 of the e-mail is kept here
// (this repo is public). More owners: OWNER_EMAIL_SHA256 (comma list of hex hashes of lower-case e-mails).
const OWNER_HASHES = new Set(['6b8626b254d97cb0dc01f56029abc7abdef3970048c91128372a16eb24910923',
  ...(E.OWNER_EMAIL_SHA256 || '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean)]);
// Accounts with the admin mode (user s56): no tester code needed; the owner's tools stay the owner's. Same list as
// web/src/net/auth.ts.
const ADMIN_HASHES = new Set(['d00a7fb1d63ac3d7eb392e8d20a7f3da3ea5542dc38ebb3fa29b81a44492421d']);
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
// Early access (user 2026-11-25): online play only with a tester code (or the owner's Google account). Same list as
// web/src/net/access.ts (only SHA-256 fingerprints: this repo is public; `npm test` checks both lists match).
// Take a code back = delete its line in both. EARLY_ACCESS=0 (Render env var) = open to everyone.
const EARLY_ACCESS = E.EARLY_ACCESS !== '0';
const ACCESS = new Map([
  ['758eb059da3a18befc77cf934c5442f7283188855975fb2de21597e12b182797', 1],
  ['045c05787c0f42f26c0b80f17234603211ee2ffcc8c48452836a38c10425edd3', 2],
  ['1bdb2ac98d442122e83c862f2cd57b2e9905c1f1fd44fad95af4d2f19ca605a1', 3],
  ['d05272cf4349f7ef094b5e725ab18cffa57137c5c9e461530f15afd4d4f87a46', 4],
  ['a0b3813afb8d15ab014b939213901433d4438283adee8a848e40452039526041', 5],
  ['9272aa07e89d84ecca3ed82055b961e441aaa9dbd7b5014bdf50e17876180a82', 6],
  ['f91209e0ee0b9bb94ff6d57f98db43a08ea408b2f111de445dd56a4db9e953f1', 7],
  ['c622a3ed9ae63d216f5b4454802d382e6aecbd2585191fda18bdda4e43080667', 8],
  ['08ee29b0b7da1ed213d0d0649353a2512ef8bc2d21c6260a83b2ce2956b49ca1', 9],
  ['ce5bc6bf5de4b1fbfc1b092a1b999da06a3e7e722eb15594df19e646ed934622', 10],
  ['ea16531352d6772005f76219d79ddfcc8384a86b2da0055f935319476c4b0910', 11],
  ['bb6b033b12273273b6f832101073ebe9fc29e9010ee4da132f25f9d764d85776', 12],
]);
/** The tester number of a code (0 = not a code). */
const testerOf = (code) => {
  const c = String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 24);
  return c.length >= 8 ? ACCESS.get(sha256('porkour-early-access:' + c)) ?? 0 : 0;
};
// (user 2026-12-19) the owner blocks / restores single tester codes from the game (admin 👑 → tester codes): the
// blocked numbers are kept in the store (Cloudflare: the Durable Object's storage) as one record next to the accounts.
const REVOKED_ID = 'cfg:revoked';
const CODE_COUNT = Math.max(...ACCESS.values());
const revoked = new Set(((store.load() || []).find((a) => a?.uid === REVOKED_ID)?.list ?? []).filter((n) => Number.isInteger(n)));
const saveRevoked = () => { try { store.put({ uid: REVOKED_ID, list: [...revoked] }); } catch (e) { console.error('store', e); } };
const live = () => [...conns].filter((c) => c.user && !c.user.pending);
const codesMsg = () => ({ op: 'codes', codes: Array.from({ length: CODE_COUNT }, (_, i) => i + 1)
  .map((n) => ({ n, off: revoked.has(n), on: live().filter((c) => !c.user.owner && c.user.tester === n).map((c) => c.user.name) })) });
/** A host switching farms reloads its page: the room waits this long (ms) for it to come back. */
const SWITCH_GRACE = Number(E.SWITCH_MS || 45000);
/** A connection that drops without saying goodbye (Wi-Fi blip, a laptop lid, a phone switching networks, this server
 *  restarting) keeps its seat this long: the same tab coming back takes it again (same id, same pig). The host too —
 *  the game lives in its browser, and players connected peer-to-peer keep playing meanwhile. */
const GRACE = Number(E.GRACE_MS || 40000);
/** A player whose connection can't keep up: relayed game data is dropped past this backlog (it asks for a fresh
 *  snapshot once it catches up) instead of piling up seconds of lag. */
const BACKLOG = 256 * 1024;

// TURN (optional, user 2026-11-30): two browsers whose routers won't let them talk directly (strict NAT / CGNAT, many
// mobile networks) meet through a TURN server instead of this relay — faster, and it keeps game data off this free
// server. Cloudflare Realtime TURN (free tier): TURN_KEY_ID + TURN_KEY_API_TOKEN as Render env vars (secret). This
// server mints short-lived credentials (24 h, cached 6 h) and hands them to each browser in the welcome. Not set = STUN only.
const TURN_ID = (E.TURN_KEY_ID || '').trim(), TURN_TOKEN = (E.TURN_KEY_API_TOKEN || '').trim();
const TURN_API = (E.TURN_API || 'https://rtc.live.cloudflare.com').replace(/\/$/, '');
const TURN_KEEP = 6 * 3600_000;
let turn = { at: 0, ice: null, busy: null };
/** ICE servers with TURN credentials (or null: not configured / the API didn't answer — STUN only then). */
async function turnServers() {
  if (!TURN_ID || !TURN_TOKEN) return null;
  if (turn.ice && Date.now() - turn.at < TURN_KEEP) return turn.ice;
  if (Date.now() - turn.at < 60_000 && !turn.ice) return null;   // (failed less than a minute ago: don't hammer it)
  turn.busy ??= (async () => {
    try {
      const res = await fetch(`${TURN_API}/v1/turn/keys/${encodeURIComponent(TURN_ID)}/credentials/generate-ice-servers`, {
        method: 'POST', headers: { authorization: `Bearer ${TURN_TOKEN}`, 'content-type': 'application/json' },
        body: JSON.stringify({ ttl: 86400 }), signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const j = await res.json();
      let ice = j.iceServers; if (!Array.isArray(ice)) ice = ice ? [ice] : [];
      // (port 53 is blocked in browsers: Cloudflare's docs say to leave those addresses out)
      ice = ice.map((x) => ({ urls: [].concat(x.urls ?? []).filter((u) => typeof u === 'string' && !/:53(\?|$)/.test(u)), username: x.username, credential: x.credential }))
        .filter((x) => x.urls.length);
      turn.ice = ice.length ? ice : null;
    } catch (e) { console.error('turn', e.message); turn.ice = null; }
    turn.at = Date.now(); turn.busy = null;
    return turn.ice;
  })();
  return turn.busy;
}

/** code → room */
const rooms = new Map();
/** every open connection */
const conns = new Set();
let nextConn = 1;

// ------------------------------------------------------------------ helpers
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
function newCode() {
  let c;
  do c = Array.from({ length: 4 }, () => CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]).join('');
  while (rooms.has(c));
  return c;
}
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, max);
function send(ws, obj) { if (ws.isOpen()) ws.out(JSON.stringify(obj)); }
const friends = createFriends({ conns, send, clean, store });
const peerInfo = (ws) => ({ id: ws.pid, uid: ws.user.uid, name: ws.user.name, picture: ws.user.picture, google: ws.user.google, slot: ws.slot, outfit: ws.outfit, away: !!ws.gone });
function roomInfo(r) {
  const host = r.peers.get(r.hostId);
  return { code: r.code, name: r.name, public: r.public, state: r.state, players: r.peers.size, max: r.max, host: host?.user.name ?? '?', farm: r.farm, save: r.save ?? '', locked: !!r.locked };
}
function broadcast(r, obj, except) { for (const p of r.peers.values()) if (p !== except) send(p, obj); }
function publicRooms() {
  return [...rooms.values()].filter((r) => r.public && !r.locked && r.peers.size < r.max).map(roomInfo)
    .sort((a, b) => (a.state === 'lobby' ? 0 : 1) - (b.state === 'lobby' ? 0 : 1) || b.players - a.players).slice(0, 50);
}

// Sign-in passes (s36, the desktop app): a Google ID token lasts 1 h and the desktop app can't refresh it quietly
// (Google sign-in runs in the system browser there). A verified Google sign-in gets a pass signed by this server
// (30 days, renewed on every hello): the next hello with it is the same Google account, no new token needed.
const PASS_KEY = String(E.PASS_KEY || crypto.randomBytes(32).toString('hex'));
const PASS_DAYS = 30;
const b64u = (b) => Buffer.from(b).toString('base64url');
const passSig = (body) => crypto.createHmac('sha256', PASS_KEY).update(body).digest('base64url');
function makePass(u) {
  const body = b64u(JSON.stringify({ uid: u.uid, picture: u.picture, owner: !!u.owner, admin: !!u.admin, gn: u.gname, exp: Date.now() + PASS_DAYS * 86400_000 }));
  return body + '.' + passSig(body);
}
function readPass(pass) {
  const [body, sig] = String(pass ?? '').split('.');
  if (!body || !sig || body.length > 2000) return null;
  const want = passSig(body);
  if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return typeof p.uid === 'string' && p.uid.startsWith('g:') && p.exp > Date.now() ? p : null;
  } catch { return null; }
}

async function identify(m) {
  const guestName = clean(m.name, 16) || 'Pig';
  // (tests only: a fake Google account per name — never set TEST_ACCOUNTS on a real server)
  if (E.TEST_ACCOUNTS === '1' && m.test) return { uid: 'g:test-' + clean(m.test, 24), google: true, owner: m.test === 'owner', admin: m.test === 'admin', name: guestName, picture: '' };
  if (m.token && GOOGLE_CLIENT_ID) {
    try {
      const { payload } = await jwtVerify(String(m.token), googleKeys, {
        issuer: ['https://accounts.google.com', 'accounts.google.com'], audience: GOOGLE_CLIENT_ID,
      });
      const email = typeof payload.email === 'string' && payload.email_verified !== false ? payload.email.toLowerCase() : '';
      const gname = clean(payload.given_name || payload.name, 16);
      return {
        uid: 'g:' + payload.sub, google: true, owner: !!email && OWNER_HASHES.has(sha256(email)), admin: !!email && ADMIN_HASHES.has(sha256(email)),
        name: clean(m.name, 16) || gname || 'Pig', gname,
        picture: typeof payload.picture === 'string' && payload.picture.startsWith('https://') ? payload.picture : '',
      };
    } catch (e) {
      if (!m.pass) return { uid: 'guest:' + crypto.randomUUID(), google: false, name: guestName, picture: '', error: 'auth' };
    }
  }
  if (m.pass) {
    const p = readPass(m.pass);
    if (p) return { uid: p.uid, google: true, owner: !!p.owner, admin: !!p.admin, name: clean(m.name, 16) || clean(p.gn, 16) || 'Pig', gname: clean(p.gn, 16), picture: typeof p.picture === 'string' && p.picture.startsWith('https://') ? p.picture : '' };
    return { uid: 'guest:' + crypto.randomUUID(), google: false, name: guestName, picture: '', error: 'auth' };
  }
  return { uid: 'guest:' + crypto.randomUUID(), google: false, name: guestName, picture: '' };
}

function join(ws, r, want = {}, fresh = true) {
  // the same browser tab again: its connection dropped (it reconnects) or its page reloaded while the old connection
  // lingers — it takes its own seat back (same id, same slot, same pig; still the host if it was): no "clone"
  const old = ws.tab ? [...r.peers.values()].find((p) => p !== ws && p.tab === ws.tab) : null;
  if (old) {
    // (if that old connection is still alive — the same tab open twice — it's told so and doesn't fight back)
    clearTimeout(old.graceTimer); old.room = null; send(old, { op: 'replaced' });
    try { old.end(4001, 'replaced'); } catch { /* gone */ }
    setTimeout(() => { try { old.kill(); } catch { /* gone */ } }, 2000);
    ws.pid = old.pid; ws.slot = old.slot; ws.room = r;
    r.peers.set(ws.pid, ws);
    send(ws, { op: 'joined', room: roomInfo(r), key: r.key, you: ws.pid, host: r.hostId, peers: [...r.peers.values()].map(peerInfo), back: true });
    broadcast(r, { op: 'peer_back', peer: peerInfo(ws), fresh }, ws);
    if (fresh && ws.pid === r.hostId) broadcast(r, { op: 'host', id: ws.pid }, ws);   // a new page: new direct connections
    broadcast(r, { op: 'room', room: roomInfo(r) }, ws);
    friends.touchRoom(r);
    return;
  }
  // the host is away switching farms: its tab gets seat 0 back and becomes the host again; seat 0 waits for it
  const returning = !r.hostId && r.hostTab && ws.tab === r.hostTab;
  const used = new Set([...r.peers.values()].map((p) => p.slot));
  const wSlot = Number(want.slot), wPid = Number(want.pid);
  let slot = returning ? 0 : !r.hostId && r.hostTab ? 1 : 0; while (used.has(slot)) slot++;
  // (the room came back after a server restart: everyone asks for the seat they had)
  if (Number.isInteger(wSlot) && wSlot >= 0 && wSlot < r.max && !used.has(wSlot) && (wSlot !== 0 || !r.hostTab || returning || want.host)) slot = wSlot;
  let pid = 1; while (r.peers.has(pid)) pid++;
  if (Number.isInteger(wPid) && wPid > 0 && wPid < 250 && !r.peers.has(wPid)) pid = wPid;
  ws.pid = pid; ws.slot = slot; ws.room = r;
  r.peers.set(pid, ws);
  r.passes?.add(ws.user.uid);   // (once in, always welcome back: a reload / regroup into a locked room)
  if (returning || (!r.hostId && !r.hostTab)) { r.hostId = pid; r.hostTab = ws.tab; r.switchUntil = 0; }
  send(ws, { op: 'joined', room: roomInfo(r), key: r.key, you: pid, host: r.hostId, peers: [...r.peers.values()].map(peerInfo) });
  broadcast(r, { op: 'peer_join', peer: peerInfo(ws) }, ws);
  if (returning) broadcast(r, { op: 'host', id: pid }, ws);
  broadcast(r, { op: 'room', room: roomInfo(r) }, ws);
  friends.touchRoom(r);
}
/** The connection dropped without a goodbye: the seat waits GRACE for the same tab to come back. */
function away(ws) {
  const r = ws.room; if (!r || ws.gone) return;
  ws.gone = Date.now();
  broadcast(r, { op: 'peer_away', id: ws.pid, host: ws.pid === r.hostId }, ws);
  ws.graceTimer = setTimeout(() => { if (ws.room === r) leave(ws, 'lost'); }, GRACE);
}
function closeRoom(r, reason) {
  for (const p of r.peers.values()) { p.room = null; send(p, { op: 'closed', reason }); friends.touch(p.user?.uid); }
  rooms.delete(r.code);
}

function leave(ws, reason = 'left') {
  const r = ws.room; if (!r) return;
  ws.room = null; clearTimeout(ws.graceTimer);
  r.peers.delete(ws.pid);
  friends.touch(ws.user?.uid); friends.touchRoom(r);
  // the host is switching farms (its page reloads): the room waits for it
  if (r.switchUntil > Date.now() && (ws.pid === r.hostId || !r.hostId)) {
    if (ws.pid === r.hostId) {
      r.hostId = 0;
      // (only if the host is still away when THIS wait ends: an earlier switch's timer must not close the room during a
      // later one — two farm switches / regroups within 45 s closed the room on everyone)
      setTimeout(() => { if (!r.hostId && Date.now() >= r.switchUntil - 100 && rooms.get(r.code) === r) closeRoom(r, 'host_left'); }, r.switchUntil - Date.now());
    }
    broadcast(r, { op: 'peer_leave', id: ws.pid, reason });
    return;
  }
  if (ws.pid === r.hostId || r.peers.size === 0 || ![...r.peers.values()].some((p) => !p.gone)) {
    // the game lives in the host's browser: no host, no game
    closeRoom(r, 'host_left');
    return;
  }
  broadcast(r, { op: 'peer_leave', id: ws.pid, reason });
  broadcast(r, { op: 'room', room: roomInfo(r) });
}

function createRoom(ws, m, code = newCode(), want = {}) {
  const r = {
    code, name: clean(m.name, 28) || `${ws.user.name}'s farm`, public: m.public !== false,
    max: Math.min(MAX_PLAYERS, Math.max(1, Number(m.max) || MAX_PLAYERS)), state: m.state === 'playing' ? 'playing' : 'lobby', farm: clean(m.farm, 16) || 'farm1',
    peers: new Map(), hostId: 0, created: Date.now(), save: typeof m.save === 'string' ? clean(m.save, 40) : '',
    // (user s50) locked = only with an invitation: a friend's invite / an accepted join request (`passes`), or the host's
    // invite link (it carries `key`); the room code alone is refused
    locked: m.locked === true, key: typeof m.key === 'string' && /^[a-z0-9]{8}$/.test(m.key) ? m.key : crypto.randomBytes(6).toString('base64url').toLowerCase().replace(/[^a-z0-9]/g, 'x').slice(0, 8), passes: new Set(),
  };
  rooms.set(r.code, r);
  join(ws, r, want, false);
}

// ------------------------------------------------------------------ control messages
async function control(ws, m) {
  if (m.op === 'ping') return send(ws, { op: 'pong', t: m.t });
  if (m.op === 'hello') {
    if (ws.user) return;
    if (m.v !== VERSION) return send(ws, { op: 'error', code: 'version' });
    ws.user = { pending: true };
    ws.outfit = typeof m.outfit === 'string' ? m.outfit.slice(0, 600) : '';
    ws.tab = clean(m.tab, 40);
    ws.user = await identify(m);
    ws.user.tester = testerOf(m.access);
    // (TEST_ACCOUNTS: a code-free test account)
    if (E.TEST_ACCOUNTS === '1' && m.test && m.test !== 'admin') ws.user.tester = 1;
    if (EARLY_ACCESS && !ws.user.owner && !ws.user.admin && (!ws.user.tester || revoked.has(ws.user.tester))) {
      const off = !!ws.user.tester;   // a real code the owner blocked
      ws.user = null;
      send(ws, { op: 'error', code: 'access', off });
      setTimeout(() => { try { ws.end(4003, 'access'); } catch { /* gone */ } }, 300);
      return;
    }
    const ice = await turnServers();
    friends.hello(ws);
    send(ws, { op: 'welcome', you: { uid: ws.user.uid, name: ws.user.name, picture: ws.user.picture, google: ws.user.google, owner: !!ws.user.owner, admin: !!ws.user.admin, num: ws.user.num ?? '' }, authError: ws.user.error, ...(ws.user.google ? { pass: makePass(ws.user) } : {}), googleEnabled: !!GOOGLE_CLIENT_ID, ...(ice ? { ice } : {}) });
    send(ws, friends.listFor(ws));
    friends.progHello(ws);
    return;
  }
  if (!ws.user || ws.user.pending) return send(ws, { op: 'error', code: 'hello' });
  const r = ws.room;
  switch (m.op) {
    case 'list': return send(ws, { op: 'rooms', rooms: publicRooms() });
    case 'create': if (r) leave(ws); return createRoom(ws, m);
    case 'join': {
      const room = rooms.get(clean(m.code, 4).toUpperCase());
      if (!room) return send(ws, { op: 'error', code: 'notfound' });
      if (room === r) return;
      const mine = ws.tab && [...room.peers.values()].some((p) => p.tab === ws.tab);   // (its own seat, held for it)
      if (!mine && room.peers.size >= room.max) return send(ws, { op: 'error', code: 'full' });
      if (!mine && room.locked && m.key !== room.key && !room.passes.has(ws.user.uid) && !(ws.tab && ws.tab === room.hostTab)) return send(ws, { op: 'error', code: 'locked' });
      if (r) leave(ws);
      return join(ws, room);
    }
    case 'quick': {
      if (r) leave(ws);
      const open = [...rooms.values()].filter((x) => x.public && !x.locked && x.peers.size < x.max)
        .sort((a, b) => (a.state === 'lobby' ? 0 : 1) - (b.state === 'lobby' ? 0 : 1) || b.peers.size - a.peers.size)[0];
      return open ? join(ws, open) : createRoom(ws, { public: true, farm: m.farm });
    }
    case 'rejoin': {   // the connection dropped and came back: the same seat (or the room itself, if this server restarted)
      const code = clean(m.code, 4).toUpperCase();
      let room = rooms.get(code);
      const want = { pid: m.pid, slot: m.slot, host: m.host === true };
      if (!room && m.host === true && /^[A-Z]{4}$/.test(code)) { if (r) leave(ws); return createRoom(ws, m, code, want); }
      if (!room) return send(ws, { op: 'error', code: 'notfound', rejoin: true });
      if (room === r) return;
      const mine = ws.tab && [...room.peers.values()].some((p) => p.tab === ws.tab);
      if (!mine && room.peers.size >= room.max) return send(ws, { op: 'error', code: 'full', rejoin: true });
      if (r) leave(ws);
      return join(ws, room, want, false);
    }
    case 'leave': return leave(ws);
    case 'room': {   // host changes the room (state lobby / playing, name, public, farm, story save label)
      if (!r || r.hostId !== ws.pid) return;
      if (m.state === 'lobby' || m.state === 'playing') r.state = m.state;
      // another farm: every page (the host's too) reloads onto it; the room waits for the host to come back
      if (typeof m.farm === 'string' && /^farm\d{1,2}$/.test(m.farm) && m.farm !== r.farm) { r.farm = m.farm; r.state = 'lobby'; r.hostTab = ws.tab; r.switchUntil = Date.now() + SWITCH_GRACE; }
      // the game is over: everyone back to the room's lobby together (every page reloads; the room waits for the host)
      // (stay = the pages go back to the room's lobby without reloading: nobody leaves, no wait for the host)
      if (m.regroup === true) { r.state = 'lobby'; if (m.stay !== true) { r.hostTab = ws.tab; r.switchUntil = Date.now() + SWITCH_GRACE; } }
      if (typeof m.public === 'boolean') r.public = m.public;
      if (typeof m.locked === 'boolean') r.locked = m.locked;
      if (m.name) r.name = clean(m.name, 28) || r.name;
      if (typeof m.save === 'string') r.save = clean(m.save, 40);   // the host's story save ("💾 2 · ★★☆☆☆"), shown to the players
      friends.touchRoom(r);
      return broadcast(r, { op: 'room', room: roomInfo(r), regroup: m.regroup === true || undefined, stay: (m.regroup === true && m.stay === true) || undefined });
    }
    case 'kick': {
      if (!r || r.hostId !== ws.pid) return;
      const p = r.peers.get(Number(m.id)); if (!p || p === ws) return;
      send(p, { op: 'kicked' }); leave(p, 'kicked');
      return;
    }
    case 'outfit': {
      ws.outfit = typeof m.outfit === 'string' ? m.outfit.slice(0, 600) : '';
      if (r) broadcast(r, { op: 'peer_update', peer: peerInfo(ws) });
      return;
    }
    case 'name': {
      ws.user.name = clean(m.name, 16) || ws.user.name;
      friends.rename(ws, ws.user.name);   // (a Google account: its friends see the new name too)
      if (r) broadcast(r, { op: 'peer_update', peer: peerInfo(ws) });
      return;
    }
    case 'chat': {
      const text = clean(m.text, 160); if (!r || !text) return;
      return broadcast(r, { op: 'chat', from: ws.pid, name: ws.user.name, text });
    }
    // the owner: who's online, and coins / levels for anyone of them
    case 'users': {
      if (!ws.user.owner) return;
      const users = [...conns].filter((c) => c.user && !c.user.pending).map((c) => ({ id: c.cid, name: c.user.name, google: c.user.google, tester: c.user.tester || 0, room: c.room?.code ?? '', me: c === ws }));
      return send(ws, { op: 'users', users });
    }
    case 'gift': {
      if (!ws.user.owner) return;
      const to = [...conns].find((c) => c.cid === Number(m.to) && c.user && !c.user.pending);
      if (!to) return send(ws, { op: 'error', code: 'nouser' });
      const coins = Math.max(0, Math.min(1e7, Math.round(Number(m.coins) || 0))), levels = Math.max(0, Math.min(50, Math.round(Number(m.levels) || 0)));
      send(to, { op: 'gift', coins, levels, from: ws.user.name });
      return send(ws, { op: 'gifted', to: to.cid, name: to.user.name, coins, levels });
    }
    case 'grant': {   // the owner lets someone use the admin mode (or takes it back): their browser keeps it
      if (!ws.user.owner) return;
      const to = [...conns].find((c) => c.cid === Number(m.to) && c.user && !c.user.pending);
      if (!to) return send(ws, { op: 'error', code: 'nouser' });
      send(to, { op: 'grant', admin: !!m.admin, from: ws.user.name });
      return send(ws, { op: 'granted', to: to.cid, name: to.user.name, admin: !!m.admin });
    }
    // the owner: every tester code (blocked or not, who's playing with it); block / restore one
    case 'codes': {
      if (!ws.user.owner) return;
      return send(ws, codesMsg());
    }
    case 'code': {
      if (!ws.user.owner) return;
      const n = Math.round(Number(m.n));
      if (!(n >= 1 && n <= CODE_COUNT)) return;
      if (m.off) revoked.add(n); else revoked.delete(n);
      saveRevoked();
      // blocked: whoever plays with it now is out at once (their seat freed, the lock card on their screen)
      if (m.off) for (const c of live()) if (!c.user.owner && !c.user.admin && c.user.tester === n) {
        if (c.room) leave(c);
        c.user.tester = 0;   // (not counted on the code any more)
        send(c, { op: 'error', code: 'access', off: true });
        setTimeout(() => { try { c.end(4003, 'access'); } catch { /* gone */ } }, 300);
      }
      return send(ws, codesMsg());
    }
    case 'fr': return friends.op(ws, m);
    case 'prog': return friends.setProg(ws, m.p);
    // WebRTC signalling for the direct (peer-to-peer) connection: forwarded to one peer of the room
    case 'signal': {
      const p = r?.peers.get(Number(m.to)); if (!p) return;
      return send(p, { op: 'signal', from: ws.pid, data: m.data });
    }
  }
}

// ------------------------------------------------------------------ the host's entry points
const DEBUG = !!E.DEBUG;
/** A new connection (call before its first message). */
function open(ws, origin = '') {
  ws.cid = nextConn++;
  ws.budget = 400; ws.budgetT = Date.now(); ws.seen = Date.now();
  conns.add(ws);
  if (DEBUG) console.log('connect', ws.cid, origin);
}
/** A frame from it: a string (text frame) or a Uint8Array (binary frame, changed in place). */
function message(ws, data) {
  ws.seen = Date.now();
  // flood guard: ~400 messages per second
  const now = ws.seen;
  ws.budget = Math.min(400, ws.budget + ((now - ws.budgetT) / 1000) * 400); ws.budgetT = now;
  if ((ws.budget -= 1) < 0) return;
  if (typeof data === 'string') {
    if (data.length > 8192) return;
    let m; try { m = JSON.parse(data); } catch { return; }
    if (DEBUG && m?.op !== 'ping') console.log(ws.cid, m?.op);
    if (m && typeof m.op === 'string') control(ws, m).catch((e) => console.error('control', e));
    return;
  }
  const r = ws.room; if (!r || data.length < 2 || data.length > 256 * 1024) return;
  const to = data[0];
  data[0] = ws.pid;
  const ok = (p) => p.isOpen() && p.backlog() < BACKLOG;
  if (to === 0) { for (const p of r.peers.values()) if (p !== ws && ok(p)) p.out(data); }
  else { const p = r.peers.get(to); if (p && ok(p)) p.out(data); }
}
/** It closed (any way). */
function closed(ws, code) {
  if (!conns.delete(ws)) return;
  if (DEBUG) console.log('close', ws.cid, code);
  away(ws);
  friends.touch(ws.user?.uid);
}
/** The status page ("/"). */
function status(at = '') {
  let players = 0; for (const r of rooms.values()) players += r.peers.size;
  return { name: 'porkour-server', version: VERSION, rooms: rooms.size, players, accounts: friends.count(), google: !!GOOGLE_CLIENT_ID, access: EARLY_ACCESS, turn: !!(TURN_ID && TURN_TOKEN), at };
}

return { open, message, closed, status, publicRooms, conns, EARLY_ACCESS, GOOGLE_CLIENT_ID };
}

// Smoke test: two clients, create / list / join / relay / leave. Run: npm test (starts its own server on :8099).
import { spawn } from 'node:child_process';
import WebSocket from 'ws';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 8099;
/** TARGET=worker npm test = the same test against the Cloudflare version (wrangler dev). */
const WORKER = process.env.TARGET === 'worker';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function startServer(extra = { EARLY_ACCESS: '0', TEST_ACCOUNTS: '1' }, port = PORT) {
  const vars = { GRACE_MS: '1500', SWITCH_MS: '1500', ...extra };
  if (WORKER) {   // the Cloudflare version (worker.js) in wrangler's local runtime
    // (a fresh storage folder every run: accounts saved by an earlier run would change the friends' names)
    const store = fs.mkdtempSync(path.join(os.tmpdir(), 'porkour-wrangler-'));
    const args = ['wrangler', 'dev', '--persist-to', store, '--port', String(port), '--ip', '127.0.0.1', '--inspector-port', String(port + 100), ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])];
    const p = spawn('npx', args, { detached: true, env: { ...process.env, NO_PROXY: '*', no_proxy: '*' }, stdio: ['ignore', 'pipe', 'pipe'] });
    let log = '';
    await new Promise((r, j) => {
      const on = (d) => { log += d; if (/Ready on/.test(log)) r(); };
      p.stdout.on('data', on); p.stderr.on('data', on);
      setTimeout(() => j(new Error('wrangler did not start:\n' + log)), 60000);
    });
    await wait(500);
    return { kill: () => { try { process.kill(-p.pid, 'SIGKILL'); } catch { /* gone */ } } };
  }
  const p = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(port), ...vars }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((r) => p.stdout.once('data', r));
  return p;
}
let srv = await startServer();
/** A connected + greeted client with a tab id. */
async function hello(name, tab) { const c = client(); await c.open; c.send({ op: 'hello', v: 1, name, tab }); await c.next('welcome'); return c; }

function client(port = PORT) {
  const ws = new WebSocket(`ws://localhost:${port}`);
  const inbox = [];
  const waiters = [];
  ws.on('message', (d, bin) => {
    const m = bin ? { op: 'bin', data: d } : JSON.parse(d.toString());
    const i = waiters.findIndex((w) => w.op === m.op);
    if (i >= 0) waiters.splice(i, 1)[0].res(m); else inbox.push(m);
  });
  const next = (op) => {
    const i = inbox.findIndex((m) => m.op === op);
    if (i >= 0) return Promise.resolve(inbox.splice(i, 1)[0]);
    return new Promise((res, rej) => { waiters.push({ op, res }); setTimeout(() => rej(new Error('timeout ' + op)), 3000); });
  };
  const send = (m) => ws.send(JSON.stringify(m));
  return { ws, next, send, open: new Promise((r) => ws.on('open', r)) };
}

try {
  const a = client(), b = client();
  await Promise.all([a.open, b.open]);
  a.send({ op: 'hello', v: 1, name: 'Alice<script>' }); b.send({ op: 'hello', v: 1, name: 'Bob', token: 'bad' });
  const wa = await a.next('welcome'), wb = await b.next('welcome');
  assert.equal(wa.you.name, 'Alicescript'); assert.equal(wb.you.google, false);
  a.send({ op: 'create', name: 'Test farm', public: true });
  const ja = await a.next('joined');
  assert.equal(ja.you, 1); assert.equal(ja.host, 1); assert.equal(ja.peers[0].slot, 0);
  b.send({ op: 'list' });
  const list = await b.next('rooms');
  assert.equal(list.rooms.length, 1); assert.equal(list.rooms[0].code, ja.room.code);
  b.send({ op: 'join', code: ja.room.code.toLowerCase() });
  const jb = await b.next('joined');
  assert.equal(jb.you, 2); assert.equal(jb.peers.find((p) => p.id === 2).slot, 1);
  const pj = await a.next('peer_join'); assert.equal(pj.peer.name, 'Bob');
  // binary relay: b → host (1)
  b.ws.send(Buffer.from([1, 42, 43]));
  const bin = await a.next('bin'); assert.deepEqual([...bin.data], [2, 42, 43]);
  // broadcast from host
  a.ws.send(Buffer.from([0, 7]));
  const bin2 = await b.next('bin'); assert.deepEqual([...bin2.data], [1, 7]);
  a.send({ op: 'chat', text: 'hi' }); assert.equal((await b.next('chat')).text, 'hi');
  a.send({ op: 'room', state: 'playing' }); assert.equal((await b.next('room')).room.state, 'playing');
  a.send({ op: 'room', save: '💾 2 · ★★☆☆☆<b>' }); assert.equal((await b.next('room')).room.save, '💾 2 · ★★☆☆☆b');   // the host's story save, shown to the players
  b.send({ op: 'join', code: 'ZZZZ' }); assert.equal((await b.next('error')).code, 'notfound');
  // host leaves (says goodbye) → room closes
  a.send({ op: 'leave' }); a.ws.close();
  assert.equal((await b.next('closed')).reason, 'host_left');
  b.send({ op: 'list' }); assert.equal((await b.next('rooms')).rooms.length, 0);
  // quick play creates a room when none is open
  b.send({ op: 'quick' }); assert.equal((await b.next('joined')).you, 1);
  b.ws.close();
  // a tab that reloads (same tab id) replaces its lingering old connection: no clone, same seat
  const h = client(), p1 = client();
  await Promise.all([h.open, p1.open]);
  h.send({ op: 'hello', v: 1, name: 'Host', tab: 'tabH' }); p1.send({ op: 'hello', v: 1, name: 'Pl', tab: 'tabP' });
  await h.next('welcome'); await p1.next('welcome');
  h.send({ op: 'create', name: 'R', public: false, farm: 'farm1' });
  const jh = await h.next('joined');
  p1.send({ op: 'join', code: jh.room.code }); assert.equal((await p1.next('joined')).peers.length, 2);
  const p2 = client(); await p2.open;   // the same tab after a reload (p1 still open = the ghost)
  p2.send({ op: 'hello', v: 1, name: 'Pl', tab: 'tabP' }); await p2.next('welcome');
  p2.send({ op: 'join', code: jh.room.code });
  const j2 = await p2.next('joined');
  assert.equal((await p1.next('replaced')).op, 'replaced', 'the old live connection is told (no reconnect war)');
  assert.equal(j2.peers.length, 2, 'the ghost is gone'); assert.equal(j2.peers.find((x) => x.id === j2.you).slot, 1, 'same seat');
  // the host switches farms: its page reloads, the room waits, it comes back as host in seat 0
  h.send({ op: 'room', farm: 'farm3' });
  assert.equal((await p2.next('room')).room.farm, 'farm3');
  h.ws.close();
  await new Promise((r) => setTimeout(r, 200));
  const h2 = client(); await h2.open;
  h2.send({ op: 'hello', v: 1, name: 'Host', tab: 'tabH' }); await h2.next('welcome');
  h2.send({ op: 'join', code: jh.room.code });
  const jh2 = await h2.next('joined');
  assert.equal(jh2.host, jh2.you, 'host again'); assert.equal(jh2.peers.find((x) => x.id === jh2.you).slot, 0);
  assert.equal((await p2.next('host')).id, jh2.you);
  // the game is over: the host regroups the room — every page reloads, the room waits, all back in its lobby together
  h2.send({ op: 'room', state: 'playing' }); await p2.next('room');
  h2.send({ op: 'room', regroup: true });
  let rg = await p2.next('room'); for (let k = 0; k < 4 && !rg.regroup; k++) rg = await p2.next('room');
  assert.equal(rg.regroup, true); assert.equal(rg.room.state, 'lobby');
  h2.ws.close(); p2.ws.close();
  await new Promise((r) => setTimeout(r, 200));
  const p3 = client(), h3 = client(); await Promise.all([p3.open, h3.open]);
  p3.send({ op: 'hello', v: 1, name: 'Pl', tab: 'tabP' }); await p3.next('welcome');
  p3.send({ op: 'join', code: jh.room.code }); assert.equal((await p3.next('joined')).room.state, 'lobby', 'the player is back in the room first');
  h3.send({ op: 'hello', v: 1, name: 'Host', tab: 'tabH' }); await h3.next('welcome');
  h3.send({ op: 'join', code: jh.room.code });
  const jh3 = await h3.next('joined'); assert.equal(jh3.host, jh3.you, 'host again after the regroup');
  // only the owner may give coins
  p3.send({ op: 'users' }); p3.send({ op: 'gift', to: 1, coins: 100 });
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(h3.ws.readyState, 1);
  h3.ws.close(); p3.ws.close(); p1.ws.close();
  // ---- a locked room (user s50): the code alone is refused, the invite link's key lets in
  {
    const H = await hello('Host', 'lH'), A = await hello('A', 'lA'), B = await hello('B', 'lB');
    H.send({ op: 'create', name: 'Locked', public: true, locked: true, farm: 'farm1' });
    const jh = await H.next('joined'); assert.equal(jh.room.locked, true); assert.ok(/^[a-z0-9]{8}$/.test(jh.key));
    A.send({ op: 'join', code: jh.room.code }); assert.equal((await A.next('error')).code, 'locked');
    A.send({ op: 'list' }); assert.ok(!(await A.next('rooms')).rooms.some((x) => x.code === jh.room.code), 'not in the public list');
    B.send({ op: 'join', code: jh.room.code, key: jh.key }); assert.equal((await B.next('joined')).room.code, jh.room.code);
    H.send({ op: 'room', locked: false }); await H.next('room');
    A.send({ op: 'join', code: jh.room.code }); assert.equal((await A.next('joined')).room.locked, false);
    for (const c of [H, A, B]) { c.send({ op: 'leave' }); c.ws.close(); }
  }
  // ---- two regroups / farm switches in a row (within the wait): the first one's timer must not close the room
  {
    const H = await hello('Host', 'sH'), A = await hello('A', 'sA');
    H.send({ op: 'create', name: 'Twice', public: false, farm: 'farm1' });
    const code = (await H.next('joined')).room.code;
    A.send({ op: 'join', code }); await A.next('joined');
    H.send({ op: 'room', regroup: true }); H.send({ op: 'leave' }); H.ws.close();
    await wait(300);
    const H2 = await hello('Host', 'sH'); H2.send({ op: 'join', code }); assert.equal((await H2.next('joined')).host, 1);
    await wait(500);
    H2.send({ op: 'room', farm: 'farm2' }); H2.send({ op: 'leave' }); H2.ws.close();
    await wait(1200);   // the first wait ends here (1.5 s after the first regroup) — the host is away again
    const H3 = await hello('Host', 'sH'); H3.send({ op: 'join', code });
    const j3 = await H3.next('joined'); assert.equal(j3.room.code, code, 'the room survived'); assert.equal(j3.host, j3.you);
    for (const c of [H3, A]) { c.send({ op: 'leave' }); c.ws.close(); }
  }
  // ---- regroup in place (s39, `stay`): the room is back in its lobby, nobody reloads, no wait for the host —
  // the host leaving afterwards closes the room straight away (not after the switch wait)
  {
    const H = await hello('Host', 'gH'), A = await hello('A', 'gA');
    H.send({ op: 'create', name: 'Stay', public: false, farm: 'farm1' });
    const code = (await H.next('joined')).room.code;
    A.send({ op: 'join', code }); await A.next('joined');
    H.send({ op: 'room', state: 'playing' }); await A.next('room');
    H.send({ op: 'room', regroup: true, stay: true });
    let rg = await A.next('room'); for (let k = 0; k < 4 && !rg.regroup; k++) rg = await A.next('room');
    assert.equal(rg.stay, true); assert.equal(rg.room.state, 'lobby');
    H.send({ op: 'room', state: 'playing' }); assert.equal((await A.next('room')).room.state, 'playing', 'a new round in the same room');
    H.send({ op: 'leave' });
    assert.equal((await A.next('closed')).op, 'closed', 'no switch wait after an in-place regroup');
    H.ws.close(); A.ws.close();
  }
  // ---- reconnects: a dropped connection keeps its seat (GRACE_MS 1.5 s here), the same tab takes it back
  {
    const H = await hello('Host', 'tH'), A = await hello('A', 'tA'), B = await hello('B', 'tB'), C = await hello('C', 'tC');
    H.send({ op: 'create', name: 'Four', public: true, farm: 'farm2' });
    const jH = await H.next('joined'), code = jH.room.code;
    for (const c of [A, B, C]) { c.send({ op: 'join', code }); await c.next('joined'); }
    H.send({ op: 'room', state: 'playing' }); await A.next('room');
    const D = await hello('D', 'tD'); D.send({ op: 'join', code }); assert.equal((await D.next('error')).code, 'full', '5th player: full');
    // B's Wi-Fi drops: everyone hears it's away, its seat stays
    B.ws.terminate();
    const pa = await H.next('peer_away'); assert.equal(pa.host, false);
    D.send({ op: 'join', code }); assert.equal((await D.next('error')).code, 'full', 'the dropped seat is held');
    const B2 = await hello('B', 'tB'); B2.send({ op: 'rejoin', code, pid: pa.id, slot: 2 });
    const jb2 = await B2.next('joined');
    assert.equal(jb2.you, pa.id, 'same id'); assert.equal(jb2.back, true); assert.equal(jb2.room.state, 'playing');
    const pb = await H.next('peer_back'); assert.equal(pb.peer.id, pa.id); assert.equal(pb.fresh, false);
    await A.next('peer_away'); await A.next('peer_back');
    // relay still works to the seat it took back
    H.ws.send(Buffer.from([pa.id, 9])); assert.deepEqual([...(await B2.next('bin')).data], [1, 9]);
    // the HOST drops: the room waits, the host's tab comes back as host
    H.ws.terminate();
    assert.equal((await A.next('peer_away')).host, true);
    const H2 = await hello('Host', 'tH'); H2.send({ op: 'rejoin', code, pid: 1, slot: 0, host: true, farm: 'farm2', state: 'playing' });
    const jh2 = await H2.next('joined'); assert.equal(jh2.you, 1); assert.equal(jh2.host, 1, 'still the host');
    assert.equal((await A.next('peer_back')).peer.id, 1);
    // C never comes back: after the grace its seat frees up
    C.ws.terminate(); await H2.next('peer_away');
    assert.equal((await H2.next('peer_leave')).reason, 'lost');
    // the server restarts (a deploy, a crash): the host brings its room back with the same code, players their seats
    srv.kill(); await wait(300); srv = await startServer();
    const H3 = await hello('Host', 'tH');
    const A2 = await hello('A', 'tA'); A2.send({ op: 'rejoin', code, pid: 2, slot: 1 });
    assert.equal((await A2.next('error')).code, 'notfound', 'a player first: not there yet (it retries)');
    H3.send({ op: 'rejoin', code, pid: 1, slot: 0, host: true, farm: 'farm2', state: 'playing', name: 'Four', public: true });
    const jh3 = await H3.next('joined'); assert.equal(jh3.room.code, code); assert.equal(jh3.room.state, 'playing'); assert.equal(jh3.room.farm, 'farm2'); assert.equal(jh3.you, 1);
    A2.send({ op: 'rejoin', code, pid: 2, slot: 1 });
    const ja2 = await A2.next('joined'); assert.equal(ja2.you, 2); assert.equal(ja2.host, 1); assert.equal(ja2.peers.find((x) => x.id === 2).slot, 1);
    // a player can't grab the host's seat or make a room by "rejoining"
    const E = await hello('E', 'tE'); E.send({ op: 'rejoin', code: 'QQQQ', pid: 1, slot: 0 }); assert.equal((await E.next('error')).code, 'notfound');
    E.send({ op: 'rejoin', code, pid: 1, slot: 0 }); const je = await E.next('joined'); assert.notEqual(je.you, 1); assert.notEqual(je.peers.find((x) => x.id === je.you).slot, 0);
    for (const c of [H3, A2, E, D, A, B2, H2]) c.ws.close();
  }
  // early access: the tester list here = the game's list (web/src/net/access.ts); no code / a wrong code = refused
  {
    const { readFileSync } = await import('node:fs');
    const fp = (txt) => [...txt.matchAll(/\['([0-9a-f]{64})', (\d+)\]/g)].map((x) => x[1] + ':' + x[2]).sort().join();
    const web = fp(readFileSync(new URL('../web/src/net/access.ts', import.meta.url), 'utf8'));
    const mine = fp(readFileSync(new URL('./hub.js', import.meta.url), 'utf8'));
    assert.ok(web.length > 64, 'the game has tester codes'); assert.equal(mine, web, 'hub.js ACCESS = web/src/net/access.ts CODES');
    const ea = await startServer({}, PORT + 1);
    try {
      for (const access of [undefined, 'AAAA-BBBB-CCCC', '']) {
        const c = client(PORT + 1); await c.open;
        c.send({ op: 'hello', v: 1, name: 'NoCode', tab: 'tX', access });
        assert.equal((await c.next('error')).code, 'access', 'refused without a valid code');
        const closed = await new Promise((r) => { c.ws.on('close', (code) => r(code)); setTimeout(() => r(0), 2000); });
        assert.equal(closed, 4003, 'and the connection closes');
      }
      const c = client(PORT + 1); await c.open; c.send({ op: 'hello', v: 1, name: 'X' });
      await c.next('error'); c.send({ op: 'create', name: 'r' });
      await assert.rejects(c.next('joined'), 'no room without a code');
      c.ws.close();
    } finally { ea.kill(); }
    // the owner blocks a code from the game: whoever plays with it is out at once, a new hello is refused (off), restore = back in
    const eb = await startServer({ TEST_ACCOUNTS: '1' }, PORT + 4);
    try {
      const hi = async (test) => { const c = client(PORT + 4); await c.open; c.send({ op: 'hello', v: 1, name: test, tab: 't' + test, test }); return c; };
      const O = await hi('owner'); await O.next('welcome');
      const P = await hi('p1'); await P.next('welcome');
      P.send({ op: 'code', n: 1, off: true }); P.send({ op: 'codes' });
      await assert.rejects(P.next('codes'), 'only the owner sees / changes codes');
      O.send({ op: 'codes' }); const l0 = await O.next('codes');
      assert.equal(l0.codes.length, 12); assert.equal(l0.codes[0].off, false); assert.ok(l0.codes[0].on.includes('p1'));
      O.send({ op: 'code', n: 1, off: true });
      assert.equal((await O.next('codes')).codes[0].off, true);
      const e = await P.next('error'); assert.equal(e.code, 'access'); assert.equal(e.off, true);
      assert.equal(await new Promise((r) => { P.ws.on('close', r); setTimeout(() => r(0), 2000); }), 4003, 'kicked out');
      const Q = await hi('p2'); const eq = await Q.next('error'); assert.equal(eq.off, true, 'a blocked code is refused');
      O.send({ op: 'code', n: 1, off: false }); assert.equal((await O.next('codes')).codes[0].off, false);
      const R = await hi('p3'); await R.next('welcome');
      // (s56) an admin account gets in without a tester code — by its pass too — but has none of the owner's tools
      const A = await hi('admin'), wa = await A.next('welcome'); assert.equal(wa.you.owner, false);
      A.send({ op: 'codes' }); await assert.rejects(A.next('codes'));
      const A2 = client(PORT + 4); await A2.open; A2.send({ op: 'hello', v: 1, name: 'a2', tab: 'ta2', pass: wa.pass }); await A2.next('welcome');
      for (const c of [O, Q, R, A, A2]) c.ws.close();
    } finally { eb.kill(); }
  }
  // TURN: credentials minted through the (here: fake) Cloudflare API reach the browser in the welcome, port 53 left out;
  // no TURN env = no ice field
  {
    const http = await import('node:http');
    let calls = 0, auth = '';
    const api = http.createServer((req, res) => {
      calls++; auth = req.headers.authorization;
      res.writeHead(201, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:53?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp'], username: 'u1', credential: 'c1' }] }));
    }).listen(PORT + 3);
    const ts = await startServer({ EARLY_ACCESS: '0', TURN_KEY_ID: 'kid', TURN_KEY_API_TOKEN: 'tok', TURN_API: `http://localhost:${PORT + 3}` }, PORT + 2);
    try {
      for (let i = 0; i < 2; i++) {
        const c = client(PORT + 2); await c.open; c.send({ op: 'hello', v: 1, name: 'T' + i });
        const w = await c.next('welcome');
        assert.equal(w.ice?.[0]?.username, 'u1'); assert.equal(w.ice[0].credential, 'c1');
        assert.ok(w.ice[0].urls.includes('turns:turn.cloudflare.com:443?transport=tcp')); assert.ok(!w.ice[0].urls.some((u) => u.includes(':53')), 'no port 53');
        c.ws.close();
      }
      assert.equal(calls, 1, 'credentials cached'); assert.equal(auth, 'Bearer tok');
    } finally { ts.kill(); api.close(); }
    const c = client(); await c.open; c.send({ op: 'hello', v: 1, name: 'NoTurn' }); assert.equal((await c.next('welcome')).ice, undefined); c.ws.close();
  }
  // ---- friends: accounts (Google only), search, request / accept, presence, invite / ask to join, spam guard
  {
    const acct = async (name, tab) => { const c = client(); await c.open; c.send({ op: 'hello', v: 1, name, tab, test: name }); const w = await c.next('welcome'); c.me = (await c.next('friends')).me; c.w = w; return c; };
    const A = await acct('Ann', 'fA'), B = await acct('Ben', 'fB'), C = await acct('Cid', 'fC');
    assert.match(A.me.num, /^\d{6}$/); assert.notEqual(A.me.num, B.me.num); assert.equal(A.w.you.num, A.me.num);
    const G = await hello('Guest', 'fG'); assert.equal((await G.next('friends')).guest, true, 'guests have no friends list');
    G.send({ op: 'fr', a: 'search', q: 'ann' }); assert.equal((await G.next('fnote')).k, 'guest');
    // search by name / by #number
    A.send({ op: 'fr', a: 'search', q: 'be' }); let sr = await A.next('fsearch'); assert.equal(sr.list[0].num, B.me.num); assert.equal(sr.list[0].rel, 'none');
    A.send({ op: 'fr', a: 'search', q: '#' + C.me.num }); sr = await A.next('fsearch'); assert.equal(sr.list[0].name, 'Cid');
    // request → B gets a popup + the request; A can't spam it
    A.send({ op: 'fr', a: 'add', num: B.me.num }); assert.equal((await A.next('fnote')).k, 'sent');
    const pop = await B.next('fpop'); assert.equal(pop.kind, 'friend'); assert.equal(pop.from.name, 'Ann');
    let fb = await B.next('friends'); assert.equal(fb.inq[0].num, A.me.num);
    A.send({ op: 'fr', a: 'add', num: C.me.num }); assert.equal((await A.next('fnote')).k, 'wait', 'a 2nd request right away = wait');
    B.send({ op: 'fr', a: 'accept', num: A.me.num });
    assert.equal((await A.next('fnote')).k, 'friends');
    let fa = await A.next('friends'); while (!fa.list.length) fa = await A.next('friends');
    assert.equal(fa.list[0].name, 'Ben'); assert.equal(fa.list[0].online, true);
    // B renames: A sees it
    B.send({ op: 'name', name: 'Benny' });
    for (let i = 0; i < 5 && fa.list[0]?.name !== 'Benny'; i++) fa = await A.next('friends');
    assert.equal(fa.list[0].name, 'Benny');
    // invite: A makes a room, invites B → B accepts → B is told the room
    A.send({ op: 'create', name: 'Mine', public: false, farm: 'farm2' }); const code = (await A.next('joined')).room.code;
    await wait(2100);
    A.send({ op: 'fr', a: 'invite', num: B.me.num }); assert.equal((await A.next('fnote')).k, 'invited');
    const inv = await B.next('fpop'); assert.equal(inv.kind, 'invite'); assert.equal(inv.room.max, 4);
    await wait(2100);
    A.send({ op: 'fr', a: 'invite', num: B.me.num }); const w2 = await A.next('fnote'); assert.equal(w2.k, 'wait', 'same invite again = wait'); assert.ok(w2.s > 5);
    B.send({ op: 'fr', a: 'answer', kind: 'invite', num: A.me.num, yes: true });
    const go = await B.next('fgo'); assert.equal(go.code, code); assert.equal(go.farm, 'farm2');
    assert.equal((await A.next('fnote')).k, 'accepted');
    B.send({ op: 'fr', a: 'answer', kind: 'invite', num: A.me.num, yes: true }); assert.equal((await B.next('fnote')).k, 'expired', 'an answer works once');
    // ask to join: B (own room) asks A → A says no → B hears it; strangers can't ask
    B.send({ op: 'create', name: 'Bs', public: false }); await B.next('joined');
    B.send({ op: 'fr', a: 'ask', num: A.me.num }); assert.equal((await B.next('fnote')).k, 'asked');
    assert.equal((await A.next('fpop')).kind, 'ask');
    A.send({ op: 'fr', a: 'answer', kind: 'ask', num: B.me.num, yes: false }); assert.equal((await B.next('fnote')).k, 'declined');
    await wait(2100);
    C.send({ op: 'fr', a: 'ask', num: A.me.num }); assert.equal((await C.next('fnote')).k, 'nofriend');
    // forged answer (nobody asked) = nothing
    C.send({ op: 'fr', a: 'answer', kind: 'invite', num: A.me.num, yes: true }); assert.equal((await C.next('fnote')).k, 'expired');
    // presence: B goes offline → A's list says so
    B.send({ op: 'leave' }); B.ws.close();
    for (let i = 0; i < 6 && fa.list[0]?.online; i++) fa = await A.next('friends');
    assert.equal(fa.list[0].online, false);
    // the friendship stays; remove = gone for both
    const B2 = await acct('Ben', 'fB2'); assert.equal(B2.me.name, 'Benny', 'the chosen name is kept');
    B2.send({ op: 'fr', a: 'remove', num: A.me.num });
    let fb2 = await B2.next('friends'); while (fb2.list.length) fb2 = await B2.next('friends');
    for (const c of [A, B2, C, G]) c.ws.close();
  }
  // ---- progress on the account (s44): first device uploads, the newer one wins, bought items / XP never go back
  {
    const P1 = client(); await P1.open; P1.send({ op: 'hello', v: 1, name: 'Pia', tab: 'pg1', test: 'pia' });
    assert.equal((await P1.next('prog')).p, null, 'a new account has no progress yet');
    P1.send({ op: 'prog', p: { coins: 500, xp: 900, owned: ['hat:top', 'bad item!'], gadgets: { bone: 2, 'x y': 1 }, loadout: 'bone', at: 1000 } });
    const P2 = client(); await P2.open; P2.send({ op: 'hello', v: 1, name: 'Pia', tab: 'pg2', test: 'pia' });
    let p2 = (await P2.next('prog')).p; while (!p2) p2 = (await P2.next('prog')).p;
    assert.equal(p2.coins, 500); assert.deepEqual(p2.owned, ['hat:top']); assert.deepEqual(p2.gadgets, { bone: 2 });
    // an older save from another device: coins stay the newer ones, its bought item + higher XP are kept
    await wait(1100);
    P2.send({ op: 'prog', p: { coins: 50, xp: 2000, owned: ['eyes:shades'], gadgets: {}, loadout: '', at: 500 } });
    const back = (await P2.next('prog')).p; assert.equal(back.coins, 500); assert.equal(back.xp, 2000);
    assert.deepEqual(back.owned.sort(), ['eyes:shades', 'hat:top']);
    const live = (await P1.next('prog')).p; assert.equal(live.xp, 2000, 'the other device hears it live');
    const G = await hello('Gus', 'pgG'); G.send({ op: 'prog', p: { coins: 5, at: 1 } }); await wait(200);
    for (const c of [P1, P2, G]) c.ws.close();
  }
  // ---- sign-in passes (desktop app): a Google sign-in gets a pass; the pass alone = the same account next time
  {
    const c1 = client(); await c1.open; c1.send({ op: 'hello', v: 1, name: 'Pat', tab: 'p1', test: 'pat' });
    const w1 = await c1.next('welcome'); assert.ok(w1.pass, 'a Google sign-in gets a pass'); c1.ws.close();
    const c2 = client(); await c2.open; c2.send({ op: 'hello', v: 1, name: 'Pat', tab: 'p2', token: 'expired', pass: w1.pass });
    const w2 = await c2.next('welcome'); assert.equal(w2.you.uid, 'g:test-pat'); assert.equal(w2.you.google, true); assert.ok(w2.pass, 'renewed');
    assert.equal(w2.authError, undefined); c2.ws.close();
    const [body, sig] = w1.pass.split('.');
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url').toString()), uid: 'g:someone-else' })).toString('base64url') + '.' + sig;
    const c3 = client(); await c3.open; c3.send({ op: 'hello', v: 1, name: 'Pat', tab: 'p3', pass: forged });
    const w3 = await c3.next('welcome'); assert.equal(w3.you.google, false, 'a forged pass = guest'); assert.equal(w3.authError, 'auth'); assert.equal(w3.pass, undefined); c3.ws.close();
  }
  console.log('server test: OK');
} catch (e) {
  console.error('server test FAILED', e); process.exitCode = 1;
} finally { srv.kill(); }

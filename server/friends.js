// Friends (user 2026-12-14: "add friends — a username you can change, search + add, who's online, invite to my room,
// ask to join theirs, without spam"). Google accounts only (a guest has no lasting identity).
// Account (stored): { uid, name, num ('123456': the unique friend id shown as #123456), friends: [uid], inq: [uid]
// (requests to me), outq: [uid] (my requests) }. Presence is live: an open connection with that uid.
//
// Client → server: {op:'fr', a: 'search' | 'add' | 'accept' | 'decline' | 'cancel' | 'remove' | 'invite' | 'ask' | 'answer', …}
// Server → client: 'friends' (the whole list, on hello + whenever it changes), 'fsearch', 'fnote' (what happened to my
// request: sent / wait / declined / accepted / …), 'fpop' (someone invites me / asks to join me / wants to be friends),
// 'fgo' {code} (an accepted invite / ask: join that room).
import crypto from 'node:crypto';

/** Same target again after this long; any request at most every GAP (ms). Accepting / declining is free. */
const PER_TARGET = 10_000, GAP = 2_000, ANSWER_FOR = 60_000;
const MAX_FRIENDS = 200, MAX_OUT = 50;

/** In-memory store (tests, a server without disk). The Cloudflare one keeps them in the Durable Object. */
export function memoryStore() { return { load: () => [], put() {} }; }

export function createFriends({ conns, send, clean, store }) {
  const byUid = new Map(), byNum = new Map();
  for (const a of store.load() || []) if (a?.uid && a.num) { byUid.set(a.uid, a); byNum.set(a.num, a.uid); }
  const save = (a) => { try { store.put(a); } catch (e) { console.error('store', e); } };
  /** pending invites / join requests: `${from}>${to}:${kind}` → { code, until } */
  const pending = new Map();
  /** cooldowns: `${from}>${to}:${kind}` → time it may be sent again */
  const cool = new Map();

  const acctOf = (ws) => ws.user?.acct ? byUid.get(ws.user.uid) : null;
  function account(user) {
    let a = byUid.get(user.uid);
    if (!a) {
      let num; do num = String(crypto.randomInt(100000, 1000000)); while (byNum.has(num));
      a = { uid: user.uid, name: user.name, num, friends: [], inq: [], outq: [] };
      byUid.set(a.uid, a); byNum.set(num, a.uid); save(a);
    }
    return a;
  }
  /** Live connections of an account (several tabs: the one in a room first). */
  const connsOf = (uid) => [...conns].filter((c) => c.user?.uid === uid && c.user.acct && c.isOpen());
  const best = (uid) => { const cs = connsOf(uid); return cs.find((c) => c.room) ?? cs[0] ?? null; };
  const pic = (uid) => best(uid)?.user.picture ?? '';
  function card(uid, me) {
    const a = byUid.get(uid), c = best(uid), r = c?.room;
    return { num: a.num, name: a.name, picture: c?.user.picture ?? a.picture ?? '', online: !!c,
      room: r ? { players: r.peers.size, max: r.max, state: r.state, farm: r.farm, mine: !!me && me.room === r } : null };
  }
  function listFor(ws) {
    const a = acctOf(ws); if (!a) return { op: 'friends', guest: true };
    const live = (u) => byUid.has(u);
    return { op: 'friends', me: { num: a.num, name: a.name },
      list: a.friends.filter(live).map((u) => card(u, ws)).sort((x, y) => (+y.online - +x.online) || x.name.localeCompare(y.name)),
      inq: a.inq.filter(live).map((u) => ({ num: byUid.get(u).num, name: byUid.get(u).name, picture: pic(u) })),
      outq: a.outq.filter(live).map((u) => ({ num: byUid.get(u).num, name: byUid.get(u).name })) };
  }
  const push = (uid) => { for (const c of connsOf(uid)) send(c, listFor(c)); };

  // presence changes reach friends a moment later, batched (a room filling up = one update)
  const dirty = new Set(); let timer = null;
  function touch(uid) {
    if (!uid || !byUid.has(uid)) return;
    dirty.add(uid);
    timer ??= setTimeout(() => {
      timer = null;
      const who = new Set();
      for (const u of dirty) { who.add(u); for (const f of byUid.get(u)?.friends ?? []) who.add(f); }
      dirty.clear();
      for (const u of who) push(u);
    }, 250);
  }
  const touchRoom = (r) => { for (const p of r.peers.values()) touch(p.user?.uid); };

  /** Hello done: link the account (google only), its name is the one the player last chose. */
  function hello(ws) {
    if (!ws.user.google) return;
    const a = account(ws.user);
    ws.user.acct = true; ws.user.name = a.name; ws.user.num = a.num;
    if (ws.user.picture && a.picture !== ws.user.picture) { a.picture = ws.user.picture; save(a); }
    touch(a.uid);
  }
  // ---- progress (s44): coins, XP, bought items, gadgets on the account — the same in every browser and the PC app.
  // The client sends its whole progress whenever it changes; the newer one wins (bought items + XP never go back).
  const ITEM = /^[a-z]{2,6}:[A-Za-z0-9]{1,24}$/, GID = /^[A-Za-z]{1,20}$/;
  const int = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
  function cleanProg(p) {
    if (!p || typeof p !== 'object') return null;
    const owned = Array.isArray(p.owned) ? [...new Set(p.owned.filter((k) => typeof k === 'string' && ITEM.test(k)))].slice(0, 300) : [];
    const gadgets = {};
    if (p.gadgets && typeof p.gadgets === 'object') for (const [k, v] of Object.entries(p.gadgets).slice(0, 20)) if (GID.test(k)) gadgets[k] = int(v, 9999);
    return { coins: int(p.coins, 99_999_999), xp: int(p.xp, 99_999_999), owned, gadgets,
      loadout: typeof p.loadout === 'string' && GID.test(p.loadout) ? p.loadout : '', at: int(p.at, 9e15) };
  }
  function progHello(ws) { const a = acctOf(ws); if (a) send(ws, { op: 'prog', p: a.prog ?? null }); }
  function setProg(ws, raw) {
    const a = acctOf(ws), p = cleanProg(raw); if (!a || !p) return;
    const now = Date.now();
    if (now < (ws.progNext ?? 0)) { ws.progLate = raw; ws.progTimer ??= setTimeout(() => { ws.progTimer = null; const l = ws.progLate; ws.progLate = null; if (l) setProg(ws, l); }, ws.progNext - now); return; }
    ws.progNext = now + 1000;
    const old = a.prog, base = old && old.at > p.at ? old : p;
    const merged = { ...base, owned: [...new Set([...(old?.owned ?? []), ...p.owned])].slice(0, 300), xp: Math.max(old?.xp ?? 0, p.xp) };
    a.prog = merged; save(a);
    const same = JSON.stringify(merged) === JSON.stringify(p);
    for (const c of connsOf(a.uid)) if (c !== ws || !same) send(c, { op: 'prog', p: merged });
  }

  function rename(ws, name) {
    const a = acctOf(ws); if (!a || !name || name === a.name) return;
    a.name = name; save(a);
    for (const c of connsOf(a.uid)) c.user.name = name;
    touch(a.uid);
  }

  const note = (ws, k, extra = {}) => send(ws, { op: 'fnote', k, ...extra });
  const unlink = (list, uid) => { const i = list.indexOf(uid); if (i >= 0) list.splice(i, 1); };
  /** Request spam guard: one request every GAP, the same one to the same pig every PER_TARGET. */
  function gate(ws, key, num) {
    const now = Date.now();
    if (now < (ws.frNext ?? 0)) { note(ws, 'wait', { num, s: Math.ceil((ws.frNext - now) / 1000) }); return false; }
    const until = cool.get(key) ?? 0;
    if (now < until) { note(ws, 'wait', { num, s: Math.ceil((until - now) / 1000) }); return false; }
    ws.frNext = now + GAP; cool.set(key, now + PER_TARGET);
    if (cool.size > 5000) for (const [k, t] of cool) if (t < now) cool.delete(k);
    return true;
  }

  function op(ws, m) {
    const me = acctOf(ws);
    if (!me) return send(ws, { op: 'fnote', k: 'guest' });
    const num = String(m.num ?? '').replace(/\D/g, '').slice(0, 6);
    const other = byNum.has(num) ? byUid.get(byNum.get(num)) : null;
    const who = other ? { num: other.num, name: other.name } : { num };
    switch (m.a) {
      case 'search': {
        const q = clean(m.q, 24).toLowerCase().replace(/^#/, '');
        if (q.length < 2) return send(ws, { op: 'fsearch', q: m.q, list: [] });
        const hits = [];
        if (/^\d{6}$/.test(q) && byNum.has(q)) hits.push(byUid.get(byNum.get(q)));
        for (const a of byUid.values()) { if (hits.length >= 8) break; if (!hits.includes(a) && a.name.toLowerCase().includes(q)) hits.push(a); }
        const rel = (a) => a === me ? 'me' : me.friends.includes(a.uid) ? 'friend' : me.outq.includes(a.uid) ? 'out' : me.inq.includes(a.uid) ? 'in' : 'none';
        return send(ws, { op: 'fsearch', q: m.q, list: hits.map((a) => ({ num: a.num, name: a.name, picture: pic(a.uid) || a.picture || '', online: !!best(a.uid), rel: rel(a) })) });
      }
      case 'add': {
        if (!other) return note(ws, 'nouser', who);
        if (other === me) return note(ws, 'self', who);
        if (me.friends.includes(other.uid)) return note(ws, 'already', who);
        if (me.inq.includes(other.uid)) return op(ws, { a: 'accept', num });   // they asked me first: friends now
        if (me.outq.includes(other.uid)) return note(ws, 'sent', who);
        if (me.friends.length >= MAX_FRIENDS || me.outq.length >= MAX_OUT || other.inq.length >= MAX_OUT * 2) return note(ws, 'limit', who);
        if (!gate(ws, `${me.uid}>${other.uid}:add`, num)) return;
        me.outq.push(other.uid); other.inq.push(me.uid); save(me); save(other);
        for (const c of connsOf(other.uid)) send(c, { op: 'fpop', kind: 'friend', from: { num: me.num, name: me.name, picture: ws.user.picture } });
        note(ws, 'sent', who); push(me.uid); push(other.uid);
        return;
      }
      case 'accept': case 'decline': {
        if (!other || !me.inq.includes(other.uid)) return push(me.uid);
        unlink(me.inq, other.uid); unlink(other.outq, me.uid);
        if (m.a === 'accept' && !me.friends.includes(other.uid)) { me.friends.push(other.uid); other.friends.push(me.uid); }
        save(me); save(other);
        for (const c of connsOf(other.uid)) note(c, m.a === 'accept' ? 'friends' : 'refused', { num: me.num, name: me.name });
        push(me.uid); push(other.uid);
        return;
      }
      case 'cancel': {
        if (!other) return;
        unlink(me.outq, other.uid); unlink(other.inq, me.uid); save(me); save(other); push(me.uid); push(other.uid);
        return;
      }
      case 'remove': {
        if (!other) return;
        unlink(me.friends, other.uid); unlink(other.friends, me.uid); save(me); save(other); push(me.uid); push(other.uid);
        return;
      }
      // come to my room
      case 'invite': {
        if (!other || !me.friends.includes(other.uid)) return note(ws, 'nofriend', who);
        const r = ws.room, them = best(other.uid);
        if (!them) return note(ws, 'offline', who);
        if (!r) return note(ws, 'noroom', who);
        if (them.room === r) return note(ws, 'here', who);
        if (r.peers.size >= r.max) return note(ws, 'full', who);
        const key = `${me.uid}>${other.uid}:invite`;
        if (!gate(ws, key, num)) return;
        pending.set(key, { code: r.code, until: Date.now() + ANSWER_FOR });
        for (const c of connsOf(other.uid)) send(c, { op: 'fpop', kind: 'invite', from: { num: me.num, name: me.name, picture: ws.user.picture }, room: { players: r.peers.size, max: r.max, farm: r.farm, state: r.state } });
        return note(ws, 'invited', { ...who, s: PER_TARGET / 1000 });
      }
      // let me into your room
      case 'ask': {
        if (!other || !me.friends.includes(other.uid)) return note(ws, 'nofriend', who);
        const them = best(other.uid), r = them?.room;
        if (!them) return note(ws, 'offline', who);
        if (!r) return note(ws, 'noroom', who);
        if (r === ws.room) return note(ws, 'here', who);
        if (r.peers.size >= r.max) return note(ws, 'full', who);
        const key = `${me.uid}>${other.uid}:ask`;
        if (!gate(ws, key, num)) return;
        pending.set(key, { code: r.code, until: Date.now() + ANSWER_FOR });
        for (const c of connsOf(other.uid)) send(c, { op: 'fpop', kind: 'ask', from: { num: me.num, name: me.name, picture: ws.user.picture } });
        return note(ws, 'asked', { ...who, s: PER_TARGET / 1000 });
      }
      // my answer to someone's invite / join request
      case 'answer': {
        if (!other) return;
        const kind = m.kind === 'ask' ? 'ask' : 'invite', key = `${other.uid}>${me.uid}:${kind}`, p = pending.get(key);
        pending.delete(key);
        if (!p || p.until < Date.now()) return note(ws, 'expired', who);
        const back = connsOf(other.uid), mine = { num: me.num, name: me.name };
        if (!m.yes) { for (const c of back) note(c, 'declined', mine); return; }
        // the room now: an invite = the inviter's room (they may have moved); an ask = my room
        const room = kind === 'invite' ? best(other.uid)?.room : ws.room;
        if (!room || room.peers.size >= room.max) return note(ws, room ? 'full' : 'noroom', who);
        room.passes?.add(kind === 'invite' ? me.uid : other.uid);   // (an invitation: in even when the room is locked)
        if (kind === 'invite') send(ws, { op: 'fgo', code: room.code, farm: room.farm });
        else { const c = best(other.uid); if (c) send(c, { op: 'fgo', code: room.code, farm: room.farm }); }
        for (const c of back) note(c, 'accepted', mine);
        return;
      }
    }
  }

  return { hello, rename, op, progHello, setProg, touch, touchRoom, listFor, count: () => byUid.size };
}

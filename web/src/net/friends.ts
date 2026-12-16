import { online, type Friend } from './online';
import { profile, setGuestName, adoptName, googleEnabled, renderGoogleButton } from './auth';
import { ui } from '../game/uiIcons';
import { t, lang, onLang, type Key } from '../i18n';
import { asFarm, farmId, reloadOnFarm } from '../world/farms';
import type { Game } from '../game/game';

const esc = (s: string) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const avatar = (pic: string, name: string) => pic
  ? `<img class="fav" src="${esc(pic)}" referrerpolicy="no-referrer" alt="">`
  : `<span class="fav pig">${esc((name || '?').slice(0, 1).toUpperCase())}</span>`;
/** What happened to my last request to this pig (from the server's 'fnote'), and until when its button rests. */
interface Note { k: string; at: number; until: number }
interface Pop { id: number; kind: 'invite' | 'ask' | 'friend'; from: { num: string; name: string; picture?: string }; room?: { players: number; max: number; farm: string; state: string }; until: number }

/**
 * Friends (user 2026-12-14): my name (changeable) + my unique #id, search by name / #id, add, requests, the list with
 * who's online and where (lobby / playing, how full), invite a friend to my room, ask to join theirs. Every request
 * button rests 10 s after use (the server enforces it too) and shows what happened: sent ✓, a countdown, declined ✕.
 * Popups (top of the screen, also in a round): an invite / a join request / a friend request = ✓ / ✕.
 */
export class FriendsUI {
  private el = document.createElement('div');
  private pops = document.createElement('div');
  private notes = new Map<string, Note>();
  private popList: Pop[] = [];
  private popId = 1;
  private results: { num: string; name: string; picture: string; online: boolean; rel: string }[] | null = null;
  private searchMsg = '';
  private confirmDel = '';
  private tick = 0;
  isOpen = false;
  /** Something on the friends list changed (the pause menu's invite page redraws). */
  onChange: (() => void) | null = null;

  constructor(private game: Game, private opts: { connect: () => void; join?: (code: string) => boolean }) {
    this.el.id = 'friends'; this.el.className = 'overlay txt';
    this.pops.id = 'fpops'; this.pops.className = 'txt';
    document.body.append(this.el, this.pops);
    this.el.addEventListener('click', (e) => { if (e.target === this.el) this.close(); });
    this.el.addEventListener('keydown', (e) => e.stopPropagation());
    this.el.addEventListener('keyup', (e) => e.stopPropagation());
    online.on('friends', () => {
      // (search results follow: a request accepted = a friend now)
      const f = online.friends;
      if (f && this.results) for (const r of this.results) r.rel = r.rel === 'me' ? 'me' : f.list.some((x) => x.num === r.num) ? 'friend' : f.outq.some((x) => x.num === r.num) ? 'out' : f.inq.some((x) => x.num === r.num) ? 'in' : 'none';
      this.badge(); if (this.isOpen) this.render(); this.onChange?.();
    });
    online.on('welcome', (m) => { if (m.you?.google && m.you.name) adoptName(m.you.name); if (this.isOpen) this.render(); });
    online.on('fsearch', (m) => { this.results = m.list; this.searchMsg = m.list.length ? '' : t('fr.none'); if (this.isOpen) this.render(); });
    online.on('fnote', (m) => this.onNote(m));
    online.on('fpop', (m) => this.addPop(m));
    online.on('fgo', (m) => this.go(String(m.code ?? ''), String(m.farm ?? '')));
    onLang(() => { if (this.isOpen) this.render(); this.renderPops(); });
    this.badge();
  }

  open() {
    if (!online.me) this.opts.connect();
    this.isOpen = true; this.el.classList.add('show'); this.render();
    clearInterval(this.tick);
    // the countdowns on resting buttons
    this.tick = window.setInterval(() => { if (this.isOpen && [...this.notes.values()].some((n) => n.until > Date.now() - 1000)) this.render(true); }, 1000);
  }
  close() { this.isOpen = false; this.el.classList.remove('show'); clearInterval(this.tick); this.confirmDel = ''; }

  /** The red number on the top-bar button: friend requests waiting for me. */
  private badge() {
    const b = document.getElementById('tOnline'); if (!b) return;
    const n = online.friends?.inq.length ?? 0;
    let i = b.querySelector<HTMLElement>('.fbadge');
    if (!n) { i?.remove(); return; }
    if (!i) { i = document.createElement('i'); i.className = 'fbadge'; b.appendChild(i); }
    i.textContent = String(n);
  }

  private onNote(m: { k: string; num?: string; name?: string; s?: number }) {
    const num = String(m.num ?? ''), now = Date.now();
    const rest = (secs: number) => this.notes.set(num, { k: m.k, at: now, until: now + secs * 1000 });
    switch (m.k) {
      case 'sent': case 'invited': case 'asked': rest(m.s ?? 10); break;
      case 'wait': rest(m.s ?? 5); break;
      case 'declined': case 'accepted': case 'offline': case 'full': case 'noroom': case 'here': case 'expired':
        this.notes.set(num, { k: m.k, at: now, until: Math.max(now, this.notes.get(num)?.until ?? 0) });
        if (m.k === 'declined' || m.k === 'accepted') this.game.hud.toast(`${m.k === 'accepted' ? '✔' : '✕'} ${esc(m.name ?? '')}`, 2.5);
        break;
      case 'friends': this.game.hud.toast(`🤝 ${esc(m.name ?? '')}`, 3); break;
      case 'nouser': this.searchMsg = t('fr.none'); break;
      case 'self': this.searchMsg = t('fr.self'); break;
      case 'limit': this.searchMsg = t('fr.limit'); break;
      case 'guest': break;
    }
    if (this.isOpen) this.render();
    this.onChange?.();
  }

  // ---------------------------------------------------------------- popups (invite / join request / friend request)
  private addPop(m: Pop) {
    // one per person + kind (a repeat replaces the old one)
    this.popList = this.popList.filter((p) => !(p.from.num === m.from.num && p.kind === m.kind));
    this.popList.push({ id: this.popId++, kind: m.kind, from: m.from, room: m.room, until: Date.now() + 45_000 });
    if (this.popList.length > 4) this.popList.shift();
    try { this.game.audio?.play('ding', { vol: 0.5 }); } catch { /* */ }
    this.renderPops();
    setTimeout(() => this.renderPops(), 45_500);
  }
  private renderPops() {
    this.popList = this.popList.filter((p) => p.until > Date.now());
    this.pops.innerHTML = this.popList.map((p) => {
      const what = p.kind === 'invite' ? t('fr.popInvite', { name: esc(p.from.name) }) : p.kind === 'ask' ? t('fr.popAsk', { name: esc(p.from.name) }) : t('fr.popFriend', { name: esc(p.from.name) });
      const sub = p.room ? `<small>${ui('people', 16)} ${p.room.players}/${p.room.max} · ${t(('farm.' + (asFarm(p.room.farm) ?? 'farm1')) as Key)}</small>` : '';
      const yes = p.kind === 'invite' ? t('fr.join') : p.kind === 'ask' ? t('fr.letIn') : t('fr.accept');
      return `<div class="fpop" data-p="${p.id}">${avatar(p.from.picture ?? '', p.from.name)}<div class="ftxt"><b>${what}</b>${sub}</div>` +
        `<button class="chip go icn" data-y="${p.id}" title="${esc(yes)}">${ui('check', 20)}${esc(yes)}</button><button class="chip sm" data-n="${p.id}" title="${esc(t('fr.no'))}">✕</button></div>`;
    }).join('');
    const pick = (id: string | undefined) => this.popList.find((p) => p.id === Number(id));
    this.pops.querySelectorAll<HTMLElement>('[data-y],[data-n]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      const p = pick(b.dataset.y ?? b.dataset.n), yes = !!b.dataset.y; if (!p) return;
      this.popList = this.popList.filter((x) => x !== p); this.renderPops();
      if (p.kind === 'friend') online.fr(yes ? 'accept' : 'decline', { num: p.from.num });
      else online.fr('answer', { kind: p.kind, num: p.from.num, yes });
    }));
  }

  /** An accepted invite / join request: into that room (this page reloads onto its farm, like a room link). */
  private go(code: string, farm: string) {
    if (!/^[A-Z]{4}$/.test(code) || code === online.room?.code) return;
    if (this.opts.join?.(code)) { this.close(); return; }   // (s38 / s40: in place — another farm is built here when the room plays one)
    this.game.hud.toast(`${ui('enter', 20)} ${code}`, 3);
    online.leave();
    reloadOnFarm(asFarm(farm) ?? farmId(), { room: code });
  }

  // ---------------------------------------------------------------- the card
  private render(soft = false) {
    if (!this.isOpen) return;
    // (a countdown tick: don't rebuild while typing in a field — it would drop the focus)
    const ae = document.activeElement;
    const typing = ae instanceof HTMLInputElement && this.el.contains(ae) ? ae : null;
    if (soft && typing) return;
    const keep = typing ? { id: typing.id, v: typing.value, pos: typing.selectionStart } : null;
    const f = online.friends, me = f?.me;
    let body = '';
    if (!online.me) body = `<p class="lw">${t('net.connecting')}</p>`;
    else if (!f || f.guest || !me) {
      body = `<p class="lw">${t('fr.needGoogle')}</p><div class="btns"><div id="frGoogle"></div></div>`;
    } else {
      const q = (this.el.querySelector<HTMLInputElement>('#frQ')?.value ?? '');
      body = `<div class="fme">${avatar(profile.picture, me.name)}<input class="tin" id="frName" dir="auto" maxlength="16" value="${esc(me.name)}" title="${esc(t('fr.myName'))}">` +
        `<button class="chip sm fid" data-a="copy" dir="ltr" title="${esc(t('fr.copyId'))}">#${me.num} ${ui('copy', 16)}</button></div>` +
        `<div class="frow"><input class="tin" id="frQ" dir="auto" maxlength="24" placeholder="${esc(t('fr.search'))}" value="${esc(q)}"><button class="chip icn" data-a="find">🔍</button></div>` +
        (this.searchMsg ? `<div class="dim fmsg">${esc(this.searchMsg)}</div>` : '') +
        (this.results?.length ? `<div class="flist res">${this.results.map((r) => this.resultRow(r)).join('')}</div>` : '') +
        (f.inq.length ? `<div class="fsec">${t('fr.requests')} <i class="fbadge">${f.inq.length}</i></div><div class="flist">${f.inq.map((r) =>
          `<div class="frow2">${avatar(r.picture, r.name)}<span class="fname">${esc(r.name)}<small dir="ltr">#${r.num}</small></span>` +
          `<button class="chip go sm icn" data-acc="${r.num}" title="${esc(t('fr.accept'))}">${ui('check', 18)}</button><button class="chip sm" data-dec="${r.num}" title="${esc(t('fr.no'))}">✕</button></div>`).join('')}</div>` : '') +
        `<div class="fsec">${t('fr.title')} <span class="dim">${f.list.filter((x) => x.online).length}/${f.list.length}</span></div>` +
        `<div class="flist">${f.list.length ? f.list.map((x) => this.friendRow(x)).join('') : `<div class="dim fmsg">${t('fr.empty')}</div>`}</div>` +
        (f.outq.length ? `<div class="fsec">${t('fr.sentReqs')}</div><div class="flist">${f.outq.map((r) =>
          `<div class="frow2 dimrow"><span class="fname">${esc(r.name)}<small dir="ltr">#${r.num}</small></span><span class="fst">⏳</span><button class="chip sm" data-can="${r.num}" title="${esc(t('fr.cancel'))}">✕</button></div>`).join('')}</div>` : '');
    }
    this.el.innerHTML = `<div class="panel friendsCard"><div class="shead"><h2>${ui('people', 30)} ${t('fr.title')}</h2><button class="x" data-a="close">✕</button></div>${body}</div>`;
    if (keep?.id) { const i = this.el.querySelector<HTMLInputElement>('#' + keep.id); if (i) { i.value = keep.v; i.focus(); try { i.setSelectionRange(keep.pos, keep.pos); } catch { /* */ } } }
    const gb = this.el.querySelector<HTMLElement>('#frGoogle'); if (gb && googleEnabled()) renderGoogleButton(gb, lang());
    this.wire();
  }
  /** A request button that rests after use: its note (✓ sent + the seconds left / ✕ declined / …) instead. */
  private noteHtml(num: string) {
    const n = this.notes.get(num); if (!n) return '';
    const left = Math.ceil((n.until - Date.now()) / 1000);
    if (Date.now() - n.at > 60_000 && left <= 0) return '';
    const icon: Record<string, string> = { sent: '✓', invited: '✓', asked: '✓', wait: '⏳', declined: '✕', accepted: '✔', offline: '💤', full: '🚫', noroom: '…', here: '✔', expired: '⌛' };
    const word: Record<string, Key> = { sent: 'fr.n.sent', invited: 'fr.n.sent', asked: 'fr.n.sent', wait: 'fr.n.wait', declined: 'fr.n.declined', accepted: 'fr.n.accepted', offline: 'fr.n.offline', full: 'fr.n.full', noroom: 'fr.n.noroom', here: 'fr.n.here', expired: 'fr.n.expired' };
    // (user s50: no words on it — the icon + the seconds left; the word is in the tooltip)
    if (left <= 0 && (n.k === 'accepted' || n.k === 'here')) return '';
    return `<span class="fst ${n.k}" title="${esc(t(word[n.k] ?? 'fr.n.sent'))}">${icon[n.k] ?? ''}${left > 0 ? ` <b dir="ltr">${left}</b>` : ''}</span>`;
  }
  private resting(num: string) { return (this.notes.get(num)?.until ?? 0) > Date.now(); }
  private resultRow(r: { num: string; name: string; picture: string; online: boolean; rel: string }) {
    const btn = r.rel === 'none' ? (this.resting(r.num) ? this.noteHtml(r.num) : `<button class="chip go sm icn" data-add="${r.num}" title="${esc(t('fr.add'))}">${ui('plus', 18)}${ui('people', 18)}</button>`)
      : r.rel === 'out' ? `<span class="fst sent" title="${esc(t('fr.n.sent'))}">✓</span>`
      : r.rel === 'in' ? `<button class="chip go sm icn" data-acc="${r.num}" title="${esc(t('fr.accept'))}">${ui('check', 18)}</button>`
      : r.rel === 'friend' ? `<span class="fst">🤝</span>` : `<span class="dim">(${t('net.you')})</span>`;
    return `<div class="frow2">${avatar(r.picture, r.name)}<i class="fdot ${r.online ? 'on' : ''}"></i><span class="fname">${esc(r.name)}<small dir="ltr">#${r.num}</small></span>${btn}</div>`;
  }
  /**
   * The pause menu's invite page (user s54: "invite friends right from here, and see who's online"): my friends, online
   * ones first, invite / ask to join, no search or delete (those stay on the friends card: `data-fa=open`).
   */
  inviteHtml() {
    const f = online.friends;
    if (!online.me) return `<p class="lw">${t('net.connecting')}</p>`;
    if (!f || f.guest || !f.me) return `<p class="lw">${t('fr.needGoogle')}</p>`;
    const list = [...f.list].sort((a, b) => Number(b.online) - Number(a.online));
    return `<div class="fsec">${t('fr.title')} <span class="dim">${f.list.filter((x) => x.online).length}/${f.list.length}</span></div>` +
      `<div class="flist">${list.length ? list.map((x) => this.friendRow(x, true)).join('') : `<div class="dim fmsg">${t('fr.empty')}</div>`}</div>`;
  }
  /** Resting buttons count down: true while one does (the menu redraws each second meanwhile). */
  ticking() { return [...this.notes.values()].some((n) => n.until > Date.now() - 1000); }
  wireInvite(el: HTMLElement) {
    const each = (attr: string, f: (num: string) => void) => el.querySelectorAll<HTMLElement>(`[data-${attr}]`).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); f(b.getAttribute('data-' + attr)!); }));
    each('inv', (n) => { online.fr('invite', { num: n }); this.notes.set(n, { k: 'invited', at: Date.now(), until: Date.now() + 2000 }); this.onChange?.(); });
    each('ask', (n) => { online.fr('ask', { num: n }); this.notes.set(n, { k: 'asked', at: Date.now(), until: Date.now() + 2000 }); this.onChange?.(); });
  }
  private friendRow(x: Friend, compact = false) {
    const inMine = !!x.room?.mine, mine = online.room;
    const where = !x.online ? t('fr.offline') : inMine ? t('fr.inMine') : x.room ? `${x.room.state === 'playing' ? t('fr.playing') : t('fr.inLobby')} · ${x.room.players}/${x.room.max}` : t('fr.online');
    let acts = '';
    if (this.resting(x.num)) acts = this.noteHtml(x.num);
    else if (x.online && !inMine) {
      const canInvite = !!mine && (mine.players ?? online.peers.size) < mine.max;
      const canAsk = !!x.room && x.room.players < x.room.max;
      acts = (canInvite ? `<button class="chip go sm icn" data-inv="${x.num}" title="${esc(t('fr.invite'))}">${ui('plus', 18)}${ui('home', 18)}</button>` : '') +
        (canAsk ? `<button class="chip sm icn" data-ask="${x.num}" title="${esc(t('fr.ask'))}">${ui('enter', 18)}</button>` : '') + this.noteHtml(x.num);
    } else acts = this.noteHtml(x.num);
    const del = this.confirmDel === x.num;
    return `<div class="frow2 ${x.online ? '' : 'dimrow'}">${avatar(x.picture, x.name)}<i class="fdot ${x.online ? 'on' : ''}"></i>` +
      `<span class="fname">${esc(x.name)}<small><span dir="ltr">#${x.num}</span> · ${where}</small></span>${acts}` +
      (compact ? '</div>' : `<button class="chip sm fdel${del ? ' warn' : ''}" data-del="${x.num}" title="${esc(t('fr.remove'))}">${del ? '?' : '🗑'}</button></div>`);
  }
  private wire() {
    const el = this.el, q = (s: string) => el.querySelector<HTMLInputElement>(s);
    const find = () => { const v = (q('#frQ')?.value ?? '').trim(); if (v.length >= 2) online.fr('search', { q: v }); else { this.results = null; this.searchMsg = t('fr.short'); this.render(); } };
    el.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => b.addEventListener('click', () => {
      const a = b.dataset.a;
      if (a === 'close') this.close();
      if (a === 'find') find();
      if (a === 'copy') { const id = '#' + (online.friends?.me?.num ?? ''); navigator.clipboard?.writeText(id).then(() => { b.innerHTML = ui('check', 16) + t('net.copied'); setTimeout(() => this.render(), 1200); }, () => prompt(t('fr.copyId'), id)); }
    }));
    q('#frQ')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') find(); });
    q('#frName')?.addEventListener('change', (e) => { setGuestName((e.target as HTMLInputElement).value); online.setName(profile.name); });
    const each = (attr: string, f: (num: string) => void) => el.querySelectorAll<HTMLElement>(`[data-${attr}]`).forEach((b) => b.addEventListener('click', () => f(b.getAttribute('data-' + attr)!)));
    each('add', (n) => { online.fr('add', { num: n }); this.notes.set(n, { k: 'sent', at: Date.now(), until: Date.now() + 2000 }); if (this.results) for (const r of this.results) if (r.num === n) r.rel = 'out'; this.render(); });
    each('acc', (n) => { online.fr('accept', { num: n }); if (this.results) for (const r of this.results) if (r.num === n) r.rel = 'friend'; });
    each('dec', (n) => online.fr('decline', { num: n }));
    each('can', (n) => online.fr('cancel', { num: n }));
    each('inv', (n) => { online.fr('invite', { num: n }); this.notes.set(n, { k: 'invited', at: Date.now(), until: Date.now() + 2000 }); this.render(); });
    each('ask', (n) => { online.fr('ask', { num: n }); this.notes.set(n, { k: 'asked', at: Date.now(), until: Date.now() + 2000 }); this.render(); });
    each('del', (n) => { if (this.confirmDel !== n) { this.confirmDel = n; this.render(); return; } this.confirmDel = ''; online.fr('remove', { num: n }); });
  }
}

import { online, testAccount, type Peer, type RoomInfo } from './online';
import { ui } from '../game/uiIcons';
import { IC } from '../game/icons';
import { askCode } from '../game/gate';
import { profile, onProfile, googleEnabled, renderGoogleButton, refreshToken, setGuestName, signOut } from './auth';
import { serverPick, serverUrl } from './config';
import { t, lang, onLang, type Key } from '../i18n';
import { G } from '../game/ctx';
import { SETTINGS, saveSettings } from '../game/settings';
import type { Game } from '../game/game';
import { asFarm, farmId, reloadOnFarm, onBeforeReload, type FarmId } from '../world/farms';
import { receiveGift, ownerPerks } from '../game/shop';
import { setAdminGrant } from './auth';
import { PLAYER_COLORS } from '../game/game';

const esc = (s: string) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
type View = 'signin' | 'connecting' | 'error' | 'browse' | 'room' | 'joining' | 'switching';

/**
 * Online lobby (title screen → "Play online"): who you are (Google or guest name), quick play, public room list,
 * create a room (public / private), join with a 4-letter code or an invite link (?room=CODE), then the room:
 * players + pig colours, chat, host starts the game. Players can also join a game already running.
 */
export class Lobby {
  private el: HTMLElement;
  private view: View = 'connecting';
  private err = '';
  private chat: { name: string; text: string; sys?: boolean }[] = [];
  private listTimer = 0;
  private inGame = false;
  private pendingCode = '';
  isOpen = false;

  /** This page is reloading / leaving (onto the room's farm, back into the room): no other redirect may overtake it. */
  private navigating = false;
  private reloadAt = 0;
  /** Reload this page into the room (on its farm) once, a moment from now (several messages can ask for it). */
  private reloadInto(farm: Parameters<typeof reloadOnFarm>[0], code: string, ms: number) {
    if (this.reloadAt) return;
    this.reloadAt = performance.now() + ms;
    setTimeout(() => reloadOnFarm(farm, { room: code }), ms);
  }
  /** In a room that hasn't started: the party plays on the lobby stage (the game is already online). */
  private preGame = false;
  get inRoom() { return !!online.room && this.preGame && !this.inGame; }

  constructor(private game: Game, private opts: { start: () => void; wardrobe: () => void; outfit: () => string; onRoom: () => void; friends?: () => void; switched?: () => void; toStage?: () => void }) {
    this.el = document.getElementById('lobby')!;
    this.el.addEventListener('mousedown', (e) => { if (e.target === this.el && this.isOpen) this.escape(); });   // (user s37: a click outside closes it)
    online.on('*', (m) => this.onMsg(m));
    // leaving this page (a reload onto the room's farm): out of the room first, so the server doesn't seat a clone
    onBeforeReload(() => { this.navigating = true; online.bye(); });
    addEventListener('pagehide', () => { this.navigating = true; online.bye(); });
    onProfile(() => this.onProfileChange());
    onLang(() => { if (this.isOpen) this.render(); });
  }

  /** Always online (user s35: "it must always be online; sign in to Google first"): the lobby signs in, connects and
   *  makes my own private room by itself — friends join with the invite link / code; no way back out of it. */
  always = false;

  /** Always online: a room of my own again (its 'joined' makes this page the host, in place). */
  private home() { online.create(t('net.roomName', { name: profile.name }), false); }

  /** From the round back onto the lobby stage, this page staying as it is (s39): the room's lobby (regroup) or, after
   *  leaving / losing the room, the stage of my own new room. */
  private backToStage() {
    if (!this.inGame) return;
    this.inGame = false;
    this.opts.toStage?.();
    this.markUrl();
  }
  /** Out of the room I'm playing in (pause menu → leave, a player's results 🏠): always online = back on the stage and
   *  into a room of my own without a reload (s39); else the old reload to the lobby. */
  leaveGame() {
    if (!this.always || !online.connected || this.navigating || this.reloadAt || G.net === 'solo') { backToLobby(); return; }
    this.backToStage();
    online.leave(); this.home();
  }

  /** Into a friend's room (code, invite, join request) from my room's lobby: the page stays (s38, user: "lobby without
   *  reloads") — the server moves me, its 'joined' switches this page over (another farm: it still reloads onto it).
   *  False = not here (mid-round / not online yet): the caller reloads into the room like before. */
  joinIn(code: string): boolean {
    code = code.toUpperCase();
    if (!/^[A-Z]{4}$/.test(code) || code === online.room?.code) return true;
    if (!online.connected || this.navigating || this.reloadAt || !this.preGame || G.net === 'solo') return false;
    if (this.inGame) { if (!this.always) return false; this.backToStage(); }   // (mid-round: back on the stage first, s39)
    this.game.hud.toast(`${ui('enter', 20)} ${code}`, 2);
    online.join(code);
    return true;
  }
  auto(code = '') { this.always = true; this.open(code); }

  open(code = '') {
    if (this.inRoom) { this.opts.onRoom(); return; }   // in a room: the party panel on the lobby screen is the room
    this.isOpen = true;
    this.pendingCode = code.toUpperCase();
    this.el.classList.add('show');
    this.connect();
  }
  /** Esc: back to the title (not while in a room: leaving it takes the Back button). */
  escape() { if (!online.room && !this.always) this.action('back'); }
  close() { this.isOpen = false; this.el.classList.remove('show'); clearInterval(this.listTimer); }

  private async connect() {
    if (!serverUrl()) { this.view = 'error'; this.err = 'noserver'; this.render(); return; }
    if (this.always && googleEnabled() && !profile.google && !testAccount()) { this.view = 'signin'; this.render(); return; }
    if (online.connected && online.me) { this.afterConnect(); return; }
    this.view = 'connecting'; this.render();
    if (profile.google && !profile.pass) await refreshToken();
    try {
      await online.connect(this.opts.outfit());
      this.afterConnect();
    } catch (e) {
      // no tester code (the desktop app's first start, a code taken back): the lock card, then straight on
      if ((e as Error).message === 'access') { this.view = 'connecting'; this.render(); await askCode(); this.connect(); return; }
      this.view = 'error'; this.err = (e as Error).message; this.render();
    }
  }
  private afterConnect() {
    if (this.pendingCode) { online.join(this.pendingCode); this.pendingCode = ''; this.view = 'joining'; this.render(); return; }
    if (online.room) { this.view = 'room'; this.render(); return; }
    if (this.always) { online.create(t('net.roomName', { name: profile.name }), false); this.view = 'joining'; this.render(); return; }
    this.browse();
  }
  private browse() {
    this.view = 'browse'; online.list(); this.render();
    clearInterval(this.listTimer);
    this.listTimer = window.setInterval(() => { if (this.view === 'browse' && this.isOpen) online.list(); }, 4000);
  }

  private async onProfileChange() {
    if (!this.isOpen) { if (online.room) online.setName(profile.name); return; }
    if (this.view === 'signin') { if (profile.google) this.connect(); return; }
    // signed in / out: say hello again with the new identity (only outside a room)
    if (online.connected && !online.room) { online.close(); await new Promise((r) => setTimeout(r, 100)); this.connect(); }
    else { if (online.room) online.setName(profile.name); this.render(); }
  }

  // ---------------------------------------------------------------- server messages
  /** Messages that came while the farm was being rebuilt (s40): handled once the new farm is up. */
  private later: any[] = [];
  /**
   * The room plays another farm than this page (the host picked one / Next stage, a friend's room, a room link): the
   * page builds it in place (s40, no reload) — from a round back onto the stage first — keeping its seat in the room
   * (a host hosts the new farm, a player follows the host's new world). `then` = what the message goes on to do.
   */
  private farmTo(rf: FarmId, then?: () => void) {
    if (this.inGame) this.backToStage();
    const role = !online.room || !(this.preGame || this.inGame) || G.net === 'solo' ? 'solo' : online.isHost ? 'host' : 'client';
    void this.game.switchFarm(rf, role).then(() => {
      this.markUrl();
      this.opts.switched?.();
      then?.();
      const q = this.later; this.later = [];
      for (const m of q) this.onMsg(m);
    });
  }
  private onMsg(m: any) {
    const g = this.game;
    if (g.switching) { this.later.push(m); return; }
    switch (m.op) {
      case 'rooms': if (this.view === 'browse') this.renderRooms(); break;
      case 'joined': {
        if (m.rejoined) { if (this.inGame || this.preGame) { g.hud.toast(t('net.reconnected'), 1.6); g.holdSeats(m.missing ?? [], 30); if (online.isHost && g.net && 'needKey' in g.net) for (const id of online.peers.keys()) if (id !== online.myId) g.net.needKey.add(id); g.syncPeers(); } if (this.inRoom) this.opts.onRoom(); if (m.room.state !== 'playing' || this.inGame) break; }
        else this.chat = [];
        // the room plays another farm than the one this page built: built here in place (s40), then into the room
        const rf = asFarm(m.room.farm);
        if (rf && rf !== farmId()) {
          if (this.navigating || this.reloadAt) break;
          this.farmTo(rf, () => { if (m.room.state === 'playing') this.enterGame(); else this.enterRoom(); });
          break;
        }
        // already online in another room (my own, a friend's) and now in this one: this page moves over in place (s38) —
        // as a player only (my world can't become the host of a room that played someone else's), and not mid-round
        // (my own new room after leaving / losing a friend's: this page hosts again, its farm reset like a fresh page)
        if (!m.rejoined && (this.preGame || this.inGame) && G.net !== 'solo') {
          if (this.inGame) { this.reloadInto(farmId(), m.room.code, 300); break; }
          if (online.isHost) this.game.switchToHost(); else this.game.switchOnline();
          this.opts.switched?.();
        }
        if (m.room.state === 'playing') this.enterGame();   // late join: straight into the running game
        else this.enterRoom();
        break;
      }
      case 'room': {
        // the host ended the game: every page (the host's too) reloads straight back into the room's lobby, together
        // (s39: `stay` = no reload — every page goes back to the stage in place, the host's farm reset like a fresh page)
        if (m.regroup && online.room && (this.inGame || this.preGame)) {
          if (m.stay && G.net !== 'solo' && !this.navigating && !this.reloadAt) { this.backToStage(); this.opts.onRoom(); break; }
          this.reloadInto(farmId(), online.room.code, 700); break;
        }
        // the host picked another farm (the farm card, Next stage, a save): every page (the host's too) builds it in
        // place (s40), back on the room's stage
        const rf = asFarm(online.room?.farm ?? '');
        if (rf && rf !== farmId() && (this.preGame || this.inGame) && online.room) {
          if (this.navigating || this.reloadAt) break;
          this.farmTo(rf, () => this.opts.onRoom());
          break;
        }
        if (online.room?.state === 'playing' && !this.inGame && !online.isHost) this.enterGame();
        else if (this.inRoom) this.opts.onRoom();
        break;
      }
      case 'welcome': if (m.you?.owner && ownerPerks()) this.opts.onRoom(); break;
      case 'gift': {   // the owner gave me coins / levels
        receiveGift(Number(m.coins) || 0, Number(m.levels) || 0);
        g.hud.toast(`🎁 ${esc(String(m.from ?? ''))}: +${Number(m.coins) || 0} <i class="coin"></i>${m.levels ? ` · +${m.levels} ⭐` : ''}`, 4);
        this.opts.onRoom();
        break;
      }
      case 'grant': setAdminGrant(!!m.admin); g.hud.toast(`${m.admin ? '🛠️' : '🚫'} ${esc(String(m.from ?? ''))}`, 3); break;
      case 'granted': g.hud.toast(`${m.admin ? '🛠️' : '🚫'} → ${esc(String(m.name ?? ''))}`, 2.5); break;
      case 'gifted': g.hud.toast(`🎁 → ${esc(String(m.name ?? ''))}: +${m.coins} <i class="coin"></i>${m.levels ? ` · +${m.levels} ⭐` : ''}`, 2.5); break;
      case 'host': if (online.isHost && this.preGame && g.net && 'needKey' in g.net) for (const id of online.peers.keys()) if (id !== online.myId) (g.net as { needKey: Set<number> }).needKey.add(id); break;
      case 'peer_join':
        if (this.inGame || this.preGame) { g.syncPeers(); if (online.isHost && g.net && 'needKey' in g.net) g.net.needKey.add(m.peer.id); }
        if (this.inGame) g.hud.toast(t('net.joined', { name: esc(m.peer.name) }), 1.6);
        else { this.chat.push({ name: '', text: t('net.joined', { name: m.peer.name }), sys: true }); this.opts.onRoom(); }
        break;
      case 'peer_leave': {
        if (this.inGame || this.preGame) g.peerLeft(m.id);
        if (this.inGame) g.hud.toast(t('net.left'), 1.4); else this.opts.onRoom();
        break;
      }
      case 'peer_update': if (this.inGame || this.preGame) g.syncPeers(); if (!this.inGame) this.opts.onRoom(); break;
      // connection blips (the seat is held ~40 s): who dropped, who's back, my own link
      case 'reconnecting': if (this.inGame || this.preGame) g.hud.toast(t('net.reconnecting'), 50); break;
      case 'peer_away': {
        const p = online.peers.get(m.id);
        if (this.inGame) g.hud.toast(m.host ? t('net.hostAway') : t('net.peerAway', { name: esc(p?.name ?? '') }), m.host ? 6 : 2.5);
        else if (this.preGame) this.opts.onRoom();
        break;
      }
      case 'peer_back':
        if (this.inGame || this.preGame) {
          // the same seat again: a reloaded page starts its inputs over (fresh), a reconnect just needs a full snapshot
          if (online.isHost && g.net && 'needKey' in g.net) { if (m.fresh) g.peerLeft(m.peer.id); g.net.needKey.add(m.peer.id); }
          g.syncPeers();
          if (this.inGame) g.hud.toast(t('net.peerBack', { name: esc(m.peer.name) }), 1.6); else this.opts.onRoom();
        }
        break;
      case 'chat':
        this.chat.push({ name: m.name, text: m.text });
        if (this.chat.length > 60) this.chat.shift();
        if (this.inGame) g.hud.toast('', 3, `<b>${esc(m.name)}:</b> ${esc(m.text)}`);
        else this.renderChat();
        break;
      case 'error':
        // (a friend's room from my own room's lobby: it's gone / full — I stay where I am)
        if (this.inRoom && !this.isOpen && (m.code === 'notfound' || m.code === 'full' || m.code === 'locked')) { g.hud.toast(`⚠ ${t(('net.err.' + m.code) as Key)}`, 3); break; }
        if (this.view === 'joining') this.view = 'browse';
        this.err = m.code; this.render();
        setTimeout(() => { this.err = ''; if (this.view === 'browse') this.render(); }, 4000);
        break;
      case 'closed': case 'kicked': case 'disconnected': case 'replaced':
        if (this.navigating) break;   // this page is already on its way somewhere (a reload into the room): don't redirect it
        // (a friend's room closed / I was kicked, in the lobby: straight into a room of my own again, no reload — s38)
        if (this.preGame && !this.inGame && this.always && (m.op === 'closed' || m.op === 'kicked') && online.connected) { g.hud.toast(t(m.op === 'kicked' ? 'net.kicked' : 'net.closed'), 3); this.home(); break; }
        if (this.preGame && !this.inGame) { g.hud.toast(t(m.op === 'kicked' ? 'net.kicked' : m.op === 'replaced' ? 'net.replaced' : 'net.closed'), 3); setTimeout(() => { location.href = location.pathname; }, 1500); break; }
        // (mid-round, always online: back on the stage and into a room of my own, no reload — s39)
        if (this.inGame && this.always && (m.op === 'closed' || m.op === 'kicked') && online.connected) { g.hud.toast(t(m.op === 'kicked' ? 'net.kicked' : 'net.closed'), 3); this.backToStage(); this.home(); break; }
        if (this.inGame) { g.hud.toast(t(m.op === 'kicked' ? 'net.kicked' : m.op === 'replaced' ? 'net.replaced' : 'net.closed'), 3); setTimeout(() => backToLobby(), 2500); }
        else if (m.op === 'disconnected') { this.view = 'error'; this.err = 'unreachable'; if (this.isOpen) this.render(); }
        else { this.err = m.op === 'kicked' ? 'kicked' : 'closed'; this.browse(); }
        break;
      case 'direct': if (this.view === 'room') this.render(); break;
    }
  }

  /** Host pressed Start / player joins a running game. */
  private startAsHost() {
    online.setRoom({ state: 'playing' });
    this.enterGame();
  }
  /** Joined a room that hasn't started: online right away, the party on the lobby stage, the menu closes. */
  /** The room's code in the address bar: a reload (F5) — the host's too — comes straight back into the room. */
  private markUrl() {
    try {
      const u = new URL(location.href);
      if (online.room && (u.searchParams.get('room') !== online.room.code || u.searchParams.get('farm') !== farmId())) {
        u.searchParams.set('room', online.room.code); u.searchParams.set('farm', farmId()); u.searchParams.delete('lobby');
        if (serverPick()) u.searchParams.set('srv', String(serverPick())); else u.searchParams.delete('srv');
        history.replaceState(null, '', u.toString());
      }
    } catch { /* */ }
  }
  private enterRoom() {
    this.markUrl();
    if (!this.preGame) {
      this.preGame = true;
      this.game.goOnline(online.isHost ? 'host' : 'client');
      this.game.enterLobby();
    }
    this.view = 'room'; this.close();
    this.opts.onRoom();
  }
  private enterGame() {
    this.markUrl();
    if (this.inGame) return;
    this.inGame = true;
    if (this.preGame) {   // already online on the lobby stage (a player that just switched rooms: from the host's first snapshot)
      const net = this.game.net as { onFirstFrame?: () => void; started?: boolean } | null;
      const go = () => { this.close(); this.opts.start(); };
      if (online.isHost || !net || net.started) go(); else net.onFirstFrame = go;
      return;
    }
    this.isOpen = true; this.el.classList.add('show');
    this.view = 'joining'; this.render();
    this.game.goOnline(online.isHost ? 'host' : 'client');
    const go = () => { this.close(); this.opts.start(); };
    if (online.isHost) go();
    else {
      const net = this.game.net as { onFirstFrame?: () => void; started?: boolean };
      if (net.started) go(); else net.onFirstFrame = go;
    }
  }

  // ---------------------------------------------------------------- views
  private render() {
    if (!this.isOpen) return;
    let body = '';
    const back = this.always ? '' : `<button class="chip icn" data-a="back">${ui('back', 22)}${t('net.back')}</button>`;
    if (this.view === 'signin') {
      body = `<h2>${t('net.title')}</h2><p class="lw">${t('net.signInNeed')}</p><div class="btns"><div id="lGoogle"></div></div>`;
    } else if (this.view === 'connecting') {
      body = `<h2>${t('net.title')}</h2><p class="lw">${t('net.connecting')}</p><div class="btns">${back}</div>`;
    } else if (this.view === 'joining') {
      body = `<h2>${t('net.title')}</h2><p class="lw">${t('net.joining')}</p>`;
    } else if (this.view === 'switching') {
      body = `<h2>${t('net.title')}</h2><p class="lw">${t('net.farmSwitch')}</p>`;
    } else if (this.view === 'error') {
      const msg = this.err === 'noserver' ? t('net.noServer') : this.err === 'version' ? t('net.version') : this.err === 'access' ? t('net.err.access') : t('net.unreachable');
      body = `<h2>${t('net.title')}</h2><p class="lw">${msg}</p>
        <div class="field"><span>${t('net.serverAddr')}</span><input class="tin" id="lServer" dir="ltr" placeholder="wss://….onrender.com" value="${esc(SETTINGS.server)}"></div>
        <div class="btns"><button class="chip icn" data-a="retry">${ui('retry', 22)}${t('net.retry')}</button>${back}${this.always ? `<button class="chip icn" data-a="offline">${ui('back', 22)}${t('net.offline')}</button>` : ''}</div>`;
    } else if (this.view === 'browse') {
      body = `<h2>${t('net.title')}</h2>${this.profileHtml()}
        ${this.err ? `<div class="lerr">${t('net.err.' + this.err)}</div>` : ''}
        <div class="lcols"><div class="lcol">
          <button class="chip big" data-a="quick">⚡ ${t('net.quick')}</button>
          <div class="lbox"><b>${t('net.create')}</b>
            <input class="tin" id="lName" dir="auto" maxlength="28" placeholder="${esc(t('net.roomName', { name: profile.name }))}">
            <label class="lchk"><input type="checkbox" id="lPublic" checked> ${t('net.public')}</label>
            <button class="chip icn" data-a="create">${ui('plus', 22)}${t('net.createBtn')}</button></div>
          <div class="lbox"><b>${t('net.joinCode')}</b>
            <div class="lrow"><input class="tin code" id="lCode" dir="ltr" maxlength="4" placeholder="ABCD"><button class="chip icn" data-a="join">${ui('enter', 22)}${t('net.joinBtn')}</button></div></div>
        </div><div class="lcol wide"><div class="lhead"><b>${t('net.rooms')}</b><button class="chip small" data-a="refresh">↻</button></div><div id="lRooms"></div></div></div>
        <div class="btns">${back}</div>`;
    } else if (this.view === 'room' && online.room) {
      const r = online.room, host = online.isHost;
      const slots = [0, 1, 2, 3].map((i) => {
        const p = [...online.peers.values()].find((x) => x.slot === i);
        return `<div class="lslot ${p ? '' : 'empty'}"><i class="dot" style="background:${hex(PLAYER_COLORS[i])}"></i>${p ? this.peerHtml(p, host) : `<span class="dim">${t('net.freeSlot')}</span>`}</div>`;
      }).join('');
      body = `<h2>${esc(r.name)}</h2><div class="dim">${t('lobby.farm', { name: t(('farm.' + (asFarm(r.farm) ?? farmId())) as Key) })}</div>
        <div class="lcode">${t('net.code')} <b>${r.code}</b> <button class="chip small icn" data-a="invite">${ui('link', 20)}${t('net.copyInvite')}</button>
          ${host ? `<label class="lchk"><input type="checkbox" id="lPub" ${r.public ? 'checked' : ''}> ${t('net.public')}</label><label class="lchk" title="${esc(t('net.lockedD'))}"><input type="checkbox" id="lLock" ${r.locked ? 'checked' : ''}> ${IC.lock}${t('net.locked')}</label>` : `<span class="dim">${r.public ? t('net.public') : t('net.private')}${r.locked ? ` · ${t('net.locked')}` : ''}</span>`}</div>
        <div class="lcols"><div class="lcol">${slots}</div>
        <div class="lcol wide"><div id="lChat"></div><div class="lrow"><input class="tin" id="lMsg" dir="auto" maxlength="160" placeholder="${esc(t('net.say'))}"><button class="chip" data-a="say">↵</button></div></div></div>
        <div class="btns">${host ? `<button class="chip big go2 icn" data-a="start">${ui('play', 28)}${t('net.start')}</button>` : `<span class="lw">${t('net.waitHost')}</span>`}
          <button class="chip icn" data-a="wardrobe">${ui('shirt', 22)}${t('title.wardrobe')}</button><button class="chip icn" data-a="leave">${ui('exit', 22)}${t('net.leave')}</button></div>`;
    }
    this.el.innerHTML = `<div class="panel txt lpanel">${body}</div>`;
    if (this.view === 'browse' || this.view === 'signin') { if (this.view === 'browse') this.renderRooms(); this.mountGoogle(); }
    if (this.view === 'room') this.renderChat();
    this.wire();
  }

  private profileHtml() {
    const avatar = profile.picture && profile.google
      ? `<img class="lav" src="${esc(profile.picture)}" referrerpolicy="no-referrer" alt="">`
      : `<span class="lav pig">🐷</span>`;
    const verified = profile.google && online.me?.google;
    return `<div class="lprof">${avatar}
      <div class="lpname"><input class="tin" id="lMe" dir="auto" maxlength="16" value="${esc(profile.name)}" title="${esc(t('net.yourName'))}">
      <span class="dim small">${verified ? '✔ ' + t('net.google') : profile.google ? t('net.googleOffline') : t('net.guest')}</span></div>
      ${googleEnabled() ? (profile.google ? `<button class="chip small icn" data-a="signout">${ui('exit', 18)}${t('net.signOut')}</button>` : `<div id="lGoogle"></div>`) : ''}
      </div>`;
  }
  private peerHtml(p: Peer, host: boolean) {
    const me = p.id === online.myId, isHost = p.id === online.hostId;
    const av = p.picture ? `<img class="lav s" src="${esc(p.picture)}" referrerpolicy="no-referrer" alt="">` : '';
    const link = !me && host ? (online.direct(p.id) ? ' <span class="dim small" title="P2P">⚡</span>' : ' <span class="dim small">☁</span>') : '';
    return `${av}<span>${esc(p.name)}${isHost ? ' 👑' : ''}${p.google ? ' <span class="dim small">✔</span>' : ''}${me ? ` <span class="dim">(${t('net.you')})</span>` : ''}${link}${p.away ? ' 📡' : ''}</span>
      ${host && !me ? `<button class="chip small kick" data-kick="${p.id}">✕</button>` : ''}`;
  }
  private renderRooms() {
    const box = this.el.querySelector('#lRooms'); if (!box) return;
    const rooms = online.rooms;
    box.innerHTML = rooms.length ? rooms.map((r: RoomInfo) => `<div class="lroom"><div><b>${esc(r.name)}</b><br><span class="dim small">${esc(r.host)} · ${r.players}/${r.max} · ${r.state === 'playing' ? t('net.playing') : t('net.waiting')} · ${t(('farm.' + (asFarm(r.farm) ?? 'farm1')) as Key)}</span></div>
      <button class="chip small" data-join="${r.code}">${t('net.joinBtn')}</button></div>`).join('') : `<div class="dim">${t('net.noRooms')}</div>`;
    box.querySelectorAll<HTMLElement>('[data-join]').forEach((b) => b.addEventListener('click', () => { online.join(b.dataset.join!); this.view = 'joining'; this.render(); }));
  }
  /** The party panel on the lobby screen while in a room: code + invite, the 4 seats, chat, leave. */
  partyHtml() {
    const r = online.room!, host = online.isHost;
    const slots = [0, 1, 2, 3].map((i) => {
      const p = [...online.peers.values()].find((x) => x.slot === i);
      // (a free seat = invite a friend)
      return p ? `<div class="pslot ${p.id === online.myId ? 'me' : ''}"><i class="dot" style="background:${hex(PLAYER_COLORS[i])}"></i>${this.peerHtml(p, host)}</div>`
        : `<button class="pslot add" data-a="friends" title="${esc(t('fr.invite'))}"><i class="dot" style="background:${hex(PLAYER_COLORS[i])}"></i>${ui('plus', 18)}${ui('people', 20)}</button>`;
    }).join('');
    // (user s50) locked = friends get in only with an invitation (invite / an accepted join request / the link)
    const lock = host ? `<button class="chip small icn plock${r.locked ? ' on' : ''}" data-a="lock" role="switch" aria-checked="${!!r.locked}" title="${esc(t(r.locked ? 'net.lockedD' : 'net.openD'))}">${IC.lock}</button>`
      : r.locked ? `<span class="plock on" title="${esc(t('net.lockedD'))}">${IC.lock}</span>` : '';
    return `<div class="ptitle">${t('lobby.room')} <b>${r.code}</b><button class="chip small icn" data-a="invite" title="${esc(t('net.copyInvite'))}">${ui('link', 20)}</button>${lock}</div>${slots}` +
      `<div id="lChat" class="pchat"></div><div class="prow"><input class="tin" id="lMsg" dir="auto" maxlength="160" placeholder="${esc(t('net.say'))}"><button class="chip small" data-a="say">↵</button></div>` +
      `<div class="prow"><input class="tin code" id="pCode" dir="ltr" maxlength="4" placeholder="${esc(t('net.joinFriend'))}"><button class="chip small icn" data-a="joinc">${ui('enter', 18)}</button></div>` +
      (online.peers.size > 1 ? `<button class="chip small icn" data-a="leave">${ui('exit', 18)}${t('lobby.leave')}</button>` : '');
  }
  wireParty(el: HTMLElement) {
    const val = (id: string) => (el.querySelector<HTMLInputElement>('#' + id)?.value ?? '').trim();
    el.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      const a = b.dataset.a!;
      if (a === 'say') { const m = val('lMsg'); if (m) { online.chat(m); (el.querySelector('#lMsg') as HTMLInputElement).value = ''; } return; }
      if (a === 'leave') { online.leave(); if (this.always && online.connected) this.home(); else location.href = location.pathname; return; }
      if (a === 'friends') { this.opts.friends?.(); return; }
      if (a === 'joinc') {   // a friend's room: this page reloads into it (it may play another farm)
        const c = val('pCode').toUpperCase(); if (c.length !== 4 || c === online.room?.code) return;
        if (this.joinIn(c)) return;
        online.leave(); const u = new URL(location.href); u.searchParams.set('room', c); u.searchParams.delete('lobby'); location.href = u.toString(); return;
      }
      if (a === 'lock') { online.setRoom({ locked: !online.room?.locked }); return; }
      if (a === 'invite') { const link = inviteLink(); navigator.clipboard?.writeText(link).then(() => { b.textContent = t('net.copied'); setTimeout(() => (b.textContent = t('net.copyInvite')), 1500); }, () => prompt(t('net.copyInvite'), link)); return; }
    }));
    el.querySelectorAll<HTMLElement>('[data-kick]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); online.kick(+b.dataset.kick!); }));
    el.querySelector<HTMLInputElement>('#lPub')?.addEventListener('change', (e) => online.setRoom({ public: (e.target as HTMLInputElement).checked }));
    el.querySelector<HTMLInputElement>('#lLock')?.addEventListener('change', (e) => online.setRoom({ locked: (e.target as HTMLInputElement).checked }));
    const pc = el.querySelector<HTMLInputElement>('#pCode');
    pc?.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') (el.querySelector('[data-a=joinc]') as HTMLElement)?.click(); });
    pc?.addEventListener('keyup', (e) => e.stopPropagation());
    const msg = el.querySelector<HTMLInputElement>('#lMsg');
    msg?.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { const m = msg.value.trim(); if (m) { online.chat(m); msg.value = ''; } } });
    msg?.addEventListener('keyup', (e) => e.stopPropagation());
    this.renderChat();
  }
  private renderChat() {
    const box = document.getElementById('lChat'); if (!box) return;
    box.innerHTML = this.chat.map((c) => c.sys ? `<div class="dim">${esc(c.text)}</div>` : `<div><b>${esc(c.name)}:</b> ${esc(c.text)}</div>`).join('') || `<div class="dim">${t('net.chatHint')}</div>`;
    box.scrollTop = box.scrollHeight;
  }
  private async mountGoogle() {
    const el = this.el.querySelector<HTMLElement>('#lGoogle'); if (!el) return;
    await renderGoogleButton(el, lang());
  }

  private wire() {
    const q = <T extends HTMLElement>(s: string) => this.el.querySelector<T>(s);
    this.el.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => b.addEventListener('click', () => this.action(b.dataset.a!)));
    this.el.querySelectorAll<HTMLElement>('[data-kick]').forEach((b) => b.addEventListener('click', () => online.kick(+b.dataset.kick!)));
    q<HTMLInputElement>('#lMe')?.addEventListener('change', (e) => setGuestName((e.target as HTMLInputElement).value));
    q<HTMLInputElement>('#lCode')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.action('join'); });
    q<HTMLInputElement>('#lMsg')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.action('say'); });
    q<HTMLInputElement>('#lPub')?.addEventListener('change', (e) => online.setRoom({ public: (e.target as HTMLInputElement).checked }));
    q<HTMLInputElement>('#lLock')?.addEventListener('change', (e) => online.setRoom({ locked: (e.target as HTMLInputElement).checked }));
    // typing in the lobby must not move the pig / trigger hotkeys
    this.el.querySelectorAll('input').forEach((i) => i.addEventListener('keydown', (e) => e.stopPropagation()));
  }

  action(a: string) {
    const val = (id: string) => (this.el.querySelector<HTMLInputElement>('#' + id)?.value ?? '').trim();
    switch (a) {
      case 'back':
        if (online.room) online.leave();
        clearInterval(this.listTimer); this.close(); break;
      case 'offline': this.always = false; clearInterval(this.listTimer); this.close(); break;
      case 'retry': SETTINGS.server = val('lServer'); saveSettings(); this.connect(); break;
      case 'quick': online.quick(); this.view = 'joining'; this.render(); break;
      case 'create': online.create(val('lName') || t('net.roomName', { name: profile.name }), !!this.el.querySelector<HTMLInputElement>('#lPublic')?.checked); break;
      case 'join': { const c = val('lCode').toUpperCase(); if (c.length === 4) { online.join(c); this.view = 'joining'; this.render(); } break; }
      case 'refresh': online.list(); break;
      case 'signout': signOut(); break;
      case 'leave': online.leave(); this.browse(); break;
      case 'start': this.startAsHost(); break;
      case 'say': { const m = val('lMsg'); if (m) { online.chat(m); (this.el.querySelector('#lMsg') as HTMLInputElement).value = ''; } break; }
      case 'wardrobe': this.opts.wardrobe(); break;
      case 'invite': {
        const link = inviteLink();
        navigator.clipboard?.writeText(link).then(() => this.flash(t('net.copied')), () => prompt(t('net.copyInvite'), link));
        break;
      }
    }
  }
  private flash(text: string) {
    const b = this.el.querySelector('[data-a="invite"]'); if (!b) return;
    const old = b.innerHTML; b.innerHTML = ui('check', 20) + text; setTimeout(() => (b.innerHTML = old), 1500);
  }
}

/** (+ which server the room is on when it isn't the first one: everyone meets on the same server) */
export const inviteLink = () => `${location.origin}${location.pathname}?room=${online.room?.code ?? ''}${online.room?.locked && online.roomKey ? `&k=${online.roomKey}` : ''}${serverPick() ? `&srv=${serverPick()}` : ''}`;

/** Leave the online game: reload into the lobby (the world is rebuilt fresh). */
export function backToLobby() {
  online.leave();
  const u = new URL(location.href);
  u.searchParams.delete('room'); u.searchParams.set('lobby', '1');
  location.href = u.toString();
}
void G;

import { MINS_MAX, clearNotes, download, missionName, note, noteCount, notesFile, picksFor, setMins, setNote, setPicks } from './missionLab';
import type { Game } from './game';
import { G, ADMIN } from './ctx';
import { SETTINGS, saveSettings, setPreset } from './settings';
import { PRESETS, PRESET_ORDER, detectPreset, presetOf, setTuned, type GfxOpts, type PresetChoice } from '../render/quality';
import { t, setLang, lang, LANGS, onLang, isRtl, type Lang, type Key } from '../i18n';
import { SVG, ICONS } from './hud';
import { online } from '../net/online';
import type { FriendsUI } from '../net/friends';
import { level, xpForLevel, ownedOnly } from './shop';
import { isOwner, canAdmin } from '../net/auth';
import { desk, offerDesktop, DESKTOP_DOWNLOAD } from '../net/desktop';

/** Admin tiles: an icon per action / switch (by its key or its key's prefix). */
const AICON: Record<string, string> = {
  hurtMe: '🩹', killMe: '💀', 'mine:me': '💣', 'mine:bob': '💣', 'mines:new': '🎲', mines: '💣',
  fp: '👁️', fly: '🕊️', god: '👻', noCooldowns: '⚡', easyEscape: '🔓', respawn: '🏠', mud: '🟤', knock: '💫', predict: '📡', netLag: '🐢',
  'jail:others': '🔒', 'jail:free': '🔓', jailSecs: '⏱️', bob: '👨‍🌾', chill: '😎', showSight: '👀', bbqTime: '🔥', catch: '🫳', bobCarry: '🧺',
  slap: '👋', bobDown: '💥', bobHunt: '🔎', dance: '💃', danceNear: '🕺', mow: '🚜', bed: '🛏️', 'loo:go': '🚽', 'phone:ring': '☎️', 'nap:go': '💤', 'coffee:go': '☕', 'coffee:hot': '🌶️', 'coffee:mud': '💩', 'coffee:sauce': '🌶️', 'coffee:sip': '☕', 'lunch:go': '🍳', 'lunch:hot': '🌶️', 'lunch:mud': '💩', 'lunch:chair': '🪑', 'tp:kitchen': '🍳', 'shower:go': '🚿', 'shower:in': '🛁', 'shower:cold': '🧊', 'tp:bath': '🚿', 'tp:heater': '🔥', 'yard:bell': '🔔', 'yard:flag': '📬', 'yard:sheet': '👻', 'yard:douse': '🪣', 'yard:crow': '🎃',
  grill: '🍖', free: '🔓', dogMe: '🐕', trapMe: '🪤', roosterMe: '🐓', turkeyMe: '🦃', hour: '🕐', daySpeed: '⏩', freezeTime: '⏸️', day: '☀️', night: '🌙',
  wolves: '🐺', nowolves: '🚫', gameSpeed: '🏃', 'mod:none': '🌤️', 'mod:rain': '🌧️', 'mod:fog': '🌫️', 'mod:grumpy': '😠', 'mod:market': '🛒', 'mod:random': '🎲',
  roundMins: '⏳', roundWin: '🏆', loot100: '💰', roundEnd: '🏁', roundNew: '🔄', pick: '🔐', smoke: '🚬', boosts: '💪', clock: '🕰️', snowcoat: '❄️',
  weed: '🌿', brew: '🍺', tree: '🍎', bees: '🐝', bull: '🐂', cow: '🐄', milk: '🥛', lantern: '🎃', lanterns: '🎃', catapult: '🏹', mortar: '💣', giant: '🎃', snowman: '⛄',
  'int:room': '🏚️', 'int:radio': '📻', 'int:tv': '📺', 'int:bake': '🥧', 'int:bath': '🛁', 'int:lure': '👨‍🌾', 'int:gramo': '🎶', 'int:disco': '🕺', 'int:sink': '🚰', 'int:fire': '🔥', 'int:tap': '👨‍🌾', 'fireball:me': '🔥', 'fireball:bob': '💥', 'tp:grill': '🍖',
  bigball: '⚪', gadget: '🎁', snack: '🥫', bring: '📦', gate: '🚪', gates: '🚪', loo: '🚽', phone: '☎️', nap: '🛌', tp: '📍', alert: '🚨',
};
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function adminIcon(k: string) {
  if (AICON[k]) return AICON[k];
  const pre = k.split(':')[0];
  if (AICON[pre]) return AICON[pre];
  for (const [p, ic] of Object.entries(AICON)) if (k.startsWith(p)) return ic;
  return '✨';
}
/** A label in one breath: up to the first bracket / colon / dot, a few words. */
const short = (s: string) => {
  let w = s;
  const m = w.match(/^([^:]{1,10}):\s*(.+)$/);   // "Bob: catch me" → "catch me", "Teleport: shed" → "shed"
  if (m) w = m[2];
  w = w.split(/\s[(·—]|[(:]/)[0].trim();
  w = w.charAt(0).toUpperCase() + w.slice(1);
  return w.length > 22 ? w.slice(0, 20).trim() + '…' : w;
};
const PLAYER_ICON: Record<string, string> = { jail: '🔒', unjail: '🔓', freeze: '🧊', unfreeze: '🔥', launch: '🚀', knock: '💫', bring: '🧲', goto: '📍', ghost: '👻' };
const FARM_EMOJI: Record<string, string> = { farm1: '🏡', farm2: '🍎', farm3: '🐄', farm4: '🎃', farm5: '⛄', farm6: '🌿', farm7: '🍺' };
import { FARM_IDS, farmId, gotoFarm, type FarmId } from '../world/farms';
import { isFull, setFull, toggleFull, fullIcon, onFull } from './fullscreen';
import { FLAGS } from './flags';
import { ui, bars, type UiIcon } from './uiIcons';
import { IC, type IconId } from './icons';
import { PADDEV, pg, type PadG } from './padGlyph';

/** Settings rows: an icon + a short word + one control (simple rows big, "More" rows small). */
const row = (icon: string, label: string, ctl: string) => `<div class="field srow"><span class="sl">${icon}${label}</span>${ctl}</div>`;
const f = (icon: string, label: string, ctl: string) => `<div class="field"><span class="sl">${icon}${label}</span>${ctl}</div>`;
const seg = (name: string, opts: [string, string][], cur: string) =>
  `<div class="seg" data-seg="${name}">${opts.map(([v, l]) => `<button data-v="${v}" class="${v === cur ? 'on' : ''}">${l}</button>`).join('')}</div>`;
/** A segment row whose buttons carry an icon over the word (graphics presets: quality bars). */
const segI = (name: string, opts: [string, string, string][], cur: string) =>
  `<div class="seg segi" data-seg="${name}">${opts.map(([v, l, i]) => `<button data-v="${v}" class="${v === cur ? 'on' : ''}">${i}<span>${l}</span></button>`).join('')}</div>`;
const slider = (name: string, v: number, max = 1, step = 0.05) => `<input type="range" data-s="${name}" min="0" max="${max}" step="${step}" value="${v}">`;
/** An on / off switch (a pill with a knob: green = on). */
const sw = (name: string, on: boolean) => `<button class="sw${on ? ' on' : ''}" data-sw="${name}" role="switch" aria-checked="${on}"><i></i></button>`;
/** A pig jumping (an up arrow with a little hop line). */
const JUMP = '<svg viewBox="0 0 24 24" width="30" height="30"><path d="M12 3 5.5 10H9.6v6h4.8v-6h4.1z" fill="#fff6e6" stroke="#2a170b" stroke-width="1.6" stroke-linejoin="round"/><path d="M5 20.5h14" stroke="#ffd166" stroke-width="2.6" stroke-linecap="round"/></svg>';

const $ = (id: string) => document.getElementById(id)!;

/**
 * Overlays: settings menu (Esc), admin panel (` key), top-right buttons (sound / controls / menu).
 * The wardrobe lives in wardrobe.ts.
 */
export class Menu {
  menuOpen = false;
  private advanced = false;
  private page: 'settings' | 'audio' | 'controls' | 'exit' | 'quit' | 'invite' = 'settings';
  private inviteTick = 0;
  private menu = $('menu');
  private panel = $('menuPanel');
  private admin = $('admin');
  onWardrobe?: () => void;
  /** Admin changed my coins / items (title wallet, online outfit message). */
  onShop?: () => void;
  /** The lobby screen's wallet / party needs a redraw. */
  onShopChanged?: () => void;
  onLeave?: () => void;
  /** The friends card (main.ts): the invite page lists my friends from it. */
  friends?: FriendsUI;
  onFriends?: () => void;

  constructor(private game: Game) {
    $('bSound').addEventListener('click', () => this.toggleSound());
    $('bHelp').addEventListener('click', () => game.hud.toggleHelp());
    $('bMenu').addEventListener('click', () => this.open());
    // first ↔ third person (V)
    const bView = $('bView');
    bView.insertAdjacentHTML('afterbegin', SVG.view);
    bView.addEventListener('click', () => { if (game.mode === 'play') game.toggleView(); });
    const bFull = $('bFull');
    const fullBtn = () => { bFull.querySelector('svg')?.remove(); bFull.insertAdjacentHTML('afterbegin', fullIcon()); };
    bFull.addEventListener('click', () => toggleFull()); fullBtn();
    onFull(() => { fullBtn(); if (this.menuOpen) this.renderMenu(); });
    // a click outside the pause panel = back to the game (user s35)
    this.menu.addEventListener('mousedown', (e) => { if (e.target === this.menu && this.menuOpen) this.close(); });
    this.soundIcon();
    onLang(() => { if (this.menuOpen) this.renderMenu(); if (ADMIN.open) this.renderAdmin(); });
    if (new URLSearchParams(location.search).has('admin')) setTimeout(() => this.toggleAdmin(), 50);
    // signed in as the owner after the panel was drawn: show the 👑 tab
    online.on('welcome', () => { if (ADMIN.open) this.renderAdmin(); });
  }

  /** The friends list changed: redraw the invite page if it's showing. */
  refresh() { if (this.menuOpen && this.page === 'invite') this.renderMenu(); }
  get blocking() { return this.menuOpen || ADMIN.open || $('wardrobe').classList.contains('show'); }

  toggleSound() {
    const m = this.game.audio.toggleMute();
    SETTINGS.muted = m; saveSettings();
    this.soundIcon();
    this.game.hud.toast(t(m ? 'toast.soundOff' : 'toast.soundOn'), 1.2);
  }
  private soundIcon() {
    const b = $('bSound');
    b.querySelector('svg')?.remove();
    b.insertAdjacentHTML('afterbegin', this.game.audio.muted ? SVG.soundOff : SVG.soundOn);
    b.classList.toggle('off', this.game.audio.muted);
  }

  /** P key: next preset (low → medium → high → ultra → low). */
  cyclePreset() {
    const cur = presetOf(SETTINGS.preset) ?? 'high';
    this.choosePreset(PRESET_ORDER[(PRESET_ORDER.indexOf(cur) + 1) % PRESET_ORDER.length]);
  }
  private choosePreset(c: PresetChoice) {
    setPreset(c); saveSettings();
    void this.game.applyGfxBusy();
    this.game.hud.toast(t('toast.preset', { p: this.presetName(c) }), 1.4);
    if (this.menuOpen) this.renderMenu();
  }
  private presetName(c: PresetChoice) { return c === 'auto' ? t('g.auto', { p: t(('g.' + (presetOf('auto') ?? detectPreset().preset)) as Key) }) : t(('g.' + c) as Key); }
  /** One advanced option changed: the preset becomes "custom" (or the preset it now matches). */
  private setGfx<K extends keyof GfxOpts>(k: K, v: GfxOpts[K]) {
    SETTINGS.gfx = { ...SETTINGS.gfx, [k]: v };
    const same = PRESET_ORDER.find((p) => (Object.keys(PRESETS[p]) as (keyof GfxOpts)[]).every((key) => PRESETS[p][key] === SETTINGS.gfx[key]));
    SETTINGS.preset = same && presetOf(SETTINGS.preset) === same ? SETTINGS.preset : same ?? 'custom';
    saveSettings();
    // (the cheap ones just apply; shadows / outline / bloom / smoothing rebuild shaders: behind the loader)
    if (['shadows', 'outline', 'bloom', 'aa', 'grass'].includes(k)) void this.game.applyGfxBusy(); else this.game.applyGfx();
  }

  // ---------------------------------------------------------------- settings menu
  open() {
    if (ADMIN.open) return;
    this.menuOpen = true;
    if (this.page === 'exit') this.page = 'settings';
    document.exitPointerLock?.();
    document.getElementById('clickHint')?.classList.remove('show');
    this.renderMenu();
    this.menu.classList.add('show');
  }
  close(lock = true) {
    this.menuOpen = false;
    this.menu.classList.remove('show');
    if (lock && this.game.mode === 'play') this.game.input.lock();
  }

  /**
   * The pause menu (user 2026-11-19: "there's no exit to the main menu, only back to the game"; "universal, familiar
   * icons"): a rail of big icon tiles on the left — ▶ resume · ⚙ settings · 🎮 controls · 👕 wardrobe · 🔧 admin ·
   * 🔗 invite · 🏠 main menu (asks first) — and the chosen page on the right.
   */
  private renderMenu() {
    const play = this.game.mode === 'play', room = online.room;
    const exitKind: 'exit' | 'leave' | 'end' | null = room ? (online.isHost && play ? 'end' : 'leave') : play ? 'exit' : null;
    if (!exitKind && this.page === 'exit') this.page = 'settings';
    if (!room && this.page === 'invite') this.page = 'settings';
    const tile = (b: string, icon: UiIcon, label: string, cls = '', tip = label) =>
      `<button class="ptile ${cls}" data-b="${b}" title="${tip.replace(/"/g, '&quot;')}">${ui(icon, 40)}<span>${label}</span></button>`;
    const pageTile = (p: typeof this.page, icon: UiIcon, label: Key) => tile('page:' + p, icon, t(label), this.page === p ? 'on' : '');
    const rail = `<nav class="prail">` +
      (play ? tile('resume', 'play', t('pm.resume'), 'go', t('menu.resume')) : tile('resume', 'close', t('pm.close'))) +
      pageTile('settings', 'gear', 'menu.settings') + pageTile('audio', 'speaker', 'pm.audio' as Key) + pageTile('controls', 'pad', 'help.title') +
      tile('wardrobe', 'shirt', t('pm.wardrobe'), '', t('menu.wardrobe')) +
      (canAdmin() ? tile('admin', 'wrench', t('pm.admin'), '', t('menu.admin')) : '') +
      `<div class="pspace"></div>` +
      (room && this.friends ? tile('page:invite', 'people', t('pm.invite'), this.page === 'invite' ? 'on' : '', t('fr.invite')) : '') +
      (exitKind ? tile('page:exit', exitKind === 'exit' ? 'home' : 'exit', t(exitKind === 'exit' ? 'pm.exit' : exitKind === 'end' ? 'pm.end' : 'pm.leave'),
        'exit' + (this.page === 'exit' ? ' on' : ''), t(exitKind === 'exit' ? 'menu.toLobby' : exitKind === 'end' ? 'net.endGame' : 'net.leave')) : '') +
      tile('page:quit', 'power', t('desk.quit'), 'exit' + (this.page === 'quit' ? ' on' : '')) +   // (user s37: in the browser too)
      `</nav>`;
    const body = this.page === 'controls' ? this.controlsPage() : this.page === 'exit' ? this.exitPage(exitKind!, play)
      : this.page === 'quit' ? this.quitPage() : this.page === 'audio' ? this.audioPage() : this.page === 'invite' ? this.invitePage() : this.settingsPage();
    this.panel.classList.add('pause');
    this.panel.innerHTML = rail + `<section class="ppage">${body}</section>`;
    this.wireMenu();
    if (this.page === 'invite') this.friends?.wireInvite(this.panel);
    clearTimeout(this.inviteTick);
    if (this.page === 'invite' && this.friends?.ticking()) this.inviteTick = window.setTimeout(() => { if (this.menuOpen && this.page === 'invite') this.renderMenu(); }, 1000);
  }

  /** Invite (user s54): my friends, who's online, invite them to this room — no link any more. */
  private invitePage() {
    return `<h2>${t('pm.invite')} <b dir="ltr">${online.room?.code ?? ''}</b></h2>` + (this.friends?.inviteHtml() ?? '') +
      `<div class="btns"><button class="chip small icn" data-b="friendsCard">${ui('plus', 20)}${ui('people', 20)}${t('fr.title')}</button></div>`;
  }

  /** Settings: one icon + one word + one control per row; everything else under "More". Switches, not On / Off words. */
  private settingsPage() {
    const G0 = SETTINGS.preset;
    const presets: [string, string, string][] = [['auto', t('g.autoS'), bars(0, 22)], ...PRESET_ORDER.map((p, i) => [p, t(('g.' + p) as Key), bars(i + 1, 28)] as [string, string, string])];
    if (G0 === 'custom') presets.push(['custom', t('g.custom'), ui('sliders', 18)]);
    const langs = `<div class="langPick">${Object.entries(LANGS).map(([k, v]) => `<button data-lang="${k}" class="${k === lang() ? 'on' : ''}">${FLAGS[k] ?? ''}${v}</button>`).join('')}</div>`;
    const tuneName = G0 === 'auto' ? ` · ${t(('g.' + presetOf('auto')) as Key)}` : '';
    return `<h2>${t('menu.settings')}</h2>` +
      row(ui('globe', 26), t('menu.language'), langs) +
      row(ui('monitor', 26), t('menu.quality'), segI('preset', presets, G0)) +
      `<div class="field srow sub"><span></span><button class="chip small icn" data-b="tune" title="${t('g.tuneD').replace(/"/g, '&quot;')}">${ui('gauge', 20)}${t('g.tune')}${tuneName}</button></div>` +
      row(ui('mouse', 26), t('menu.mouse'), slider('sens', SETTINGS.sens, 3, 0.1)) +
      row(ui('fps', 26), t('g.showFps'), sw('showFps', !!SETTINGS.fps)) +
      row(ui('full', 26), t('menu.full'), `<button class="chip small icn" data-b="full">${ui('full', 20)}${t(isFull() ? 'menu.fullOff' : 'menu.fullOn')}</button>`) +
      (offerDesktop() ? `<div class="field srow" title="${t('desk.getD').replace(/"/g, '&quot;')}"><span class="sl">${ui('monitor', 26)}${t('desk.get')}</span>` +
        `<a class="chip small icn" href="${DESKTOP_DOWNLOAD}" target="_blank" rel="noopener">${ui('download', 20)}${t('desk.download')}</a></div>` : '') +
      `<div class="btns"><button class="chip small icn" data-b="advanced">${ui('sliders', 20)}${t('menu.more')} ${this.advanced ? '▾' : isRtl() ? '◂' : '▸'}</button></div>` +
      (this.advanced ? `<div class="adv">` +
        f(ui('updown', 20), t('menu.invert'), sw('invert', SETTINGS.invertY)) +
        f(ui('rumble', 20), t('menu.rumble'), sw('rumble', SETTINGS.rumble !== false)) +
        (desk ? `<div class="field" title="${t('desk.uncappedD').replace(/"/g, '&quot;')}"><span class="sl">${ui('fps', 20)}${t('desk.uncapped')}</span>${sw('uncapped', desk.uncapped())}</div>` : '') +
        (desk?.capture ? `<div class="field" title="${t('desk.captureD').replace(/"/g, '&quot;')}"><span class="sl">${ui('monitor', 20)}${t('desk.capture')}</span>${sw('capture', desk.capture())}</div>` : '') +
        this.graphics() + '</div>' : '');
  }

  /** Audio (user s50: every volume on one page): sound on / off, effects, nature, music. */
  private audioPage() {
    const muted = this.game.audio.muted;
    const muteBtn = `<button class="mute${muted ? ' off' : ''}" data-b="mute" title="${t(muted ? 'toast.soundOff' : 'toast.soundOn')}" role="switch" aria-checked="${!muted}">${ui(muted ? 'muted' : 'speaker', 26)}</button>`;
    return `<h2>${t('pm.audio' as Key)}</h2>` +
      `<div class="field srow"><span class="sl">${muteBtn}${t('menu.sound')}</span><span></span></div>` +
      row(ui('speaker', 26), t('menu.sfx'), slider('sfx', SETTINGS.sfx)) +
      row(ui('tree', 26), t('menu.ambience'), slider('ambience', SETTINGS.ambience)) +
      row(ui('music', 26), t('menu.musicS'), slider('music', SETTINGS.music));
  }

  /** Controls: a tile per action = its icon + the key / pad button, one word under it (the full sentence in the tooltip). */
  private controlsPage() {
    const pad = PADDEV.on;
    const cap = (k: string, g: PadG | PadG[]) => pad ? ([] as PadG[]).concat(g).map(pg).join('') : `<kbd class="kc">${k}</kbd>`;
    const A: [string, string, Key, string, PadG | PadG[], Key][] = [
      ['walk', '', 'cx.move', 'WASD', 'LS', 'help.move'], ['eye', '', 'cx.look', t('key.mouse'), 'RS', 'help.look'],
      ['', JUMP, 'cx.jump', t('key.space'), 'A', 'help.jump'], ['', ICONS.grab, 'ab.grab', t('key.rmb'), 'LT', 'help.grab'],
      ['fist', '', 'cx.hit', t('key.lmb'), 'RT', 'help.punch'], ['', ICONS.sprint, 'ab.sprint', t('key.shift'), 'LB', 'help.sprint'],
      ['', ICONS.fart, 'ab.fart', 'Q', 'B', 'help.fart'], ['', ICONS.wallow, 'ab.wallow', 'C', 'X', 'help.wallow'],
      ['', ICONS.stand, 'ab.stand', 'E', 'Y', 'help.stand'], ['gear', '', 'cx.use' as Key, 'F', 'R3', 'help.use' as Key], ['note', '', 'cx.oink', 'T', 'L3', 'help.oink'],
      ['pour', '', 'cx.tilt', 'R', 'RB', 'help.tilt' as Key], ['reach', '', 'cx.reach', t('key.wheel' as Key), 'DUD', 'help.reach' as Key],
      ['', SVG.view, 'cx.view', 'U', 'VIEW', 'help.view' as Key], ['swirl', '', 'cx.dance', 'B', 'DL', 'key.emote' as Key],
      ['pass', '', 'cx.pass', 'G', 'DR', 'key.pass' as Key], ['pocket', '', 'cx.pocket' as Key, 'X', 'DR', 'key.pocket' as Key], ['', ui('map', 30), 'cx.map' as Key, 'Tab', 'VIEW', 'key.map' as Key],
      ['aim', '', 'cx.ping' as Key, t('key.mmb' as Key), [], 'key.ping' as Key],
      ['', ui('gear', 30), 'menu.settings', 'Esc', 'MENU', 'menu.settings'],
    ];
    return `<h2>${t('help.title')}</h2><div class="ctiles">` + A.map(([ic, raw, lbl, key, g, tip]) =>
      `<div class="ctile" title="${t(tip).replace(/"/g, '&quot;')}"><div class="ci">${raw || IC[ic as IconId]}</div><div class="ck">${cap(key, g)}</div><span>${t(lbl)}</span></div>`).join('') +
      `</div><div class="btns"><button class="chip small icn" data-b="help">${ui('keys', 20)}${t('pm.onScreen')} <kbd class="kc">H</kbd></button></div>`;
  }

  /** The desktop app: "Quit the game?" — ✔ / ✕. */
  private quitPage() {
    return `<div class="pexit">${ui('power', 96)}<h2>${t('desk.quitQ')}</h2>` +
      `<div class="btns"><button class="chip big warn icn" data-b="quitYes">${ui('yes', 30)}${t('pm.yes')}</button>` +
      `<button class="chip big plain icn" data-b="exitNo">${ui('close', 30)}${t('pm.no')}</button></div></div>`;
  }

  /** "Main menu?" — a big icon, one line, ✔ / ✕. */
  private exitPage(kind: 'exit' | 'leave' | 'end', play: boolean) {
    const q = t(kind === 'exit' ? 'pm.exitQ' : kind === 'end' ? 'pm.endQ' : 'pm.leaveQ');
    return `<div class="pexit">${ui(kind === 'exit' ? 'home' : 'exit', 96)}<h2>${q}</h2>` + (play ? `<p>${t('pm.roundLost')}</p>` : '') +
      `<div class="btns"><button class="chip big warn icn" data-b="exitYes">${ui('yes', 30)}${t('pm.yes')}</button>` +
      `<button class="chip big plain icn" data-b="exitNo">${ui('close', 30)}${t('pm.no')}</button></div></div>`;
  }

  private wireMenu() {
    const P = this.panel;
    P.querySelectorAll<HTMLElement>('[data-seg]').forEach((s) => s.addEventListener('click', (e) => {
      const v = (e.target as HTMLElement).closest<HTMLElement>('[data-v]')?.dataset.v; if (v === undefined) return;
      const name = s.dataset.seg;
      if (name === 'preset' && v !== SETTINGS.preset) this.choosePreset(v as PresetChoice);
      if (name?.startsWith('g:')) this.setGfx(name.slice(2) as keyof GfxOpts, parseFloat(v) as never);
      this.renderMenu();
    }));
    P.querySelectorAll<HTMLElement>('[data-sw]').forEach((b) => b.addEventListener('click', () => {
      const name = b.dataset.sw!, on = !b.classList.contains('on');
      if (name.startsWith('g:')) this.setGfx(name.slice(2) as keyof GfxOpts, on as never);
      if (name === 'showFps') { SETTINGS.fps = on; saveSettings(); }
      if (name === 'rumble') { SETTINGS.rumble = on; saveSettings(); }
      if (name === 'uncapped') desk?.setUncapped(on);
      if (name === 'capture') desk?.setCapture?.(on);
      if (name === 'invert') { SETTINGS.invertY = on; saveSettings(); this.game.applySettings(); }
      if (name === 'full') { setFull(on).then(() => this.renderMenu()); return; }
      this.renderMenu();
    }));
    P.querySelector('.langPick')?.addEventListener('click', (e) => {
      const l = (e.target as HTMLElement).closest<HTMLElement>('[data-lang]')?.dataset.lang;
      if (l && l !== lang()) setLang(l as Lang);
    });
    P.querySelectorAll<HTMLInputElement>('input[data-s]').forEach((el) => el.addEventListener('input', () => {
      const k = el.dataset.s!, v = parseFloat(el.value);
      if (k === 'sound') {
        SETTINGS.sfx = v; SETTINGS.ambience = Math.min(1, v * 0.8);
        if (this.game.audio.muted && v > 0) { this.toggleSound(); P.querySelector('[data-b=mute]')?.replaceWith(...this.muteBtnNow()); }
      } else (SETTINGS as any)[k] = v;
      saveSettings(); this.game.applySettings();
    }));
    const res = P.querySelector<HTMLInputElement>('input[data-g=res]');
    res?.addEventListener('change', () => { this.setGfx('res', parseFloat(res.value)); this.renderMenu(); });
    res?.addEventListener('input', () => { (P.querySelector('[data-val=res]') as HTMLElement).textContent = `${Math.round(parseFloat(res.value) * 100)}%`; });
    P.querySelectorAll<HTMLElement>('[data-b]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.b!;
      if (k.startsWith('page:')) { this.page = k.slice(5) as typeof this.page; this.renderMenu(); return; }
      if (k === 'resume') this.close();
      if (k === 'mute') { this.toggleSound(); this.renderMenu(); }
      if (k === 'full') setFull(!isFull()).then(() => this.renderMenu());
      if (k === 'help') { this.close(); this.game.hud.flashHelp(20); }
      if (k === 'advanced') { this.advanced = !this.advanced; this.renderMenu(); }
      if (k === 'tune') {   // measure again from the graphics card's guess (while playing)
        SETTINGS.tuned = null; setTuned(null); this.choosePreset('auto'); this.game.retune();
        this.game.hud.toast(t('toast.tuneStart'), 2.4, '', 'gear');
      }
      if (k === 'wardrobe') { this.close(false); this.onWardrobe?.(); }
      if (k === 'admin') { this.close(false); this.toggleAdmin(); }
      if (k === 'friendsCard') { this.close(false); this.onFriends?.(); }
      if (k === 'exitNo') { this.page = 'settings'; this.renderMenu(); }
      if (k === 'quitYes') {
        if (online.room) online.bye();
        if (desk) desk.quit();
        else { window.close(); setTimeout(() => location.replace('bye.html'), 200); }   // (a tab the game didn't open can't close itself: a goodbye page)
      }
      if (k === 'exitYes') {
        if (online.room && online.isHost && this.game.mode === 'play') { online.regroup(true); this.close(false); }   // end the game: the room stays together
        else if (online.room) this.onLeave?.();
        else if (this.game.onToStage) { this.close(false); this.game.onToStage(); }   // solo: back on the stage, the farm reset (s40: in place)
        else location.href = location.pathname;
      }
    }));
  }
  private muteBtnNow() {
    const d = document.createElement('div'); const m = this.game.audio.muted;
    d.innerHTML = `<button class="mute${m ? ' off' : ''}" data-b="mute" role="switch" aria-checked="${!m}">${ui(m ? 'muted' : 'speaker', 26)}</button>`;
    const b = d.firstElementChild as HTMLElement;
    b.addEventListener('click', () => { this.toggleSound(); this.renderMenu(); });
    return [b];
  }

  /** Graphics, every option on its own (under "More"): an icon per row, switches for on / off, bars for levels. */
  private graphics() {
    const G0 = SETTINGS.gfx;
    const lv = (k: keyof GfxOpts, labels: [number, Key | string][]) =>
      seg('g:' + k, labels.map(([v, l]) => [String(v), l.includes('.') ? t(l as Key) : l]), String(G0[k]));
    const gpu = detectPreset().gpu;
    return `<div><div class="hint">${t('g.hint')}${gpu ? '<br>' + t('g.gpu', { g: gpu.replace(/[<>&]/g, '') }) : ''}</div>` +
      f(ui('res', 20), t('g.res'), `<span class="rv"><b data-val="res">${Math.round(G0.res * 100)}%</b><input type="range" data-g="res" min="0.5" max="1" step="0.05" value="${G0.res}"></span>`) +
      f(ui('auto', 20), t('g.dynRes'), sw('g:dynRes', !!G0.dynRes)) +
      f(ui('shadow', 20), t('g.shadows'), lv('shadows', [[0, 'menu.off'], [1, 'g.low'], [2, 'g.medium'], [3, 'g.high'], [4, 'g.ultra']])) +
      f(ui('grass', 20), t('g.grass'), lv('grass', [[0, 'menu.off'], [1, 'g.low'], [2, 'g.medium'], [3, 'g.high']])) +
      f(ui('bulb', 20), t('g.lamps'), lv('lamps', [[0, '2'], [1, '4'], [2, '6'], [3, 'g.all']])) +
      f(ui('far', 20), t('g.detail'), lv('detail', [[0, 'g.near'], [1, 'g.medium'], [2, 'g.far'], [3, 'g.max']])) +
      f(ui('pencil', 20), t('g.outline'), sw('g:outline', !!G0.outline)) + f(ui('sparkle', 20), t('g.bloom'), sw('g:bloom', !!G0.bloom)) +
      f(ui('smooth', 20), t('g.aa'), lv('aa', [[0, 'menu.off'], [1, 'FXAA'], [2, 'SMAA']])) +
      f(ui('pixels', 20), t('g.dpr'), lv('dpr', [[1, '1×'], [1.5, '1.5×'], [2, '2×']])) +
      f(ui('gauge', 20), t('g.fpsCap'), lv('fpsCap', [[0, 'g.max'], [60, '60'], [30, '30']])) + '</div>';
  }

  // ---------------------------------------------------------------- admin panel
  /** Online numbers in the admin panel (role, ping, direct / relay, traffic). */
  netStats() {
    const el = document.getElementById('aNet'); if (!el || !ADMIN.open) return;
    const g = this.game, n = g.net as any, o = online;
    const peers = [...o.peers.values()].filter((p) => p.id !== o.myId).map((p) => `${p.name}: ${o.direct(p.id) ? 'P2P' : 'relay'}`).join(', ');
    el.innerHTML = `${G.net} · ${o.room?.code ?? '-'} · server ${o.rtt | 0} ms` + (n?.rtt !== undefined ? ` · host ${n.rtt | 0} ms · delay ${(n.delay * 1000) | 0} ms` : '') +
      `<br>↑ ${o.stats.upRate.toFixed(1)} kB/s ↓ ${o.stats.downRate.toFixed(1)} kB/s` + (n?.lastSize ? ` · snap ${n.lastSize} B` : '') + (peers ? `<br>${peers}` : '');
  }

  toggleAdmin() {
    if (!ADMIN.open && !canAdmin()) return;   // the owner + whoever the owner gave it to
    ADMIN.open = !ADMIN.open;
    this.admin.classList.toggle('show', ADMIN.open);
    if (ADMIN.open) { if (this.menuOpen) this.close(false); document.exitPointerLock?.(); this.renderAdmin(); }
  }

  // ------------------------------------------------------------------ 🧪 the mission test bench (s56: game/missionLab.ts)
  private labOpen = new Set<string>(); private labQ = '';
  /** Round length, this farm's missions as switches (any number; none = the normal random pick), a note per mission, the file. */
  private labPage(rng: (k: string, l: Key, v: number, a: number, b: number, s: number) => string, grid: (...b: string[]) => string, sec: (k: Key) => string) {
    const g = this.game, farm = farmId(), on = new Set(picksFor(farm) ?? []), ids = g.round.possible();
    const row = (id: string) => {
      const nm = missionName(id, g.round.need(id)), txt = note(id), open = this.labOpen.has(id);
      return `<div class="lm${on.has(id) ? ' on' : ''}${txt ? ' has' : ''}" data-lm="${id}" data-name="${esc(nm.toLowerCase())}">` +
        `<div class="lr">${id === 'general' ? '<b class="gen">💬</b>' : `<button class="sw${on.has(id) ? ' on' : ''}" data-pick="${id}" role="switch" aria-checked="${on.has(id)}" aria-label="${esc(nm)}"><i></i></button>`}<span>${nm}</span><button class="nb" data-note="${id}" title="${esc(t('lab.note'))}">📝</button></div>` +
        (open ? `<textarea dir="auto" data-txt="${id}" rows="3" placeholder="${esc(t('lab.note'))}">${esc(txt)}</textarea>` : '') + `</div>`;
    };
    return (G.net === 'client' ? `<div class="hint">${t('lab.hostOnly')}</div>` : '') +
      rng('roundMins', 'a.roundMins', ADMIN.roundMins, 1, MINS_MAX, 1) +
      (G.net === 'solo' ? grid(...FARM_IDS.map((x) => `<button data-farm="${x}" class="tile${farm === x ? ' on' : ''}"><b>${FARM_EMOJI[x] ?? '🏡'}</b>${short(t(('farm.' + x) as Key))}</button>`)) : `<div class="sec">${FARM_EMOJI[farm] ?? '🏡'} ${t(('farm.' + farm) as Key)}</div>`) +
      sec('lab.pick') + `<div class="hint" id="labN"></div>` +
      grid(...([['all', '✅'], ['none', '🎲'], ['go', '▶️']] as const).map(([k, ic]) => `<button class="tile" data-lab="${k}"><b>${ic}</b>${t(('lab.' + k) as Key)}</button>`)) +
      `<input id="labQ" type="search" dir="auto" placeholder="${esc(t('lab.search'))}" value="${esc(this.labQ)}">` +
      `<div class="llist">${ids.map(row).join('')}${row('general')}</div>` +
      `<div class="lfile"><button class="chip" data-lab="file">⬇️ ${t('lab.file')} <b id="labC"></b></button><button class="chip" data-lab="copy" title="${esc(t('lab.copy'))}">📋</button><button class="chip" data-lab="wipe" title="${esc(t('lab.wipe'))}">🗑️</button></div>`;
  }
  private wireLab() {
    const g = this.game, farm = farmId(), A = this.admin, ids = g.round.possible() as string[];
    const q = <T extends HTMLElement>(s: string) => [...A.querySelectorAll<T>(s)];
    const need = (id: string) => g.round.need(id);
    const counts = () => {
      const n = picksFor(farm)?.length ?? 0;
      A.querySelector('#labN')!.textContent = n ? t('lab.n', { n, of: ids.length }) : t('lab.random');
      A.querySelector('#labC')!.textContent = noteCount() ? String(noteCount()) : '';
    };
    const pick = (list: string[]) => {
      setPicks(farm, list); g.round.applyPicks();
      const on = new Set(list);
      for (const r of q('[data-lm]')) r.classList.toggle('on', on.has(r.dataset.lm!));
      for (const b of q('[data-pick]')) { const v = on.has(b.dataset.pick!); b.classList.toggle('on', v); b.setAttribute('aria-checked', String(v)); }
      counts();
    };
    const filter = () => { const s = this.labQ.trim().toLowerCase(); for (const r of q('[data-lm]')) r.style.display = !s || r.dataset.name!.includes(s) ? '' : 'none'; };
    for (const b of q('[data-pick]')) b.addEventListener('click', () => {
      const id = b.dataset.pick!, now = picksFor(farm) ?? [];
      pick(now.includes(id) ? now.filter((x) => x !== id) : ids.filter((x) => x === id || now.includes(x)));
    });
    const wireText = (ta: HTMLTextAreaElement) => {
      const id = ta.dataset.txt!;
      ta.addEventListener('input', () => {   // stored on every letter: nothing to press, nothing to lose
        const ok = setNote(id, ta.value, farm), r = ta.closest('.lm')!;
        r.classList.toggle('has', !!note(id)); counts();
        let s = r.querySelector<HTMLElement>('.sv'); if (!s) { s = document.createElement('div'); s.className = 'sv'; r.appendChild(s); }
        s.textContent = ok ? t('lab.saved') : t('lab.notSaved'); s.classList.toggle('bad', !ok);
      });
    };
    q<HTMLTextAreaElement>('[data-txt]').forEach(wireText);
    for (const b of q('[data-note]')) b.addEventListener('click', () => {   // open / close its text box in place (the list doesn't jump)
      const id = b.dataset.note!, r = b.closest('.lm')!, old = r.querySelector('textarea');
      if (old) { old.remove(); r.querySelector('.sv')?.remove(); this.labOpen.delete(id); return; }
      this.labOpen.add(id);
      const ta = document.createElement('textarea'); ta.dir = 'auto'; ta.rows = 3; ta.dataset.txt = id; ta.placeholder = t('lab.note'); ta.value = note(id);
      r.appendChild(ta); wireText(ta); ta.focus();
    });
    A.querySelector<HTMLInputElement>('#labQ')!.addEventListener('input', (e) => { this.labQ = (e.target as HTMLInputElement).value; filter(); });
    for (const b of q('[data-lab]')) b.addEventListener('click', () => {
      const k = b.dataset.lab;
      if (k === 'all') pick(ids);
      if (k === 'none') pick([]);
      if (k === 'go') {   // a fresh round with these: in the lobby = PLAY (the room starts too), else start over
        this.toggleAdmin();
        if (g.mode === 'lobby') document.getElementById('lPlay')?.click(); else if (G.net !== 'client') g.adminAction('roundNew');
        return;
      }
      if (k === 'file' || k === 'copy') {
        if (!noteCount()) { g.hud.toast(t('lab.empty'), 1.6); return; }
        const text = notesFile(need);
        if (k === 'file') { const d = new Date(), z = (x: number) => String(x).padStart(2, '0'); download(`porkour-feedback-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}.md`, text); }
        else void navigator.clipboard?.writeText(text).then(() => { b.textContent = '✔'; setTimeout(() => { b.textContent = '📋'; }, 1500); }).catch(() => {});
      }
      if (k === 'wipe' && noteCount() && confirm(t('lab.wipeSure', { n: noteCount() }))) { clearNotes(); this.labOpen.clear(); this.renderAdmin(); }
    });
    counts(); filter();
  }
  /** Admin tab (user: "simplify the admin menu"): one short page at a time. */
  private jailSecs = 60;
  private aTab: 'me' | 'players' | 'bob' | 'world' | 'farm' | 'items' | 'lab' | 'owner' = 'me';
  /** Owner tab: who's online (from the server). */
  private users: { id: number; name: string; google: boolean; tester?: number; room: string; me: boolean }[] = [];
  private codes: { n: number; off: boolean; on: string[] }[] = [];
  private usersHooked = false;
  renderAdmin() {
    const g = this.game, f = g.farm;
    // (user: "a menu in the game's style, less text"): icon tiles with a word or two; the full sentence is the tooltip
    const tip = (label: Key) => t(label).replace(/"/g, '&quot;');
    const tog = (k: keyof typeof ADMIN, label: Key) =>
      `<button class="tile tg${ADMIN[k] ? ' on' : ''}" data-tg="${k}" title="${tip(label)}"><i></i><b>${adminIcon(k)}</b>${short(t(label))}</button>`;
    const rng = (k: string, label: Key, v: number, min: number, max: number, step: number) =>
      `<div class="field" title="${tip(label)}"><b class="fi">${adminIcon(k)}</b><span>${short(t(label))}</span><b data-val="${k}">${v}</b><input type="range" data-r="${k}" min="${min}" max="${max}" step="${step}" value="${v}"></div>`;
    const btn = (k: string, label: Key, on = false) => `<button data-a="${k}" class="tile${on ? ' on' : ''}" title="${tip(label)}"><b>${adminIcon(k)}</b>${short(t(label))}</button>`;
    const grid = (...b: string[]) => `<div class="tiles">${b.join('')}</div>`;
    const sec = (k: Key) => `<div class="sec">${short(t(k))}</div>`;
    const hasTp = (k: string) => f.places.tp.some((x) => x[0] === k);
    let crash = '';
    try { const c = JSON.parse(localStorage.getItem('porkour.crash') ?? 'null'); if (c) crash = `<div class="crash">⚠️ ${t('a.crash')}<br>${new Date(c.at).toLocaleString()} · ${c.mins} min · heap ${c.heap} MB · geo ${c.geo} · tex ${c.tex} · ${c.fps} fps · ${c.preset} · ${c.net}${c.lost ? ' · GL lost' : ''}</div>`; } catch { /* */ }
    const owner = isOwner() || !!online.me?.owner;
    const TABS: [typeof this.aTab, string, Key][] = [['me', '🐷', 'at.me'], ['players', '👥', 'at.players'], ['bob', '👨‍🌾', 'at.bob'], ['world', '🌦', 'at.world'], ['farm', '🏡', 'at.farm'], ['items', '🎁', 'at.items'], ['lab', '🧪', 'at.lab'],
      ...(owner ? [['owner', '👑', 'at.owner']] as [typeof this.aTab, string, Key][] : [])];
    if (this.aTab === 'owner' && !owner) this.aTab = 'me';
    let body = '';
    switch (this.aTab) {
      case 'me':
        // (user s37: "far too much in there; the cage release much higher") — the cage release first, the rest trimmed
        body = grid(btn('free', 'a.freeAll', g.local.cage != null), btn('respawn', 'a.respawn')) +
          grid(tog('fly', 'a.fly'), tog('god', 'a.ghost'), tog('noCooldowns', 'a.cooldowns'), tog('easyEscape', 'a.escape')) +
          grid(btn('mud', 'a.mud'), btn('knock', 'a.knockMe'), btn('killMe', 'a.killMe')) +
          sec('a.teleport') + `<div class="tp">${f.places.tp.map(([k]) => `<button data-tp="${k}" title="${tip(('a.' + k) as Key)}"><b>📍</b>${short(t(('a.' + k) as Key))}</button>`).join('')}</div>` +
          (G.net !== 'solo' ? sec('a.online') + `<div id="aNet" class="hint"></div>` : '');
        break;
      case 'players': {
        const rows = g.pigs.map((p, i) => ({ p, i })).filter(({ p }) => !p.absent && p !== g.local).map(({ p, i }) =>
          `<div class="prow"><span><i style="background:#${p.color.toString(16).padStart(6, '0')}"></i>${p.label}${p.jailed ? ' 🔒' : ''}${p.frozen ? ' ❄' : ''}${p.pw.ghost ? ' 👻' : ''}</span>` +
          `<div class="grid g3">${[p.jailed ? ['unjail', 'a.unjail'] : ['jail', 'a.jail'], p.frozen ? ['unfreeze', 'a.unfreeze'] : ['freeze', 'a.freezeP'], ['launch', 'a.launch'], ['knock', 'a.knockP'], ['bring', 'a.bring'], ['goto', 'a.goto'], ['ghost', 'a.ghostP']]
            .map(([k, l]) => `<button data-p="${i}:${k}" class="${k === 'ghost' && p.pw.ghost ? 'on' : ''}" title="${tip(l as Key)}"><b>${PLAYER_ICON[k] ?? '✨'}</b>${short(t(l as Key))}</button>`).join('')}</div></div>`).join('');
        body = rows + rng('jailSecs', 'a.jailSecs', this.jailSecs, 10, 300, 10) + grid(btn('jail:others', 'a.jailOthers'), btn('jail:free', 'a.freeJail'));
        break;
      }
      case 'bob':
        body = grid(tog('bob', 'a.bob'), tog('chill', 'a.chill')) + rng('bbqTime', 'a.bbq', ADMIN.bbqTime, 5, 120, 5) +
          sec('a.alert') + `<div class="tiles" style="grid-template-columns:repeat(4,1fr)">${[0, 1, 2, 3].map((l) => `<button data-a="alert:${l}" class="tile${g.farmer?.level === l ? ' on' : ''}" title="${tip(('alert.' + l) as Key)}"><b>${['😴', '🤨', '😠', '🤬'][l]}</b>${l}</button>`).join('')}</div>` +
          grid(btn('catch', 'a.catchMe'), btn('bobDown', 'a.bobDown'), btn('bobHunt', 'a.bobHunt'), btn('dance', 'a.bobDance'),
            g.farm.house?.bed ? btn('bedNow', 'a.bobBedNow') : btn('bed', 'a.bobSleep'),
            g.loos.length ? btn('loo:go', 'a.looGo') : '', g.phones?.wall ? btn('phone:ring', 'a.phoneRing') : '', g.hammock ? btn('nap:go', 'a.napGo') : '', g.porch ? btn('coffee:go', 'a.coffeeGo') : '', g.lunch ? btn('lunch:go', 'a.lunchGo') : '', g.shower ? btn('shower:go', 'a.showerGo' as Key) : '',
            btn('grill', 'a.grillNow'));
        break;
      case 'world':
        body = rng('hour', 'a.time', +G.hour.toFixed(1), 0, 23.9, 0.1) + rng('daySpeed', 'a.timeSpeed', ADMIN.daySpeed, 0, 20, 0.5) +
          grid(tog('freezeTime', 'a.freeze'), btn('day', 'a.toDay'), btn('night', 'a.toNight'), btn('wolves', 'a.wolves'), btn('nowolves', 'a.noWolves')) +
          grid(btn('fireball:bob', 'a.fireballBob'), tog('mines', 'a.minesOn'), btn('mine:me', 'a.mineMe')) +
          sec('a.mods') + grid(...(['none', 'rain', 'fog', 'grumpy', 'market'] as const).map((m) => `<button data-a="mod:${m}" class="tile${G.mod === m ? ' on' : ''}"><b>${adminIcon('mod:' + m)}</b>${m === 'none' ? t('menu.off') : short(t(('mod.' + m) as Key))}</button>`),
            `<button data-a="mod:random" class="tile${ADMIN.mod === 'random' ? ' on' : ''}" title="${tip('a.modRandom')}"><b>🎲</b>${short(t('a.modRandom'))}</button>`) +
          sec('a.round') + rng('roundMins', 'a.roundMins', ADMIN.roundMins, 1, MINS_MAX, 1) +
          grid(btn('roundWin', 'a.roundWin'), btn('loot100', 'a.loot100'), btn('roundEnd', 'a.roundEnd'), btn('roundNew', 'a.roundNew'));
        break;
      case 'farm':
        body = (G.net === 'solo' ? grid(...FARM_IDS.map((x) => `<button data-farm="${x}" class="tile${farmId() === x ? ' on' : ''}"><b>${FARM_EMOJI[x] ?? '🏡'}</b>${short(t(('farm.' + x) as Key))}</button>`)) : '') +
          (f.chain ? sec('a.chain') + grid(...f.chain.adminButtons().map(([k, l]) => btn(k, l as Key))) : '') +
          sec('a.gates') + grid(btn('gates:open', 'a.gatesOpen'), btn('gate:smash', 'a.gateSmash')) +
          (g.loos.length ? sec('a.loo') + grid(btn('loo:in', 'a.looIn'), btn('loo:tip', 'a.looTip'), btn('tp:loo', 'a.tpLoo')) : '') +
          (g.phones ? sec('a.phone') + grid(btn('phone:prank', 'a.phonePrank'), btn('tp:phone', 'a.tpPhone')) : '') +
          (g.hammock ? sec('a.nap') + grid(btn('nap:in', 'a.napIn'), btn('tp:hammock', 'a.tpHammock')) : '') +
          (g.lunch ? sec('a.lunch') + grid(btn('lunch:chair', 'a.lunchChair'), btn('tp:kitchen', 'a.tpKitchen')) : '') +
          (g.shower ? sec('a.shower' as Key) + grid(btn('shower:in', 'a.showerIn' as Key), btn('shower:cold', 'a.showerCold' as Key)) : '') +
          (g.porch ? sec('a.coffee') + grid(btn('coffee:hot', 'a.coffeeHot'), btn('tp:porch', 'a.tpPorch')) : '') +
          (g.heist ? sec('a.jeep' as Key) + grid(btn('jeep:key', 'a.jeepKey' as Key), btn('jeep:go', 'a.jeepGo' as Key), btn('jeep:ring', 'a.jeepRing' as Key), btn('jeep:wreck', 'a.jeepWreck' as Key), btn('tp:jeep', 'a.jeepTp' as Key)) : '') +
          (g.yard ? sec('a.yard' as Key) + grid(g.yard.bell ? btn('yard:bell', 'a.yardBell' as Key) : '', g.yard.mail ? btn('yard:flag', 'a.yardFlag' as Key) : '',
            g.yard.line ? btn('yard:sheet', 'a.yardSheet' as Key) : '', g.yard.bucket ? btn('yard:douse', 'a.yardDouse' as Key) : '', g.yard.crows.length ? btn('yard:crow', 'a.yardCrow' as Key) : '') : '') +
          (f.orchard ? sec('a.farm2') + grid(btn('tree:shake', 'a.treeShake'), btn('bees:me', 'a.beesMe'), btn('bringApples', 'a.bringApples')) : '') +
          (f.dairy ? sec('a.farm3') + grid(btn('bull:me', 'a.bullMe'), btn('bull:out', 'a.bullOut'), btn('bringRag', 'a.bringRag'), btn('cow:tip', 'a.cowTip'), btn('milk:spill', 'a.milkSpill'), btn('bringCheese', 'a.bringCheese')) : '') +
          (f.pumpkins ? sec('a.farm4') + grid(btn('lantern:out', 'a.lanternOut'), btn('lanterns:out', 'a.lanternsOut'), btn('lanterns:on', 'a.lanternsOn'), btn('bob:relight', 'a.bobRelight'), btn('catapult:me', 'a.catapultMe'), btn('catapult:fire', 'a.catapultFire'), btn('catapult:bob', 'a.catapultBob'), btn('mortar:me', 'a.mortarMe'), btn('mortar:fire', 'a.mortarFire'), btn('mortar:bob', 'a.mortarBob'), btn('bringPumpkin', 'a.bringPumpkin'), btn('giant:me', 'a.giantMe')) : '') +
          (f.winter ? sec('a.farm5') + grid(btn('snowman:down', 'a.snowmanDown'), btn('snowman:bob', 'a.snowmanBob'), btn('bringSnowball', 'a.bringSnowball'), btn('bigball:me', 'a.bigBall'), btn('bob:ice', 'a.bobIce'), btn('snowcoat', 'a.snowCoat')) : '') +
          (g.interiors?.rooms.length ? sec('a.interiors') + grid(btn('int:room', 'a.intRoom'), btn('int:lure', 'a.intLure'),
            g.interiors.gramos.length ? btn('int:disco', 'a.intDisco') : '', g.interiors.sinks.length ? btn('int:sink', 'a.intSink') : '') : '');
        break;
      case 'lab': body = this.labPage(rng, grid, sec); break;
      case 'owner': {
        // the owner (the user's account): coins / a level for anyone online (they get it in their own wallet)
        if (!this.usersHooked) {
          this.usersHooked = true;
          online.on('users', (m) => { this.users = m.users ?? []; if (ADMIN.open && this.aTab === 'owner') this.renderAdmin(); });
          online.on('codes', (m) => { this.codes = m.codes ?? []; if (ADMIN.open && this.aTab === 'owner') this.renderAdmin(); });
        }
        // (user 2026-12-19) the tester codes: green = works, red ⛔ = blocked (whoever plays with it is out at once)
        const codes = this.codes.map((c) => `<button class="tile tg${c.off ? '' : ' on'}${c.off ? ' off' : ''}" data-code="${c.n}:${c.off ? 0 : 1}" title="${tip('a.codeTip')}${c.on.length ? ' — ' + c.on.map((n) => n.replace(/[<>&"]/g, '')).join(', ') : ''}"><i></i><b>${c.off ? '⛔' : '🔑'}</b>#${c.n}${c.on.length ? ` · 👤${c.on.length}` : ''}</button>`).join('');
        const rows = this.users.filter((u) => !u.me).map((u) => `<div class="prow"><span>${u.google ? '🟢 ' : ''}${u.name.replace(/[<>&]/g, '')}${u.tester ? ` · #${u.tester}` : ''}${u.room ? ` · <b>${u.room}</b>` : ''}</span>` +
          `<div class="grid g3"><button data-gift="${u.id}:1000:0"><b>🪙</b>1K</button><button data-gift="${u.id}:10000:0"><b>💰</b>10K</button><button data-gift="${u.id}:100000:0"><b>🏦</b>100K</button><button data-gift="${u.id}:0:1"><b>⭐</b>+1</button><button data-gift="${u.id}:0:10"><b>🌟</b>+10</button>` +
          `<button data-grant="${u.id}:1" title="${tip('a.grant')}"><b>🛠️</b>✔</button><button data-grant="${u.id}:0" title="${tip('a.ungrant')}"><b>🛠️</b>✖</button></div></div>`).join('');
        body = `<div class="hint">👑 ${t('a.ownerHint')}</div>` + sec('a.users') + (online.connected ? rows || `<div class="hint">—</div>` : `<div class="hint">📡 ✖</div>`) +
          grid(`<button data-users="1" class="tile"><b>🔄</b>${short(t('a.refresh'))}</button>`) +
          sec('a.codes') + (online.connected ? (codes ? grid(codes) : '') : `<div class="hint">📡 ✖</div>`);
        break;
      }
      case 'items':
        body = sec('a.shop') + `<div class="tiles"><button data-shop="coins" class="tile"><b>🪙</b>+1000</button><button data-shop="xp" class="tile"><b>⭐</b>+1</button><button data-shop="reset" class="tile" title="${tip('a.shopReset')}"><b>♻️</b>${short(t('a.shopReset'))}</button></div>` +
          grid(btn('gadget:cherryBomb', 'a.giveBomb'), btn('gadget:stinkBomb', 'a.giveStink'), btn('gadget:bone', 'a.giveBone')) +
          sec('a.snacks') + grid(btn('snack:canBeans', 'a.canBeans'), btn('snack:canSpinach', 'a.canSpinach'), btn('snack:canEnergy', 'a.canEnergy'), btn('snack:cigPack', 'a.cigPack'), btn('boosts:all', 'a.allBoosts')) +
          sec('a.physics') + grid(btn('bringCrate', 'a.bringCrate'), btn('bringPig', 'a.bringPig'), btn('bringSafe', 'a.bringSafe'));
        break;
    }
    this.admin.innerHTML = `<div class="ahead"><b>🛠️</b>${t('a.title')}<button data-close="1">✕</button></div>` + crash +
      `<div class="atabs">${TABS.map(([k, ic, l]) => `<button data-tab="${k}" class="${this.aTab === k ? 'on' : ''}" title="${t(l)}"><b>${ic}</b>${t(l)}</button>`).join('')}</div>` + body;
    this.admin.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => b.addEventListener('click', () => { this.aTab = b.dataset.tab as typeof this.aTab; this.renderAdmin(); }));
    this.admin.querySelectorAll<HTMLElement>('[data-p]').forEach((b) => b.addEventListener('click', () => {
      const [i, k] = b.dataset.p!.split(':'); g.adminPig(Number(i), k, this.jailSecs); this.renderAdmin();
    }));
    this.admin.querySelectorAll<HTMLElement>('[data-tg]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.tg as keyof typeof ADMIN;
      (ADMIN as any)[k] = !ADMIN[k];
      if (k === 'bob') g.farmer?.setEnabled(ADMIN.bob);
      if (k === 'fp') g.viewIcon();
      this.renderAdmin();
    }));
    this.admin.querySelector<HTMLElement>('[data-close]')?.addEventListener('click', () => this.toggleAdmin());
    this.admin.querySelectorAll<HTMLElement>('[data-grant]').forEach((b) => b.addEventListener('click', () => { const [id, on] = b.dataset.grant!.split(':').map(Number); online.grant(id, on === 1); }));
    this.admin.querySelector<HTMLElement>('[data-fps]')?.addEventListener('click', (e) => {
      const v = (e.target as HTMLElement).dataset.v; if (v === undefined) return;
      SETTINGS.fps = v === '1'; saveSettings(); this.renderAdmin();
    });
    this.admin.querySelectorAll<HTMLInputElement>('input[data-r]').forEach((el) => el.addEventListener('input', () => {
      const k = el.dataset.r!, v = parseFloat(el.value);
      if (k === 'hour') g.daynight.setHour(v); else if (k === 'jailSecs') this.jailSecs = v; else if (k === 'roundMins') setMins(v); else (ADMIN as any)[k] = v;
      (this.admin.querySelector(`[data-val="${k}"]`) as HTMLElement).textContent = String(v);
    }));
    this.admin.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => b.addEventListener('click', () => {
      g.adminAction(b.dataset.a!);
      if (/^(mod:|alert:|jail:)/.test(b.dataset.a!)) this.renderAdmin();   // show what's on now
    }));
    this.admin.querySelectorAll<HTMLElement>('[data-tp]').forEach((b) => b.addEventListener('click', () => g.adminAction('tp:' + b.dataset.tp)));
    this.admin.querySelectorAll<HTMLElement>('[data-users]').forEach((b) => b.addEventListener('click', () => { online.users(); online.codes(); }));
    this.admin.querySelectorAll<HTMLElement>('[data-code]').forEach((b) => b.addEventListener('click', () => { const [n, off] = b.dataset.code!.split(':').map(Number); online.setCode(n, off === 1); }));
    this.admin.querySelectorAll<HTMLElement>('[data-gift]').forEach((b) => b.addEventListener('click', () => { const [id, c, l] = b.dataset.gift!.split(':').map(Number); online.gift(id, c, l); }));
    if (this.aTab === 'owner' && online.connected && !this.users.length) online.users();
    if (this.aTab === 'owner' && online.connected && !this.codes.length) online.codes();
    this.admin.querySelectorAll<HTMLElement>('[data-farm]').forEach((b) => b.addEventListener('click', () => {
      const f = b.dataset.farm as FarmId;
      if (f !== farmId()) { SETTINGS.farm = f; saveSettings(); this.toggleAdmin(); gotoFarm(f); }   // (s40: in place)
    }));
    if (this.aTab === 'lab') this.wireLab();
    // shop test switches (my own coins / items: work for online players too)
    this.admin.querySelectorAll<HTMLElement>('[data-shop]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.shop;
      if (k === 'coins') SETTINGS.coins += 1000;
      if (k === 'xp') SETTINGS.xp = xpForLevel(level() + 1);
      if (k === 'reset') Object.assign(SETTINGS, { coins: 0, xp: 0, owned: [], gadgets: {}, loadout: '' });
      if (k === 'reset' && SETTINGS.outfit) SETTINGS.outfit = ownedOnly(SETTINGS.outfit);
      saveSettings();
      this.game.hud.toast(`${t('a.shop')}: ${SETTINGS.coins} · ${t('shop.level', { n: level() })}`, 1.4);
      this.onShop?.();
    }));
  }
}

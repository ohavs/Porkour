import { PADDEV, pg, onPadDev, type PadG } from './padGlyph';
/** The ability rings' pad buttons. */
const AB_PAD: Record<string, PadG> = { grab: 'LT', sprint: 'LB', fart: 'B', wallow: 'X', stand: 'Y' };
import * as THREE from 'three';
import { ui } from './uiIcons';
import { PickGlow } from './pickGlow';
import { PIG, HP, type Pig } from '../pig/pig';
import { needsTwo } from '../world/props';
import { clamp } from '../core/util';
import { ALERT, type Farmer } from '../farmer/farmer';
import { G, ADMIN } from './ctx';
import { t, onLang, type Key } from '../i18n';
import { sightPoint } from '../world/cover';
import { IC, kc, type IconId } from './icons';
import { HANDS } from '../world/hands';
import { CAGE_CLICKS } from '../world/cage';
import { SNACK, SNACK_IDS, type SnackId } from '../world/snacks';
import { POCKETS, pocketable, pocketThumb } from './pockets';
/** Rush mode per boost: its glow colour + the ability ring it powers. */
const RUSH: Record<SnackId, { c: string; ring: string }> = {
  beans: { c: 'rgba(150,200,60,.55)', ring: 'fart' }, spinach: { c: 'rgba(60,200,90,.55)', ring: 'grab' },
  energy: { c: 'rgba(80,190,255,.55)', ring: 'sprint' }, dogfood: { c: 'rgba(210,150,80,.55)', ring: 'wallow' },
};

const v1 = new THREE.Vector3();

export const ICONS: Record<string, string> = {
  sprint: '<svg viewBox="0 0 24 24" width="30" height="30"><path fill="#fff6e6" d="M13 2 4 14h6l-1 8 9-12h-6z"/></svg>',
  fart: '<svg viewBox="0 0 24 24" width="32" height="32"><path fill="#b6e36a" d="M7 18a4 4 0 0 1-.6-8A5 5 0 0 1 16 8.5 3.8 3.8 0 0 1 17.5 18z"/><circle cx="4" cy="20" r="1.6" fill="#b6e36a"/><circle cx="2.4" cy="16.8" r="1" fill="#b6e36a"/></svg>',
  wallow: '<svg viewBox="0 0 24 24" width="32" height="32"><path fill="none" stroke="#c98a4b" stroke-width="2.6" stroke-linecap="round" d="M2 15c3-3 5 3 8 0s5 3 8 0 3-1 4-1M2 20c3-3 5 3 8 0s5 3 8 0 3-1 4-1"/><circle cx="12" cy="7" r="3.2" fill="#ffb3c7"/></svg>',
  stand: '<svg viewBox="0 0 24 24" width="30" height="30"><rect x="8" y="3" width="8" height="11" rx="2.5" fill="#ffb3c7"/><path stroke="#ffb3c7" stroke-width="2.6" stroke-linecap="round" d="M10 15v6M14 15v6M8 8 4 11M16 8l4 3"/></svg>',
  grab: '<svg viewBox="0 0 24 24" width="30" height="30"><path fill="#fff6e6" d="M7 11V6.5a1.5 1.5 0 0 1 3 0V10V4.5a1.5 1.5 0 0 1 3 0V10V5.5a1.5 1.5 0 0 1 3 0V12l1-2a1.5 1.5 0 0 1 2.7 1.3L17 18a5 5 0 0 1-4.6 3H11a5 5 0 0 1-5-5v-3.5a1.5 1.5 0 0 1 1-1.5z"/></svg>',
};
export const SVG = {
  soundOn: '<svg viewBox="0 0 24 24" width="24" height="24"><path fill="#fff6e6" d="M4 9h4l5-4v14l-5-4H4z"/><path fill="none" stroke="#fff6e6" stroke-width="2" stroke-linecap="round" d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24" width="24" height="24"><path fill="#fff6e6" d="M4 9h4l5-4v14l-5-4H4z"/><path stroke="#ff7a5a" stroke-width="2.4" stroke-linecap="round" d="m16 9 6 6m0-6-6 6"/></svg>',
  help: '<svg viewBox="0 0 24 24" width="24" height="24"><rect x="2" y="6" width="20" height="13" rx="3" fill="none" stroke="#fff6e6" stroke-width="2"/><path stroke="#fff6e6" stroke-width="2" stroke-linecap="round" d="M6 10h1M10 10h1M14 10h1M18 10h0M7 15h10"/></svg>',
  // first ↔ third person: an eye with a little pig-head outline behind it
  view: '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M2 12.5s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6z" fill="none" stroke="#fff6e6" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="12.5" r="3.4" fill="#fff6e6"/><circle cx="12" cy="12.5" r="1.5" fill="#3b2412"/></svg>',
  menu: ui('gear', 28),   // (user s50: the same cartoon gear as the pause menu)
};

/** Icon-first HUD (user: "too much text"): prompts are key + icon, status is a row of badges, events pop over heads. */
/**
 * A prompt pill: key / mouse + action icon + ONE short word (user s29: "make it clear what to do, without lots of
 * text — your icons aren't always clear"). The word comes from the action icon in it; "hold" + an action = "Hold:
 * throw" (the ring icon itself is dropped: nobody read it).
 */
const WORD: Partial<Record<IconId, string>> = {
  drop: 'pw.drop', throw: 'pw.throw', grab: 'pw.grab', pour: 'pw.pour', pass: 'pw.pass', eat: 'pw.eat', cookie: 'pw.eat',
  cig: 'pw.smoke', joint: 'pw.smoke', whack: 'pw.hit', fist: 'pw.punch', sickle: 'pw.harvest', water: 'pw.fill',
  two: 'pw.two', reach: 'pw.far', lighter: 'pw.light', tongue: 'pw.lick', circle: 'pw.turn', mud: 'pw.mud', lock: 'pw.lock', pocket: 'pw.pocket',
};
let wordOf: Map<string, string> | null = null;
function pill(...xs: string[]) {
  wordOf ??= new Map(Object.entries(WORD).map(([k, w]) => [IC[k as IconId], w as string]));
  let w = '';
  const hold = xs.includes(IC.hold);
  if (hold && xs.includes(IC.throw)) w = 'pw.holdThrow';
  else if (hold && xs.includes(IC.circle)) w = 'pw.holdTurn';
  else if (xs[0] === IC.aim) w = 'pw.dest';
  else for (let i = xs.length - 1; i >= 0 && !w; i--) w = wordOf.get(xs[i]) ?? '';
  // (user s35: "too much text — just the mouse with the right button + what it does"; only the pocket keeps its word)
  if (!xs.includes(IC.pocket)) w = '';
  const shown = w && hold ? xs.filter((x) => x !== IC.hold) : xs;
  return `<span class="pp">${shown.join('')}${w ? `<i class="pw">${t(w as Key)}</i>` : ''}</span>`;
}

const CSS = `
#prompt { display:flex; flex-direction:column; align-items:center; gap:4px; }
#prompt .pr { display:flex; align-items:center; gap:14px; }
.pp { display:inline-flex; align-items:center; gap:3px; padding:3px 7px; border-radius:12px; background: rgba(30,16,6,.55); }
.pp.dim { opacity:.6; }
.pp.go { background: rgba(255,209,102,.92); box-shadow: 0 0 0 2px #3b2412, 0 0 14px rgba(255,209,102,.7); animation: ppgo 1.1s ease-in-out infinite; }
.pp.go .ic { width:36px; height:36px; }
@keyframes ppgo { 50% { transform: scale(1.08); } }
.ic { display:block; filter: drop-shadow(0 1px 1px rgba(0,0,0,.35)); }
.pp .ic { width:30px; height:30px; }
.pp .pw { font-style:normal; font-size:15px; color:#fff6e6; margin-inline-start:4px; white-space:nowrap; text-shadow:0 1px 2px rgba(0,0,0,.6); }
.pp.go .pw { color:#3b2412; text-shadow:none; }
#ret { position:fixed; left:50%; top:50%; width:6px; height:6px; margin:-3px 0 0 -3px; border-radius:50%; background:#fff6e6; box-shadow:0 0 0 1.5px #3b2412; opacity:0; pointer-events:none; z-index:5; transition:opacity .15s; }
#pickRing { position:fixed; left:0; top:0; width:30px; height:30px; margin:-15px 0 0 -15px; border:3px solid #ffd166; border-radius:50%; box-shadow:0 0 0 1.5px #3b2412, inset 0 0 0 1.5px #3b2412; opacity:0; pointer-events:none; z-index:5; transition:opacity .1s; }
kbd.kc { font-family: system-ui, 'Segoe UI', sans-serif; font-weight:700; font-size:15px; color:#3b2412; background:#fff6e6; border-radius:6px; padding:1px 7px 2px; box-shadow: 0 2px 0 #c9b49a; line-height:1.25; }
.mbar { width:120px; height:10px; border-radius:6px; background: rgba(0,0,0,.4); overflow:hidden; }
.mbar i { display:block; height:100%; background: linear-gradient(90deg, var(--pink), var(--gold)); }
.big { font-family: Title; font-size: 34px; color: var(--gold); }
#status { display:flex; gap:8px; align-items:flex-end; }
.sb { display:inline-flex; align-items:center; gap:3px; padding:3px 7px; border-radius:12px; background: rgba(30,16,6,.5); font-family: Title; font-size:18px; color: var(--cream); }
.sb .ic { width:28px; height:28px; }
.pp.needs { gap: 8px; } .pp.needs .nd { display:inline-flex; align-items:center; opacity:.55; } .pp.needs .nd.ok { opacity: 1; } .pp.needs b { font-family: Title; font-size: 16px; margin-inline-start: 2px; color: var(--gold); }
.sb.buzz .mbar { width: 56px; height: 8px; position: relative; } .sb.buzz .mbar b { position:absolute; top:-3px; bottom:-3px; width:3px; margin-left:-1px; background:#3b2412; border-radius:2px; }
.sb.hp .mbar { width: 56px; height: 8px; } .sb.hp .mbar i { background: linear-gradient(90deg, #ff4d5e, #ff8a8a); }
#hurtFlash { position:fixed; inset:0; pointer-events:none; box-shadow: inset 0 0 120px 40px rgba(255,40,40,.0); transition: box-shadow .5s; z-index: 5; }
#hurtFlash.on { box-shadow: inset 0 0 120px 40px rgba(255,40,40,.55); transition: none; }
.sb.buzz.sick .mbar i { background: linear-gradient(90deg, #c9c24a, #9bb03a); }
.ab svg.abic { width: 30px; height: 30px; } .sb.buzz .mbar i { background: linear-gradient(90deg, #8be04e, #b57bff, #ff6fa8); }
.sb.warn { animation: sbFlash .6s ease-in-out infinite alternate; }
@keyframes sbFlash { from { background: rgba(30,16,6,.5); } to { background: rgba(255,90,60,.55); } }
#bob.ico { padding:2px 8px; display:flex; gap:2px; } #bob.ico .ic { width:30px; height:30px; }
#alert span { display:none; }
.ab .lbl { display:none; }
.emote { position:absolute; left:0; top:0; pointer-events:none; animation: emPop .28s cubic-bezier(.3,1.6,.6,1) both; }
.emote .ic { width:38px; height:38px; }
.emote.out { opacity:0; transition: opacity .35s; }
@keyframes emPop { from { transform: var(--tr) scale(.2); } to { transform: var(--tr) scale(1); } }
.wpt .ic { width:30px; height:30px; margin: 0 auto 1px; }
#toast .ic { display:inline-block; width:38px; height:38px; vertical-align:-8px; margin-inline-end:6px; }
/* rush mode (user s29: food boosts = a visible temporary "rush" on screen): coloured pulsing screen edges, the ability
   it powers glows, a big badge with a countdown ring; energy + running = speed lines */
#rush { position:fixed; inset:0; pointer-events:none; z-index:4; opacity:0; transition: opacity .4s; }
#rush.on { opacity:1; }
#rush .edge { position:absolute; inset:0; box-shadow: inset 0 0 90px 22px var(--rc, rgba(255,209,102,.5)); animation: rushPulse .9s ease-in-out infinite alternate; }
#rush .lines { position:absolute; inset:-20%; opacity:0; transition: opacity .25s;
  background: repeating-conic-gradient(from 0deg at 50% 50%, rgba(255,255,255,.0) 0deg 5deg, rgba(255,255,255,.22) 5deg 5.6deg, rgba(255,255,255,0) 5.6deg 11deg);
  -webkit-mask: radial-gradient(circle at 50% 50%, transparent 38%, #000 70%); mask: radial-gradient(circle at 50% 50%, transparent 38%, #000 70%); animation: rushSpin 1.6s linear infinite; }
#rush.fast .lines { opacity:1; }
@keyframes rushPulse { from { opacity:.55; } to { opacity:1; } }
@keyframes rushSpin { to { transform: rotate(11deg); } }
.ab.boost { box-shadow: inset 0 0 0 3px var(--rc), 0 0 18px var(--rc); animation: abBoost .7s ease-in-out infinite alternate; }
@keyframes abBoost { to { transform: scale(1.09); } }
.sb.rush { padding:3px 9px 3px 4px; background: rgba(30,16,6,.62); box-shadow: 0 0 0 2px var(--rc), 0 0 14px var(--rc); }
.sb.rush .rt { position:relative; width:40px; height:40px; border-radius:50%; display:flex; align-items:center; justify-content:center; background: conic-gradient(var(--rc) var(--f), rgba(0,0,0,.35) 0); }
.sb.rush .rt::before { content:''; position:absolute; inset:4px; border-radius:50%; background:#3b2412; }
.sb.rush .rt .ic { position:relative; width:30px; height:30px; }
.sb.rush.ending { animation: sbFlash .35s ease-in-out infinite alternate; }
.sb.pk { gap:4px; } .sb.pk img { width:34px; height:34px; border-radius:8px; background: rgba(255,246,230,.16); }
`;

/** HTML HUD: ability rings with cooldowns, clock, Bob's chip + marker, prompts, toasts, a controls card that fades out. */
export class Hud {
  /** Icons that pop over someone's head for a moment (what just happened to them) instead of a line of text. */
  private emotes: { el: HTMLElement; at: { pos: THREE.Vector3 } | THREE.Vector3; h: number; until: number }[] = [];
  private ab: Record<string, { el: HTMLElement; cd: HTMLElement; lbl: HTMLElement; was: number }> = {};
  private prompt = document.getElementById('prompt')!;
  private status = document.getElementById('status')!;
  private toastEl = document.getElementById('toast')!;
  private charge = document.getElementById('charge')!;
  private wob = document.getElementById('wobble')!;
  private wobBar = this.wob.firstElementChild as HTMLElement;
  private help = document.getElementById('help')!;
  private fps = document.getElementById('fps')!;
  private clockEl = document.getElementById('clock')!;
  private toastUntil = 0;
  private bob = document.getElementById('bob')!;
  private mark = document.getElementById('bobmark')!;
  private helpTimer = 0;
  showHelp = true;
  /** Farm alert meter under Bob's chip: his face (redder per level), 3 pips filling toward the next level, the level name. */
  private alertEl: HTMLElement; private alertKey = '';
  private rushEl!: HTMLElement; private rushKey = '';

  constructor() {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const box = document.getElementById('abilities')!;
    const defs: [string, string][] = [['grab', 'key.rmb'], ['sprint', 'key.shift'], ['fart', 'Q'], ['wallow', 'C'], ['stand', 'E']];
    for (const [id, key] of defs) {
      const el = document.createElement('div'); el.className = 'ab';
      el.innerHTML = `<div class="cd"></div><div class="lbl txt"></div>${ICONS[id]}<div class="key" data-k="${key}"></div>`;
      box.appendChild(el);
      this.ab[id] = { el, cd: el.querySelector('.cd') as HTMLElement, lbl: el.querySelector('.lbl') as HTMLElement, was: 1 };
    }
    document.getElementById('bHelp')!.insertAdjacentHTML('afterbegin', SVG.help);
    document.getElementById('bMenu')!.insertAdjacentHTML('afterbegin', SVG.menu);
    this.renderHelp();
    onLang(() => this.renderHelp());
    onPadDev(() => this.renderHelp());
    this.rushEl = document.createElement('div'); this.rushEl.id = 'rush'; this.rushEl.innerHTML = '<div class="lines"></div><div class="edge"></div>';
    document.body.appendChild(this.rushEl);
    this.alertEl = document.createElement('div'); this.alertEl.id = 'alert'; this.alertEl.className = 'txt l0';
    document.getElementById('hud')!.appendChild(this.alertEl);
    // hidden on the title screen (it covered the logo); shown when the game starts (flashHelp)
    this.showHelp = false; this.help.classList.add('hide');
  }

  /** Controls card: shown at the start (and on H), fades out by itself. */
  flashHelp(secs = 14) {
    this.showHelp = true; this.help.classList.remove('hide');
    clearTimeout(this.helpTimer);
    this.helpTimer = window.setTimeout(() => { this.showHelp = false; this.help.classList.add('hide'); }, secs * 1000);
  }
  toggleHelp() { if (this.showHelp) { this.showHelp = false; this.help.classList.add('hide'); clearTimeout(this.helpTimer); } else this.flashHelp(20); }

  renderHelp() {
    const row = (k: string, a: Key) => `<div class="row"><kbd>${k}</kbd><span>${t(a)}</span></div>`;
    if (PADDEV.on) {
      // gamepad: its buttons (Xbox / PlayStation glyphs)
      const pr = (g: PadG | PadG[], a: Key) => `<div class="row"><kbd class="pads">${([] as PadG[]).concat(g).map(pg).join('')}</kbd><span>${t(a)}</span></div>`;
      this.help.innerHTML = `<h3>${t('help.title')}</h3>` +
        pr('LS', 'help.move') + pr('RS', 'help.look') + pr('A', 'help.jump') + pr('LT', 'help.grab') + pr('RT', 'help.punch') + pr('LB', 'help.sprint') +
        pr('B', 'help.fart') + pr('X', 'help.wallow') + pr('Y', 'help.stand') + pr('R3', 'help.oink') + pr('RB', 'help.tilt') + pr('DUD', 'help.reach') +
        pr('VIEW', 'help.view') + pr('DL', 'key.emote' as Key) + pr('DR', 'key.pass' as Key) + pr('DR', 'key.pocket' as Key) + pr('MENU', 'menu.settings' as Key);
    } else this.help.innerHTML = `<h3>${t('help.title')}</h3>` +
      row('WASD', 'help.move') + row(t('key.mouse'), 'help.look') + row(t('key.space'), 'help.jump') +
      row(t('key.rmb'), 'help.grab') + row(t('key.lmb'), 'help.punch') + row(t('key.shift'), 'help.sprint') + row('Q', 'help.fart') +
      row('C', 'help.wallow') + row('E', 'help.stand') + row('F', 'key.use' as Key) + row('T', 'help.oink') + row('R', 'help.tilt') + row('U', 'help.view') + row('B', 'key.emote' as Key) + row('G', 'key.pass' as Key) + row('X', 'key.pocket' as Key) + row('Tab', 'key.map' as Key) + row(t('key.mmb' as Key), 'key.ping' as Key) + `<div class="keys">${t('help.keys')}</div>`;
    const labels: Record<string, Key> = { grab: 'ab.grab', sprint: 'ab.sprint', fart: 'ab.fart', wallow: 'ab.wallow', stand: 'ab.stand' };
    for (const k in this.ab) {
      this.ab[k].lbl.textContent = t(labels[k]);
      const kk = this.ab[k].el.querySelector('.key') as HTMLElement;
      if (PADDEV.on) kk.innerHTML = pg(AB_PAD[k]); else kk.textContent = t(kk.dataset.k!);
      kk.classList.toggle('pad', PADDEV.on);
    }
  }

  /** A red flash round the screen edge when my pig gets hurt. */
  hurtFlash(dmg: number) {
    let el = document.getElementById('hurtFlash');
    if (!el) { el = document.createElement('div'); el.id = 'hurtFlash'; document.body.appendChild(el); }
    el.style.opacity = String(clamp(0.4 + dmg / 50, 0.4, 1));
    el.classList.add('on'); void el.offsetWidth;
    setTimeout(() => el!.classList.remove('on'), 60);
  }
  toast(text: string, secs = 1.4, sub = '', icon?: IconId) {
    this.toastEl.innerHTML = (icon ? IC[icon] : '') + text + (sub ? `<small>${sub}</small>` : ''); this.toastEl.style.opacity = '1';
    this.toastUntil = performance.now() / 1000 + secs;
  }
  /** An icon pops over a pig / Bob / an animal (or a spot) for a moment. */
  emote(at: { pos: THREE.Vector3 } | THREE.Vector3 | null | undefined, icon: IconId, secs = 1.6, h = 1.7) {
    if (!at) return;
    const tgt = (at as { pos?: THREE.Vector3 }).pos ?? (at as THREE.Vector3);
    if (this.emotes.some((e) => e.at === at && e.el.dataset.i === icon && e.until > performance.now() / 1000 + 0.3)) return;
    const el = document.createElement('div'); el.className = 'emote'; el.dataset.i = icon; el.innerHTML = IC[icon];
    document.getElementById('hud')!.appendChild(el);
    this.emotes.push({ el, at: (at as { pos?: THREE.Vector3 }).pos ? at as { pos: THREE.Vector3 } : tgt.clone(), h, until: performance.now() / 1000 + secs });
  }
  /** The gulag, made clear (user s35: "I didn't understand how I got there or what to do"): a card when I die (why +
   *  what's next), then a panel with the jobs (big icon, words, progress) while I'm inside. */
  private glEl: HTMLElement | null = null; private glKey = ''; private deadUntil = 0; private deadWhy = '';
  died(why: string) { this.deadUntil = performance.now() / 1000 + 4.5; this.deadWhy = why; this.glKey = ''; }
  gulag(pig: Pig) {
    if (!this.glEl) { this.glEl = document.createElement('div'); this.glEl.id = 'gulagCard'; this.glEl.className = 'txt'; document.getElementById('hud')!.appendChild(this.glEl); }
    const gl = pig.gulag ? (G.gulag as { jobs(p: Pig): { job: string; n: number; of: number }[] } | null) : null;
    const dead = performance.now() / 1000 < this.deadUntil;
    const jobs = gl?.jobs(pig) ?? [];
    const key = (pig.gulag ? 'g' : '') + (dead ? 'd' + this.deadWhy : '') + jobs.map((j) => j.job + j.n).join();
    if (key === this.glKey) return;
    this.glKey = key;
    if (!pig.gulag && !dead) { this.glEl.classList.remove('show'); return; }
    const why = ['shot', 'mine', 'bull', 'bang'].includes(this.deadWhy) ? this.deadWhy : 'other';
    this.glEl.innerHTML = `<h3>${IC.lock}${t('gl.title')}</h3>` +
      (dead ? `<div class="gd">${t('gl.dead')} <span>${t(('gl.why.' + why) as Key)}</span></div><div class="gn">${t('gl.doJobs')}</div>` : '') +
      jobs.map((j) => `<div class="gj${j.n >= j.of ? ' ok' : ''}">${j.job === 'wheel' ? IC.circle : IC.grab}<span>${t(j.job === 'wheel' ? 'gl.wheel' : 'gl.potatoes')}</span><b>${Math.min(j.n, j.of)}/${j.of}</b></div>`).join('');
    this.glEl.classList.add('show');
  }

  /** Bob holds me: the arrows game (user s35) — user s37: a few arrows only, always in the same place on the screen
   *  (not over the pig: it moved with the camera): one big W / A / S / D cap and a pip per arrow still needed. */
  private qteEl: HTMLElement | null = null; private qteN = -1; private qteK = '';
  qte(pig: Pig) {
    const on = pig.mode === 'held' && pig.heldBy?.kind === 'farmer' && !pig.out;
    if (!this.qteEl) { this.qteEl = document.createElement('div'); this.qteEl.id = 'qte'; document.body.appendChild(this.qteEl); }
    const el = this.qteEl;
    if (!on) { if (el.style.display !== 'none') el.style.display = 'none'; this.qteN = -1; this.qteK = ''; return; }
    el.style.display = '';
    const a = pig.qteArrow(), n = pig.qte;
    if (n !== this.qteN) {
      this.qteN = n;
      const key = PADDEV.on ? '' : ['', 'W', 'A', 'S', 'D'][a];
      const rot = [0, 0, -90, 180, 90][a];
      const cap = el.querySelector('.qk');
      const html = `<svg viewBox="0 0 24 24" width="64" height="64" style="transform:rotate(${rot}deg)"><path d="M12 3 4 12h5v9h6v-9h5z" fill="#ffd166" stroke="#3b2412" stroke-width="2" stroke-linejoin="round"/></svg>` +
        (key ? `<b>${key}</b>` : '');
      if (!cap) el.innerHTML = `<div class="qk">${html}</div><div class="qp"></div>`;
      else { cap.innerHTML = html; cap.classList.remove('pop'); void (cap as HTMLElement).offsetWidth; cap.classList.add('pop'); }
    }
    const need = Math.max(1, Math.round(pig.escapeNeed())), got = clamp(Math.floor(pig.escape + 1e-3), 0, need);
    const k = `${got}/${need}`;
    if (k !== this.qteK) {
      this.qteK = k;
      const pips = el.querySelector('.qp');
      if (pips) pips.innerHTML = Array.from({ length: need }, (_, i) => `<i class="${i < got ? 'on' : ''}"></i>`).join('');
    }
  }

  /** Another farm in this page (s40): pops over the old farm's actors go. */
  clearEmotes() { for (const e of this.emotes) e.el.remove(); this.emotes = []; }
  updateEmotes(cam: THREE.Camera) {
    const now = performance.now() / 1000;
    this.emotes = this.emotes.filter((e) => {
      if (now > e.until + 0.4) { e.el.remove(); return false; }
      if (now > e.until) e.el.classList.add('out');
      const p = (e.at as { pos?: THREE.Vector3 }).pos ?? (e.at as THREE.Vector3);
      v1.copy(p); v1.y += e.h + (1 - Math.max(0, e.until - now) / 2) * 0.4;
      v1.project(cam);
      if (v1.z > 1 || Math.abs(v1.x) > 1.1 || Math.abs(v1.y) > 1.1) { e.el.style.opacity = '0'; return true; }
      e.el.style.opacity = '';
      const tr = `translate(${((v1.x + 1) / 2) * innerWidth}px, ${((1 - v1.y) / 2) * innerHeight}px) translate(-50%, -100%)`;
      e.el.style.setProperty('--tr', tr); e.el.style.transform = tr;
      return true;
    });
  }
  private ringIc: Record<string, string> = {};
  /** Swap an ability ring's icon (the fart ring becomes "throw up" when you're drunk enough). */
  private ringIcon(id: string, svg: string) {
    if ((this.ringIc[id] ?? ICONS[id]) === svg) return;
    this.ringIc[id] = svg;
    const a = this.ab[id], old = a.el.querySelector(':scope > svg');
    if (old) old.outerHTML = svg.replace('class="ic"', 'class="ic abic"');
  }
  private ring(id: string, f: number, active = false) {
    const a = this.ab[id];
    const deg = clamp(f, 0, 1) * 360;
    a.cd.style.background = f >= 1 ? 'none' : `conic-gradient(transparent ${deg}deg, rgba(20,10,3,.72) ${deg}deg)`;
    if (f >= 1 && a.was < 1) { a.el.classList.remove('ready'); void a.el.offsetWidth; a.el.classList.add('ready'); }
    a.el.classList.toggle('active', active);
    a.was = f;
  }

  /** Rush mode: the screen edges glow in the boost's colour, the ability it powers glows, energy + running = speed lines. */
  private updateRush(pig: Pig) {
    const on = SNACK_IDS.filter((k) => pig.boosted(k) && !pig.out);
    const fast = on.includes('energy') && pig.body.linvel && Math.hypot(pig.body.linvel().x, pig.body.linvel().z) > 5.5;
    const key = on.join() + (fast ? '!' : '');
    if (key !== this.rushKey) {
      this.rushKey = key;
      const top = on[on.length - 1];
      this.rushEl.classList.toggle('on', on.length > 0);
      this.rushEl.classList.toggle('fast', !!fast);
      if (top) this.rushEl.style.setProperty('--rc', RUSH[top].c);
      for (const id of Object.keys(this.ab)) {
        const k = on.find((x) => RUSH[x].ring === id);
        this.ab[id].el.classList.toggle('boost', !!k);
        if (k) this.ab[id].el.style.setProperty('--rc', RUSH[k].c);
      }
    }
  }

  private lastClock = '';
  updateClock() {
    const h = G.hour, hh = Math.floor(h), mm = Math.floor((h - hh) * 6) * 10;
    const txt = `${t('clock.day', { n: G.day })} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    if (txt === this.lastClock) return;
    this.lastClock = txt;
    // dial: sun or moon on an arc
    const night = G.night > 0.5;
    const a = night ? (((h + 24 - 19.5) % 24) / 10.5) * Math.PI : ((h - 6) / 13.5) * Math.PI;
    const x = 16 - Math.cos(clamp(a, 0, Math.PI)) * 11, y = 24 - Math.sin(clamp(a, 0, Math.PI)) * 13;
    const body = night ? `<circle cx="${x}" cy="${y}" r="5" fill="#fff6d8"/><circle cx="${x + 2.2}" cy="${y - 1.5}" r="4.2" fill="#2a3570"/>`
      : `<circle cx="${x}" cy="${y}" r="5" fill="#ffd166"/>`;
    this.clockEl.querySelector('svg')!.innerHTML = `<path d="M3 24a13 13 0 0 1 26 0" fill="none" stroke="rgba(255,246,230,.35)" stroke-width="2"/>${body}`;
    this.clockEl.querySelector('span')!.textContent = txt;
  }

  alertFlash() { this.alertEl.classList.remove('flash'); void this.alertEl.offsetWidth; this.alertEl.classList.add('flash'); }
  private updateAlert(bob: Farmer) {
    const l = bob.level, at = ALERT.at;
    const fills = [1, 2, 3].map((k) => (l >= k ? 1 : clamp((bob.heat - at[k - 1]) / (at[k] - at[k - 1]), 0, 1)));
    const key = l + ':' + fills.map((f) => Math.round(f * 20)).join(',') + ':' + t('alert.' + l);
    if (key === this.alertKey) return;
    this.alertKey = key;
    // Bob's face: brows angle down and the face reddens per level
    const skin = ['#f3b38f', '#f5a07e', '#f7835f', '#ff5a3c'][l], b = [0, 0.18, 0.4, 0.62][l] * 10;
    const face = `<svg class="face" viewBox="0 0 26 26"><path d="M3 11h20l-3-4H6z" fill="#f0cb6c"/><rect x="7" y="4" width="12" height="5" rx="2" fill="#f0cb6c"/>`
      + `<circle cx="13" cy="16" r="8" fill="${skin}"/><circle cx="10" cy="15" r="1.4" fill="#1b1010"/><circle cx="16" cy="15" r="1.4" fill="#1b1010"/>`
      + `<path d="M7.5 ${12 - b * 0.15}l4 ${b * 0.3}M18.5 ${12 - b * 0.15}l-4 ${b * 0.3}" stroke="#7a4a2a" stroke-width="1.6" stroke-linecap="round"/>`
      + `<ellipse cx="13" cy="19.3" rx="4.2" ry="1.6" fill="#7a4a2a"/><circle cx="13" cy="17.4" r="1.6" fill="#ec8f78"/></svg>`;
    this.alertEl.className = 'txt l' + l + (this.alertEl.classList.contains('flash') ? ' flash' : '');
    this.alertEl.innerHTML = face + `<div class="pips">${fills.map((f) => `<i><b style="width:${Math.round(f * 100)}%"></b></i>`).join('')}</div><span>${t('alert.' + l)}</span>`;
  }

  /** Bob's activity chip + the ? / ! marker over his head (clamped to the screen edge when he's off-screen). */
  updateFarmer(bob: Farmer, pig: Pig, cam: THREE.Camera) {
    this.alertEl.style.display = ADMIN.bob ? '' : 'none';
    if (!ADMIN.bob) { this.bob.textContent = t('bob.off'); this.bob.className = 'txt'; this.bob.dataset.i = ''; this.mark.style.opacity = '0'; return; }
    this.updateAlert(bob);
    const s = bob.sus.get(pig) ?? 0;
    const onMe = bob.target === pig && bob.chasing;
    // Bob's chip: one icon for what he's up to (no sentence); the words stay as a tooltip
    let txt = t('bob.doing', { what: t(bob.activity) }), cls = '', ic: IconId = bob.doing ? 'work' : 'walk';
    const st = bob.state;
    if (bob.activity.startsWith('bob.')) { txt = t(bob.activity); ic = 'work'; }
    if (st === 'carry') { txt = bob.carrying === pig ? t('bob.carryYou') : t('bob.carryPig'); cls = 'red'; ic = 'carry'; }
    else if (st === 'slapWind' || st === 'slap' || st === 'taunt') { txt = t('bob.slap'); cls = 'red'; ic = 'alarm'; }
    else if (bob.chasing) { txt = onMe ? t('bob.chaseYou') : t('bob.chasePig'); cls = 'red'; ic = 'alarm'; if (st === 'pant') txt = t('bob.pant'); }
    else if (st === 'suspect') { txt = t('bob.suspect'); cls = 'yellow'; ic = 'question'; }
    else if (st === 'search' && bob.hunt) { txt = bob.hunt === pig ? t('bob.searchYou') : t('bob.searchPig'); cls = 'yellow'; ic = 'question'; }
    else if (st === 'investigate' && bob.activity === 'bob.tracks') { txt = t('bob.tracks'); cls = 'yellow'; ic = 'feet'; }
    else if (st === 'investigate' || st === 'search') { txt = t('bob.heard'); cls = 'yellow'; ic = 'question'; }
    else if (st === 'down') { txt = t('bob.down'); cls = 'green'; ic = 'stars'; }
    else if (st === 'stagger') { txt = t('bob.stagger'); cls = 'green'; ic = 'stars'; }
    else if (st === 'cough') { txt = t('bob.cough'); cls = 'green'; ic = 'cough'; }
    else if (st === 'fist') { txt = t('bob.fist'); cls = 'yellow'; ic = 'alarm'; }
    else if (st === 'dance') { txt = t('bob.dance'); cls = 'green'; ic = 'note'; }
    else if (st === 'sleep') { txt = t('bob.sleep'); cls = 'blue'; ic = 'zzz'; }
    else if (st === 'away') { txt = t('bob.market'); cls = 'blue'; ic = 'cart'; }
    else if (st === 'loo' || st === 'inLoo') { txt = t(st === 'loo' ? 'bob.loo' : 'bob.inLoo'); cls = 'blue'; ic = 'loo'; }
    else if (st === 'shower' || st === 'inShower') { txt = t(st === 'shower' ? 'bob.toShower' : 'bob.inShower'); cls = 'blue'; ic = 'water'; }
    else if (st === 'toHammock' || st === 'hammock') { txt = t(st === 'hammock' ? 'bob.nap' : 'bob.toNap'); cls = 'blue'; ic = 'zzz'; }
    else if (st === 'phone' || st === 'onPhone') { txt = t(st === 'phone' ? 'bob.phone' : 'bob.onPhone'); cls = 'blue'; ic = 'phone'; }
    else if (st === 'hot') { txt = t(bob.activity); cls = 'green'; ic = bob.activity === 'bob.yuck' ? 'mud' : 'fire'; }
    else if (st === 'cool' || st === 'dunk') { txt = t('bob.cool'); cls = 'blue'; ic = 'water'; }
    else if (st === 'meal') { txt = t(bob.activity === 'bob.cook' ? 'bob.cook' : 'bob.lunch'); cls = 'blue'; ic = 'plate'; }
    else if (st === 'routine' && bob.doing && bob.chores[bob.choreIdx]?.id === 'paper' && G.porch) { txt = t('bob.coffee'); cls = 'blue'; ic = 'mug'; }
    else if (st === 'shoo') { txt = t('bob.shoo'); cls = 'yellow'; ic = 'wolf'; }
    else if (st === 'setTrap') { txt = t('bob.trap'); cls = 'yellow'; ic = 'trap'; }
    else if (bob.doing && bob.chores[bob.choreIdx]?.anim === 'nap') ic = 'zzz';
    if (st === 'aim' || st === 'shoot') { txt = t('bob.aim'); cls = 'red'; ic = 'aim'; }
    if (this.bob.dataset.i !== ic + cls) { this.bob.dataset.i = ic + cls; this.bob.innerHTML = IC[ic]; this.bob.className = 'txt ico ' + cls; }
    this.bob.title = txt;
    // marker
    let sym = '', col = '#ffd166', fill = 0;
    if (st === 'sleep' || st === 'away' || st === 'inLoo' || st === 'inShower') { this.mark.style.opacity = '0'; return; }
    if (bob.chasing || st === 'carry' || st === 'taunt') { sym = '!'; col = '#ff5a3c'; fill = 1; }
    else if (st === 'down' || st === 'stagger') { sym = '✦'; col = '#fff1a8'; fill = 1; }
    else if (st === 'cough') { sym = '~'; col = '#b6e36a'; fill = 1; }
    else if (st === 'hot' || st === 'cool' || st === 'dunk') { sym = '~'; col = '#ff7a2a'; fill = 1; }
    else if (st === 'dance') { sym = '♪'; col = '#ff9ad2'; fill = 1; }
    else if (s > 0.04 || st === 'suspect' || st === 'investigate' || st === 'search') { sym = '?'; fill = Math.max(s, 0.3); }
    else if (bob.doing && bob.chores[bob.choreIdx].anim === 'nap') { sym = 'z'; col = '#cfe8ff'; fill = 1; }
    if (!sym) { this.mark.style.opacity = '0'; return; }
    if (st === 'down') { v1.copy(bob.pos); v1.y = Math.max(v1.y, G.terrain.height(v1.x, v1.z)) + 1.5; }   // (lying: over his belly, not over his feet)
    else { bob.visual.root.getWorldPosition(v1); v1.y += 2.55; }
    v1.project(cam);
    let x = v1.x, y = v1.y;
    const behind = v1.z > 1;
    if (behind) { x = -x; y = -y; }
    const off = behind || Math.abs(x) > 0.92 || Math.abs(y) > 0.88;
    if (off) { const k = Math.max(Math.abs(x) / 0.92, Math.abs(y) / 0.88, 1e-3); x /= k; y /= k; if (behind && Math.abs(y) < 0.88) y = -0.88; }
    const show = !off || sym === '!' || fill >= 0.3;
    this.mark.style.opacity = show ? '1' : '0';
    this.mark.style.transform = `translate(${((x + 1) / 2) * innerWidth}px, ${((1 - y) / 2) * innerHeight}px) translate(-50%, -50%) scale(${off ? 0.75 : 1})`;
    this.mark.innerHTML = `<span style="color:${col};-webkit-text-stroke:3px #3b2412;paint-order:stroke">${sym}</span>` +
      (sym === '?' ? `<i style="height:${Math.round(clamp(fill, 0, 1) * 100)}%"></i>` : '');
    this.mark.classList.toggle('pulse', sym === '!');
  }

  /** Online: player names over the other pigs (fade with distance, hidden behind the camera). */
  private tags: HTMLElement[] = [];
  updateTags(pigs: Pig[], local: Pig, cam: THREE.Camera) {
    const box = document.getElementById('hud')!;
    pigs.forEach((p, i) => {
      let el = this.tags[i];
      if (!el) { el = this.tags[i] = document.createElement('div'); el.className = 'tag txt'; box.appendChild(el); }
      if (p === local || p.out || p.absent) { el.style.opacity = '0'; return; }
      p.visual.root.getWorldPosition(v1); v1.y += p.standing ? 1.75 : 1.35;
      const d = v1.distanceTo(cam.position);
      v1.project(cam);
      if (v1.z > 1 || d > 70) { el.style.opacity = '0'; return; }
      const html = `<i style="background:#${p.color.toString(16).padStart(6, '0')}"></i>${p.label.replace(/[<>&]/g, '')}`;
      if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
      el.style.opacity = String(clamp(1.3 - d / 60, 0.35, 1));
      el.style.transform = `translate(${((v1.x + 1) / 2) * innerWidth}px, ${((1 - v1.y) / 2) * innerHeight}px) translate(-50%, -100%) scale(${clamp(14 / d, 0.7, 1.1)})`;
    });
  }

  private retEl: HTMLElement | null = null; private pickEl: HTMLElement | null = null; private glow = new PickGlow();
  /**
   * The crosshair (world/hands.ts: what you hold goes there, RMB takes what it's on): a dot in the middle of the screen
   * and a ring on the thing / machine part it picks. mode 0 = hidden, 1 = third person, 2 = first person.
   */
  reticle(pig: Pig, cam: THREE.Camera, mode: number) {
    if (!this.retEl) {
      this.retEl = document.createElement('div'); this.retEl.id = 'ret'; document.body.appendChild(this.retEl);
      this.pickEl = document.createElement('div'); this.pickEl.id = 'pickRing'; document.body.appendChild(this.pickEl);
    }
    const busy = !!pig.held || !!pig.handle;
    const tg = mode && !pig.out && !pig.cage ? HANDS.target(pig) : null;
    this.retEl.style.opacity = mode ? (busy || tg ? '0.95' : '0.4') : '0';
    let on = false;
    if (tg) {
      HANDS.targetPos(tg, v1).project(cam);
      if (v1.z < 1) {
        on = true;
        this.pickEl!.style.transform = `translate(${((v1.x + 1) / 2) * innerWidth}px, ${((1 - v1.y) / 2) * innerHeight}px) scale(${0.9 + Math.sin(performance.now() / 160) * 0.08})`;
      }
    }
    this.pickEl!.style.opacity = on ? '1' : '0';
    // the thing itself glows a little (s50): which one of many on a shelf RMB takes
    this.glow.set(on && tg?.h ? ((tg.h as { obj?: THREE.Object3D }).obj ?? null) : null);
    this.glow.update(performance.now() / 1000);
  }

  /** `goal`: the icon of where a prank wants the thing you hold (the pond, Bob, the well…). */
  update(pig: Pig, fps: number, goal = '') {
    this.ring('sprint', pig.readiness('sprint'), pig.sprinting);
    this.ring('fart', pig.readiness('fart'));
    this.ringIcon('fart', pig.queasy ? IC.vomit : ICONS.fart);   // drunk past the mark: Q throws up
    this.ring('wallow', 1, pig.mode === 'wallow');
    this.ring('stand', 1, pig.standing);
    this.ring('grab', 1, !!pig.held);
    this.updateRush(pig);
    this.updateClock();
    // prompt: key + icon pairs, no sentences (what a thing is and where it goes: the arrows / coin value show that)
    const P = pill, row = (...xs: string[]) => `<div class="pr">${xs.join('')}</div>`;
    const mashBar = (n: number, need: number) => `<span class="mbar"><i style="width:${Math.round(clamp(n / Math.max(need, 1), 0, 1) * 100)}%"></i></span>`;
    let p = '';
    const gate = G.gates?.latchOf(pig) as { state: string; padHp: number; label: string } | null | undefined;
    const use = G.uses.find((u) => u.near(pig));
    const coop = needsTwo;
    const heldUse = pig.held ? G.heldUse?.(pig) || (use && (pig.held as { def?: { id?: string } }).def?.id === 'letter' ? use.icon(pig) : '') : '';   // (a letter in the hooves: the mailbox flag)
    const weapon = !!(pig.held as { def?: { weapon?: number } } | null)?.def?.weapon;
    const snack = pig.held as { def?: { snack?: string; smokes?: boolean }; left?: number } | null;
    const chainIc = pig.held && G.chain ? G.chain.itemIcon(pig) : '';
    const dest = pig.held ? HANDS.destIcon(pig) : '';   // it has a place it goes (the hopper, the mat, the oven…): show it
    const food = !chainIc && pig.buzz > 0.2 && (pig.held as { def?: { food?: boolean } } | null)?.def?.food;
    const useIc = chainIc ? IC[chainIc] : food ? IC.eat : snack?.left && !pig.eating ? (snack.def?.smokes ? IC.cig : snack.def?.snack ? IC.eat : '') : '';
    const gl = pig.gulag ? (G.gulag as { jobs(p: Pig): { job: string; n: number; of: number }[] } | null) : null;
    if (p) { /* (a snack in the hooves, above) */ }
    else if (pig.out) p = row(P(IC[pig.outReason === 'wolf' ? 'wolf' : 'flame'], `<span class="big">${Math.ceil(pig.outUntil - pig.now)}</span>`));
    else if (gl && !pig.held && !pig.handle) p = row(P(IC.lock), ...gl.jobs(pig).map((j) => P(IC.rmb, j.job === 'wheel' ? IC.circle : IC.grab, `<b>${j.n}/${j.of}</b>`)));
    else if (pig.mode === 'held' && pig.heldBy?.kind === 'farmer') p = row(P(kc('W'), kc('A'), kc('S'), kc('D')), P(kc('Q'), ICONS.fart));
    else if (pig.mode === 'held') p = row(P(IC.lmb, IC.mash, `<b>×${Math.max(1, Math.ceil(pig.escapeNeed() - pig.escape))}</b>`, mashBar(pig.escape, pig.escapeNeed())));   // a wolf / trap / pig: click LMB
    else if (pig.bacon) p = row(P(IC.flame, `<span class="big">${Math.ceil(pig.baconUntil - pig.now)}</span>`));
    else if (pig.mode === 'ragdoll') p = row(P(IC.lmb, IC.mash));
    else if (pig.cage) p = row(P(kc('W'), kc('A'), kc('S'), kc('D'), IC.lock));
    else if (G.phones?.oinkNow(pig)) p = row(P(kc('F'), IC.pig, IC.phone));
    else if (pig.handle) p = row(P(IC.rmb, IC.drop), pig.handle.kind === 'crank' ? P(IC.lmb, IC.hold, IC.circle) : P(IC.mouse, IC[pig.handle.icon]));
    const passIc = pig.held && pig.held.kind !== 'pig' && !coop(pig.held) && (G.pigs as Pig[]).some((o) => o !== pig && !o.out && !o.absent && !o.held && !o.heldBy && o.mode === 'normal' && !o.gulag && o.pos.distanceTo(pig.pos) - (o.seat >= 0 ? 0.6 : 0) < 2.6) ? P(kc('G'), IC.pass) : '';   // (only when G really passes: the same test as Pig.passHeld)
    const pourTo = pig.held && !pig.riding && !pig.out ? HANDS.pourAt(pig) : null;   // (s56) close to where it goes: the click pours, before anything else
    if (pourTo) p = row(`<span class="pp go">${IC.lmb}${IC.pour}${pourTo.r.icon ? IC[pourTo.r.icon] : ''}</span>`, P(IC.rmb, IC.drop));
    else if (pig.riding && G.heist?.aboard(pig)) p = row(G.heist.driver() === pig ? P(kc('W'), kc('A'), kc('S'), kc('D'), IC.car) : '', P(kc('Q'), IC.cloud, IC.car), P(kc('F'), IC.feet));   // the jeep: drive, Q = a fart turbo, F = out
    else if (pig.riding) p = row(P(kc('Q'), IC.cloud, IC.sled), P(kc(t('key.space')), IC.feet));   // on a sled: the stick steers, Q = a boost, Space = off
    else if (pig.held && useIc && !chainIc && snack?.left && !pig.out) p = row(`<span class="pp go">${IC.lmb}${useIc}</span>`, P(IC.rmb, IC.drop), passIc, P(IC.lmb, IC.hold, IC.throw));   // a snack: the click comes first
    // (user s35: holding something = the two mouse buttons and what each does; where it goes is the line on the side)
    else if (pig.held) p = row(P(IC.rmb, IC.drop), weapon ? P(IC.lmb, IC.whack) : useIc ? P(IC.lmb, useIc) : P(IC.lmb, IC.throw), pours(pig.held) ? P(kc('R'), IC.pour) : '', heldUse ? P(kc('F'), IC[heldUse as IconId]) : '', passIc,
      coop(pig.held) && !(pig.held as { helper?: unknown }).helper ? P(IC.two) : '',
      pocketable(pig.held) && pig.pockets.length < POCKETS ? P(kc('X'), IC.pocket) : '',
      gate?.state === 'locked' && weapon ? P(IC.lmb, IC.whack, IC.lock, `<b>${gate.padHp}</b>`) : gate?.state === 'shut' ? P(IC.rmb, IC.gate) : '');
    else if (G.cage?.canPick(pig) && G.cage.pigs.length) p = row(P(IC.lmb, IC.lock, mashBar(G.cage.rescue, CAGE_CLICKS)));   // (user s37: two LMB icons read as "both buttons")
    else if (gate) p = gate.state === 'locked' ? row(P(IC.rmb, IC.lock), P(kc(t('key.shift')), ICONS.sprint)) : row(P(IC.rmb, IC.gate));
    else if (use) { const ds = HANDS.target(pig)?.disp; p = row(ds ? P(IC.rmb, IC[ds.icon]) : '', P(kc('F'), IC[use.icon(pig) as IconId] ?? '')); }   // (user s50: uses have their own key, never the grab button)
    else {
      const pk = HANDS.target(pig), tg = pk?.h;
      if (pk?.handle) p = row(P(IC.rmb, IC[pk.handle.icon]));
      else if (pk?.disp) p = row(P(IC.rmb, IC[pk.disp.icon]));
      else if (tg) {   // a snack shows what it's for: grab it, then click (eat / light up)
        const sd = (tg as { def?: { snack?: string; smokes?: boolean }; left?: number });
        const sIc = sd.left && sd.def?.smokes ? IC.cig : sd.left && sd.def?.snack ? IC.eat : '';
        p = row(P(IC.rmb, IC.grab, val(tg)), sIc ? P(IC.lmb, sIc) : '', coop(tg) && !tg.heldBy ? P(IC.two) : '');
      }
      else if (HANDS.far) p = row(P(PADDEV.on ? pg('DU') : '', IC.reach));   // it's under the crosshair, but too far: roll the wheel / step closer
      else if (pig.standing && pig.wobble <= 0.55) p = `<div class="pr"><span class="pp dim">${IC.lmb}${IC.fist}</span></div>`;
    }
    if (!p && G.chain && !pig.out && !pig.cage && !pig.heldBy) { const nd = G.chain.needsAt(pig); if (nd) p = `<div class="pr"><span class="pp needs">${nd}</span></div>`; }
    if (this.prompt.dataset.h !== p) { this.prompt.dataset.h = p; this.prompt.innerHTML = p; }
    this.charge.style.opacity = '0';   // (user s37: the bar hid things — the throw arc in the world shows the throw now)
    const w = pig.standing || pig.onBeam ? clamp(pig.wobble, 0, 1) : 0;
    this.wob.style.opacity = w > 0.25 ? '1' : '0';
    this.wobBar.style.width = `${w * 100}%`;
    // status: a row of badges (icon + a number when it counts down)
    const st: string[] = [];
    const B = (ic: string, n = '', warn = false) => `<span class="sb${warn ? ' warn' : ''}">${ic}${n}</span>`;
    if (pig.muddy > 0) st.push(B(G.snowy ? IC.snow : IC.mud, String(Math.ceil(pig.muddyUntil - pig.now))));
    if (pig.mode === 'wallow') st.push(B(IC.dead));
    for (const k of SNACK_IDS) if (pig.boosted(k)) {
      const left = pig.boostUntil[k] - pig.now, f = clamp(left / SNACK.secs[k], 0, 1);
      st.push(`<span class="sb rush${left < 4 ? ' ending' : ''}" style="--rc:${RUSH[k].c};--f:${Math.round(f * 40) * 9}deg"><span class="rt">${IC[`boost_${k}`]}</span>${Math.ceil(left)}</span>`);
    }
    if (pig.smoking) st.push(B(IC.cig, String(Math.ceil(pig.cigUntil - pig.now))));
    // pockets: what's in them (little pictures), X takes the last one out
    if (pig.pockets.length) st.push(`<span class="sb pk">${IC.pocket}${pig.pockets.length}/${POCKETS}</span>`);   // (user s35: the pocket was too much info)
    // health: only when hurt (a heart + a bar)
    if (pig.hp < HP.max - 0.5 && !pig.gulag) st.push(`<span class="sb hp${pig.hp < 35 ? ' warn' : ''}">${IC.heart}<span class="mbar"><i style="width:${Math.round(pig.hp)}%"></i></span></span>`);
    // the mouse wheel stretched my arms / neck: how far
    const rk = pig.input.reach ?? 0;
    if (rk > 0.02 && !pig.out) st.push(`<span class="sb">${IC.reach}<span class="mbar"><i style="width:${Math.round(rk * 100)}%"></i></span></span>`);
    // chain modes: how high / drunk (a little meter in the badge); jailed / frozen by the admin
    const bz = pig.buzz;
    if (bz > 0.02) st.push(`<span class="sb buzz${pig.queasy ? ' sick' : ''}">${pig.buzzKind === 2 ? IC.beer : IC.leaf}<span class="mbar"><i style="width:${Math.round(bz * 100)}%"></i>${pig.buzzKind === 2 ? `<b style="left:${PIG.vomit * 100}%"></b>` : ''}</span>${pig.queasy ? IC.vomit : ''}</span>`);
    else if (pig.buzzKind && pig.now < pig.buzzFrom) st.push(B(IC.cookie, '…'));
    if (pig.jailed) st.push(B(IC.lock, String(Math.ceil(pig.jailUntil - pig.now)), true));
    if (pig.frozen) st.push(B(IC.snow, String(Math.ceil(pig.frozenUntil - pig.now)), true));
    if (!pig.out && !pig.heldBy && G.traps?.list.some((tr: { active: boolean; armed: boolean; pos: THREE.Vector3 }) => tr.active && tr.armed
      && Math.hypot(tr.pos.x - pig.pos.x, tr.pos.z - pig.pos.z) < 3.5)) st.push(B(IC.trap, '', true));
    if (ADMIN.showSight && G.farmer) st.push(B(IC.eye, G.farmer.sees(pig) ? ' ✔' : ' ✘', G.farmer.sees(pig)));
    if (!pig.out && !pig.cage && !pig.heldBy && G.cover.at(pig.pos)) st.push(G.cover.at(sightPoint(pig, v1)) ? B(IC.hidden) : B(IC.eye, '', true));
    // farm 4 at night: standing in a jack-o'-lantern's light = Bob sees you like by day
    if (G.litAt && G.night > 0.5 && !pig.out && !pig.cage && !pig.heldBy && G.litAt(pig.pos.x, pig.pos.z)) st.push(B(IC.light, '', true));
    if (pig.cage) st.push(B(IC.flame, String(Math.max(0, Math.ceil(pig.grillAt - pig.now))), pig.grillAt - pig.now < 20));
    if (G.grills) st.push(B(IC.pig, `${G.grills}/3`));
    const sh = st.join('');
    if (this.status.dataset.h !== sh) { this.status.dataset.h = sh; this.status.innerHTML = sh; }
    if (this.toastUntil && performance.now() / 1000 > this.toastUntil) { this.toastEl.style.opacity = '0'; this.toastUntil = 0; }
    this.fps.textContent = fps ? `${fps | 0} fps` : '';
  }
}

/** R does something with it: lifts a wheelbarrow's handles (dumps its load). Pouring = a click close to the target (s56). */
function pours(h: unknown) { return !!(h as { pushAt?: unknown }).pushAt; }
/** Loot value tag for prompts (M5). */
function val(h: unknown) { const v = (h as { value?: number }).value ?? 0; return v > 0 ? ` <span class="val"><i class="coin"></i>${v}</span>` : ''; }

import { MINS_MAX, clearNotes, download, missionName, note, noteCount, notesFile, oneOn, picksFor, setMins, setNote, setOneOn, setPicks } from './missionLab';
import type { Game } from './game';
import { G, ADMIN } from './ctx';
import { SETTINGS, saveSettings } from './settings';
import { t, onLang, type Key } from '../i18n';
import { canAdmin } from '../net/auth';
import { online } from '../net/online';
import { FARM_IDS, farmId, gotoFarm, type FarmId } from '../world/farms';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A mission's text box: every letter is stored at once (nothing to press, nothing to lose), a small "saved ✓" under it. */
export function noteBox(id: string, onChange?: () => void) {
  const w = document.createElement('div'); w.className = 'nbox';
  const ta = document.createElement('textarea'); ta.dir = 'auto'; ta.rows = 3; ta.dataset.txt = id; ta.placeholder = t('lab.note'); ta.value = note(id);
  const s = document.createElement('div'); s.className = 'sv';
  ta.addEventListener('input', () => {
    const ok = setNote(id, ta.value, farmId());
    s.textContent = ok ? t('lab.saved') : t('lab.notSaved'); s.classList.toggle('bad', !ok);
    onChange?.();
  });
  w.append(ta, s);
  return w;
}

/**
 * The missions card (s57, user: "picking missions belongs in the map picker + in the mission list in the game, and the
 * notes there next to each mission"): admin mode only. Opened by the button under the lobby's farm card, the Tab map's
 * mission list, the pause menu and the admin panel. Farm (lobby), round length, which missions, a note each, the file.
 */
export class LabCard {
  private el = document.createElement('div');
  private notes = new Set<string>(); private q = ''; private key = '';
  isOpen = false;
  /** Something changed that the lobby's button shows (count / minutes). */
  onChange?: () => void;

  constructor(private game: Game) {
    this.el.id = 'lab'; this.el.className = 'overlay txt';
    document.body.appendChild(this.el);
    let down: EventTarget | null = null;   // (dragging a text selection out of the card must not close it)
    this.el.addEventListener('mousedown', (e) => { down = e.target; });
    this.el.addEventListener('click', (e) => { e.stopPropagation(); if (e.target === this.el && down === this.el) this.close(); });
    onLang(() => { if (this.isOpen) this.render(); });
  }

  open() {
    if (!canAdmin() || this.game.switching) return;
    this.isOpen = true; this.q = '';
    document.exitPointerLock?.();
    document.getElementById('clickHint')?.classList.remove('show');
    this.render(); this.el.classList.add('show');
  }
  close(lock = true) {
    if (!this.isOpen) return;
    this.isOpen = false; this.el.classList.remove('show'); this.el.innerHTML = '';
    if (lock && this.game.mode === 'play' && !this.game.map.isOpen) this.game.input.lock();
    this.onChange?.();
  }
  /** Another farm / role under the open card (a farm picked in it, the room changed): redraw. */
  sync() {
    if (!this.isOpen || this.game.switching) return;
    if (!canAdmin()) this.close(); else if (this.key !== this.state()) this.render();
  }
  private state() { return [farmId(), G.net, this.game.mode, this.canFarm()].join(); }
  /** I choose the farm here: in the lobby, alone or as the room's host. */
  private canFarm() { return this.game.mode === 'lobby' && (online.room ? online.isHost && online.room.state === 'lobby' : G.net !== 'client'); }

  private render() {
    const g = this.game, farm = farmId(), ids = g.round.possible() as string[], host = G.net !== 'client';
    this.key = this.state();
    const top = this.el.querySelector('.labList')?.scrollTop ?? 0;
    const on = new Set(picksFor(farm) ?? []);
    const row = (id: string) => {
      const nm = missionName(id, id === 'quota' ? g.round.quota : g.round.need(id)), only = id === 'general' || id === 'quota';
      return `<div class="lm${on.has(id) ? ' on' : ''}${note(id) ? ' has' : ''}" data-lm="${id}" data-name="${esc(nm.toLowerCase())}"><div class="lr">` +
        (only ? `<b class="gen">${id === 'quota' ? '🪙' : '💬'}</b>` : `<button class="sw${on.has(id) ? ' on' : ''}" data-pick="${id}" role="switch" aria-checked="${on.has(id)}" aria-label="${esc(nm)}"${host ? '' : ' disabled'}><i></i></button>`) +
        `<span>${nm}</span><button class="nb" data-note="${id}" title="${esc(t('lab.note'))}">📝</button></div></div>`;
    };
    const farms = this.canFarm() ? `<div class="labFarms">${FARM_IDS.map((f) => `<button data-farm="${f}" class="${f === farm ? 'on' : ''}">${t(('farm.' + f) as Key)}${picksFor(f) ? `<em>${picksFor(f)!.length}</em>` : ''}</button>`).join('')}</div>`
      : `<div class="labFarms"><b>${t(('farm.' + farm) as Key)}</b></div>`;
    const btn = (k: string, ic: string, label: Key, cls = '') => `<button class="chip ${cls}" data-lab="${k}">${ic} ${t(label)}</button>`;
    this.el.innerHTML = `<div class="panel labCard"><div class="shead"><h2>${t('lab.title')}</h2><button class="x" data-lab="close" title="${t('pm.close')}">✕</button></div>` + farms +
      (host ? `<label class="labMins"><span>⏳ ${t('a.roundMins')}</span><input type="range" min="1" max="${MINS_MAX}" step="1" value="${ADMIN.roundMins}"><b>${ADMIN.roundMins}</b></label>` +
        `<div class="labMins labOne"><span>🐷 ${t('lab.one')}</span><button class="sw${oneOn() ? ' on' : ''}" data-one role="switch" aria-checked="${oneOn()}" aria-label="${esc(t('lab.one'))}"><i></i></button></div>` +
        `<div class="labBar">${btn('all', '✅', 'lab.all')}${btn('none', '🎲', 'lab.none')}${btn('go', '▶', 'lab.go', 'go')}</div>` : `<div class="hint">${t('lab.hostOnly')}</div>`) +
      `<div class="hint labN"></div><input class="labQ" type="search" dir="auto" placeholder="${esc(t('lab.search'))}" value="${esc(this.q)}">` +
      `<div class="labList">${row('general')}${row('quota')}${ids.map(row).join('')}</div>` +
      `<div class="labBar">${btn('file', '⬇️', 'lab.file', 'grow')}<button class="chip" data-lab="copy" title="${esc(t('lab.copy'))}">📋</button><button class="chip" data-lab="wipe" title="${esc(t('lab.wipe'))}">🗑️</button></div></div>`;
    this.wire(ids);
    this.el.querySelector('.labList')!.scrollTop = top;
  }

  private wire(ids: string[]) {
    const g = this.game, farm = farmId(), A = this.el;
    const q = <T extends HTMLElement>(s: string) => [...A.querySelectorAll<T>(s)];
    const counts = () => {
      const n = picksFor(farm)?.length ?? 0;
      A.querySelector('.labN')!.textContent = G.net === 'client' ? '' : n ? t('lab.n', { n, of: ids.length }) : t('lab.random');
      A.querySelector('[data-lab=file]')!.textContent = `⬇️ ${t('lab.file')}${noteCount() ? ` (${noteCount()})` : ''}`;
      this.onChange?.();
    };
    const pick = (list: string[]) => {
      setPicks(farm, list); g.round.applyPicks();
      const on = new Set(list);
      for (const r of q('[data-lm]')) r.classList.toggle('on', on.has(r.dataset.lm!));
      for (const b of q('[data-pick]')) { const v = on.has(b.dataset.pick!); b.classList.toggle('on', v); b.setAttribute('aria-checked', String(v)); }
      counts();
    };
    for (const b of q('[data-pick]')) b.addEventListener('click', () => {
      const id = b.dataset.pick!, now = picksFor(farm) ?? [];
      pick(now.includes(id) ? now.filter((x) => x !== id) : ids.filter((x) => x === id || now.includes(x)));
    });
    const openNote = (id: string, focus: boolean) => {   // its text box in place (the list doesn't jump)
      const r = A.querySelector(`[data-lm="${id}"]`); if (!r) return;
      const w = noteBox(id, () => { r.classList.toggle('has', !!note(id)); counts(); });
      r.appendChild(w); if (focus) w.querySelector('textarea')!.focus();
    };
    for (const id of this.notes) openNote(id, false);
    for (const b of q('[data-note]')) b.addEventListener('click', () => {
      const id = b.dataset.note!, old = b.closest('.lm')!.querySelector('.nbox');
      if (old) { old.remove(); this.notes.delete(id); } else { this.notes.add(id); openNote(id, true); }
    });
    for (const b of q('[data-farm]')) b.addEventListener('click', () => {
      const f = b.dataset.farm as FarmId; if (f === farm || !this.canFarm()) return;
      if (online.room) online.setRoom({ farm: f });
      else { SETTINGS.farm = f; saveSettings(); gotoFarm(f); }   // (the card follows: `sync` once the farm is built)
    });
    const mins = A.querySelector<HTMLInputElement>('.labMins input');
    mins?.addEventListener('input', () => { A.querySelector('.labMins b')!.textContent = mins.value; setMins(Number(mins.value)); this.onChange?.(); });
    mins?.addEventListener('change', () => g.round.applyMins());   // (a round that's running follows, once I let go)
    A.querySelector<HTMLElement>('[data-one]')?.addEventListener('click', (e) => {
      const b = e.currentTarget as HTMLElement, v = !oneOn(); setOneOn(v); b.classList.toggle('on', v); b.setAttribute('aria-checked', String(v));   // (a running round follows at once)
    });
    const filter = () => { const s = this.q.trim().toLowerCase(); for (const r of q('[data-lm]')) r.style.display = !s || r.dataset.name!.includes(s) ? '' : 'none'; };
    A.querySelector<HTMLInputElement>('.labQ')!.addEventListener('input', (e) => { this.q = (e.target as HTMLInputElement).value; filter(); });
    for (const b of q('[data-lab]')) b.addEventListener('click', () => {
      const k = b.dataset.lab;
      if (k === 'close') this.close();
      if (k === 'all') pick(ids);
      if (k === 'none') pick([]);
      if (k === 'go') {   // a fresh round with these: in the lobby = PLAY (the room starts too), else start over
        g.map.close(false); this.close();
        if (g.mode === 'lobby') document.getElementById('lPlay')?.click(); else if (G.net !== 'client') g.adminAction('roundNew');
      }
      if (k === 'file' || k === 'copy') {
        if (!noteCount()) { g.hud.toast(t('lab.empty'), 1.6); return; }
        const text = notesFile((id) => (id === 'quota' ? g.round.quota : g.round.need(id)));
        if (k === 'file') { const d = new Date(), z = (x: number) => String(x).padStart(2, '0'); download(`porkour-feedback-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}.md`, text); }
        else void navigator.clipboard?.writeText(text).then(() => { b.textContent = '✔'; setTimeout(() => { b.textContent = '📋'; }, 1500); }).catch(() => {});
      }
      if (k === 'wipe' && noteCount() && confirm(t('lab.wipeSure', { n: noteCount() }))) { clearNotes(); this.notes.clear(); this.render(); }
    });
    counts(); filter();
  }
}

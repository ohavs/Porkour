import { t, type Key } from '../i18n';
import { canAdmin } from '../net/auth';
import { ADMIN } from './ctx';

/**
 * The mission test bench (s56, user: "let my admin account pick the missions of every stage — no limit — set how long a
 * round lasts, and give me a place to write each mission's problems + one button that downloads it all"). Admin mode only
 * (`canAdmin`), kept in this browser: per farm the chosen missions (none chosen = the game's normal random pick), the
 * round length, a note per mission. UI: the missions card (`labCard.ts`: lobby farm card, Tab map, pause menu); the picks are used by `Round.start`.
 */
const KEY = 'porkour.missionLab';
interface Note { text: string; farms: string[]; at: number }
interface Lab { picks: Record<string, string[]>; mins: number; one?: boolean; notes: Record<string, Note> }
const lab: Lab = { picks: {}, mins: 10, notes: {} };
/** What's stored now (read again before every change: the game may be open in two tabs, neither may wipe the other's notes). */
function pull() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Lab> | null;
    if (s) { lab.picks = s.picks ?? {}; lab.mins = Number(s.mins) || 10; lab.one = s.one; lab.notes = s.notes ?? {}; }
  } catch { /* private window */ }
}
pull();
/** false = this browser refused to store it (private window / full). */
function save() { try { localStorage.setItem(KEY, JSON.stringify(lab)); return true; } catch { return false; } }

export const MINS_MAX = 120;
/** At start + whenever the account changes (signed in later): the round length this admin set last time. */
export function initLab() { ADMIN.roundMins = canAdmin() ? lab.mins : 10; }
export function setMins(n: number) { pull(); lab.mins = ADMIN.roundMins = n; save(); }

/** (s58) "One pig is enough" in a test round (on unless switched off: with friends the two-pig things can be tested too). */
export const oneOn = () => lab.one !== false;
export function setOneOn(v: boolean) { pull(); lab.one = v; save(); }
/** A test round = this admin picked its missions or changed the round's length. */
export const testRound = (farm: string) => canAdmin() && lab.one !== false && (!!lab.picks[farm]?.length || ADMIN.roundMins !== 10);

/** The missions picked for a farm (null = nothing picked: the normal random list). */
export function picksFor(farm: string): string[] | null { const p = canAdmin() ? lab.picks[farm] : null; return p?.length ? p : null; }
export function setPicks(farm: string, ids: string[]) { pull(); if (ids.length) lab.picks[farm] = ids; else delete lab.picks[farm]; save(); }

export const note = (id: string) => lab.notes[id]?.text ?? '';
/** Every letter typed is stored at once (closing the panel / the game / a crash loses nothing). true = stored. */
export function setNote(id: string, text: string, farm: string) {
  pull();
  if (!text.trim()) delete lab.notes[id];
  else {
    const n = lab.notes[id] ?? { text: '', farms: [], at: 0 };
    n.text = text; n.at = Date.now(); if (!n.farms.includes(farm)) n.farms.push(farm);
    lab.notes[id] = n;
  }
  return save();
}
export const noteCount = () => Object.keys(lab.notes).length;
export function clearNotes() { pull(); lab.notes = {}; save(); }

export const missionName = (id: string, n = 0) => (id === 'general' ? t('lab.general') : t(('m.' + id) as Key, { n }));
/** Everything written, one section per mission (Markdown: opens anywhere, easy to read for whoever fixes them). */
export function notesFile(need: (id: string) => number) {
  const d = (x: number) => new Date(x).toLocaleString('en-GB');
  const ids = Object.keys(lab.notes).sort((a, b) => (a === 'general' ? 1 : b === 'general' ? -1 : lab.notes[a].farms[0].localeCompare(lab.notes[b].farms[0]) || a.localeCompare(b)));
  return `# Porkour – mission feedback\n\n${d(Date.now())} · ${ids.length}\n\n` + ids.map((id) => {
    const n = lab.notes[id];
    return `## ${missionName(id, need(id))}\n\n- id: \`${id}\`\n- farm: ${n.farms.map((f) => `${t(('farm.' + f) as Key)} (\`${f}\`)`).join(', ')}\n- updated: ${d(n.at)}\n\n${n.text.trim()}\n`;
  }).join('\n');
}
export function download(name: string, text: string) {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/markdown;charset=utf-8' }));
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

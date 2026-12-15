import { SETTINGS, saveSettings, setSaveHook } from '../game/settings';
import { online } from './online';

/**
 * Progress on the Google account (s44, user: the browser and the PC app are two different "computers" — coins, XP, the
 * shop's items and gadgets follow the account). The server keeps the newest copy (server/friends.js `setProg`); every
 * local change is sent a moment later; another device's change arrives live. Guests: this browser only, as before.
 *  - the first time this browser meets the account: the two are added together (nobody loses what they earned);
 *  - after that: the newer one wins, bought items and XP never go back.
 */
type Prog = { coins: number; xp: number; owned: string[]; gadgets: Record<string, number>; loadout: string; at: number };
const mine = (): Prog => ({ coins: SETTINGS.coins, xp: SETTINGS.xp, owned: SETTINGS.owned, gadgets: SETTINGS.gadgets, loadout: SETTINGS.loadout, at: SETTINGS.progAt });
const sig = () => JSON.stringify([SETTINGS.coins, SETTINGS.xp, SETTINGS.owned, SETTINGS.gadgets, SETTINGS.loadout]);
let last = '', uid = '', timer = 0;
let onChange: () => void = () => {};

function upload() {
  clearTimeout(timer);
  timer = window.setTimeout(() => { if (uid && online.connected) online.send({ op: 'prog', p: mine() }); }, 800);
}
function adopt(p: Prog) {
  SETTINGS.coins = p.coins; SETTINGS.xp = Math.max(SETTINGS.xp, p.xp);
  SETTINGS.owned = [...new Set([...SETTINGS.owned, ...p.owned])];
  SETTINGS.gadgets = { ...p.gadgets }; SETTINGS.loadout = p.loadout; SETTINGS.progAt = p.at;
}

export function initProgSync(changed: () => void) {
  onChange = changed;
  last = sig();
  // every saved change of the progress = newer than the account's copy → send it
  setSaveHook(() => {
    const s = sig(); if (s === last) return;
    last = s; SETTINGS.progAt = Date.now();
    upload();
  });
  online.on('welcome', (m) => { uid = m.you?.google ? String(m.you.uid ?? '') : ''; });
  online.on('prog', (m) => {
    if (!uid) return;
    const p = m.p as Prog | null;
    if (!p) { SETTINGS.progUid = uid; saveSettings(); online.send({ op: 'prog', p: mine() }); return; }
    if (SETTINGS.progUid !== uid) {
      // first time here: what this browser had (as a guest / before s44) + the account's — unless it was another account's
      const fresh = !SETTINGS.progUid;
      const local = mine();
      adopt(p);
      if (fresh) {
        SETTINGS.coins = p.coins + local.coins; SETTINGS.xp = Math.max(p.xp, local.xp);
        SETTINGS.owned = [...new Set([...p.owned, ...local.owned])];
        for (const [k, n] of Object.entries(local.gadgets)) SETTINGS.gadgets[k] = (SETTINGS.gadgets[k] ?? 0) + n;
        SETTINGS.loadout ||= local.loadout;
      }
      SETTINGS.progUid = uid;
      last = sig(); SETTINGS.progAt = Date.now(); saveSettings();
      online.send({ op: 'prog', p: mine() });
    } else if (p.at >= SETTINGS.progAt) {
      adopt(p); last = sig(); saveSettings();   // (the hook sees no change: nothing sent back)
    } else { online.send({ op: 'prog', p: mine() }); return; }
    onChange();
  });
}

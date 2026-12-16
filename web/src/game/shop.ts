import { ITEMS, SKINS, SLOTS, defaultOutfit, type Outfit, type Slot } from '../pig/cosmetics';
import { SETTINGS, saveSettings } from './settings';
import { canAdmin } from '../net/auth';

/**
 * Shop (coins + XP from rounds, saved in SETTINGS): wardrobe items cost coins (a few are free from the start), the
 * fancy ones also need a player level (level comes from XP = every coin ever earned). Gadgets are bought one at a
 * time; one of them (the "loadout") is taken into each round and used up when the round starts:
 *   cherry bomb / stink bomb / bone = a prop waiting next to your pig (world/gadgets.ts),
 *   lucky horseshoe = +25 % coins at the end, skeleton key = easier lock-picks.
 */
export const itemKey = (slot: Slot, id: string) => `${slot}:${id}`;

/** [price, level] per wardrobe item; missing = free. (s46, user: "everything in the shop, not by the day, at different
 *  prices, so the further you get and the more you save the more you can buy") = one ladder from 100 to 8,000 coins:
 *  a won round ≈ 500 coins → the first things after one round, the crown after ~100 rounds. */
const P: Record<string, [number, number?]> = {
  // tier 1 (100–200): right after the first round
  'neck:bandana': [100], 'hair:bunches': [120], 'hat:flowers': [150], 'face:walrus': [150], 'neck:bell': [150],
  'skin:brown': [150], 'skin:black': [150], 'skin:sky': [180], 'skin:cherry': [180],
  // tier 2 (250–400)
  'skin:spotted': [250], 'hat:cowboy': [250], 'hat:chef': [250], 'eyes:hearts': [250], 'eyes:stars': [250], 'hair:mohawk': [250],
  'face:beard': [250], 'skin:lime': [300], 'skin:mint': [300], 'skin:lilac': [300], 'hat:top': [350], 'skin:snow': [350], 'hat:sombrero': [400],
  // tier 3 (level 2–4)
  'hair:afro': [450, 2], 'face:chops': [450, 2], 'eyes:monocle': [500, 2], 'hat:propeller': [600, 2], 'hat:hood': [650, 3],
  'eyes:goggles': [700, 3], 'skin:boar': [800, 3], 'back:capeRogue': [800, 3], 'skin:midnight': [900, 4],
  // tier 4 (level 4–6)
  'hat:wizard': [1000, 4], 'hat:pumpkin': [1000, 4], 'neck:pearls': [1100, 4], 'hat:viking': [1200, 5], 'back:capeKnight': [1300, 5],
  'back:capeMage': [1300, 5], 'neck:chain': [1500, 5], 'back:capeBarbarian': [1600, 6], 'hat:knight': [1800, 6],
  // tier 5: the big goals
  // (s54) cosmetics: free = arched brows, flirty lashes, pink gloss, rosy cheeks, freckles
  'brows:bold': [100], 'brows:angry': [150], 'brows:worried': [150], 'makeup:mole': [100], 'lips:pout': [200], 'lashes:long': [200],
  'makeup:hearts': [250], 'makeup:blue': [250], 'brows:bushy': [300], 'lashes:doll': [350], 'lips:kiss': [400], 'makeup:stars': [400],
  'brows:uni': [450, 2], 'lashes:cat': [500, 2], 'lips:goth': [600, 3], 'makeup:gothShadow': [600, 3], 'brows:pink': [700, 3],
  'makeup:glam': [900, 4], 'lips:gold': [1500, 6],
  'hat:skull': [2200, 7], 'hat:darkWizard': [2400, 7], 'back:wings': [3500, 9], 'skin:gold': [5000, 10], 'hat:crown': [8000, 12],
};
/** Free from the start = everything not in P (s45, user: "some of it in the wardrobe, the rest in the shop"): 4 skins,
 *  party hat / cap / straw / beanie, fringe / bun / curls, goatee / handlebar, round glasses / shades, bow tie / scarf,
 *  backpack. */
export function priceOf(slot: Slot, id: string) { return id ? P[itemKey(slot, id)]?.[0] ?? 0 : 0; }
/** What it costs (one price, the same every day: s46). */
export const costOf = priceOf;
export function levelFor(slot: Slot, id: string) { return id ? P[itemKey(slot, id)]?.[1] ?? 1 : 1; }
/** Every wardrobe item (slot order, then the slot's own order). */
export function allItems() {
  const out: { slot: Slot; id: string }[] = [];
  for (const slot of SLOTS) for (const id of slot === 'skin' ? Object.keys(SKINS) : ITEMS[slot].map((i) => i.id)) out.push({ slot, id });
  return out;
}

// ---------------------------------------------------------------- levels
/** XP needed to reach level n: 300 · n(n−1)/2 (L2 300, L3 900, L4 1800, L5 3000 … L10 13 500). */
export const xpForLevel = (n: number) => 150 * n * (n - 1);
export function level(xp = SETTINGS.xp) { if (!Number.isFinite(xp)) xp = 0; let n = 1; while (n < 999 && xp >= xpForLevel(n + 1)) n++; return n; }
/** 0..1 progress to the next level. */
export function levelProgress(xp = SETTINGS.xp) { const n = level(xp), a = xpForLevel(n), b = xpForLevel(n + 1); return (xp - a) / (b - a); }

// ---------------------------------------------------------------- owned items
const owned = () => new Set(SETTINGS.owned);
/** The owner + whoever the owner gave admin to: everything is open (s45). */
export function isOwned(slot: Slot, id: string) { return !id || canAdmin() || priceOf(slot, id) === 0 || owned().has(itemKey(slot, id)); }
export type BuyResult = 'ok' | 'coins' | 'level' | 'owned';
export function canBuy(slot: Slot, id: string): BuyResult {
  if (isOwned(slot, id)) return 'owned';
  if (level() < levelFor(slot, id)) return 'level';
  if (SETTINGS.coins < costOf(slot, id)) return 'coins';
  return 'ok';
}
export function buyItem(slot: Slot, id: string): BuyResult {
  const r = canBuy(slot, id);
  if (r !== 'ok') return r;
  SETTINGS.coins -= costOf(slot, id);
  SETTINGS.owned = [...SETTINGS.owned, itemKey(slot, id)];
  saveSettings();
  return 'ok';
}
/** The same outfit with every item the player doesn't own swapped back (saved outfits, random picks). */
export function ownedOnly(o: Outfit): Outfit {
  const out = { ...o };
  if (!isOwned('skin', out.skin)) out.skin = defaultOutfit().skin;
  for (const s of SLOTS) if (s !== 'skin' && !isOwned(s, out[s] ?? '')) out[s] = '';
  return out;
}
/** Every item the player owns in a slot (random outfits). */
export function ownedIds(slot: Slot) {
  const ids = slot === 'skin' ? Object.keys(SKINS) : ITEMS[slot].map((i) => i.id);
  return ids.filter((id) => isOwned(slot, id));
}

// ---------------------------------------------------------------- gadgets
export type GadgetId = 'cherryBomb' | 'stinkBomb' | 'bone' | 'horseshoe' | 'key';
export interface GadgetDef { id: GadgetId; price: number; lvl: number; model: string; prop: boolean }
export const GADGETS: GadgetDef[] = [
  { id: 'bone', price: 30, lvl: 1, model: 'kaykit/bone_A', prop: true },
  { id: 'cherryBomb', price: 60, lvl: 1, model: 'loot/Bomb', prop: true },
  { id: 'stinkBomb', price: 80, lvl: 2, model: 'kaykit/smokebomb', prop: true },
  { id: 'horseshoe', price: 100, lvl: 3, model: '', prop: false },
  { id: 'key', price: 120, lvl: 4, model: 'loot/Key2', prop: false },
];
export const gadget = (id: string) => GADGETS.find((g) => g.id === id);
export const HORSESHOE_BONUS = 1.25;

export function gadgetCount(id: string) { return SETTINGS.gadgets[id] ?? 0; }
export function canBuyGadget(id: GadgetId): BuyResult {
  const g = gadget(id)!;
  if (level() < g.lvl) return 'level';
  if (SETTINGS.coins < g.price) return 'coins';
  return 'ok';
}
export function buyGadget(id: GadgetId): BuyResult {
  const r = canBuyGadget(id);
  if (r !== 'ok') return r;
  SETTINGS.coins -= gadget(id)!.price;
  SETTINGS.gadgets = { ...SETTINGS.gadgets, [id]: gadgetCount(id) + 1 };
  if (!SETTINGS.loadout) SETTINGS.loadout = id;
  saveSettings();
  return 'ok';
}
/** The gadget I take into the next round ('' = none / none left). */
export function loadout(): GadgetId | '' {
  const id = SETTINGS.loadout;
  return id && gadget(id) && gadgetCount(id) > 0 ? id as GadgetId : '';
}
export function setLoadout(id: GadgetId | '') { SETTINGS.loadout = id; saveSettings(); }
/** A round started with this gadget of mine: one fewer (the loadout stays picked while some are left). */
export function consumeGadget(id: GadgetId) {
  SETTINGS.gadgets = { ...SETTINGS.gadgets, [id]: Math.max(0, gadgetCount(id) - 1) };
  saveSettings();
}
/** What the host reads from my outfit message: the outfit + the gadget I bring ('g'). */
export function outfitMsg(o: Outfit) { return JSON.stringify({ ...o, g: loadout() }); }
export function gadgetOfMsg(json: string): GadgetId | '' {
  try { const g = JSON.parse(json)?.g; return typeof g === 'string' && gadget(g) ? g as GadgetId : ''; } catch { return ''; }
}

/** First run with the shop: the outfit the player already wears stays theirs (it was free before). */
export function initShop() {
  if (!Array.isArray(SETTINGS.owned)) SETTINGS.owned = [];
  if (!SETTINGS.gadgets || typeof SETTINGS.gadgets !== 'object') SETTINGS.gadgets = {};
  if (!SETTINGS.shopInit) {
    SETTINGS.shopInit = true;
    const o = SETTINGS.outfit;
    if (o) for (const s of SLOTS) if (o[s] && priceOf(s, o[s]) > 0) SETTINGS.owned.push(itemKey(s, o[s]));
    saveSettings();
  }
  if (SETTINGS.outfit) SETTINGS.outfit = ownedOnly(SETTINGS.outfit);
}

/** The owner account: all the coins and the top level (re-applied whenever it signs in / the game starts). */
export function ownerPerks() {
  const xp = xpForLevel(99);
  if (SETTINGS.coins >= 9_999_999 && SETTINGS.xp >= xp) return false;
  SETTINGS.coins = Math.max(SETTINGS.coins, 9_999_999); SETTINGS.xp = Math.max(SETTINGS.xp, xp);
  saveSettings();
  return true;
}
/** A gift (from the owner): coins + levels on top of what I have. */
export function receiveGift(coins: number, levels: number) {
  SETTINGS.coins += Math.max(0, coins);
  if (levels > 0) SETTINGS.xp = Math.max(SETTINGS.xp, xpForLevel(Math.min(99, level() + levels)));
  saveSettings();
}

import { GOOGLE_CLIENT_ID } from './config';
import { desk } from './desktop';
import { t } from '../i18n';

/** Who the player is online: a Google account (verified by the server) or a guest with a name. */
export interface Profile {
  name: string;
  picture: string;
  google: boolean;
  /** Google ID token (JWT, ~1 h) — sent once to the server, which verifies it. */
  token?: string;
  exp?: number;
  /** SHA-256 of the Google account's e-mail (never the e-mail itself): the owner account is recognised by it. */
  emailHash?: string;
  /** The server's sign-in pass (30 days, renewed on every connect): Google again without a fresh token (s36). */
  pass?: string;
}

/**
 * The game's owner account (user, 2026-11-18: "all the money and levels, and give money to anyone"): only the
 * SHA-256 of its e-mail is in the code (the repo is public). The server checks the same hash on the verified token.
 */
const OWNER_HASH = '6b8626b254d97cb0dc01f56029abc7abdef3970048c91128372a16eb24910923';
/** Accounts the owner gave the admin mode for good (not the owner's 👑 tab) — the same list as hub.js `ADMIN_HASHES`. */
const ADMIN_HASHES = ['d00a7fb1d63ac3d7eb392e8d20a7f3da3ea5542dc38ebb3fa29b81a44492421d'];
/** The server's own word on it (the welcome): covers a browser that signed in without keeping the hash. */
let srvAdmin = false;
export function setServerAdmin(on: boolean) { srvAdmin = on; }
export const isAdminAccount = () => profile.google && (srvAdmin || (!!profile.emailHash && ADMIN_HASHES.includes(profile.emailHash)));
export const isOwner = () => profile.google && profile.emailHash === OWNER_HASH;
/** The admin mode: the owner, and whoever the owner gave it to (kept in this browser); local test builds too. */
export const canAdmin = () => isOwner() || isAdminAccount() || adminGranted() ||
  (['localhost', '127.0.0.1'].includes(location.hostname) && !location.search.includes('noadmin=1'));   // ?noadmin=1 = test as a normal player
export function adminGranted() { try { return localStorage.getItem('porkour.admin') === '1'; } catch { return false; } }
export function setAdminGrant(on: boolean) { try { if (on) localStorage.setItem('porkour.admin', '1'); else localStorage.removeItem('porkour.admin'); } catch { /* */ } }
async function sha256(s: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

const KEY = 'porkour.profile';
const GUEST_NAMES = ['Bacon', 'Truffle', 'Pumba', 'Hamlet', 'Oinkers', 'Porkchop', 'Snoutie', 'Mudpie', 'Wilbur', 'Peppa', 'Hamtaro', 'Sausage'];

function load(): Profile {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (p && typeof p.name === 'string') return p;
  } catch { /* ignore */ }
  return { name: GUEST_NAMES[Math.floor(Math.random() * GUEST_NAMES.length)] + (10 + Math.floor(Math.random() * 90)), picture: '', google: false };
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(profile)); } catch { /* ignore */ } }

export const profile: Profile = load();
export const googleEnabled = () => !!GOOGLE_CLIENT_ID;
const listeners: (() => void)[] = [];
export function onProfile(f: () => void) { listeners.push(f); }
const changed = () => { save(); for (const f of listeners) f(); };

/** The server's name for my account (friends see it): taken quietly, no reconnect. */
export function adoptName(name: string) { const n = name.replace(/[<>]/g, '').trim().slice(0, 16); if (n && n !== profile.name) { profile.name = n; save(); } }
export function setGuestName(name: string) {
  const n = name.replace(/[<>]/g, '').trim().slice(0, 16);
  if (n) { profile.name = n; changed(); }
}

/** Token still valid for at least a minute? */
export const tokenFresh = () => !!profile.token && (profile.exp ?? 0) * 1000 > Date.now() + 60_000;

function decodeJwt(t: string): any {
  const b = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  const json = decodeURIComponent(atob(b).split('').map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''));
  return JSON.parse(json);
}

/** A Google ID token arrived (the sign-in button, One Tap, or the desktop app's browser sign-in). */
function applyCredential(credential: string) {
  const p = decodeJwt(credential);
  profile.google = true; profile.token = credential; profile.exp = p.exp; profile.pass = undefined;
  profile.name = String(p.given_name || p.name || profile.name).slice(0, 16);
  profile.picture = String(p.picture || '');
  const email = typeof p.email === 'string' ? p.email.toLowerCase() : '';
  if (email && crypto.subtle) sha256(email).then((h) => { profile.emailHash = h; changed(); }).catch(() => changed());
  else changed();
}
/** The server's pass (welcome): kept; null = the server refused my sign-in. */
export function setPass(pass: string | null) {
  if (pass) { if (pass !== profile.pass) { profile.pass = pass; save(); } return; }
  if (!profile.google) return;
  if (tokenFresh()) { profile.pass = undefined; save(); return; }   // (another server: its own passes; the token still works)
  signOut();   // nothing valid left: sign in again (better than playing on silently as a guest)
}

let gsi: Promise<any> | null = null;
/** Load Google Identity Services (the official "Sign in with Google" script) once. */
function loadGsi(): Promise<any> {
  if (gsi) return gsi;
  gsi = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => {
      const g = (window as any).google;
      g.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (r: { credential: string }) => applyCredential(r.credential),
        auto_select: true, cancel_on_tap_outside: false, use_fedcm_for_prompt: true, itp_support: true,
      });
      resolve(g);
    };
    s.onerror = () => { gsi = null; reject(new Error('gsi')); };
    document.head.appendChild(s);
  });
  return gsi;
}

/** Draws Google's own sign-in button into `el` (does nothing when no client id is configured). */
export async function renderGoogleButton(el: HTMLElement, locale: string) {
  if (!googleEnabled()) return false;
  if (desk) { deskButton(el, locale); return true; }
  try {
    const g = await loadGsi();
    el.innerHTML = '';
    g.accounts.id.renderButton(el, { theme: 'filled_black', size: 'large', shape: 'pill', text: 'signin_with', locale });
    return true;
  } catch { return false; }
}

const G_LOGO = '<svg viewBox="0 0 48 48" width="20" height="20"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z"/><path fill="#FBBC05" d="M10.6 28.6A14.6 14.6 0 0 1 9.5 24c0-1.6.3-3.2.8-4.6l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.7l8-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.2-13.4-9.9l-8 6.1C6.6 42.6 14.6 48 24 48z"/></svg>';
/** The desktop app: Google's script can't sign in inside an app, so this button signs in in the system browser. */
function deskButton(el: HTMLElement, locale: string) {
  let waiting = false;
  const draw = () => {
    el.innerHTML = `<button class="gdesk" type="button">${G_LOGO}<span>${t(waiting ? 'desk.waiting' : 'desk.signin')}</span></button>`;
    el.querySelector('button')!.addEventListener('click', async () => {
      if (waiting) { desk!.cancelLogin(); return; }
      waiting = true; draw();
      const cred = await desk!.googleLogin(locale).catch(() => null);
      waiting = false;
      if (cred) applyCredential(cred);
      if (el.isConnected) draw();
    });
  };
  draw();
}

/** Signed in before but the 1-hour token expired: ask Google quietly for a fresh one (One Tap / FedCM). */
export async function refreshToken(timeoutMs = 4000): Promise<boolean> {
  if (!googleEnabled() || !profile.google) return false;
  if (tokenFresh()) return true;
  if (desk) return !!profile.pass;   // (no quiet Google refresh inside the app: the pass carries it)
  try {
    const g = await loadGsi();
    return await new Promise<boolean>((res) => {
      const done = () => res(tokenFresh());
      const t = setTimeout(done, timeoutMs);
      const off = () => { clearTimeout(t); setTimeout(done, 50); };
      listeners.push(off);
      g.accounts.id.prompt();
    });
  } catch { return false; }
}

export function signOut() {
  srvAdmin = false;
  (window as any).google?.accounts?.id?.disableAutoSelect?.();
  profile.google = false; profile.token = undefined; profile.exp = undefined; profile.picture = ''; profile.emailHash = undefined; profile.pass = undefined;
  changed();
}

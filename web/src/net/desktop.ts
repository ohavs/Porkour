/**
 * The desktop app (s36, user 2026-12-14: friends want an exe — smoother, ShadowPlay records it). The exe (`desktop/`,
 * Electron) loads this same site and gives the page `window.porkourDesktop` (its preload). Everything here is null /
 * false in a normal browser.
 */
export interface DesktopBridge {
  version: string;
  /** Sign in with Google in the system browser (Google refuses sign-in inside apps) → the ID token, or null. */
  googleLogin(lang: string): Promise<string | null>;
  /** Stops a sign-in that is still waiting for the browser. */
  cancelLogin(): void;
  /** The window's own full screen (Esc stays the game's: it doesn't leave it). */
  isFull(): boolean;
  setFull(on: boolean): void;
  onFull(f: (on: boolean) => void): void;
  /** No frame-rate cap / v-sync off (Chromium switches: applied at the next start). */
  uncapped(): boolean;
  setUncapped(on: boolean): void;
  /** Draw like a game (in-process GPU, no DirectComposition) so ShadowPlay / Radeon record it; next start. Shells 1.2.0+. */
  capture?(): boolean;
  setCapture?(on: boolean): void;
  quit(): void;
  /** The shell's own update (shells from 1.1.0; older ones don't have these). */
  update?(): DeskUpdate;
  onUpdate?(f: (u: DeskUpdate) => void): void;
  /** Install the downloaded update silently and open the game again. */
  updateNow?(): void;
}

/** idle / checking / none / downloading (p = %) / ready / error */
export interface DeskUpdate { s: string; p: number; v: string }

export const desk: DesktopBridge | null = (window as any).porkourDesktop ?? null;

/** The installer's permanent link (GitHub Releases, the newest version). */
export const DESKTOP_DOWNLOAD = 'https://github.com/ohavs/Porkour/releases/latest/download/Porkour-Setup.exe';
/** Offer the PC app: a Windows browser, not the app itself. */
export const offerDesktop = () => !desk && /Windows/i.test(navigator.userAgent) && !/Mobile/i.test(navigator.userAgent);

// Porkour for Windows (s36, user 2026-12-14: friends want an exe — smoother, ShadowPlay records it). A thin Electron
// shell: it loads the live site, so game updates stay automatic and everyone plays the same version; the shell itself
// updates from GitHub Releases (electron-updater). What the browser can't do and this does:
//  - its own full screen (Esc stays the game's), no background throttling (the host keeps simulating when alt-tabbed),
//    the high-performance GPU on laptops with two, optional unlimited FPS (no v-sync; next start);
//  - Google sign-in in the system browser (Google refuses sign-in inside apps): desktop-login.html sends the token back
//    to a one-off local listener on 127.0.0.1, the game gets it through the preload (`window.porkourDesktop`).
// PORKOUR_URL = load another build (local tests: http://localhost:4173/).
const { app, BrowserWindow, ipcMain, shell, session, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');

const GAME_URL = new URL(process.env.PORKOUR_URL || 'https://ohavs.github.io/Porkour/').toString();
const GAME = new URL(GAME_URL);
/** A page of the game (any query / hash): everything else opens in the system browser. */
const isGame = (u) => { try { const x = new URL(u); return x.origin === GAME.origin && x.pathname.startsWith(GAME.pathname); } catch { return false; } };
const OFFLINE = path.join(__dirname, 'offline.html');
const isOffline = (u) => { try { return new URL(u).protocol === 'file:' && path.normalize(decodeURIComponent(new URL(u).pathname)).endsWith('offline.html'); } catch { return false; } };

// ------------------------------------------------------------------ settings (userData/desktop.json)
const CFG_FILE = path.join(app.getPath('userData'), 'desktop.json');
let cfg = { full: true, uncapped: false, capture: true, bounds: null, maximized: false, gpuFor: '' };
try { cfg = { ...cfg, ...JSON.parse(fs.readFileSync(CFG_FILE, 'utf8')) }; } catch { /* first start */ }
const saveCfg = () => { try { fs.mkdirSync(path.dirname(CFG_FILE), { recursive: true }); fs.writeFileSync(CFG_FILE, JSON.stringify(cfg)); } catch { /* read-only */ } };

// ------------------------------------------------------------------ Chromium switches (before the app is ready)
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (cfg.uncapped) { app.commandLine.appendSwitch('disable-frame-rate-limit'); app.commandLine.appendSwitch('disable-gpu-vsync'); }
// Recorders see a game (s54, user: ShadowPlay / Radeon didn't take Porkour for a game): by default Chromium draws in a
// separate GPU process through DirectComposition, which game-capture hooks (ShadowPlay, Radeon ReLive, the Steam
// overlay, OBS game capture) don't recognise. Drawing in the main Porkour.exe process into a plain swap chain = what the
// Electron games on Steam do for the overlay. Settings → More "Recorders see a game" (next start) turns it off.
if (cfg.capture !== false) { app.commandLine.appendSwitch('in-process-gpu'); app.commandLine.appendSwitch('disable-direct-composition'); }

if (!app.requestSingleInstanceLock()) { app.quit(); return; }
app.setAppUserModelId('io.github.ohavs.porkour');

/** @type {BrowserWindow | null} */
let win = null;
function focusWin() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show(); win.setAlwaysOnTop(true); win.focus(); win.setAlwaysOnTop(false);
}
app.on('second-instance', focusWin);

/** Laptops with two GPUs: Windows' own "High performance" choice for this exe (Settings → Display → Graphics). */
function preferFastGpu() {
  if (process.platform !== 'win32' || !app.isPackaged || cfg.gpuFor === process.execPath) return;
  execFile('reg', ['add', 'HKCU\\Software\\Microsoft\\DirectX\\UserGpuPreferences', '/v', process.execPath, '/t', 'REG_SZ', '/d', 'GpuPreference=2;', '/f'],
    (err) => { if (!err) { cfg.gpuFor = process.execPath; saveCfg(); } });
}

// ------------------------------------------------------------------ the window
let retry = null;
function createWindow() {
  const b = cfg.bounds;
  win = new BrowserWindow({
    width: b?.width ?? 1600, height: b?.height ?? 900, x: b?.x, y: b?.y, minWidth: 800, minHeight: 450,
    show: false, backgroundColor: '#2b1d12', title: 'Porkour', autoHideMenuBar: true, fullscreen: cfg.full !== false,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false, spellcheck: false },
  });
  if (cfg.maximized && !cfg.full) win.maximize();
  win.once('ready-to-show', () => win.show());
  const sendFull = () => { cfg.full = win.isFullScreen(); saveCfg(); win.webContents.send('desk:full', cfg.full); };
  win.on('enter-full-screen', sendFull);
  win.on('leave-full-screen', sendFull);
  win.on('close', () => {
    cfg.maximized = win.isMaximized();
    if (!win.isFullScreen() && !win.isMaximized() && !win.isMinimized()) cfg.bounds = win.getBounds();
    saveCfg();
  });
  win.on('closed', () => { win = null; });

  const wc = win.webContents;
  // only the game's own pages in this window; links (privacy page, GitHub…) open in the system browser
  wc.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  wc.on('will-navigate', (e, url) => { if (isGame(url)) return; e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); });
  // no connection / the site is down: a local "offline" page, then try again every 5 s
  wc.on('did-fail-load', (_e, code, _desc, url, mainFrame) => {
    if (!mainFrame || code === -3 || !isGame(url)) return;
    win.loadFile(OFFLINE, { query: { lang: app.getLocale().slice(0, 2) } });
    clearTimeout(retry); retry = setTimeout(() => win?.loadURL(GAME_URL), 5000);
  });
  wc.on('render-process-gone', (_e, d) => { if (d.reason !== 'clean-exit') setTimeout(() => win?.loadURL(GAME_URL), 500); });
  wc.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') { e.preventDefault(); win.setFullScreen(!win.isFullScreen()); }
    else if (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i')) { e.preventDefault(); wc.toggleDevTools(); }
  });
  win.loadURL(GAME_URL);
}

// ------------------------------------------------------------------ the page's bridge (preload.js)
const fromGame = (e) => { const u = e.senderFrame?.url ?? ''; return isGame(u) || isOffline(u); };
ipcMain.on('desk:init', (e) => { e.returnValue = { version: app.getVersion(), full: !!win?.isFullScreen(), uncapped: !!cfg.uncapped, capture: cfg.capture !== false }; });
ipcMain.on('desk:setFull', (e, on) => { if (fromGame(e)) win?.setFullScreen(!!on); });
ipcMain.on('desk:setUncapped', (e, on) => { if (fromGame(e)) { cfg.uncapped = !!on; saveCfg(); } });
ipcMain.on('desk:setCapture', (e, on) => { if (fromGame(e)) { cfg.capture = !!on; saveCfg(); } });
ipcMain.on('desk:quit', (e) => { if (fromGame(e)) app.quit(); });
ipcMain.on('desk:cancelLogin', (e) => { if (fromGame(e)) endLogin(null); });

// Google sign-in: a one-off listener on 127.0.0.1 (random port + a random state), the login page in the system browser
let login = null;
function endLogin(token) {
  if (!login) return;
  const l = login; login = null;
  clearTimeout(l.timer); l.server.close(); l.resolve(token);
}
const DONE = {
  en: ['Signed in!', 'You can close this tab and go back to Porkour.'],
  es: ['¡Sesión iniciada!', 'Puedes cerrar esta pestaña y volver a Porkour.'],
  he: ['התחברת!', 'אפשר לסגור את הלשונית ולחזור ל-Porkour.'],
};
function donePage(ok, lang) {
  const [h, p] = DONE[lang] ?? DONE.en;
  return `<!doctype html><meta charset="utf-8"><title>Porkour</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;` +
    `background:#2b1d12;color:#fff6e6;font:18px system-ui,Segoe UI,Arial,sans-serif;text-align:center"${lang === 'he' ? ' dir="rtl"' : ''}>` +
    `<div><div style="font-size:64px">${ok ? '🐷' : '⚠️'}</div><h1>${ok ? h : 'Porkour'}</h1><p>${ok ? p : ''}</p></div>` +
    `<script>setTimeout(() => window.close(), 1200)</script>`;
}
ipcMain.handle('desk:login', (e, lang) => {
  if (!fromGame(e)) return null;
  endLogin(null);
  return new Promise((resolve) => {
    const state = crypto.randomBytes(16).toString('hex');
    const server = http.createServer((req, res) => {
      const u = new URL(req.url ?? '/', 'http://127.0.0.1');
      if (u.pathname !== '/cb') { res.writeHead(404); res.end(); return; }
      const token = u.searchParams.get('t') ?? '';
      const ok = u.searchParams.get('state') === state && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(token);
      res.writeHead(ok ? 200 : 400, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(donePage(ok, u.searchParams.get('lang')));
      if (ok) { endLogin(token); focusWin(); }
    });
    server.on('error', () => { if (login?.server === server) endLogin(null); else resolve(null); });
    server.listen(0, '127.0.0.1', () => {
      login = { server, resolve, timer: setTimeout(() => endLogin(null), 5 * 60_000) };
      const url = new URL('desktop-login.html', GAME_URL);
      url.search = new URLSearchParams({ port: String(server.address().port), state, lang: String(lang).slice(0, 2) }).toString();
      if (process.env.PORKOUR_DEBUG) console.log('login-url ' + url);
      shell.openExternal(url.toString());
    });
  });
});

// ------------------------------------------------------------------ start
app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  // the game needs the mouse lock, full screen, Esc kept in full screen and copying invite links / friend codes
  const ALLOW = new Set(['pointerLock', 'fullscreen', 'keyboardLock', 'clipboard-sanitized-write']);
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(ALLOW.has(perm) && isGame(wc.getURL())));
  preferFastGpu();
  createWindow();
  if (app.isPackaged) startUpdater();
});

// ------------------------------------------------------------------ the shell's own updates (user s37: "updates only from inside the game")
// Checked at start + every hour, downloaded while you play (the game shows "updating while you play… %"), then
// "update ready → restart": a silent install (no installer wizard) that reopens the game. Not pressed = installed
// silently when the game closes; the next start is the new version.
let upd = { s: 'idle', p: 0, v: '' };
const sendUpd = () => { try { win?.webContents.send('desk:update', upd); } catch { /* closing */ } };
let updater = null;
function startUpdater() {
  try {
    const { autoUpdater } = require('electron-updater');
    updater = autoUpdater;
    autoUpdater.autoDownload = true; autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('checking-for-update', () => { if (upd.s !== 'ready') { upd = { ...upd, s: 'checking' }; sendUpd(); } });
    autoUpdater.on('update-not-available', () => { if (upd.s !== 'ready') { upd = { s: 'none', p: 0, v: '' }; sendUpd(); } });
    autoUpdater.on('update-available', (i) => { upd = { s: 'downloading', p: 0, v: String(i?.version ?? '') }; sendUpd(); });
    autoUpdater.on('download-progress', (pr) => { upd = { ...upd, s: 'downloading', p: Math.round(pr?.percent ?? 0) }; sendUpd(); });
    autoUpdater.on('update-downloaded', (i) => { upd = { s: 'ready', p: 100, v: String(i?.version ?? upd.v) }; sendUpd(); });
    autoUpdater.on('error', (err) => { console.error('update', err?.message ?? err); if (upd.s !== 'ready') { upd = { s: 'error', p: 0, v: '' }; sendUpd(); } });
    const check = () => { if (upd.s !== 'ready' && upd.s !== 'downloading') autoUpdater.checkForUpdates().catch(() => { /* offline */ }); };
    check();
    setInterval(check, 60 * 60 * 1000);
  } catch (err) { console.error('updater', err); }
}
ipcMain.on('desk:updateState', (e) => { e.returnValue = upd; });
// silent install (/S: no wizard, same folder) and the game opens again by itself
ipcMain.on('desk:updateNow', (e) => { if (fromGame(e) && updater && upd.s === 'ready') setImmediate(() => updater.quitAndInstall(true, true)); });
app.on('window-all-closed', () => app.quit());

// The game's window into the desktop shell (web/src/net/desktop.ts reads it as `window.porkourDesktop`).
const { contextBridge, ipcRenderer } = require('electron');

const init = ipcRenderer.sendSync('desk:init');
let full = !!init.full, uncapped = !!init.uncapped, capture = init.capture !== false;
const fullFs = [];
ipcRenderer.on('desk:full', (_e, on) => { full = !!on; for (const f of fullFs) { try { f(full); } catch { /* the page's problem */ } } });

const updFs = [];
let upd = ipcRenderer.sendSync('desk:updateState') || { s: 'idle', p: 0, v: '' };
ipcRenderer.on('desk:update', (_e, u) => { upd = u; for (const f of updFs) { try { f(upd); } catch { /* the page's problem */ } } });

contextBridge.exposeInMainWorld('porkourDesktop', {
  version: String(init.version),
  googleLogin: (lang) => ipcRenderer.invoke('desk:login', String(lang || 'en')),
  cancelLogin: () => ipcRenderer.send('desk:cancelLogin'),
  isFull: () => full,
  setFull: (on) => ipcRenderer.send('desk:setFull', !!on),
  onFull: (f) => { if (typeof f === 'function') fullFs.push(f); },
  uncapped: () => uncapped,
  setUncapped: (on) => { uncapped = !!on; ipcRenderer.send('desk:setUncapped', uncapped); },
  capture: () => capture,
  setCapture: (on) => { capture = !!on; ipcRenderer.send('desk:setCapture', capture); },
  quit: () => ipcRenderer.send('desk:quit'),
  update: () => upd,
  onUpdate: (f) => { if (typeof f === 'function') updFs.push(f); },
  updateNow: () => ipcRenderer.send('desk:updateNow'),
});

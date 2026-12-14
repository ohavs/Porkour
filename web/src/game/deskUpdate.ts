import { desk, type DeskUpdate } from '../net/desktop';
import { online } from '../net/online';
import { t } from '../i18n';
import { ui } from './uiIcons';

/**
 * The PC app's own update, shown inside the game (user s37: "updates only from inside the game: a steady note —
 * updating while you play; it may close the game or ask to, but it opens again normally, no installer wizard").
 * A small chip at the top: ⬇ updating… 42 % → ✓ update ready [Restart]. Restart = a silent install + the game opens
 * again; not pressed = it installs silently when the game closes. Nothing in a browser or an old app.
 */
export function installDeskUpdate() {
  if (!desk?.onUpdate || !desk.update) return;
  const css = document.createElement('style');
  css.textContent = `#deskUpd { position: fixed; top: 10px; left: 50%; transform: translateX(-50%); z-index: 59; display: none; align-items: center; gap: 8px;
  padding: 5px 8px 5px 12px; border-radius: 14px; background: linear-gradient(#7a4a26, #5a331a); border: 3px solid #2a170b; box-shadow: inset 0 0 0 2px rgba(255,209,102,.35), 0 4px 0 rgba(0,0,0,.3);
  color: #fff6e6; font: 600 15px Fredoka, system-ui, sans-serif; white-space: nowrap; }
#deskUpd.show { display: flex; } #deskUpd svg { width: 22px; height: 22px; flex: none; }
#deskUpd .bar { width: 90px; height: 8px; border-radius: 5px; background: rgba(0,0,0,.35); overflow: hidden; }
#deskUpd .bar i { display: block; height: 100%; background: linear-gradient(90deg, #ffd166, #fff3b0); transition: width .4s; }
#deskUpd button { font: inherit; cursor: pointer; padding: 3px 10px; border-radius: 10px; border: 2px solid #2a170b; background: #ffe7a8; color: #3b2412; box-shadow: 0 3px 0 #2a170b; }
#deskUpd button:active { transform: translateY(2px); box-shadow: 0 1px 0 #2a170b; }`;
  document.head.appendChild(css);
  const el = document.createElement('div'); el.id = 'deskUpd';
  document.body.appendChild(el);
  let shown = '';
  const draw = (u: DeskUpdate) => {
    let h = '';
    if (u.s === 'downloading') h = `${ui('download', 22)}<span>${t('upd.down')}</span><div class="bar"><i style="width:${Math.max(3, u.p)}%"></i></div><span dir="ltr">${u.p}%</span>`;
    else if (u.s === 'ready') h = `${ui('check', 22)}<span>${t('upd.ready')}</span><button data-upd>${t('upd.restart')}</button>`;
    el.classList.toggle('show', !!h);
    if (h !== shown) { shown = h; el.innerHTML = h; }
  };
  el.addEventListener('click', (e) => {
    if (!(e.target as HTMLElement).closest('[data-upd]')) return;
    try { if (online.room) online.bye(); } catch { /* leaving anyway */ }
    desk?.updateNow?.();
  });
  desk.onUpdate(draw);
  draw(desk.update());
}

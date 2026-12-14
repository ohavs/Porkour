import { t, type Key } from '../i18n';
import { ui } from './uiIcons';

/**
 * "Leave without …?" (user s37: a click outside a panel closes it — with a question first when something would be
 * lost): a small wood card over the panel, ✓ = leave, ✕ = stay. Resolves true when the player wants out.
 */
const CSS = `
.askOut { position: fixed; inset: 0; z-index: 70; display: flex; align-items: center; justify-content: center; background: rgba(20,10,3,.45); }
.askOut .card { display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 18px 24px; border-radius: 18px;
  background: linear-gradient(#7a4e2b, #553219); border: 4px solid #2a160a; box-shadow: inset 0 0 0 2px rgba(255,209,102,.45), 0 8px 0 #0007;
  font-family: Title; font-size: 26px; color: #ffd166; text-shadow: 0 3px 0 #2a170b; animation: askPop .18s cubic-bezier(.3,1.6,.5,1); }
.askOut .row { display: flex; gap: 14px; }
.askOut .chip { padding: 6px 18px; line-height: 0; }
@keyframes askPop { from { transform: scale(.6); } to { transform: scale(1); } }
`;
let styled = false;
export function askLeave(q: Key): Promise<boolean> {
  if (!styled) { styled = true; const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); }
  return new Promise((done) => {
    const el = document.createElement('div'); el.className = 'askOut txt';
    el.innerHTML = `<div class="card">${t(q)}<div class="row"><button class="chip" data-v="1" title="✓">${ui('check', 30)}</button><button class="chip" data-v="0" title="✕">${ui('close', 30)}</button></div></div>`;
    const end = (v: boolean) => { el.remove(); removeEventListener('keydown', key, true); done(v); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); end(false); } else if (e.key === 'Enter') { e.preventDefault(); end(true); } };
    el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('[data-v]') as HTMLElement | null;
      if (b) end(b.dataset.v === '1'); else if (e.target === el) end(false);
    });
    addEventListener('keydown', key, true);
    document.body.appendChild(el);
  });
}

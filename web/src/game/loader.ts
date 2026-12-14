import { t } from '../i18n';

/**
 * The loader (user s37: "picking High froze the game for a second, then it loaded — any loading needs a proper loader,
 * everywhere"): a bouncing pig snout + dots on a soft dark veil. Shown while the graphics settings rebuild their shaders
 * (`busy(fn)`), and on every page change / reload (back to the room, farm switch, leave…: `beforeunload`).
 */
const CSS = `
#loader { position: fixed; inset: 0; z-index: 60; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px;
  background: radial-gradient(ellipse at 50% 45%, rgba(60,32,12,.72), rgba(20,10,3,.9)); opacity: 0; pointer-events: none; transition: opacity .18s; }
#loader.show { opacity: 1; pointer-events: auto; cursor: progress; }
#loader .lsn { position: relative; width: 96px; height: 74px; border-radius: 50%; background: radial-gradient(ellipse at 40% 35%, #ffc4d6, #f48fb1 60%, #d9668e);
  border: 5px solid #3b2412; box-shadow: 0 8px 0 rgba(0,0,0,.35), inset 0 -6px 0 rgba(160,50,90,.35); animation: lsnHop .7s cubic-bezier(.4,0,.6,1) infinite; transform-origin: 50% 100%; }
#loader .lsn::before, #loader .lsn::after { content: ''; position: absolute; top: 24px; width: 16px; height: 24px; border-radius: 50%; background: #5a1f33; border: 3px solid #3b2412;
  animation: lsnSniff .7s ease-in-out infinite; }
#loader .lsn::before { left: 22px; } #loader .lsn::after { right: 22px; }
#loader .lsh { width: 84px; height: 12px; border-radius: 50%; background: rgba(0,0,0,.4); margin-top: -10px; animation: lsnShadow .7s cubic-bezier(.4,0,.6,1) infinite; }
#loader .ldots { display: flex; gap: 9px; }
#loader .ldots i { width: 12px; height: 12px; border-radius: 50%; background: var(--gold, #ffd166); border: 2px solid #3b2412; animation: lDot 1s ease-in-out infinite; }
#loader .ldots i:nth-child(2) { animation-delay: .15s; } #loader .ldots i:nth-child(3) { animation-delay: .3s; }
#loader .lw { font-family: Title, sans-serif; font-size: 26px; color: var(--gold, #ffd166); text-shadow: 0 3px 0 #2a170b; }
@keyframes lsnHop { 0%, 100% { transform: translateY(0) scale(1.08, .9); } 45% { transform: translateY(-34px) scale(.95, 1.06); } 55% { transform: translateY(-34px) scale(.95, 1.06); } }
@keyframes lsnShadow { 0%, 100% { transform: scale(1); opacity: .9; } 50% { transform: scale(.6); opacity: .45; } }
@keyframes lsnSniff { 0%, 100% { transform: scaleY(1); } 50% { transform: scaleY(.7); } }
@keyframes lDot { 0%, 100% { transform: translateY(0); opacity: .45; } 40% { transform: translateY(-7px); opacity: 1; } }
`;

let el: HTMLElement | null = null;
let shownAt = 0;
let depth = 0;

function make() {
  if (el) return el;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  el = document.createElement('div'); el.id = 'loader';
  el.innerHTML = `<div class="lsn"></div><div class="lsh"></div><div class="lw"></div><div class="ldots"><i></i><i></i><i></i></div>`;
  document.body.appendChild(el);
  return el;
}

export function showLoader() {
  const e = make();
  e.querySelector('.lw')!.textContent = t('title.loading');
  if (!e.classList.contains('show')) shownAt = performance.now();
  e.classList.add('show');
}
export function hideLoader() { el?.classList.remove('show'); }

/** Wait until the browser has painted (the loader is on screen before a blocking job starts). */
export const painted = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

/** Show the loader, let it paint, run the job (sync or async), let the next frames render (shaders compile there), hide. */
export async function busy(job: () => unknown | Promise<unknown>, minMs = 350) {
  depth++;
  showLoader();
  await painted();
  try { await job(); } catch (e) { console.warn('loader job', e); }
  await painted();
  const left = minMs - (performance.now() - shownAt);
  if (left > 0) await new Promise((r) => setTimeout(r, left));
  if (--depth === 0) hideLoader();
}

/** Any page change (reload into the room, a farm switch, leaving…) shows it until the next page takes over. */
export function installLoader() {
  addEventListener('beforeunload', () => showLoader());
  addEventListener('pageshow', (e) => { if ((e as PageTransitionEvent).persisted) hideLoader(); });
}

// Records where people go and where they stop. Never records what they wrote to the AI.
import { state } from './state.js';
import { demo } from './api.js';

const IDLE_MS = 60000;
let queue = [], screen = '', since = Date.now(), idleTimer, onIdle = () => {};

export function track(type, data = {}) {
  if (demo) return;
  queue.push({ type, ts: Date.now(), screen, data });
  if (queue.length >= 12) flush();
}
export function enterScreen(name) {
  if (screen) track('step_done', { ms: Date.now() - since });
  screen = name; since = Date.now();
  track('screen'); armIdle();
}
export function whenIdle(fn) { onIdle = fn; }

let idleSent = '';
function armIdle() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (document.hidden) return;
    if (idleSent !== screen + since) { idleSent = screen + since; track('idle'); flush(); }
    onIdle();
  }, IDLE_MS);
}
for (const ev of ['pointerdown', 'keydown', 'scroll']) addEventListener(ev, armIdle, { passive: true });

export function flush() {
  if (!queue.length || demo) return;
  const events = queue.splice(0, 50);
  fetch('/api/events', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ learnerId: state.id, events }) })
    .catch(() => { queue = [...events, ...queue].slice(-200); });
}
setInterval(flush, 10000);
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

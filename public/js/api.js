import { state } from './state.js';

export const demo = Boolean(globalThis.ALAI_DEMO);

export async function post(path, body) {
  if (demo) throw new Error('demo');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 25000);
  try {
    const r = await fetch(`/api/${path}`, { method: 'POST', signal: ctl.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ learnerId: state.id, ...body }) });
    if (!r.ok) throw new Error(String(r.status));
    return await r.json();
  } finally { clearTimeout(timer); }
}
export const config = () => (demo ? Promise.resolve({}) : fetch('/api/config').then((r) => r.json()).catch(() => ({})));

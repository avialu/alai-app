import { post } from './api.js';

const KEY = 'alai.v1';
const fresh = () => ({ id: crypto.randomUUID(), lang: 'he', onboarded: false, profile: {}, done: {}, stats: {}, skipped: {}, external: 0, size: 0, linked: false });

function load() {
  try {
    const s = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || '{}') };
    delete s.profile.tone; delete s.profile.favorite_app; // no longer asked
    return s;
  } catch { return fresh(); }
}
export const state = load();

let timer;
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode: progress lasts for this visit */ }
  clearTimeout(timer);
  timer = setTimeout(() => post('state', { state: shared() }).catch(() => {}), 800);
}
export function shared() { const { id, ...rest } = state; return rest; }

// Merge progress from another device that uses the same Google account.
export function adopt(id, remote) {
  state.done = { ...(remote.done || {}), ...state.done };
  state.stats = { ...(remote.stats || {}), ...state.stats }; state.skipped = { ...(remote.skipped || {}), ...state.skipped };
  state.external = Math.max(state.external, remote.external || 0);
  if (!state.onboarded && remote.onboarded) { state.profile = remote.profile || {}; state.size = remote.size || 0; state.onboarded = true; }
  state.id = id; state.linked = true;
  save();
}

// Levels are 0-based. Level 3 (advanced) is not open yet.
// The core of level 1. Practice lessons come on top of these.
export const LEVEL_ONE = ['ai_what', 'ai_trust', 'ai_private', 'ai_open'];
export const LEVEL_TWO = ['ai_ask', 'ai_sources', 'ai_safe'];

export function level() {
  const all = (ids) => ids.every((id) => state.done[id]);
  if (!all(LEVEL_ONE)) return 0;
  return all(LEVEL_TWO) ? 2 : 1;
}

// How a lesson went, so the app can suggest a review or a faster path.
export function pace(id) {
  const s = state.stats?.[id];
  if (!s) return 'none';
  if (s.wrong >= 2 || s.help >= 2) return 'hard';
  return s.wrong === 0 && !s.help ? 'smooth' : 'ok';
}
export function note(id, field) {
  state.stats ||= {}; const s = (state.stats[id] ||= { right: 0, wrong: 0, help: 0 });
  s[field] += 1; save();
}

import test from 'node:test';
import assert from 'node:assert/strict';

const store = {};
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
globalThis.fetch = async () => Response.json({ ok: true });
const { state, adopt } = await import('../public/js/state.js');

test('a new device takes the profile and lessons of the Google account', () => {
  adopt('acc', { onboarded: true, size: 1, profile: { gender: 'f' }, done: { ai_trust: 5 }, external: 2 });
  assert.equal(state.id, 'acc'); assert.equal(state.onboarded, true); assert.equal(state.profile.gender, 'f'); assert.equal(state.size, 1); assert.deepEqual(state.done, { ai_trust: 5 });
});
test('a device with its own progress keeps its answers and merges lessons', () => {
  Object.assign(state, { profile: { gender: 'm' }, done: { ai_how: 1 } });
  adopt('acc', { onboarded: true, profile: { gender: 'f' }, done: { ai_trust: 5 } });
  assert.equal(state.profile.gender, 'm'); assert.deepEqual(Object.keys(state.done).sort(), ['ai_how', 'ai_trust']);
});
test('levels follow the core lessons of each level, not a count', async () => {
  const { level } = await import('../public/js/state.js');
  Object.assign(state, { profile: {}, done: { work_email: 1, home_song: 1, ai_how: 1, home_letter: 1, home_trip: 1, work_quotes: 1, work_summary: 1 } });
  assert.equal(level(), 0, 'seven practice lessons are not enough');
  Object.assign(state.done, { ai_what: 1, ai_trust: 1, ai_private: 1, ai_open: 1 });
  assert.equal(level(), 1);
  Object.assign(state.done, { ai_ask: 1, ai_sources: 1, ai_safe: 1 });
  assert.equal(level(), 2);
});
test('pace: two mistakes or two help requests mean a review; none means smooth', async () => {
  const { pace, note } = await import('../public/js/state.js');
  state.stats = {};
  assert.equal(pace('x'), 'none');
  note('x', 'right'); assert.equal(pace('x'), 'smooth');
  note('x', 'wrong'); assert.equal(pace('x'), 'ok');
  note('x', 'wrong'); assert.equal(pace('x'), 'hard');
  note('y', 'help'); note('y', 'help'); assert.equal(pace('y'), 'hard');
});

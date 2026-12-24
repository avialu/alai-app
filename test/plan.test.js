import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

globalThis.localStorage = { getItem: () => null, setItem: () => {} };
globalThis.fetch = async () => Response.json({ ok: true });
const { state, LEVEL_ONE, LEVEL_TWO } = await import('../public/js/state.js');
const { order, nextLesson, reviewLesson, offerCheck, lessons } = await import('../public/js/plan.js');
const learner = (x = {}) => Object.assign(state, { profile: {}, done: {}, stats: {}, review: null, checked: {} }, x);
const done = (...ids) => Object.fromEntries(ids.map((id) => [id, 1]));

test('everyone starts with getting to know ALAI, then a lesson from their own world', () => {
  learner(); assert.deepEqual(order().slice(0, 2), ['intro_app', 'home_letter']);
  learner({ profile: { work: 'working' } }); assert.deepEqual(order().slice(0, 2), ['intro_app', 'work_email']);
  learner({ profile: { work: 'retired', interests: ['cooking'] } }); assert.equal(lessons()[order()[1]].interest, 'cooking');
});
test('every lesson is suggested once, and work lessons only to people who work', () => {
  learner({ profile: { work: 'both', interests: ['trips', 'songs'] } });
  assert.deepEqual([...order()].sort(), Object.keys(lessons()).sort());
  learner({ profile: { work: 'retired' } });
  assert.ok(order().every((id) => lessons()[id].group !== 'work'));
});
test('the next lesson skips finished ones, and ends with a task of their own', () => {
  learner({ done: done('intro_app') }); assert.equal(nextLesson(), 'home_letter');
  learner({ done: done(...Object.keys(lessons())) }); assert.equal(nextLesson(), 'free_task');
});
test('a hard lesson is suggested again only while it is marked for review', () => {
  learner({ review: 'ai_trust', stats: { ai_trust: { right: 0, wrong: 2, help: 0 } } }); assert.equal(reviewLesson(), 'ai_trust');
  state.stats.ai_trust.wrong = 0; assert.equal(reviewLesson(), null);
  learner({ review: 'gone' }); assert.ok(!reviewLesson());
});
test('the shortcut is offered to people who likely know the basics, once per level', () => {
  learner({ profile: { experience: 'never', age: '65-74' } }); assert.equal(offerCheck(), null);
  learner({ profile: { experience: 'uses' } }); assert.equal(offerCheck(), 1);
  state.checked = { 1: 5 }; assert.equal(offerCheck(), null);
  const smooth = { right: 1, wrong: 0, help: 0 };
  learner({ done: done('intro_app', 'ai_what'), stats: { intro_app: smooth, ai_what: smooth } }); assert.equal(offerCheck(), 1);
  learner({ profile: { experience: 'uses' }, done: done(...LEVEL_ONE, ...LEVEL_TWO) }); assert.equal(offerCheck(), null);
});

const root = new URL('../public/', import.meta.url), read = (path) => readFileSync(new URL(path, root), 'utf8');
test('the page asks for every file the app imports, and only for those', () => {
  const found = new Set(), visit = (path) => {
    for (const [, from] of read(path).matchAll(/from '(.+?)'/g)) { const next = new URL(from, new URL(path, root)).href.slice(root.href.length); if (!found.has(next)) { found.add(next); visit(next); } }
  };
  visit('js/app.js');
  assert.deepEqual([...read('index.html').matchAll(/modulepreload" href="(.+?)"/g)].map((x) => x[1]).sort(), [...found].sort());
});
test('every text the screens ask for exists, and none is left over', async () => {
  const { default: he } = await import('../public/locales/he.js');
  const code = readdirSync(new URL('js/', root)).map((f) => read(`js/${f}`)).join('\n');
  for (const [, id] of code.matchAll(/\bt\('(\w+)'/g)) assert.ok(id in he.ui, `missing: ${id}`);
  const built = /^(tab|group|decide)_/; // names put together in the code
  for (const id of Object.keys(he.ui)) assert.ok(built.test(id) || new RegExp(`\\b${id}\\b`).test(code), `not used: ${id}`);
});

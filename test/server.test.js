// The whole server against a real SQLite database with the real migrations.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/worker.js';

function database() {
  const db = new DatabaseSync(':memory:');
  const dir = new URL('../migrations/', import.meta.url);
  for (const f of readdirSync(dir).sort()) db.exec(readFileSync(new URL(f, dir), 'utf8'));
  const statement = (sql, values = []) => ({
    bind: (...v) => statement(sql, v),
    first: async () => db.prepare(sql).get(...values) ?? null,
    run: async () => { db.prepare(sql).run(...values); },
    all: async () => ({ results: db.prepare(sql).all(...values) }),
  });
  return { db, prepare: (sql) => statement(sql), batch: async (list) => { const out = []; for (const s of list) out.push(await s.all()); return out; } };
}
const setup = () => {
  const env = { DB: database(), ADMIN_KEY: 'k', OWNER_EMAILS: 'me@example.com', GOOGLE_CLIENT_ID: 'client' };
  const send = (path, body) => worker.fetch(new Request(`https://x/api/${path}`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }), env);
  const admin = () => worker.fetch(new Request('https://x/api/admin', { headers: { 'x-admin-key': 'k' } }), env);
  return { env, send, admin };
};

// Google's side: a key of our own, served in place of Google's keys.
const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k' };
globalThis.fetch = async () => Response.json({ keys: [jwk] });
async function credential(claims) {
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const body = `${enc({ alg: 'RS256', kid: 'k' })}.${enc({ aud: 'client', iss: 'https://accounts.google.com', exp: Date.now() / 1000 + 60, ...claims })}`;
  return `${body}.${Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(body))).toString('base64url')}`;
}
const id = () => crypto.randomUUID();
const huge = { profile: { occupation: 'x'.repeat(13000) } };

test('progress and events reach the tracking page, without the device secret', async () => {
  const { send, admin } = setup(), learnerId = id();
  assert.equal((await send('state', { learnerId, state: { done: { ai_what: 1 } } })).status, 200);
  await send('events', { learnerId, events: [{ type: 'screen', screen: 'home', ts: 5 }, { type: 'unknown' }] });
  const text = await (await admin()).text(), { learners, events } = JSON.parse(text);
  assert.deepEqual(learners[0].state, { done: { ai_what: 1 } });
  assert.deepEqual(events.map((e) => e.type), ['screen']);
  assert.ok(!text.includes(learnerId));
});
test('a second device with the same Google account gets the progress of the first', async () => {
  const { send, admin } = setup(), phone = id(), computer = id();
  const google = { sub: '1', name: 'Dana', email: 'dana@example.com' };
  await send('google', { learnerId: phone, credential: await credential(google), state: { done: { ai_what: 1 } } });
  await send('events', { learnerId: computer, events: [{ type: 'start' }] });
  const linked = await (await send('google', { learnerId: computer, credential: await credential(google), state: {} })).json();
  assert.deepEqual(linked, { learnerId: phone, state: { done: { ai_what: 1 } } });
  const { learners, events } = await (await admin()).json();
  assert.equal(learners.length, 1); assert.equal(learners[0].email, 'dana@example.com'); assert.equal(events[0].learner_id, phone.slice(0, 8));
});
test('a state that is too large is refused, never cut', async () => {
  const { env, send } = setup(), learnerId = id();
  assert.equal((await send('state', { learnerId, state: huge })).status, 413);
  assert.equal((await send('google', { learnerId, credential: await credential({ sub: '1' }), state: huge })).status, 413);
  assert.equal(env.DB.db.prepare('SELECT count(*) AS n FROM learners').get().n, 0);
});
test('a broken row does not take down the tracking page or the sign-in of that learner', async () => {
  const { env, send, admin } = setup(), learnerId = id();
  env.DB.db.prepare("INSERT INTO learners (id, google_sub, state, created_at, updated_at) VALUES (?, '1', '{\"cut', 1, 1)").run(learnerId);
  env.DB.db.prepare("INSERT INTO events (learner_id, ts, type, screen, data) VALUES (?, 1, 'quiz', 'home', '{\"cut')").run(learnerId);
  assert.equal((await admin()).status, 200);
  assert.deepEqual(await (await send('google', { learnerId: id(), credential: await credential({ sub: '1' }), state: {} })).json(), { learnerId, state: {} });
});
test('bad requests are refused', async () => {
  const { send } = setup(), learnerId = id();
  assert.equal((await send('state', 'not json')).status, 400);
  assert.equal((await send('state', { learnerId: 'short', state: {} })).status, 400);
  assert.equal((await send('google', { learnerId, credential: 'a.b.c', state: {} })).status, 401);
  assert.equal((await send('events', { learnerId, events: [{ type: 'screen', data: { x: 'y'.repeat(50000) } }] })).status, 413);
});

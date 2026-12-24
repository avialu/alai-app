import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyGoogleToken } from '../src/google.js';
import worker, { networkOf, adminDenied } from '../src/worker.js';
import he from '../public/locales/he.js';
import { fill, setGender } from '../public/js/i18n.js';

const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
async function token(claims, pair) {
  const body = `${enc({ alg: 'RS256', kid: 'k' })}.${enc(claims)}`;
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(body));
  return `${body}.${Buffer.from(sig).toString('base64url')}`;
}
test('google tokens: accepts a valid one, rejects the rest', async () => {
  const gen = () => crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const pair = await gen(), other = await gen();
  const keys = async () => [{ ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k' }];
  const good = { aud: 'me', iss: 'https://accounts.google.com', sub: '1', exp: Date.now() / 1000 + 60 };
  assert.equal((await verifyGoogleToken(await token(good, pair), 'me', keys)).sub, '1');
  for (const [claims, p] of [[{ ...good, aud: 'x' }, pair], [{ ...good, iss: 'x' }, pair], [{ ...good, exp: 1 }, pair], [{ ...good, exp: undefined }, pair], [good, other]])
    await assert.rejects(async () => verifyGoogleToken(await token(claims, p), 'me', keys));
});
test('all text resolves in both forms', () => {
  const walk = (v, path) => {
    if (typeof v === 'string') for (const g of ['m', 'f']) { setGender(g); assert.ok(!/[{}|]/.test(fill(v).replace(/\{(n|name|total|hint|names|search|maker)\}/g, '')), `${path}: ${fill(v)}`); }
    else if (v instanceof RegExp) return; else if (v && typeof v === 'object') for (const k in v) walk(v[k], `${path}.${k}`);
  };
  walk(he, 'he');
});
test('every lesson is complete', () => {
  for (const [id, l] of Object.entries(he.lessons)) {
    assert.ok(l.title && l.intro && l.takeaway && l.explain.length, id);
    if (l.setup) assert.ok(he.setup && he.apps, id); else if (l.rounds) l.rounds.forEach((r) => assert.equal(r.options.filter((o) => o[1]).length, 1, id)); else { assert.ok(l.variants.general && l.check.length, id); if (id !== 'free_task') for (const v of Object.values(l.variants)) assert.ok(v.message && v.fallback, id); }
    if (l.quiz) assert.equal(l.quiz.options.filter((o) => o[1]).length, 1, id);
  }
});
test('every app in the setup lesson has store details and a site', () => {
  for (const id of Object.keys(he.external)) assert.ok(he.apps[id]?.search && he.apps[id]?.maker, id);
});
test('level checks only skip lessons that exist, and each quiz has one right answer', () => {
  for (const [n, c] of Object.entries(he.checks)) {
    for (const id of [...c.marks, c.app].filter(Boolean)) assert.ok(he.lessons[id], `${n}: ${id}`);
    c.rounds.filter((r) => !r.app).forEach((r) => assert.equal(r.options.filter((o) => o[1]).length, 1, n));
  }
});

// The few statements the limits use, over a Map.
function limitsDb() {
  const rows = new Map();
  const run = (sql, [day, who, limit]) => {
    const k = `${day} ${who}`, n = rows.get(k) || 0;
    if (sql.startsWith('INSERT')) { if (n >= limit) return null; rows.set(k, n + 1); return { count: n + 1 }; }
    if (sql.startsWith('UPDATE')) rows.set(k, n - 1);
    if (sql.startsWith('DELETE')) for (const x of rows.keys()) if (x.split(' ')[0] < day && /^admin:/.test(x.split(' ')[1])) rows.delete(x);
    return null;
  };
  return { rows, prepare: (sql) => ({ bind: (...v) => ({ first: async () => run(sql, v), run: async () => run(sql, v) }) }) };
}
const from = (ip, headers = {}) => new Request('https://x/', { headers: { 'cf-connecting-ip': ip, ...headers } });

test('the server has no AI to call', async () => {
  for (const path of ['practice', 'help', 'review', 'ideas']) {
    const body = JSON.stringify({ learnerId: crypto.randomUUID(), text: 'x' });
    assert.equal((await worker.fetch(new Request(`https://x/api/${path}`, { method: 'POST', body }), {})).status, 404);
  }
});
test('network codes of earlier days are deleted when the owner signs in', async () => {
  const env = { DB: limitsDb(), ADMIN_KEY: 'k' };
  for (const k of ['2020-01-01T10 admin:a', '2020-01-01 all']) env.DB.rows.set(k, 5);
  assert.equal(await adminDenied(from('1.1.1.1', { 'x-admin-key': 'k' }), env), null);
  assert.deepEqual([...env.DB.rows.keys()].filter((k) => k.startsWith('2020')), ['2020-01-01 all']);
});
test('tracking password: ten wrong tries lock that network only, right ones are not counted', async () => {
  const env = { DB: limitsDb(), ADMIN_KEY: 'k' };
  const go = async (ip, key) => (await adminDenied(from(ip, { 'x-admin-key': key }), env))?.status || 200;
  for (let i = 0; i < 15; i++) assert.equal(await go('1.1.1.1', 'k'), 200);
  for (let i = 0; i < 10; i++) assert.equal(await go('1.1.1.1', 'bad'), 403);
  assert.equal(await go('1.1.1.1', 'k'), 429);
  assert.equal(await go('2.2.2.2', 'k'), 200);
});
test('an IPv6 block counts as one network', () => {
  assert.equal(networkOf('1.2.3.4'), '1.2.3.4');
  assert.equal(networkOf('2a0d:6fc0:0010:5::1'), networkOf('2A0D:6fc0:10:5:aaaa:bbbb:cccc:dddd'));
  assert.notEqual(networkOf('2a0d:6fc0:10:5::1'), networkOf('2a0d:6fc0:10:6::1'));
  assert.equal(networkOf('::1'), '0:0:0:0');
});

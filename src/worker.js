import { verifyGoogleToken } from './google.js';

const ADMIN_TRIES_PER_HOUR = 10;
// Database rows that one device, and one network, may write in a day. The free plan allows 100,000 a day for everyone together.
// A learner who does five lessons writes about 1,000, so a class of 25 on one network still fits.
const DEVICE_ROWS = 5000, NETWORK_ROWS = 30000;
const MAX_BODY = 40000, MAX_STATE = 12000;
const EVENT_TYPES = ['start', 'screen', 'step_done', 'back', 'idle', 'help_open', 'help_result', 'decision', 'quiz', 'external', 'lesson_done', 'speech', 'setting', 'question_sent', 'google_linked', 'check'];

const reply = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const clip = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const parse = (s) => { try { return JSON.parse(s) || {}; } catch { return {}; } };
const validId = (v) => typeof v === 'string' && /^[0-9a-f-]{36}$/.test(v);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    const route = `${request.method} ${url.pathname}`;
    try {
      if (route === 'GET /api/config') return reply({ googleClientId: env.GOOGLE_CLIENT_ID || '' });
      if (route === 'GET /api/admin') return await admin(request, env);
      if (request.method !== 'POST') return reply({ error: 'not_found' }, 404);
      if (Number(request.headers.get('content-length') || 0) > MAX_BODY) return reply({ error: 'too_large' }, 413);
      const text = await request.text();
      if (text.length > MAX_BODY) return reply({ error: 'too_large' }, 413); // the declared size can be missing or wrong
      const body = parse(text);
      if (!validId(body.learnerId)) return reply({ error: 'bad_request' }, 400);
      switch (url.pathname) {
        case '/api/events': return await saveEvents(body, env, request);
        case '/api/state': return await saveState(body, env, request);
        case '/api/google': return await linkGoogle(body, env);
      }
      return reply({ error: 'not_found' }, 404);
    } catch (e) {
      console.error(route, e?.message);
      return reply({ error: 'server' }, 500);
    }
  },
};

// ---------- Limits. Kept in ai_usage, a table from when the server ran an AI ----------
// Counts n uses, unless they pass the limit. Returns the new count, or 0 when refused.
async function take(env, period, who, limit, n = 1) {
  const row = await env.DB.prepare('INSERT INTO ai_usage (day, who, count) VALUES (?1, ?2, ?4) ON CONFLICT (day, who) DO UPDATE SET count = count + ?4 WHERE count + ?4 <= ?3 RETURNING count')
    .bind(period, who, limit, n).first();
  return row?.count || 0;
}
// Password tries and saves of earlier days.
const clearOldCounts = (env, today) => env.DB.prepare("DELETE FROM ai_usage WHERE day < ? AND (who LIKE 'admin:%' OR who LIKE 'device:%' OR who LIKE 'network:%')").bind(today).run();

// Keeps one sender from using up the day's free quota. A new device id is easy to make up, so the network is counted too.
async function tooMuch(request, env, learnerId, rows) {
  const today = new Date().toISOString().slice(0, 10), device = `device:${learnerId}`, n = rows + 2; // the two counters are rows as well
  // Only a read, so that a device that is over its limit does not use up the share of its neighbours.
  const used = await env.DB.prepare('SELECT count FROM ai_usage WHERE day = ? AND who = ?').bind(today, device).first();
  if ((used?.count || 0) + n > DEVICE_ROWS) return true;
  const network = await take(env, today, `network:${await networkCode(request, env, today)}`, NETWORK_ROWS, n);
  if (!network) return true;
  if (network === n) await clearOldCounts(env, today); // the first save of the day from this network
  return !(await take(env, today, device, DEVICE_ROWS, n));
}

// An IPv6 home or phone gets a whole /64 block, so the block counts as one network.
export function networkOf(ip) {
  if (!ip.includes(':') || ip.includes('.')) return ip;
  const [head, tail] = ip.toLowerCase().split('::');
  const a = head ? head.split(':') : [], b = tail ? tail.split(':') : [];
  const full = tail === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return full.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':');
}

// The address itself is never stored, only a keyed code that changes every day.
async function networkCode(request, env, day) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(`network:${env.ADMIN_KEY || ''}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const code = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`${day} ${networkOf(request.headers.get('cf-connecting-ip') || 'unknown')}`)));
  return [...code.slice(0, 16)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

// ---------- Progress and events ----------
const UPSERT = `INSERT INTO learners (id, state, created_at, updated_at) VALUES (?1, ?2, ?3, ?3)
  ON CONFLICT (id) DO UPDATE SET state = ?2, updated_at = ?3`;

async function saveState({ learnerId, state }, env, request) {
  const s = JSON.stringify(state || {});
  if (s.length > MAX_STATE) return reply({ error: 'too_large' }, 413);
  if (await tooMuch(request, env, learnerId, 1)) return reply({ error: 'too_much' }, 429);
  await env.DB.prepare(UPSERT).bind(learnerId, s, Date.now()).run();
  return reply({ ok: true });
}

async function saveEvents({ learnerId, events }, env, request) {
  const rows = (Array.isArray(events) ? events : []).slice(0, 50).filter((e) => EVENT_TYPES.includes(e?.type));
  if (!rows.length) return reply({ ok: true });
  if (await tooMuch(request, env, learnerId, rows.length * 2)) return reply({ error: 'too_much' }, 429); // each event is also written to the index
  const now = Date.now();
  const q = env.DB.prepare('INSERT INTO events (learner_id, ts, type, screen, data) VALUES (?, ?, ?, ?, ?)');
  await env.DB.batch(rows.map((e) => q.bind(learnerId, Math.min(Number(e.ts) || now, now), e.type, clip(e.screen, 80), JSON.stringify(e.data || {}).slice(0, 1200))));
  return reply({ ok: true });
}

// Links this device to a Google account. If the account already has a learner, the device adopts it.
async function linkGoogle({ learnerId, credential, state }, env) {
  const s = JSON.stringify(state || {});
  if (s.length > MAX_STATE) return reply({ error: 'too_large' }, 413);
  let claims;
  try { claims = await verifyGoogleToken(credential, env.GOOGLE_CLIENT_ID); } catch { return reply({ error: 'google' }, 401); }
  const found = await env.DB.prepare('SELECT id, state FROM learners WHERE google_sub = ?').bind(claims.sub).first();
  if (found) {
    // Move this device's history to the account, unless the device already belongs to another account.
    const device = await env.DB.prepare('SELECT google_sub FROM learners WHERE id = ?').bind(learnerId).first();
    if (found.id !== learnerId && !device?.google_sub) await env.DB.batch([
      env.DB.prepare('UPDATE events SET learner_id = ? WHERE learner_id = ?').bind(found.id, learnerId),
      env.DB.prepare('DELETE FROM learners WHERE id = ?').bind(learnerId),
    ]);
    await saveIdentity(found.id, claims, env);
    return reply({ learnerId: found.id, state: parse(found.state) });
  }
  // A device that belongs to another Google account gets a fresh learner.
  const mine = await env.DB.prepare('SELECT google_sub FROM learners WHERE id = ?').bind(learnerId).first();
  const id = mine?.google_sub ? crypto.randomUUID() : learnerId;
  await env.DB.prepare(UPSERT).bind(id, s, Date.now()).run();
  await env.DB.prepare('UPDATE learners SET google_sub = ? WHERE id = ?').bind(claims.sub, id).run();
  await saveIdentity(id, claims, env);
  return reply({ learnerId: id, state: state || {} });
}
// Only the name and email, so the owner can tell learners apart. Not the photo.
const saveIdentity = (id, claims, env) => env.DB.prepare('UPDATE learners SET name = ?, email = ? WHERE id = ?')
  .bind(clip(claims.name, 100) || null, clip(claims.email, 200) || null, id).run();

// ---------- Admin ----------
async function sameKey(a, b) {
  const h = (s) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  const [x, y] = (await Promise.all([h(a), h(b)])).map((d) => new Uint8Array(d));
  return x.reduce((acc, v, i) => acc | (v ^ y[i]), 0) === 0;
}

async function isAdmin(request, env) {
  const given = request.headers.get('x-admin-key') || '';
  return !!env.ADMIN_KEY && (await sameKey(given, env.ADMIN_KEY));
}

// Every try is counted before the password is checked, and a right password gives the try back.
export async function adminDenied(request, env) {
  const now = new Date().toISOString(), hour = now.slice(0, 13);
  const who = `admin:${await networkCode(request, env, now.slice(0, 10))}`;
  if (!(await take(env, hour, who, ADMIN_TRIES_PER_HOUR))) return reply({ error: 'too_many_tries' }, 429);
  if (!(await isAdmin(request, env))) return reply({ error: 'forbidden' }, 403);
  await env.DB.prepare('UPDATE ai_usage SET count = count - 1 WHERE day = ? AND who = ?').bind(hour, who).run();
  await clearOldCounts(env, now.slice(0, 10));
  return null;
}

async function admin(request, env) {
  const denied = await adminDenied(request, env);
  if (denied) return denied;
  const [l, e] = await env.DB.batch([
    env.DB.prepare('SELECT id, google_sub IS NOT NULL AS google, name, email, state, created_at, updated_at FROM learners ORDER BY updated_at DESC LIMIT 50'),
    env.DB.prepare('SELECT learner_id, ts, type, screen, data FROM events ORDER BY id DESC LIMIT 4000'),
  ]);
  // The learner id is a device secret, so the admin page only gets a short alias.
  const alias = (id) => id.slice(0, 8);
  // The owner's own accounts (OWNER_EMAILS, comma separated) are always test runs.
  const owners = (env.OWNER_EMAILS || '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean);
  return reply({
    learners: l.results.map((r) => ({ ...r, id: alias(r.id), tester: owners.includes((r.email || '').toLowerCase()) ? 1 : 0, state: parse(r.state) })),
    events: e.results.reverse().map((r) => ({ ...r, learner_id: alias(r.learner_id), data: parse(r.data) })),
  });
}

// Verifies a Google Identity Services ID token (RS256) and returns its claims.
const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const json = (s) => JSON.parse(new TextDecoder().decode(b64(s)));

export async function verifyGoogleToken(token, clientId, getKeys = fetchKeys, now = Date.now()) {
  const parts = String(token).split('.');
  if (!clientId || parts.length !== 3) throw new Error('bad token');
  const header = json(parts[0]);
  const claims = json(parts[1]);
  if (header.alg !== 'RS256') throw new Error('bad alg');
  const jwk = (await getKeys()).find((k) => k.kid === header.kid);
  if (!jwk) throw new Error('unknown key');
  const alg = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e }, alg, false, ['verify']);
  const ok = await crypto.subtle.verify(alg, key, b64(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  if (!ok) throw new Error('bad signature');
  if (claims.aud !== clientId) throw new Error('bad audience');
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss)) throw new Error('bad issuer');
  if (!(claims.exp * 1000 >= now)) throw new Error('expired');
  return claims;
}

async function fetchKeys() {
  const r = await fetch('https://www.googleapis.com/oauth2/v3/certs', { cf: { cacheTtl: 3600, cacheEverything: true } });
  return (await r.json()).keys;
}

/* The shelf of the lane book: a small Cloudflare Worker ("treadrive-lanes") in front of a bucket of its own ("treadrive-lanes").
   Anybody may read: it is public map data, © OpenStreetMap contributors, ODbL. Only the monthly run of this repository's own workflow may write (.github/workflows/lanes.yml, lanebook.py).
   No key exists: GitHub signs a pass for each run, good for a few minutes, and the signature, the repository, the workflow and the branch are checked here. It works the same when the repository is private. */
const ISSUER = 'https://token.actions.githubusercontent.com', AUD = 'treadrive-lanes';
const OWNER = '65377317', REPO = 'akiymoney/Tread', FLOW = REPO + '/.github/workflows/lanes.yml@refs/heads/main';
const SQUARE = /^\/([a-z]{3,13})\/(-?\d{1,2}\.[05]_-?\d{1,3}\.[05]\.json\.gz|index\.json)$/, BIGGEST = 8e6;
let keys = null, till = 0;

const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const json = s => JSON.parse(new TextDecoder().decode(bytes(s)));
const no = (code, text) => new Response(text + '\n', { status: code });

async function may(request) {
  const P = (request.headers.get('Authorization') || '').replace(/^Bearer /, '').split('.');
  if (P.length !== 3) return false;
  try {
    const head = json(P[0]), c = json(P[1]), now = Date.now() / 1000;
    if (head.alg !== 'RS256' || c.iss !== ISSUER || c.aud !== AUD || !(c.exp > now) || !(c.nbf === undefined || c.nbf <= now + 55)) return false;
    if (String(c.repository_owner_id) !== OWNER || c.repository !== REPO || c.ref !== 'refs/heads/main' || c.workflow_ref !== FLOW) return false;
    if (!keys || Date.now() > till) {
      const r = await fetch(ISSUER + '/.well-known/jwks');
      if (!r.ok) return false;
      keys = (await r.json()).keys; till = Date.now() + 3600e3;
    }
    const k = keys.find(k => k.kid === head.kid && k.kty === 'RSA');
    if (!k) { keys = null; return false; }
    const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: k.n, e: k.e }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, bytes(P[2]), new TextEncoder().encode(P[0] + '.' + P[1]));
  } catch (e) { return false; }
}

/* the list of all squares, put together from the lists of the parts: {built, cells: {square: [part, ...]}} */
async function list(env) {
  const out = { built: '', cells: {} }, all = await env.BOOK.list({ prefix: 'list/' });
  for (const o of all.objects) {
    const got = await env.BOOK.get(o.key), part = o.key.slice(5, -5);
    if (!got) continue;
    const j = await got.json();
    if (j.built > out.built) out.built = j.built;
    for (const sq of j.cells) (out.cells[sq] = out.cells[sq] || []).push(part);
  }
  return Response.json(out, { headers: { 'Cache-Control': 'public, max-age=610' } });
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname, m = SQUARE.exec(path);
    if (request.method === 'GET') {
      if (path === '/') return new Response('The lane book of Treadrive: arrows painted on roads.\nContains data from OpenStreetMap, © OpenStreetMap contributors, Open Database License: https://www.openstreetmap.org/copyright\n');
      if (path === '/index.json') return list(env);
      const got = m && m[2] !== 'index.json' && await env.BOOK.get(path.slice(1));
      return got ? new Response(got.body, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'public, max-age=86400' } }) : no(404, 'Not here.');
    }
    if (request.method !== 'PUT') return no(405, 'No.');
    if (!m) return no(400, 'No such place.');
    if (!await may(request)) return no(403, 'Only the lane book itself writes here.');
    const b = await request.arrayBuffer();
    if (!b.byteLength || b.byteLength > BIGGEST) return no(413, 'Too big.');
    await env.BOOK.put(m[2] === 'index.json' ? 'list/' + m[1] + '.json' : path.slice(1), b);
    return new Response('kept\n');
  }
};

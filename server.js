/* Kerala Tourism survey portal. Node 22.13+ and no packages to install.
   node server.js            real database at data/portal.db
   node server.js --demo     separate database filled with sample responses */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const { DatabaseSync } = require('node:sqlite');
const Core = require('./public/core.js'), Templates = require('./public/templates.js');

const DEMO = process.argv.includes('--demo'), PORT = Number(process.env.PORT) || 3000, HOST = process.env.HOST || '127.0.0.1';
const DATA = process.env.DATA_DIR || path.join(__dirname, 'data'), HTTPS = process.env.HTTPS === '1', TRUST_PROXY = process.env.TRUST_PROXY === '1';
fs.mkdirSync(DATA, { recursive: true });
const db = new DatabaseSync(path.join(DATA, DEMO ? 'demo.db' : 'portal.db'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA secure_delete=ON;
CREATE TABLE IF NOT EXISTS surveys(id TEXT PRIMARY KEY, doc TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS responses(id TEXT PRIMARY KEY, sid TEXT NOT NULL, doc TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS responses_sid ON responses(sid);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);`);

const P = s => db.prepare(s), sql = {
  surveys: P('SELECT doc FROM surveys'), survey: P('SELECT doc FROM surveys WHERE id=?'), putS: P('INSERT INTO surveys VALUES(?,?) ON CONFLICT(id) DO UPDATE SET doc=excluded.doc'),
  delS: P('DELETE FROM surveys WHERE id=?'), delRs: P('DELETE FROM responses WHERE sid=?'), rs: P('SELECT doc FROM responses WHERE sid=?'), r: P('SELECT doc FROM responses WHERE id=?'),
  putR: P('INSERT INTO responses VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET doc=excluded.doc'), delR: P('DELETE FROM responses WHERE id=?'),
  meta: P('SELECT value FROM meta WHERE key=?'), putM: P('INSERT INTO meta VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value'),
  sess: P('SELECT expires FROM sessions WHERE token=?'), putSess: P('INSERT INTO sessions VALUES(?,?)'), delSess: P('DELETE FROM sessions WHERE token=? OR expires<?')
};
const doc = row => row && JSON.parse(row.doc);
const store = {
  surveys: () => sql.surveys.all().map(doc), survey: id => doc(sql.survey.get(id)), putSurvey: s => sql.putS.run(s.id, JSON.stringify(s)),
  delSurvey: id => { sql.delRs.run(id); sql.delS.run(id); },
  responses: sid => sql.rs.all(sid).map(doc), response: id => doc(sql.r.get(id)), putResponse: r => sql.putR.run(r.id, r.sid, JSON.stringify(r)), delResponse: id => sql.delR.run(id)
};
const service = Core.createService(store);
if (!sql.meta.get('seeded')) {
  db.exec('BEGIN');
  if (DEMO) { const d = Templates.sample(); d.surveys.forEach(store.putSurvey); d.responses.forEach(store.putResponse); }
  else service.admin.create(Templates.visitor());
  sql.putM.run('seeded', '1'); db.exec('COMMIT');
}

/* ---------- sign in ---------- */
const hash = (pw, salt = crypto.randomBytes(16).toString('hex')) => salt + ':' + crypto.scryptSync(pw, salt, 64).toString('hex');
const matches = (pw, h) => { const [salt, key] = h.split(':'); return crypto.timingSafeEqual(crypto.scryptSync(pw, salt, 64), Buffer.from(key, 'hex')); };
const sha = t => crypto.createHash('sha256').update(t).digest('hex');
let firstPassword = null;
if (process.env.ADMIN_PASSWORD) {
  const old = sql.meta.get('password');
  if (!old || !matches(process.env.ADMIN_PASSWORD, old.value)) { sql.putM.run('password', hash(process.env.ADMIN_PASSWORD)); db.exec('DELETE FROM sessions'); }
} else if (!sql.meta.get('password')) {
  firstPassword = crypto.randomBytes(9).toString('base64url'); sql.putM.run('password', hash(firstPassword));
}
const token = req => (/(?:^|;\s*)ktsid=([\w-]+)/.exec(req.headers.cookie || '') || [])[1];
const signedIn = req => { const t = token(req), s = t && sql.sess.get(sha(t)); return !!s && s.expires > Date.now(); };
const cookie = (v, age) => `ktsid=${v}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${HTTPS ? '; Secure' : ''}`;

/* ---------- limits: failed sign-ins, and visitor calls per address ---------- */
const hits = new Map();
setInterval(() => { const t = Date.now(); for (const [k, v] of hits) if (v.until < t) hits.delete(k); }, 6e4).unref();
function limit(key, max, ms) {
  const t = Date.now(); let h = hits.get(key);
  if (!h || h.until < t) hits.set(key, h = { n: 0, until: t + ms });
  if (++h.n > max) throw Object.assign(new Error('Too many attempts. Please wait a few minutes and try again.'), { status: 429 });
}
const ip = req => TRUST_PROXY && req.headers['x-forwarded-for'] ? req.headers['x-forwarded-for'].split(',').at(-1).trim() : req.socket.remoteAddress;

/* ---------- http ---------- */
const HEAD = {
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
};
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.txt': 'text/plain' };
function send(req, res, code, body, type, extra = {}) {
  const h = { ...HEAD, 'Content-Type': type, ...extra };
  if (body.length > 1400 && /text|json/.test(type) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) { body = zlib.gzipSync(body); h['Content-Encoding'] = 'gzip'; h.Vary = 'Accept-Encoding'; }
  res.writeHead(code, h); res.end(body);
}
const json = (req, res, code, data, extra) => send(req, res, code, Buffer.from(JSON.stringify(data)), 'application/json; charset=utf-8', { 'Cache-Control': 'no-store', ...extra });
function readBody(req) {
  return new Promise((ok, no) => {
    const parts = []; let n = 0;
    req.on('data', c => { n += c.length; if (n > 1e6) { no(Object.assign(new Error('That is too large to save.'), { status: 413 })); req.resume(); parts.length = 0; } else parts.push(c); });
    req.on('end', () => { try { ok(JSON.parse(Buffer.concat(parts).toString() || '[]')); } catch { no(Object.assign(new Error('Bad request.'), { status: 400 })); } });
    req.on('error', no);
  });
}
async function api(req, res, route) {
  if (route === '/api/session' && req.method === 'GET') return json(req, res, 200, { admin: signedIn(req), demo: DEMO });
  if (req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] || '')) return json(req, res, 405, { message: 'Not allowed.' });
  if (req.headers['sec-fetch-site'] && !['same-origin', 'none'].includes(req.headers['sec-fetch-site'])) return json(req, res, 403, { message: 'Not allowed.' });
  const [, , area, name] = route.split('/');
  if (area === 'admin' && !signedIn(req)) return json(req, res, 401, { message: 'Please sign in.' });
  const args = await readBody(req);
  if (route === '/api/login') {
    limit('login ' + ip(req), 10, 15 * 6e4);
    if (!matches(String(args[0] || '').slice(0, 200), sql.meta.get('password').value)) return json(req, res, 401, { message: 'That password is not right.' });
    const t = crypto.randomBytes(32).toString('base64url'), life = args[1] === true ? 30 * 864e5 : 12 * 36e5; // "Remember me" lasts 30 days
    sql.delSess.run('', Date.now()); sql.putSess.run(sha(t), Date.now() + life);
    return json(req, res, 200, true, { 'Set-Cookie': cookie(t, life / 1000) });
  }
  if (route === '/api/logout') { sql.delSess.run(sha(token(req) || ''), Date.now()); return json(req, res, 200, true, { 'Set-Cookie': cookie('', 0) }); }
  if ((area === 'admin' || area === 'visitor') && Object.hasOwn(service[area], name) && Array.isArray(args)) {
    if (area === 'visitor') limit('visit ' + ip(req), 3000, 10 * 6e4); // generous: one airport shares one address
    return json(req, res, 200, service[area][name](...args));
  }
  json(req, res, 404, { message: 'Not found.' });
}
const PUB = path.join(__dirname, 'public');
const server = http.createServer(async (req, res) => {
  try {
    const route = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (route.startsWith('/api/')) return await api(req, res, route);
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(req, res, 405, { message: 'Not allowed.' });
    const file = route === '/' ? 'index.html' : /^\/s\/[\w-]+$/.test(route) ? 'form.html' : route.slice(1), full = path.join(PUB, file);
    if (!full.startsWith(PUB + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) return send(req, res, 404, Buffer.from('Page not found'), 'text/plain');
    send(req, res, 200, fs.readFileSync(full), MIME[path.extname(full)] || 'application/octet-stream', { 'Cache-Control': /vendor|jpg/.test(file) ? 'public, max-age=604800' : 'no-cache' });
  } catch (e) {
    if (!e.status && !(e instanceof URIError)) console.error(e);
    if (!res.headersSent) json(req, res, e.status || (e instanceof URIError ? 400 : 500), { message: e.status ? e.message : 'Something went wrong. Please try again.', errors: e.errors, problems: e.problems });
  }
});
server.listen(PORT, HOST, () => {
  console.log(`Survey portal${DEMO ? ' (sample data)' : ''}: http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  if (firstPassword) console.log(`Admin password (shown once): ${firstPassword}`);
});

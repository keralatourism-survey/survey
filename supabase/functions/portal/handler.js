/* Portal API. Loads what a call needs, runs the shared survey rules (core.js), saves the changes in one transaction. */
const METHODS = {
  visitor: ['get', 'start', 'progress', 'submit'],
  admin: ['list', 'get', 'create', 'save', 'setStatus', 'duplicate', 'remove', 'results', 'removeResponse', 'clearSample']
};
const fail = (message, status) => { throw Object.assign(new Error(message), { status }); };
const sha = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');

export function makeHandler({ sql, getUser, origins, Core }) {
  async function run(area, name, args) {
    return await sql.begin(async tx => {
      const S = new Map(), R = new Map(), ops = [], first = String(args[0] ?? '');
      const put = (m, rows) => rows.forEach(r => { const d = JSON.parse(r.doc); m.set(d.id, d); });
      const survey = async (id, lock) => put(S, lock ? await tx`select doc from portal.surveys where id=${id} for update` : await tx`select doc from portal.surveys where id=${id}`);
      if (area === 'visitor') {
        if (name === 'get' || name === 'start') await survey(first);
        else { put(R, await tx`select doc from portal.responses where id=${first} for update`); const r = R.get(first); if (r) await survey(r.sid); }
      } else if (name === 'list') { put(S, await tx`select doc from portal.surveys`); put(R, await tx`select doc from portal.responses`); }
      else if (name !== 'create' && name !== 'removeResponse') {
        await survey(first, name === 'save' || name === 'setStatus');
        if (['get', 'results', 'clearSample'].includes(name)) put(R, await tx`select doc from portal.responses where sid=${first}`);
      }
      const dead = [];
      const store = {
        surveys: () => [...S.values()], survey: id => S.get(id), responses: sid => [...R.values()].filter(r => r.sid === sid), response: id => R.get(id),
        putSurvey: s => ops.push(() => tx`insert into portal.surveys values(${s.id},${JSON.stringify(s)}) on conflict(id) do update set doc=excluded.doc`),
        delSurvey: id => ops.push(() => tx`delete from portal.surveys where id=${id}`),
        putResponse: r => ops.push(() => tx`insert into portal.responses values(${r.id},${r.sid},${JSON.stringify(r)}) on conflict(id) do update set doc=excluded.doc`),
        delResponse: id => dead.push(id)
      };
      const out = Core.createService(store)[area][name](...args);
      for (const op of ops) await op();
      if (dead.length) await tx`delete from portal.responses where id = any(${dead})`;
      return out;
    });
  }
  // Limits how many surveys one address can begin. Generous, because one airport shares one address.
  async function limit(req) {
    const key = await sha('start ' + (req.headers.get('x-forwarded-for') || '').split(',')[0].trim());
    const [h] = await sql`insert into portal.hits values(${key},1,now()+interval '10 minutes') on conflict(key) do update set n=case when portal.hits.until<now() then 1 else portal.hits.n+1 end, until=case when portal.hits.until<now() then now()+interval '10 minutes' else portal.hits.until end returning n`;
    if (h.n > 300) fail('Too many attempts. Please wait a few minutes and try again.', 429);
    if (Math.random() < .02) await sql`delete from portal.hits where until<now()`;
  }
  return async req => {
    const origin = req.headers.get('origin') || '';
    const head = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin', ...(origins.includes(origin) ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Max-Age': '86400' } : {}) };
    const reply = (status, data) => new Response(JSON.stringify(data), { status, headers: head });
    try {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: head });
      if (req.method !== 'POST') return reply(405, { message: 'Not allowed.' });
      const [area, name] = new URL(req.url).pathname.split('/').slice(-2);
      if (!Object.hasOwn(METHODS, area) || !METHODS[area].includes(name)) return reply(404, { message: 'Not found.' });
      if (area === 'admin') {
        const token = (req.headers.get('authorization') || '').replace(/^Bearer /i, ''), id = token && await getUser(token);
        if (!id) return reply(401, { message: 'Please sign in.' });
        const [ok] = await sql`select 1 from portal.admins where user_id=${id}`;
        if (!ok) return reply(403, { message: 'This account does not have access to the survey portal.' });
      }
      const text = await req.text(); if (text.length > 1e6) fail('That is too large to save.', 413);
      let args; try { args = JSON.parse(text || '[]', (k, v) => typeof v === 'string' ? v.replaceAll('\0', '') : v); } catch { fail('Bad request.', 400); }
      if (!Array.isArray(args)) fail('Bad request.', 400);
      if (area === 'visitor' && name === 'start') await limit(req);
      return reply(200, await run(area, name, args) ?? null);
    } catch (e) {
      if (!e.status) console.error(e);
      return reply(e.status || 500, { message: e.status ? e.message : 'Something went wrong. Please try again.', errors: e.errors, problems: e.problems });
    }
  };
}

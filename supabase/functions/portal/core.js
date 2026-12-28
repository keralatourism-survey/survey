/* Shared logic: question types, validation, survey service, analytics.
   Runs unchanged in Node (server.js) and in the browser (admin, form, preview). */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.Core = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DAY = 864e5, IST = 5.5 * 36e5;
  const TYPES = {
    single: { name: 'Single choice', hint: 'Pick one answer' },
    multi: { name: 'Multiple choice (MCQ)', hint: 'Pick any number of answers' },
    text: { name: 'Description', hint: 'Written answer, short or long' },
    rank: { name: 'Ranking', hint: 'Order options by preference' },
    number: { name: 'Number', hint: 'Age, days, visits' }
  };
  const hasOptions = q => q.type === 'single' || q.type === 'multi' || q.type === 'rank';
  const uid = (n = 10) => {
    const a = 'abcdefghjkmnpqrstuvwxyz23456789', b = new Uint8Array(n);
    globalThis.crypto.getRandomValues(b);
    return [...b].map(x => a[x % a.length]).join('');
  };
  const dayOf = ts => new Date(ts + IST).toISOString().slice(0, 10); // calendar day in Kerala
  const closeTime = s => s.closes ? Date.parse(s.closes + 'T23:59:59+05:30') : null;
  const statusOf = s => s.status === 'active' && s.closes && Date.now() > closeTime(s) ? 'closed' : s.status;
  const fail = (message, status = 400, extra) => { throw Object.assign(new Error(message), { status, ...extra }); };

  /* ---------- answers ---------- */
  // choice answers: {v: id | [ids], other: 'text'}; text: 'string'; number: 12
  const picks = a => !a ? [] : Array.isArray(a.v) ? a.v : a.v ? [a.v] : [];
  function visible(q, survey, answers) {
    if (!q.showIf) return true;
    const p = survey.questions.find(x => x.id === q.showIf.q);
    return !p || (visible(p, survey, answers) && picks(answers[p.id]).includes(q.showIf.o));
  }
  const isAnswered = (q, a) => q.type === 'text' ? typeof a === 'string' && a.trim() !== ''
    : q.type === 'number' ? typeof a === 'number' && isFinite(a) : picks(a).length > 0;

  function choices(q) {
    const o = q.options.map(x => ({ id: x.id, label: x.label }));
    if (q.none) o.unshift({ id: 'none', label: 'None' });
    if (q.other) o.push({ id: 'other', label: 'Others' });
    return o;
  }

  // Returns {clean, errors}. Hidden questions are dropped, never stored.
  function checkAnswers(survey, raw) {
    const clean = {}, errors = {};
    raw = raw && typeof raw === 'object' ? raw : {};
    for (const q of survey.questions) {
      if (!visible(q, survey, clean)) continue;
      const a = raw[q.id];
      if (q.type === 'text') {
        const t = typeof a === 'string' ? a.trim() : '';
        if (t.length > 4000) errors[q.id] = 'Please keep this under 4,000 characters.';
        else if (t) clean[q.id] = t;
      } else if (q.type === 'number') {
        if (a !== undefined && a !== null && a !== '') {
          const n = Number(a);
          if (!isFinite(n)) errors[q.id] = 'Please enter a number.';
          else if (q.min != null && n < q.min) errors[q.id] = `Please enter ${q.min} or more.`;
          else if (q.max != null && n > q.max) errors[q.id] = `Please enter ${q.max} or less.`;
          else clean[q.id] = n;
        }
      } else {
        const ok = new Set(choices(q).map(c => c.id));
        let v = [...new Set(picks(a))].filter(x => ok.has(x));
        if (q.type === 'single') v = v.slice(0, 1);
        if (v.includes('none') && v.length > 1) v = ['none'];
        if (q.type === 'multi' && q.limit && v.length > q.limit) errors[q.id] = `Please pick up to ${q.limit}.`;
        if (v.length) {
          clean[q.id] = { v: q.type === 'single' ? v[0] : v };
          if (v.includes('other')) {
            const t = String(a.other || '').trim().slice(0, 300);
            if (t) clean[q.id].other = t; else errors[q.id] = 'Please tell us what “Others” means here.';
          }
        }
      }
      if (q.required && !errors[q.id] && !isAnswered(q, clean[q.id])) errors[q.id] = 'Please answer this question.';
    }
    return { clean, errors };
  }

  /* ---------- survey definition ---------- */
  const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
  const num = v => v === '' || v == null || !isFinite(Number(v)) ? null : Number(v);
  function normalise(s) {
    const ids = new Set();
    const fresh = id => { id = /^[\w-]{1,24}$/.test(id || '') && !ids.has(id) ? id : uid(8); ids.add(id); return id; };
    const questions = (Array.isArray(s.questions) ? s.questions : []).slice(0, 200).map(q => {
      if (!q || !Object.hasOwn(TYPES, q.type)) fail('Unknown question type.');
      const o = { id: fresh(q.id), type: q.type, title: str(q.title, 500), help: str(q.help, 500), required: !!q.required, section: str(q.section, 120) };
      if (hasOptions(q)) {
        const seen = new Set(['none', 'other']);
        o.options = (Array.isArray(q.options) ? q.options : []).slice(0, 100).map(x => {
          let id = /^[\w-]{1,24}$/.test(x.id || '') && !seen.has(x.id) ? x.id : uid(6);
          seen.add(id);
          return { id, label: str(x.label, 200) };
        }).filter(x => x.label);
        o.other = !!q.other;
        if (q.type === 'multi') { o.none = !!q.none; o.limit = num(q.limit) > 0 ? Math.floor(num(q.limit)) : null; }
      }
      if (q.type === 'text') { o.short = !!q.short; o.pii = !!q.pii; }
      if (q.type === 'number') { o.unit = str(q.unit, 30); o.min = num(q.min); o.max = num(q.max); }
      if (q.showIf && q.showIf.q) o.showIf = { q: String(q.showIf.q), o: String(q.showIf.o) };
      return o;
    });
    // A condition may only point at an earlier choice question that still has that option.
    questions.forEach((q, i) => {
      if (!q.showIf) return;
      const p = questions.slice(0, i).find(x => x.id === q.showIf.q && (x.type === 'single' || x.type === 'multi'));
      if (!p || !choices(p).some(c => c.id === q.showIf.o)) delete q.showIf;
    });
    return {
      title: str(s.title, 200) || 'Untitled survey', intro: str(s.intro, 2000), thanks: str(s.thanks, 1000),
      closes: /^\d{4}-\d\d-\d\d$/.test(s.closes || '') ? s.closes : null,
      points: (Array.isArray(s.points) ? s.points : []).slice(0, 100).map(p => ({ id: /^[\w-]{1,24}$/.test(p.id || '') ? p.id : uid(6), label: str(p.label, 120) })).filter(p => p.label),
      questions
    };
  }
  function problems(s) {
    const out = [];
    if (!s.questions.length) out.push({ msg: 'Add at least one question.' });
    s.questions.forEach((q, i) => {
      if (!q.title) out.push({ q: q.id, msg: `Question ${i + 1} has no text.` });
      if (hasOptions(q) && choices(q).filter(c => c.label).length < 2) out.push({ q: q.id, msg: `Question ${i + 1} needs at least two options.` });
      if (q.type === 'number' && q.min != null && q.max != null && q.min > q.max) out.push({ q: q.id, msg: `Question ${i + 1}: the minimum is above the maximum.` });
    });
    if (s.closes && closeTime(s) < Date.now()) out.push({ msg: 'The closing date is in the past.' });
    return out;
  }

  /* ---------- analytics ---------- */
  const median = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const pct = (n, d) => d ? n / d * 100 : 0;
  const STOP = new Set('between took take please much far expected keep more many lot get got went was the best part about after again all also always and any are been but can could did does for from had has have here into its just like more most much not now off only our out over really should some such than that the their them then there these they this those too very was were what when where which while will with would you your'.split(' '));

  function numberBins(values) {
    if (!values.length) return [];
    let lo = Infinity, hi = -Infinity;
    for (const v of values) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const raw = (hi - lo + 1) / 8;
    const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 5000, 10000, 1e5, 1e6].find(s => s >= raw) || Math.ceil(raw);
    const start = Math.floor(lo / step) * step, n = Math.floor((hi - start) / step) + 1;
    return Array.from({ length: n }, (_, i) => {
      const a = start + i * step;
      return { key: 'b' + a, lo: a, hi: a + step, label: step === 1 ? String(a) : `${a}–${a + step - 1}` };
    });
  }

  // Groups a question into buckets, so any question can filter or be cross-tabulated.
  function dimension(q, all) {
    if (q === 'place') return null;
    if (q.type === 'single' || q.type === 'multi') return { keys: choices(q), of: r => picks(r.answers[q.id]) };
    if (q.type === 'number') {
      const bins = numberBins(all.map(r => r.answers[q.id]).filter(v => typeof v === 'number'));
      return { keys: bins.map(b => ({ id: b.key, label: b.label + (q.unit ? ' ' + q.unit : '') })), of: r => { const v = r.answers[q.id]; const b = typeof v === 'number' && bins.find(b => v >= b.lo && v < b.hi); return b ? [b.key] : []; } };
    }
    if (q.type === 'text' && q.short && !q.pii) {
      const top = textCounts(q, all).slice(0, 12);
      const keep = new Set(top.map(t => t.key));
      return { keys: top.map(t => ({ id: t.key, label: t.label })), of: r => { const k = String(r.answers[q.id] || '').trim().toLowerCase(); return keep.has(k) ? [k] : []; } };
    }
    return null;
  }
  function placeDimension(survey) {
    return { keys: [...survey.points.map(p => ({ id: p.id, label: p.label })), { id: '-', label: 'Not specified' }], of: r => [survey.points.some(p => p.id === r.place) ? r.place : '-'] };
  }
  function textCounts(q, rs) {
    const m = new Map();
    for (const r of rs) {
      const t = String(r.answers[q.id] || '').trim(); if (!t) continue;
      const k = t.toLowerCase(), e = m.get(k) || { key: k, label: t, n: 0 }; e.n++; m.set(k, e);
    }
    return [...m.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
  }

  function summarise(q, survey, rs) {
    const asked = rs.filter(r => visible(q, survey, r.answers));
    const got = asked.filter(r => isAnswered(q, r.answers[q.id]));
    const out = { asked: asked.length, answered: got.length };
    if (hasOptions(q)) out.others = got.filter(r => r.answers[q.id].other).map(r => ({ rid: r.id, text: r.answers[q.id].other, done: r.done }));
    if (q.type === 'single' || q.type === 'multi') {
      const n = {}; got.forEach(r => picks(r.answers[q.id]).forEach(k => { n[k] = (n[k] || 0) + 1; }));
      out.rows = choices(q).map(c => ({ ...c, n: n[c.id] || 0, pct: pct(n[c.id] || 0, got.length) }));
    } else if (q.type === 'rank') {
      const cs = choices(q), N = cs.length;
      out.rows = cs.map(c => {
        let pts = 0, first = 0, sum = 0, k = 0;
        got.forEach(r => { const i = picks(r.answers[q.id]).indexOf(c.id); if (i >= 0) { k++; sum += i + 1; pts += (N - i) / N; if (!i) first++; } });
        return { ...c, n: k, score: got.length ? pts / got.length * 100 : 0, first: pct(first, got.length), avg: k ? sum / k : null };
      });
    } else if (q.type === 'number') {
      const v = got.map(r => r.answers[q.id]);
      out.bins = numberBins(v).map(b => { const n = v.filter(x => x >= b.lo && x < b.hi).length; return { ...b, n, pct: pct(n, v.length) }; });
      if (v.length) { out.mean = v.reduce((a, b) => a + b, 0) / v.length; out.median = median(v); out.min = v.reduce((a, b) => Math.min(a, b)); out.max = v.reduce((a, b) => Math.max(a, b)); }
    } else {
      out.texts = got.map(r => ({ rid: r.id, text: r.answers[q.id], done: r.done })).sort((a, b) => b.done - a.done);
      if (q.short) out.rows = textCounts(q, got).map(t => ({ ...t, id: t.key, pct: pct(t.n, got.length) }));
      else {
        const w = new Map();
        got.forEach(r => new Set((r.answers[q.id].toLowerCase().match(/[\p{L}\p{M}]{3,}/gu) || []).filter(x => !STOP.has(x))).forEach(x => w.set(x, (w.get(x) || 0) + 1)));
        out.words = [...w].map(([word, n]) => ({ word, n })).filter(x => x.n > 1).sort((a, b) => b.n - a.n).slice(0, 14);
      }
    }
    return out;
  }

  function crosstab(rowD, colD, rs) {
    const base = {}, cell = {}, total = {}; let all = 0;
    for (const r of rs) {
      const a = rowD.of(r); if (!a.length) continue; all++;
      a.forEach(k => { total[k] = (total[k] || 0) + 1; });
      for (const c of colD.of(r)) { base[c] = (base[c] || 0) + 1; for (const k of a) { const id = k + '\n' + c; cell[id] = (cell[id] || 0) + 1; } }
    }
    const cols = colD.keys.filter(c => base[c.id]).map(c => ({ ...c, n: base[c.id] }));
    return { all, cols, rows: rowD.keys.filter(k => total[k.id]).map(k => ({ ...k, pct: pct(total[k.id], all), cells: cols.map(c => { const n = cell[k.id + '\n' + c.id] || 0; return { n, pct: pct(n, c.n) }; }) })) };
  }

  // Share of people who began and got as far as each question.
  function reach(survey, rs) {
    const at = new Map(survey.questions.map((q, i) => [q.id, i])), n = survey.questions.map(() => 0);
    rs.forEach(r => { const last = r.done ? n.length - 1 : at.has(r.last) ? at.get(r.last) : -1; for (let i = 0; i <= last; i++) n[i]++; });
    return n.map(x => pct(x, rs.length));
  }
  function daily(times, days) {
    const m = {}; times.forEach(t => { const d = dayOf(t); m[d] = (m[d] || 0) + 1; });
    const now = Date.now();
    return Array.from({ length: days }, (_, i) => { const d = dayOf(now - (days - 1 - i) * DAY); return { d, n: m[d] || 0 }; });
  }

  /* ---------- service (same rules on server and in preview) ---------- */
  function createService(store) {
    const need = id => store.survey(String(id)) || fail('That survey no longer exists.', 404);
    const open = id => { const s = need(id); if (statusOf(s) !== 'active') fail('This survey is not accepting responses.', 409); return s; };
    const admin = {
      list() {
        return store.surveys().map(s => {
          const rs = store.responses(s.id), done = rs.filter(r => r.done);
          const q = s.questions.find(q => q.type === 'single' && q.options.length > 2) || s.questions.find(q => q.type === 'single') || s.questions.find(q => q.type === 'multi');
          return {
            id: s.id, title: s.title, status: statusOf(s), closes: s.closes, updated: s.updated, created: s.created, questions: s.questions.length,
            started: rs.length, responses: done.length, sample: rs.some(r => r.sample), median: median(done.map(r => r.done - r.start)), times: done.map(r => r.done),
            headline: q ? { title: q.title, answered: 0, ...summarise(q, s, done), others: undefined } : null
          };
        }).sort((a, b) => b.updated - a.updated);
      },
      get(id) { const s = need(id); return { ...s, status: statusOf(s), responses: store.responses(s.id).filter(r => r.done).length }; },
      create(def) {
        const t = Date.now(), s = { ...normalise(def || {}), id: uid(8), status: 'draft', created: t, updated: t };
        store.putSurvey(s); return s;
      },
      save(id, def) {
        const old = need(id), s = { ...old, ...normalise(def || {}), updated: Date.now() };
        if (statusOf(old) === 'active') { const p = problems(s); if (p.length) fail('This survey is live, so it must stay valid. ' + p[0].msg); }
        store.putSurvey(s); return s;
      },
      setStatus(id, status) {
        if (!['draft', 'active', 'closed'].includes(status)) fail('Unknown status.');
        const s = need(id);
        if (status === 'active') { const p = problems(s); if (p.length) fail(p[0].msg, 400, { problems: p }); }
        const n = { ...s, status, updated: Date.now() }; store.putSurvey(n); return n;
      },
      duplicate(id) { const s = need(id); return admin.create({ ...s, title: s.title + ' (copy)', closes: null }); },
      remove(id) { need(id); store.delSurvey(String(id)); return true; },
      results(id) { const s = need(id); return { survey: { ...s, status: statusOf(s) }, responses: store.responses(s.id) }; },
      removeResponse(rid) { store.delResponse(String(rid)); return true; },
      clearSample(id) { need(id); store.responses(String(id)).filter(r => r.sample).forEach(r => store.delResponse(r.id)); return true; }
    };
    const visitor = {
      get(id) {
        const s = need(id);
        if (s.status === 'draft') fail('This survey has not opened yet.', 404);
        if (statusOf(s) !== 'active') return { closed: true, title: s.title };
        return { id: s.id, title: s.title, intro: s.intro, thanks: s.thanks, questions: s.questions };
      },
      start(id, info = {}) {
        const s = open(id), p = s.points.find(p => p.id === (info && info.place));
        const r = { id: uid(20), sid: s.id, start: Date.now(), done: null, last: null, place: p ? p.id : null, by: str(info && info.by, 80) || null, answers: {} };
        store.putResponse(r); return r.id;
      },
      progress(rid, last) {
        const r = store.response(String(rid)); if (!r || r.done) return false;
        const s = store.survey(r.sid); if (!s || !s.questions.some(q => q.id === last)) return false;
        store.putResponse({ ...r, last }); return true;
      },
      submit(rid, answers) {
        const r = store.response(String(rid)) || fail('This session has expired. Please reload the page.', 404);
        if (r.done) return true; // a repeated tap or retry must not count twice
        const s = open(r.sid), { clean, errors } = checkAnswers(s, answers);
        if (Object.keys(errors).length) fail('Some answers need attention.', 422, { errors });
        store.putResponse({ ...r, answers: clean, done: Date.now() }); return true;
      }
    };
    return { admin, visitor };
  }

  function memoryStore(init, onChange = () => { }) {
    const S = new Map(init.surveys.map(s => [s.id, s])), R = new Map(init.responses.map(r => [r.id, r]));
    const hit = () => onChange({ surveys: [...S.values()], responses: [...R.values()] });
    return {
      surveys: () => [...S.values()], survey: id => S.get(id), putSurvey: s => { S.set(s.id, s); hit(); },
      delSurvey: id => { S.delete(id); for (const r of [...R.values()]) if (r.sid === id) R.delete(r.id); hit(); },
      responses: sid => [...R.values()].filter(r => r.sid === sid), response: id => R.get(id),
      putResponse: r => { R.set(r.id, r); hit(); }, delResponse: id => { R.delete(id); hit(); }
    };
  }

  return { TYPES, DAY, hasOptions, uid, dayOf, closeTime, statusOf, picks, visible, isAnswered, choices, checkAnswers, normalise, problems, median, pct, dimension, placeDimension, summarise, crosstab, reach, daily, createService, memoryStore };
});

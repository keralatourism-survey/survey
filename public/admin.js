/* Admin portal: overview, surveys, builder, analytics. */
(() => {
  'use strict';
  const { esc, icon, scene, call, logo, embedded, cloud } = UI, C = Core, app = document.getElementById('app');
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const api = (name, ...a) => call('admin', name, ...a);
  const int = n => Math.round(n).toLocaleString('en-IN'), p0 = n => (n > 0 && n < 1 ? '<1' : Math.round(n)) + '%', one = n => (Math.round(n * 10) / 10).toLocaleString('en-IN');
  const date = (t, o = { day: 'numeric', month: 'short', year: 'numeric' }) => new Date(t).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', ...o });
  const when = t => date(t, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const dday = d => date(d + 'T12:00:00+05:30', { day: 'numeric', month: 'short' });
  const dur = ms => ms == null ? '–' : ms < 6e4 ? Math.round(ms / 1000) + ' sec' : ms < 36e5 ? Math.floor(ms / 6e4) + ' min ' + Math.round(ms % 6e4 / 1000) + ' sec' : one(ms / 36e5) + ' hr';
  const STATUS = { active: 'Active', draft: 'Draft', closed: 'Closed' };
  const pill = s => `<span class="pill ${s}">${STATUS[s]}</span>`;
  const sel = (id, list, v, label, act) => `<select class="sel" id="${id}" aria-label="${esc(label)}" ${act ? `data-ch="${act}"` : ''}>${list.map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const empty = (h, p, b = '') => `<div class="empty">${icon('clip', 34)}<h3>${h}</h3><p>${p}</p>${b}</div>`;

  let demo = embedded, list = [], V = { days: 30, tab: 'all', q: '', view: 'cards' }, B = null, A = null, here = '';

  /* ---------- toast, modal, download ---------- */
  let tt;
  function toast(msg, undo) {
    let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
    t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button>Undo</button>' : ''}`; t.className = 'show';
    if (undo) $('button', t).onclick = () => { undo(); t.className = ''; };
    clearTimeout(tt); tt = setTimeout(() => { t.className = ''; }, undo ? 8000 : 3800);
  }
  function modal(html, cls = '') {
    const d = document.createElement('dialog'); d.className = 'modal ' + cls;
    d.innerHTML = `<div class="sheet"><button class="ibtn close" aria-label="Close">${icon('x')}</button>${html}</div>`;
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('.close')) d.close(); });
    d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal(); return d;
  }
  const ask = (title, text, yes, danger) => new Promise(ok => {
    const d = modal(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row end"><button class="btn ghost" data-n>Cancel</button><button class="btn ${danger ? 'danger' : ''}" data-y>${esc(yes)}</button></div>`, 'small');
    let r = false; $('[data-n]', d).onclick = () => d.close(); $('[data-y]', d).onclick = () => { r = true; d.close(); }; d.addEventListener('close', () => ok(r));
  });
  function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  const fname = s => s.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'survey';
  function oops(e) { if (e.status === 401) return login(); toast(e.message || 'Something went wrong.'); }

  /* ---------- frame ---------- */
  function frame(active, crumbs, body, actions) {
    const nav = [['', 'Overview', 'grid'], ['surveys', 'Surveys', 'clip'], ['analytics', 'Analytics', 'chart'], ['qr', 'QR codes', 'qr']];
    app.innerHTML = `<div class="shell"><aside class="side"><a href="#/" class="brand"><img src="${esc(logo())}" alt="Kerala, God’s Own Country" width="136" height="104"></a>
      <p class="cap">Survey portal</p><nav>${nav.map(([h, l, i]) => `<a href="#/${h}" ${h === active ? 'aria-current="page"' : ''}>${icon(i)}<span>${l}</span></a>`).join('')}</nav>
      <div class="me"><b>KT</b><div><strong>Administrator</strong><small>${demo ? 'Sample data' : esc(cloud && UI.session()?.email || 'Kerala Tourism')}</small></div>${embedded ? '' : `<button class="ibtn" data-a="logout" title="Sign out" aria-label="Sign out">${icon('out')}</button>`}</div></aside>
      <main class="main">${embedded ? '<p class="note">Preview with made-up sample responses. Changes last until you reload.</p>' : ''}<header class="bar"><div class="crumbs"><a href="#/">Workspace</a>${crumbs.map((c, i) => icon('chev', 14) + (c[1] ? `<a href="${c[1]}">${esc(c[0])}</a>` : `<b>${esc(c[0])}</b>`)).join('')}</div><div class="row">${actions ?? `<button class="btn" data-a="new">${icon('plus')}New survey</button>`}</div></header>${body}</main></div>`;
  }
  const banner = (h, p, extra = '') => `<section class="ban">${scene()}<div><h1>${esc(h)}</h1><p>${esc(p)}</p>${extra}</div></section>`;
  const stat = (i, c, l, v, sub = '') => `<div class="card stat"><span class="chip ${c}">${icon(i, 20)}</span><div><p>${l}</p><strong>${v}</strong>${sub ? `<small>${sub}</small>` : ''}</div></div>`;
  function totals() {
    const st = list.reduce((a, s) => a + s.started, 0), d = list.reduce((a, s) => a + s.responses, 0);
    return `<div class="stats">${stat('clip', 'g', 'Total surveys', int(list.length))}${stat('pulse', 'b', 'Active surveys', int(list.filter(s => s.status === 'active').length))}${stat('people', 'o', 'Total responses', int(d))}${stat('check', 'r', 'Completion rate', st ? p0(C.pct(d, st)) : '–')}</div>`;
  }
  const PERIOD = [[7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days']];
  const activity = () => `<section class="card pad"><div class="head"><div><h2>Response activity</h2><p class="muted">Completed responses across all surveys${V.days > 31 ? ', by week' : ', by day'}</p></div>${sel('days', PERIOD, V.days, 'Period', 'days')}</div><div class="line" id="line"></div></section>`;

  /* ---------- line chart ---------- */
  const lineRO = new ResizeObserver(es => es.forEach(e => e.target.draw?.()));
  function line(el, times, days) {
    if (!el) return;
    const weekly = days > 31, n = weekly ? Math.ceil(days / 7) * 7 : days; let pts = C.daily(times, n);
    if (weekly) pts = Array.from({ length: n / 7 }, (_, i) => { const w = pts.slice(i * 7, i * 7 + 7); return { d: w[0].d, e: w[6].d, n: w.reduce((a, b) => a + b.n, 0) }; });
    const name = p => p.e ? `${dday(p.d)} to ${dday(p.e)}` : dday(p.d);
    el.draw = () => {
      const w = el.clientWidth, h = 220; if (!w) return;
      const max = Math.max(...pts.map(p => p.n), 4), step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2500, 5000, 10000].find(s => max / s <= 4) || Math.ceil(max / 4), top = Math.ceil(max / step) * step;
      const L = 40, R = 14, T = 12, Bm = 26, X = i => L + (w - L - R) * (pts.length < 2 ? .5 : i / (pts.length - 1)), Y = v => T + (h - T - Bm) * (1 - v / top);
      let d = `M${X(0)} ${Y(pts[0].n)}`; for (let i = 1; i < pts.length; i++) { const m = (X(i - 1) + X(i)) / 2; d += `C${m} ${Y(pts[i - 1].n)} ${m} ${Y(pts[i].n)} ${X(i)} ${Y(pts[i].n)}`; }
      const every = Math.max(1, Math.ceil(pts.length / Math.max(2, Math.floor(w / 105)))), tot = pts.reduce((a, b) => a + b.n, 0);
      el.innerHTML = `<svg width="${w}" height="${h}" role="img" aria-label="${int(tot)} responses between ${dday(pts[0].d)} and ${dday(pts.at(-1).e || pts.at(-1).d)}">${Array.from({ length: Math.round(top / step) + 1 }, (_, i) => `<path d="M${L} ${Y(i * step)}H${w - R}" class="gl"/><text x="${L - 8}" y="${Y(i * step) + 4}" text-anchor="end">${int(i * step)}</text>`).join('')}${pts.map((p, i) => (pts.length - 1 - i) % every ? '' : `<text x="${X(i)}" y="${h - 6}" text-anchor="${i === pts.length - 1 ? 'end' : i ? 'middle' : 'start'}">${dday(p.d)}</text>`).join('')}<path d="${d}L${X(pts.length - 1)} ${Y(0)}L${X(0)} ${Y(0)}Z" class="ar"/><path d="${d}" class="ln"/><g class="hv" visibility="hidden"><path class="xh" d="M0 ${T}V${Y(0)}"/><circle r="5"/></g></svg>`;
      const g = $('.hv', el);
      el.onpointermove = e => { const i = Math.max(0, Math.min(pts.length - 1, Math.round((e.clientX - el.getBoundingClientRect().left - L) / (w - L - R) * (pts.length - 1)))); g.setAttribute('visibility', 'visible'); $('.xh', g).setAttribute('transform', `translate(${X(i)})`); $('circle', g).setAttribute('cx', X(i)); $('circle', g).setAttribute('cy', Y(pts[i].n)); tip(`${name(pts[i])}: ${int(pts[i].n)} responses`, e); };
      el.onpointerleave = () => { g.setAttribute('visibility', 'hidden'); tip(); };
    };
    el.draw(); lineRO.observe(el);
  }
  const tipEl = document.createElement('div'); tipEl.id = 'tip'; document.body.append(tipEl);
  function tip(t, e) { tipEl.style.display = t ? 'block' : 'none'; if (t) { tipEl.textContent = t; tipEl.style.left = Math.max(8, Math.min(innerWidth - tipEl.offsetWidth - 8, e.clientX + 14)) + 'px'; tipEl.style.top = Math.max(8, e.clientY - 38) + 'px'; } }
  document.addEventListener('pointerover', e => { const t = e.target.closest?.('[data-tip]'); if (t) tip(t.dataset.tip, e); else if (!e.target.closest?.('.line')) tip(); });

  const bar = r => `<div class="hb" data-tip="${esc(r.tip || `${r.label}: ${int(r.n)} (${p0(r.pct)})`)}"><span class="hl">${esc(r.label)}</span><span class="hv2">${r.val ?? p0(r.pct)}</span><span class="tr"><i style="width:${Math.min(100, r.pct)}%"></i></span></div>`;

  /* ---------- overview, surveys, analytics index ---------- */
  function filtered() { const q = V.q.trim().toLowerCase(); return list.filter(s => (V.tab === 'all' || s.status === V.tab) && (!q || s.title.toLowerCase().includes(q))); }
  const openLink = s => s.status === 'draft' ? `#/edit/${s.id}` : `#/analytics/${s.id}`;
  const rows = ss => ss.map(s => `<tr><td><a class="nm" href="${openLink(s)}"><span class="chip ${s.status === 'active' ? 'g' : s.status === 'draft' ? 'o' : 'b'}">${icon('clip', 16)}</span><b>${esc(s.title)}</b></a></td><td>${pill(s.status)}</td><td class="num">${int(s.responses)}</td><td class="muted hs">${date(s.updated)}</td><td class="acts"><a href="${openLink(s)}">${s.status === 'draft' ? 'Edit' : 'View'}</a><button class="ibtn" data-a="more" data-id="${s.id}" aria-label="More actions for ${esc(s.title)}">•••</button></td></tr>`).join('');
  const table = () => { const f = filtered(); return f.length ? `<div class="scroll"><table class="tbl"><thead><tr><th>Survey name</th><th>Status</th><th class="num">Responses</th><th class="hs">Last updated</th><th class="acts">Details</th></tr></thead><tbody>${rows(f)}</tbody></table></div>` : none(); };
  const none = () => list.length ? empty('No surveys match', 'Try another word or status.') : empty('No surveys yet', 'Create your first survey to start collecting responses.', `<button class="btn" data-a="new">${icon('plus')}New survey</button>`);
  const tools = (cards) => `<div class="head"><h2>Surveys</h2><div class="row"><label class="srch">${icon('search', 16)}<input id="q" type="search" placeholder="Search surveys" aria-label="Search surveys" value="${esc(V.q)}"></label>${cards ? `<div class="seg"><button data-a="view" data-v="cards" aria-pressed="${V.view === 'cards'}" aria-label="Cards" title="Cards">${icon('grid', 16)}</button><button data-a="view" data-v="list" aria-pressed="${V.view === 'list'}" aria-label="List" title="List">${icon('list', 16)}</button></div>` : ''}</div></div><div class="tabs">${[['all', 'All surveys'], ['active', 'Active'], ['draft', 'Draft'], ['closed', 'Closed']].map(([k, l]) => `<button data-a="tab" data-v="${k}" aria-pressed="${V.tab === k}">${l}</button>`).join('')}</div>`;
  function left(s) {
    if (s.status === 'closed') return `Last updated ${date(s.updated)}`;
    if (s.status === 'draft') return `${s.questions} question${s.questions === 1 ? '' : 's'}, not published`;
    if (!s.closes) return 'Open, no closing date';
    const ms = C.closeTime(s) - Date.now(), d = Math.floor(ms / C.DAY), h = Math.floor(ms % C.DAY / 36e5), m = Math.floor(ms % 36e5 / 6e4);
    return `Closes in <b>${d}</b> d <b>${h}</b> h <b>${m}</b> m`;
  }
  function scard(s) {
    const h = s.headline, rs = h ? [...h.rows].sort((a, b) => b.n - a.n) : [];
    return `<article class="scard"><p class="left">${icon('clock', 16)}<span>${left(s)}</span></p><div class="card"><div class="row between">${pill(s.status)}<button class="ibtn" data-a="more" data-id="${s.id}" aria-label="More actions for ${esc(s.title)}">•••</button></div><h3>${esc(s.title)}</h3>
      ${h && h.answered ? `<p class="muted sm">${esc(h.title)}</p>${rs.slice(0, 3).map(bar).join('')}${rs.length > 3 ? `<span class="plus">+${rs.length - 3} more</span>` : ''}` : `<p class="muted sm">${s.status === 'draft' ? 'Finish the questions, then publish to start collecting.' : 'No responses yet. Share the link to begin.'}</p>`}
      <div class="foot"><span class="muted">${int(s.responses)} response${s.responses === 1 ? '' : 's'}</span>${s.status === 'active' ? `<button class="btn soft" data-a="share" data-id="${s.id}">Share</button>` : ''}<a class="btn ${s.status === 'draft' ? '' : 'soft'}" href="${openLink(s)}">${s.status === 'draft' ? 'Edit' : 'View details'}</a></div></div></article>`;
  }
  const cards = () => { const f = filtered(), grp = [['active', 'Open surveys'], ['draft', 'Drafts'], ['closed', 'Past surveys']]; return f.length ? grp.map(([k, l]) => { const g = f.filter(s => s.status === k); return g.length ? `<section class="grp"><h2>${l} <span class="count">${g.length}</span></h2><div class="cards">${g.map(scard).join('')}</div></section>` : ''; }).join('') : `<div class="card">${none()}</div>`; };
  const surveysBody = () => V.view === 'cards' ? cards() : `<section class="card">${table()}</section>`;

  const pages = {
    overview() {
      frame('', [['Overview']], banner('Survey overview', 'Track survey activity and see how visitors are responding.') + totals() + activity() + `<section class="card"><div class="pad nb">${tools()}</div><div id="tb">${table()}</div></section>`);
      line($('#line'), list.flatMap(s => s.times), V.days);
    },
    surveys() { frame('surveys', [['Surveys']], banner('Surveys', 'Find surveys, review their status, or create a draft.') + `<section class="card pad">${tools(true)}</section><div id="tb">${surveysBody()}</div>`, `<a class="btn ghost" href="#/import">${icon('up2')}Upload document</a><button class="btn" data-a="new">${icon('plus')}New survey</button>`); },
    analytics() {
      const f = list.filter(s => s.status !== 'draft');
      frame('analytics', [['Analytics']], banner('Analytics', 'See how response activity changes over time, then open a survey for its full results.') + totals() + activity() +
        `<section class="card"><div class="pad nb"><h2>Results by survey</h2><p class="muted">Open one for question charts, comparisons and individual responses.</p></div>${f.length ? `<div class="scroll"><table class="tbl"><thead><tr><th>Survey name</th><th>Status</th><th class="num">Responses</th><th>Completion rate</th><th class="hs">Median time</th><th class="acts">Details</th></tr></thead><tbody>${f.map(s => { const c = C.pct(s.responses, s.started); return `<tr><td><a class="nm" href="#/analytics/${s.id}"><b>${esc(s.title)}</b></a></td><td>${pill(s.status)}</td><td class="num">${int(s.responses)}</td><td><div class="mini"><span class="tr"><i style="width:${c}%"></i></span>${s.started ? p0(c) : '–'}</div></td><td class="hs">${dur(s.median)}</td><td class="acts"><a href="#/analytics/${s.id}">View</a></td></tr>`; }).join('')}</tbody></table></div>` : empty('Nothing to analyse yet', 'Publish a survey and its results will appear here.')}</section>`);
      line($('#line'), list.flatMap(s => s.times), V.days);
    }
  };

  /* ---------- share ---------- */
  const linkTo = (id, place, by) => {
    const p = new URLSearchParams(); if (place) p.set('p', place); if (by?.trim()) p.set('by', by.trim());
    const tail = `/s/${id}${[...p].length ? '?' + p : ''}`;
    return { tail, url: embedded ? 'https://survey.example.org' + tail : cloud ? location.href.split('#')[0].replace(/[^/]*$/, '') + `s.html?${new URLSearchParams([['id', id], ...p])}` : location.origin + tail };
  };
  const INKS = [['#063a2d', 'Green'], ['#111111', 'Black'], ['#0b3f6b', 'Blue'], ['#7a2a12', 'Red']]; // dark enough for any scanner
  let mark64 = null; // the logo, embedded so downloads work on their own
  const loadMark = () => mark64 ? Promise.resolve() : new Promise(ok => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); mark64 = c.toDataURL('image/jpeg', .95); ok(); }; i.onerror = () => ok(); i.src = logo(); });
  function wrap(text, size, weight, max) {
    const c = document.createElement('canvas').getContext('2d'), out = []; c.font = `${weight} ${size}px Arial, sans-serif`;
    let l = ''; for (const w of text.trim().split(/\s+/)) { const n = l ? l + ' ' + w : w; if (l && c.measureText(n).width > max) { out.push(l); l = w; } else l = n; } if (l) out.push(l); return out.slice(0, 4);
  }
  function qr(text, { ink = INKS[0][0], mark = false, title = '', sub = '' } = {}) {
    let q; try { q = qrcode(0, mark ? 'H' : 'M'); q.addData(unescape(encodeURIComponent(text))); q.make(); } catch { return null; }
    const n = q.getModuleCount(), W = 1000, u = W / (n + 8), a = title ? wrap(title, 58, 700, 860) : [], b = sub ? wrap(sub, 40, 400, 860) : [], top = a.length ? 40 + a.length * 68 : 0, H = Math.round(top + W + (b.length ? b.length * 50 + 10 : 0));
    let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) { let k = 1; while (x + k < n && q.isDark(y, x + k)) k++; d += `M${x + 4} ${y + 4}h${k}v1h-${k}z`; x += k; }
    const line = (l, y, s, w) => `<text x="${W / 2}" y="${y}" text-anchor="middle" font-family="Arial, sans-serif" font-size="${s}" font-weight="${w}" fill="${ink}">${esc(l)}</text>`, lw = 190, lh = lw * 190 / 248, cy = top + W / 2;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="QR code"><rect width="${W}" height="${H}" fill="#fff"/>${a.map((l, i) => line(l, 88 + i * 68, 58, 700)).join('')}<path shape-rendering="crispEdges" transform="translate(0 ${top}) scale(${u})" fill="${ink}" d="${d}"/>${mark && mark64 ? `<rect x="${W / 2 - lw / 2 - 14}" y="${cy - lh / 2 - 14}" width="${lw + 28}" height="${lh + 28}" rx="18" fill="#fff"/><image x="${W / 2 - lw / 2}" y="${cy - lh / 2}" width="${lw}" height="${lh}" href="${mark64}"/>` : ''}${b.map((l, i) => line(l, top + W + 14 + i * 50, 40, 400)).join('')}</svg>`;
    return { svg, W, H };
  }
  async function copy(text, field) { try { await navigator.clipboard.writeText(text); toast('Link copied.'); } catch { field?.select(); toast('Press Ctrl+C or Cmd+C to copy the link.'); } }

  /* ---------- QR code generator ---------- */
  const Q = { src: 'survey', id: '', s: null, p: '', by: '', url: '', title: 'Scan to share your feedback', place: true, mark: true, ink: INKS[0][0] };
  function qrTarget(p = Q.p) {
    if (Q.src === 'survey') return Q.s ? { url: linkTo(Q.s.id, p, Q.by).url, sub: Q.place ? Q.s.points.find(x => x.id === p)?.label || '' : '', name: fname(Q.s) + (p ? '-' + fname({ title: Q.s.points.find(x => x.id === p)?.label || p }) : '') } : { err: 'Choose a survey to make its QR code.' };
    let t = Q.url.trim(); if (!t) return { err: 'Type or paste a web address to make its QR code.' };
    if (!/^[a-z][a-z0-9+.-]*:/i.test(t)) t = 'https://' + t;
    try { const u = new URL(t); if (!/^https?:$/.test(u.protocol) || !/\.|^localhost$/.test(u.hostname)) throw 0; return { url: u.href, sub: '', name: fname({ title: u.hostname }) }; } catch { return { err: 'That does not look like a web address. Try something like www.keralatourism.org.' }; }
  }
  const qrMake = t => qr(t.url, { ink: Q.ink, mark: Q.mark, title: Q.title, sub: t.sub });
  async function qrPage(id) {
    if (id && list.some(s => s.id === id)) { Q.src = 'survey'; Q.id = id; }
    if (!list.some(s => s.id === Q.id)) { Q.id = (list.find(s => s.status === 'active') || list[0])?.id || ''; Q.p = ''; }
    Q.s = Q.id ? await api('get', Q.id) : null; if (!Q.s?.points.some(p => p.id === Q.p)) Q.p = ''; await loadMark(); here = 'qr';
    const s = Q.s, sv = Q.src === 'survey';
    frame('qr', [['QR codes']], banner('QR codes', 'Make a code for a survey, a collection point or any web address.') + `<div class="qrg"><section class="card pad" id="qf"><h2>What should it open?</h2><div class="seg wide"><button data-a="qsrc" data-v="survey" aria-pressed="${sv}">A survey</button><button data-a="qsrc" data-v="link" aria-pressed="${!sv}">Any web address</button></div>
      ${sv ? (list.length ? `<label class="fl">Survey${sel('q-id', list.map(x => [x.id, `${x.title} (${STATUS[x.status].toLowerCase()})`]), Q.id, 'Survey')}</label>${s.status === 'active' ? '' : `<p class="note qn">${s.status === 'draft' ? 'This survey is still a draft. Publish it before visitors scan this code.' : 'This survey is closed, so visitors who scan this code cannot respond.'}</p>`}<div class="g2"><label class="fl">Collection point${sel('q-p', [['', 'Not specified'], ...s.points.map(p => [p.id, p.label])], Q.p, 'Collection point')}</label><label class="fl">Interviewer name (optional)<input class="inp" id="q-by" maxlength="80" value="${esc(Q.by)}"></label></div>` : '<p class="muted qn">You have no surveys yet. Create one first, or use any web address.</p>') : `<label class="fl">Web address<input class="inp" id="q-url" type="url" inputmode="url" maxlength="1000" placeholder="www.keralatourism.org" value="${esc(Q.url)}"></label>`}
      <h2 class="qh2">How should it look?</h2><label class="fl">Text above the code<input class="inp" id="q-title" maxlength="90" placeholder="Leave empty for the code alone" value="${esc(Q.title)}"></label><p class="fl">Colour</p><div class="inks" role="group" aria-label="Colour">${INKS.map(([c, n]) => `<button data-a="qink" data-v="${c}" aria-pressed="${Q.ink === c}"><i style="background:${c}"></i>${n}</button>`).join('')}</div>
      <div class="togs"><label class="tog"><input type="checkbox" id="q-mark" ${Q.mark ? 'checked' : ''}><i></i>Kerala Tourism logo in the middle</label>${sv && s?.points.length ? `<label class="tog"><input type="checkbox" id="q-place" ${Q.place ? 'checked' : ''}><i></i>Show the collection point name</label>` : ''}</div></section>
      <section class="card pad qout"><div id="qv" aria-live="polite"></div><div class="row" id="qb"><button class="btn" data-a="qpng">${icon('down2')}Download PNG</button><button class="btn ghost" data-a="qsvg">${icon('down2')}Download SVG</button><button class="btn ghost" data-a="qprint">${icon('print')}Print</button><button class="btn ghost" data-a="qcopy">${icon('copy')}Copy link</button></div>${sv && s?.points.length > 1 ? `<button class="lnk" data-a="qall">${icon('print', 16)}Print one page for each of the ${s.points.length} collection points</button>` : ''}<p class="muted sm">Use PNG for documents and social media, and SVG for large prints. Scan the code with your phone before you print many copies.</p></section></div>`);
    qrDraw();
  }
  function qrDraw() {
    const t = qrTarget(), r = t.url && qrMake(t);
    $('#qv').innerHTML = r ? `<div class="qimg">${r.svg}</div><p class="qlink">${esc(t.url)}</p>` : `<div class="qnone">${icon('qr', 44)}<p>${esc(t.err || 'That address is too long for a QR code.')}</p></div>`;
    $$('#qb button').forEach(b => { b.disabled = !r; });
  }
  async function qrPng() {
    const t = qrTarget(), r = qrMake(t), i = new Image(); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(r.svg); await i.decode();
    const c = document.createElement('canvas'); c.width = r.W * 2; c.height = r.H * 2; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    c.toBlob(b => download(t.name + '-qr.png', b, 'image/png'), 'image/png');
  }
  function qrPrint(targets) {
    const p = document.createElement('div'); p.id = 'qpr'; p.innerHTML = targets.map(t => `<div>${qrMake(t).svg}</div>`).join(''); document.body.append(p); document.body.classList.add('qp');
    try { window.print(); } finally { document.body.classList.remove('qp'); p.remove(); }
  }

  async function share(id) {
    const s = await api('get', id);
    const d = modal(`<h2>Share survey</h2><p class="muted">${esc(s.title)}</p><div class="share"><div><label class="fl">Collection point${sel('shp', [['', 'Not specified'], ...s.points.map(p => [p.id, p.label])], '', 'Collection point')}</label><label class="fl">Interviewer name (optional)<input class="inp" id="shb" maxlength="80" placeholder="For staff-run interviews"></label><p class="muted sm">Each point and interviewer gets its own link, so analytics can tell them apart. Interviewer links offer “Start next visitor” after each response.</p><label class="fl">Survey link<input class="inp" id="shl" readonly></label><div class="row"><button class="btn" data-c>${icon('copy')}Copy link</button><a class="btn ghost" target="_blank" rel="noopener" data-o>Open form</a></div>${embedded ? '<p class="note">This is a preview, so the link and QR code only work once the portal is on your server.</p>' : ''}</div><div class="qr"><div id="shq"></div><button class="btn soft" data-q>Download QR</button><button class="lnk" data-more>Add a logo, text or colour</button></div></div>`, 'wide');
    const up = () => {
      const { tail, url: u } = linkTo(s.id, $('#shp', d).value, $('#shb', d).value);
      $('#shl', d).value = u; $('#shq', d).innerHTML = qr(u)?.svg || ''; const o = $('[data-o]', d); o.href = embedded ? '#' + tail : u; if (embedded) { o.removeAttribute('target'); o.onclick = () => d.close(); }
    };
    d.oninput = d.onchange = e => { if (e.target.id !== 'shl') up(); }; up();
    $('[data-c]', d).onclick = () => copy($('#shl', d).value, $('#shl', d));
    $('[data-more]', d).onclick = () => { Object.assign(Q, { p: $('#shp', d).value, by: $('#shb', d).value }); Q.id = s.id; d.close(); location.hash = '#/qr/' + s.id; };
    $('[data-q]', d).onclick = () => download(fname(s) + '-qr.svg', $('#shq', d).innerHTML, 'image/svg+xml');
  }
  const reload = async () => { list = await api('list'); };
  async function setStatus(id, st) {
    try { await api('setStatus', id, st); } catch (e) { toast(e.message); if (e.problems && !location.hash.startsWith('#/edit/')) location.hash = '#/edit/' + id; return false; }
    toast(st === 'active' ? 'Survey is live.' : st === 'closed' ? 'Survey closed. It no longer accepts responses.' : 'Moved to drafts.'); return true;
  }
  function more(id) {
    const s = list.find(x => x.id === id), b = (a, i, l, c = '') => `<button class="mi ${c}" data-m="${a}">${icon(i)}${l}</button>`;
    const d = modal(`<h2>${esc(s.title)}</h2><div class="menu">${b('edit', 'edit', 'Edit questions')}${s.status !== 'draft' ? b('view', 'chart', 'View analytics') : ''}${s.status === 'active' ? b('share', 'share', 'Share link and QR code') + b('closed', 'lock', 'Close survey') : b('active', 'check', s.status === 'draft' ? 'Publish survey' : 'Reopen survey')}${b('dup', 'copy', 'Duplicate')}${b('del', 'trash', 'Delete', 'red')}</div>`, 'small');
    d.onclick = async e => {
      const m = e.target.closest('[data-m]')?.dataset.m; if (!m) return; d.close();
      try {
        if (m === 'edit') location.hash = '#/edit/' + id; else if (m === 'view') location.hash = '#/analytics/' + id; else if (m === 'share') share(id);
        else if (m === 'dup') { const n = await api('duplicate', id); toast('Survey duplicated.'); location.hash = '#/edit/' + n.id; }
        else if (m === 'del') { if (await ask('Delete this survey?', `“${s.title}” and its ${int(s.started)} recorded responses will be deleted. This cannot be undone.`, 'Delete survey', true)) { await api('remove', id); toast('Survey deleted.'); route(); } }
        else if (m !== 'closed' || await ask('Close this survey?', 'Visitors will no longer be able to respond. You can reopen it later.', 'Close survey')) { await setStatus(id, m); if (!location.hash.startsWith('#/edit/')) route(); }
      } catch (x) { oops(x); }
    };
  }
  function newSurvey() {
    const v = Templates.visitor();
    const d = modal(`<h2>New survey</h2><label class="fl">Survey name<input class="inp" id="nn" maxlength="200" placeholder="For example, Monsoon visitor survey"></label><p class="fl">Start from</p><div class="opts"><label class="opt on"><input type="radio" name="tpl" value="blank" checked><span><b>Blank survey</b><small>Add your own questions one by one.</small></span></label><label class="opt"><input type="radio" name="tpl" value="visitor"><span><b>International Visitor Survey</b><small>The Department’s questionnaire, ${v.questions.length} questions ready to edit.</small></span></label><label class="opt"><input type="radio" name="tpl" value="doc"><span><b>From a document</b><small>Upload a Word, PDF or Excel questionnaire, or paste its text.</small></span></label></div><div class="row end"><button class="btn" data-go>Create survey</button></div>`, 'small');
    d.onchange = () => $$('.opt', d).forEach(o => o.classList.toggle('on', $('input', o).checked));
    const go = async () => { if ($('[name=tpl]:checked', d).value === 'doc') { M = { text: '', res: null, err: '' }; d.close(); if (location.hash === '#/import') importPage(); else location.hash = '#/import'; return; } const t = Templates[$('[name=tpl]:checked', d).value](), n = $('#nn', d).value.trim(); if (n) t.title = n; try { const s = await api('create', t); d.close(); location.hash = '#/edit/' + s.id; } catch (e) { oops(e); } };
    $('[data-go]', d).onclick = go; $('#nn', d).onkeydown = e => { if (e.key === 'Enter') go(); }; $('#nn', d).focus();
  }

  /* ---------- create a survey from a document ---------- */
  let M = { text: '', res: null, err: '' };
  function importPage() {
    here = 'import'; const r = M.res;
    const steps = r ? banner('Check the questions', 'Compare them with your document, then create the survey.') : banner('Survey from a document', 'Upload your questionnaire and the portal builds the survey.');
    frame('surveys', [['Surveys', '#/surveys'], ['From a document']], steps + (r ? review(r) : `<div class="impg"><section class="card pad"><h2>Upload a file</h2><label class="dz" id="dz">${icon('up2', 36)}<b>Choose a file or drop it here</b><span class="muted">Word (.docx), PDF, Excel (.xlsx), CSV or text</span><span class="btn">Choose file</span><input type="file" id="imf" accept=".docx,.xlsx,.csv,.tsv,.txt,.md,.doc,.xls,.pdf,.odt,.rtf"></label><p class="err" id="ime" role="alert">${esc(M.err)}</p>
      <h2 class="qh2">Or paste the questions</h2><label class="fl">Questions and options<textarea class="inp" id="imt" rows="9" placeholder="1. How was your visit?&#10;a) Excellent&#10;b) Good&#10;c) Poor&#10;&#10;2. Any suggestions?">${esc(M.text)}</textarea></label><button class="btn imb" data-a="imtext">Read the questions</button></section>
      <section class="card pad"><h2>What works best</h2><ul class="tips"><li>Number each question, or end it with a question mark.</li><li>Put the options under it, with tick boxes, bullets or letters.</li><li>Write “Others” for a box where people type their own answer.</li><li>Leave a question without options for a written answer.</li><li>Add <b>(select all that apply)</b>, <b>(ranking)</b> or <b>(required)</b> after a question to set that directly.</li></ul><p class="muted sm">Prefer a spreadsheet? Fill in this one, one question per row.</p><button class="btn ghost imb" data-a="imtpl">${icon('down2')}Download template</button><p class="muted sm">Your document is read on this device and is not uploaded anywhere.</p></section></div>`), '');
    if (!r) {
      const dz = $('#dz'); dz.ondragover = e => { e.preventDefault(); dz.classList.add('on'); }; dz.ondragleave = () => dz.classList.remove('on');
      dz.ondrop = e => { e.preventDefault(); dz.classList.remove('on'); const f = e.dataTransfer.files[0]; if (f) importRun(() => Importer.readFile(f)); };
    }
  }
  function review(r) {
    const on = r.items.filter(x => !x.off).length, look = r.items.filter(x => !x.off && x.notes.length).length;
    return `<section class="card pad"><label class="fl">Survey name<input class="inp" id="im-title" maxlength="200" value="${esc(r.title)}"></label><p class="imsum"><b>${r.items.length} question${r.items.length === 1 ? '' : 's'} found.</b> ${look ? `${look} ${look === 1 ? 'has' : 'have'} a note to check. ` : ''}Change a type or untick a question here. You can edit everything else in the next step.</p>${r.cut ? `<p class="note">A survey can hold 200 questions, so the last ${r.cut} were left out.</p>` : ''}</section>
      <ol class="iml">${r.items.map(({ q, notes, off }, i) => `${q.section ? `<li class="secl">${esc(q.section)}</li>` : ''}<li class="card imq ${off ? 'off' : ''}" data-i="${i}"><input type="checkbox" class="imc" data-im="on" ${off ? '' : 'checked'} aria-label="Include question ${i + 1}"><div class="imw"><b>${i + 1}. ${esc(q.title || 'Untitled question')}${q.required ? '<i class="rq">*</i>' : ''}</b>${C.hasOptions(q) ? `<div class="imo">${C.choices(q).map(o => `<span>${esc(o.label)}</span>`).join('')}</div>` : ''}${notes.map(n => `<p class="imn">${esc(n)}</p>`).join('')}</div><select class="sel" data-im="type" aria-label="Type of question ${i + 1}">${Object.entries(C.TYPES).filter(([k]) => C.hasOptions(q) ? C.hasOptions({ type: k }) : true).map(([k, t]) => `<option value="${k}" ${k === q.type ? 'selected' : ''}>${t.name}</option>`).join('')}</select></li>`).join('')}</ol>
      ${r.unused.length ? `<section class="card pad"><details open><summary>Lines from your document that were not used (${r.unused.length})</summary><p class="muted sm">Check that no question is hiding here. You can add any you need in the next step.</p><ul class="imu">${r.unused.slice(0, 60).map(u => `<li>${esc(u)}</li>`).join('')}</ul></details></section>` : ''}
      <section class="card pad imbar"><button class="btn ghost" data-a="imback">Start again</button><button class="btn" data-a="imgo" ${on ? '' : 'disabled'}>Create survey with ${on} question${on === 1 ? '' : 's'}</button></section>`;
  }
  async function importRun(get) {
    M.err = ''; const dz = $('#dz'); if (dz) { dz.classList.add('busy'); $('b', dz).textContent = 'Reading your document…'; }
    try { M.res = await get(); } catch (e) { M.res = null; M.err = e instanceof RangeError || e instanceof TypeError ? 'That file could not be read. Open it, save a fresh copy and try again, or paste its text below.' : e.message; }
    if (location.hash.startsWith('#/import')) { importPage(); scrollTo(0, 0); }
  }
  async function importCreate() {
    const r = M.res, keep = new Set(r.items.filter(x => !x.off).map(x => x.q.id)), out = []; let sec = '';
    for (const { q } of r.items) { if (q.section) sec = q.section; if (!keep.has(q.id)) continue; const n = { ...q, section: sec }; sec = ''; if (n.showIf && !keep.has(n.showIf.q)) delete n.showIf; out.push(n); }
    const s = await api('create', { title: r.title, intro: r.intro, thanks: r.thanks, points: [], questions: out }); M = { text: '', res: null, err: '' }; location.hash = '#/edit/' + s.id; toast('Survey created as a draft. Check it, then publish.');
  }

  /* ---------- builder ---------- */
  const snap = () => JSON.stringify(B.s), dirty = () => B && snap() !== B.saved;
  async function builder(id) {
    const s = await api('get', id); B = { id, s, saved: '', cur: s.questions[0]?.id, bad: {} }; B.saved = snap(); drawBuilder();
  }
  const label = q => q.title || 'Untitled question';
  function drawBuilder() {
    const s = B.s, live = s.status === 'active';
    frame('surveys', [['Surveys', '#/surveys'], [live ? 'Edit live survey' : 'Edit survey']], `
      ${s.responses ? `<p class="note">This survey has ${int(s.responses)} responses. Removing a question or option also hides its past answers from analytics.</p>` : ''}
      <div class="build"><div><section class="card pad"><div class="row between">${pill(s.status)}<span class="muted" id="cnt"></span></div><input class="ttl" id="b-title" data-s="title" aria-label="Survey name" placeholder="Survey name" maxlength="200" value="${esc(s.title)}"><label class="fl">Welcome message<textarea class="inp" id="b-intro" data-s="intro" rows="4" maxlength="2000">${esc(s.intro)}</textarea></label></section><div id="qs"></div><button class="addq" data-a="addmenu">${icon('plus')}Add question</button><section class="card pad"><label class="fl">Thank-you message<textarea class="inp" id="b-thanks" data-s="thanks" rows="2" maxlength="1000">${esc(s.thanks)}</textarea></label></section></div>
      <aside class="tools"><section class="card pad"><h2>Add a question</h2>${types()}</section><section class="card pad"><h2>Settings</h2><label class="fl">Closing date (optional)<input class="inp" type="date" id="b-closes" data-s="closes" value="${esc(s.closes || '')}"></label><label class="fl">Collection points, one per line<textarea class="inp" id="b-points" rows="4" placeholder="Cochin International Airport">${esc(s.points.map(p => p.label).join('\n'))}</textarea></label><p class="muted sm">Each point gets its own link and QR code.</p></section></aside></div>`,
      `<span class="muted sm" id="dirty"></span><button class="btn ghost" data-a="preview">${icon('eye')}Preview</button><button class="btn ghost" data-a="save">Save</button>${live ? `<button class="btn" data-a="share" data-id="${B.id}">${icon('share')}Share</button>` : `<button class="btn" data-a="publish">${s.status === 'closed' ? 'Reopen' : 'Publish'}</button>`}`);
    drawQs();
  }
  const types = () => `<div class="types">${Object.entries(C.TYPES).map(([k, t]) => `<button data-a="add" data-v="${k}"><span class="chip ${{ single: 'g', multi: 'b', text: 'o', rank: 'r', number: 'n' }[k]}">${icon(k, 17)}</span><span><b>${t.name}</b><small>${t.hint}</small></span></button>`).join('')}</div>`;
  function mark() { const d = $('#dirty'); if (d) d.textContent = dirty() ? 'Unsaved changes' : 'All changes saved'; const c = $('#cnt'); if (c) c.textContent = `${B.s.questions.length} question${B.s.questions.length === 1 ? '' : 's'}`; }
  function drawQs() { $('#qs').innerHTML = B.s.questions.length ? B.s.questions.map(qcard).join('') : `<div class="card">${empty('No questions yet', 'Choose a question type to add your first one.')}</div>`; mark(); }
  const tog = (k, v, l) => `<label class="tog"><input type="checkbox" data-t="${k}" ${v ? 'checked' : ''}><i></i>${l}</label>`;
  function qcard(q, i) {
    const n = B.s.questions.length, t = C.TYPES[q.type], sec = q.section ? `<p class="secl">${esc(q.section)}</p>` : '', bad = B.bad[q.id] ? `<p class="err">${esc(B.bad[q.id])}</p>` : '';
    if (B.cur !== q.id) return `${sec}<div class="card qc" data-id="${q.id}"><span class="grip" draggable="true" title="Drag to reorder">${icon('grip')}</span><button class="qo" data-a="open"><b>${i + 1}. ${esc(label(q))}${q.required ? '<i class="rq">*</i>' : ''}</b><small>${icon(q.type, 14)}${t.name}${C.hasOptions(q) ? `, ${C.choices(q).length} options` : ''}${q.showIf ? ', conditional' : ''}</small></button>${bad}</div>`;
    const earlier = B.s.questions.slice(0, i).filter(x => x.type === 'single' || x.type === 'multi'), src = q.showIf && earlier.find(x => x.id === q.showIf.q);
    let mid = '';
    if (C.hasOptions(q)) mid = `<div class="ol">${q.options.map((o, j) => `<div class="or" data-o="${o.id}">${q.type === 'rank' ? `<span class="mk">${j + 1}</span>` : `<span class="mk ${q.type}"></span>`}<input class="inp" data-opt="${o.id}" id="o-${q.id}-${o.id}" aria-label="Option ${j + 1}" placeholder="Option ${j + 1}" maxlength="200" value="${esc(o.label)}"><button class="ibtn" data-a="oup" ${j ? '' : 'disabled'} aria-label="Move option up">${icon('up', 16)}</button><button class="ibtn" data-a="odn" ${j < q.options.length - 1 ? '' : 'disabled'} aria-label="Move option down">${icon('down', 16)}</button><button class="ibtn" data-a="odel" aria-label="Remove option">${icon('x', 16)}</button></div>`).join('')}<button class="lnk" data-a="oadd">${icon('plus', 15)}Add option</button><span class="muted sm">Press Enter for the next option, or paste a list.</span></div><div class="togs">${tog('other', q.other, 'Add “Others” with a text box')}${q.type === 'multi' ? tog('none', q.none, 'Add “None”') : ''}</div>${q.type === 'multi' ? `<label class="fl in">Most answers allowed<input class="inp" type="number" min="1" data-k="limit" id="k-limit" placeholder="No limit" value="${esc(q.limit)}"></label>` : ''}`;
    else if (q.type === 'text') mid = `<div class="seg wide"><button data-a="short" data-v="" aria-pressed="${!q.short}">Long description</button><button data-a="short" data-v="1" aria-pressed="${!!q.short}">Short answer</button></div><div class="togs">${tog('pii', q.pii, 'Personal detail: keep it out of charts and filters')}</div>`;
    else mid = `<div class="g3"><label class="fl">Unit<input class="inp" data-k="unit" id="k-unit" maxlength="30" placeholder="days" value="${esc(q.unit)}"></label><label class="fl">Lowest<input class="inp" type="number" data-k="min" id="k-min" value="${esc(q.min)}"></label><label class="fl">Highest<input class="inp" type="number" data-k="max" id="k-max" value="${esc(q.max)}"></label></div>`;
    return `${sec}<div class="card pad qc open" data-id="${q.id}"><div class="row between"><span class="row"><span class="grip" draggable="true" title="Drag to reorder">${icon('grip')}</span><b>Question ${i + 1}</b></span><span class="row tight"><button class="ibtn" data-a="qup" ${i ? '' : 'disabled'} aria-label="Move up">${icon('up')}</button><button class="ibtn" data-a="qdn" ${i < n - 1 ? '' : 'disabled'} aria-label="Move down">${icon('down')}</button><button class="ibtn" data-a="qdup" aria-label="Duplicate question">${icon('copy')}</button><button class="ibtn" data-a="qdel" aria-label="Delete question">${icon('trash')}</button></span></div>
      <div class="tp" role="group" aria-label="Question type">${Object.entries(C.TYPES).map(([k, x]) => `<button data-a="type" data-v="${k}" aria-pressed="${k === q.type}">${icon(k, 16)}${x.name}</button>`).join('')}</div>
      <label class="fl">Question<textarea class="inp big" data-k="title" id="k-title" rows="2" maxlength="500" placeholder="Type your question">${esc(q.title)}</textarea></label>${bad}${mid}
      <details ${q.section || q.help || q.showIf ? 'open' : ''}><summary>More settings</summary><label class="fl">Help text<input class="inp" data-k="help" id="k-help" maxlength="500" value="${esc(q.help)}"></label><label class="fl">Start a new page here, with this heading<input class="inp" data-k="section" id="k-section" maxlength="120" placeholder="Leave empty to stay on the same page" value="${esc(q.section)}"></label>
      ${earlier.length ? `<div class="g2"><label class="fl">Show only if${sel('cq', [['', 'Always show'], ...earlier.map(x => [x.id, `${B.s.questions.indexOf(x) + 1}. ${label(x)}`])], src?.id || '', 'Show only if', 'cq')}</label>${src ? `<label class="fl">Answer is${sel('co', C.choices(src).map(c => [c.id, c.label]), q.showIf.o, 'Answer is', 'co')}</label>` : ''}</div>` : ''}</details>
      <div class="row between ft">${tog('required', q.required, 'Required')}<button class="btn soft" data-a="shut">Done</button></div></div>`;
  }
  const curQ = el => B.s.questions.find(q => q.id === el.closest('.qc')?.dataset.id);
  const focus = (s, end) => requestAnimationFrame(() => { const e = $(s); if (e) { e.focus({ preventScroll: true }); e.closest('.or,.qc')?.scrollIntoView({ block: 'nearest' }); if (end && e.setSelectionRange) e.setSelectionRange(e.value.length, e.value.length); } });
  const newOpt = (l = '') => ({ id: C.uid(6), label: l });
  function shape(q, type) {
    q.type = type;
    if (C.hasOptions(q)) { q.options = q.options?.length ? q.options : [newOpt(), newOpt()]; } if (type === 'number') { q.unit ??= ''; q.min ??= null; q.max ??= null; }
  }
  function addQ(type) { const q = { id: C.uid(8), type, title: '', help: '', required: false, section: '' }; shape(q, type); const i = B.s.questions.findIndex(x => x.id === B.cur); B.s.questions.splice(i < 0 ? B.s.questions.length : i + 1, 0, q); B.cur = q.id; drawQs(); focus('#k-title'); $('.qc.open').scrollIntoView({ block: 'center' }); }
  const move = (arr, i, d) => { const [x] = arr.splice(i, 1); arr.splice(i + d, 0, x); };
  // A condition must point to an earlier question; clear it when a move breaks that.
  function tidy() { let n = 0; B.s.questions.forEach((q, i) => { if (q.showIf && !B.s.questions.slice(0, i).some(x => x.id === q.showIf.q && (x.type === 'single' || x.type === 'multi') && C.choices(x).some(c => c.id === q.showIf.o))) { delete q.showIf; n++; } }); if (n) toast('A “Show only if” rule was removed because its question or option moved or changed.'); }
  async function save(quiet) {
    try { const r = await api('save', B.id, B.s); B.s = { ...r, responses: B.s.responses, status: C.statusOf(r) }; B.saved = snap(); B.bad = {}; if (!B.s.questions.some(q => q.id === B.cur)) B.cur = null; const y = scrollY; drawBuilder(); scrollTo(0, y); if (!quiet) toast('Survey saved.'); return true; } catch (e) { oops(e); return false; }
  }
  async function publish() {
    const p = C.problems(C.normalise(B.s));
    if (p.length) { B.bad = Object.fromEntries(p.filter(x => x.q).map(x => [x.q, x.msg])); const f = p.find(x => x.q); if (f) B.cur = f.q; drawQs(); $('.qc.open')?.scrollIntoView({ block: 'center' }); return toast(p[0].msg); }
    if (await save(true) && await setStatus(B.id, 'active')) { B.s.status = 'active'; B.saved = snap(); drawBuilder(); share(B.id); }
  }
  function preview() {
    const d = modal('<p class="note">Preview. Answers here are not saved.</p><div class="fbody pv"></div>', 'wide'), s = C.normalise(B.s), el = $('.pv', d);
    const go = () => SurveyForm.mount(el, s, { preview: true, onSubmit: async () => { el.oninput = el.onchange = el.onsubmit = null; el.innerHTML = `<div class="done">${icon('check', 52)}<h1>Thank you</h1><p>${esc(s.thanks || 'Your answers have been recorded.')}</p></div>`; } }); go();
  }

  /* ---------- survey analytics ---------- */
  async function analytics(id, tab) {
    if (!A || A.id !== id || A.stale) { const d = await api('results', id); A = { id, ...d, days: 0, place: '', f: [], row: '', col: '', sort: true, find: '', pg: 0 }; }
    A.tab = ['questions', 'compare', 'responses'].includes(tab) ? tab : 'summary'; drawA();
  }
  function scope() {
    const from = A.days ? Date.parse(C.dayOf(Date.now() - (A.days - 1) * C.DAY) + 'T00:00:00+05:30') : 0, P = C.placeDimension(A.survey);
    const base = A.responses.filter(r => r.start >= from && (!A.place || P.of(r)[0] === A.place)), all = A.responses.filter(r => r.done);
    const ds = A.f.map(f => ({ k: f.k, of: C.dimension(A.survey.questions.find(q => q.id === f.q), all).of }));
    return { base, done: base.filter(r => r.done && ds.every(d => d.of(r).includes(d.k))) };
  }
  const dims = () => { const all = A.responses.filter(r => r.done); return A.survey.questions.map((q, i) => ({ q, i, d: C.dimension(q, all) })).filter(x => x.d && x.d.keys.length > 1); };
  const qn = q => A.survey.questions.indexOf(q) + 1;
  function drawA() {
    const s = A.survey, { base, done } = scope(), has = A.responses.length, tabs = [['summary', 'Summary'], ['questions', 'Questions'], ['compare', 'Compare'], ['responses', 'Responses']];
    const chips = A.f.map((f, i) => { const q = s.questions.find(q => q.id === f.q); return `<span class="fc">${esc(label(q))}: <b>${esc(f.l)}</b><button data-a="fdel" data-i="${i}" aria-label="Remove filter">${icon('x', 14)}</button></span>`; }).join('');
    const body = !has ? `<section class="card">${empty('No responses yet', s.status === 'active' ? 'Share the link or QR code. Results appear here as visitors answer.' : 'This survey is not open.', s.status === 'active' ? `<button class="btn" data-a="share" data-id="${s.id}">Share survey</button>` : `<a class="btn" href="#/edit/${s.id}">Edit survey</a>`)}</section>`
      : !done.length && A.tab !== 'summary' ? `<section class="card">${empty('No responses match these filters', 'Widen the period or remove a filter.', '<button class="btn soft" data-a="fclear">Clear filters</button>')}</section>`
      : A.print ? tabsBody.summary(base, done) + tabsBody.questions(base, done) : tabsBody[A.tab](base, done);
    frame('analytics', [['Analytics', '#/analytics'], [s.title]], `<section class="ban slim">${scene()}<div>${pill(s.status)}<h1>${esc(s.title)}</h1><p>${int(s.questions.length)} questions, created ${date(s.created)}</p></div></section>
      ${A.responses.some(r => r.sample) ? `<p class="note">These are made-up sample responses.${embedded ? '' : ' <button class="lnk" data-a="clearsample">Remove sample responses</button>'}</p>` : ''}
      ${has ? `<section class="card pad filt"><div class="row between"><div class="tabs">${tabs.map(([k, l]) => `<a href="#/analytics/${s.id}/${k}" ${A.tab === k ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</div><span class="muted"><b class="ink">${int(done.length)}</b> completed response${done.length === 1 ? '' : 's'}</span></div><div class="row fr">${sel('adays', [[0, 'All dates'], ...PERIOD], A.days, 'Period', 'adays')}${s.points.length ? sel('aplace', [['', 'All collection points'], ...C.placeDimension(s).keys.map(k => [k.id, k.label])], A.place, 'Collection point', 'aplace') : ''}<button class="btn ghost" data-a="fadd">${icon('filter', 16)}Filter by answer</button>${chips}${chips || A.days || A.place ? '<button class="lnk" data-a="fclear">Clear all</button>' : ''}</div><p class="po">${esc([(PERIOD.find(x => x[0] === A.days) || [0, 'All dates'])[1], C.placeDimension(s).keys.find(k => k.id === A.place)?.label || 'All collection points', ...A.f.map(f => `${label(s.questions.find(q => q.id === f.q))}: ${f.l}`)].join(' | '))}. Printed ${date(Date.now())}.</p></section>` : ''}<div id="ab">${body}</div>`,
      `<a class="btn ghost" href="#/edit/${s.id}">${icon('edit')}Edit</a>${has ? `<button class="btn ghost" data-a="print">${icon('print')}Print report</button><button class="btn ghost" data-a="csv">${icon('down2')}Export CSV</button>` : ''}${s.status === 'active' ? `<button class="btn" data-a="share" data-id="${s.id}">${icon('share')}Share</button>` : ''}`);
    if ($('#line')) { const t = done.map(r => r.done), first = t.reduce((a, b) => Math.min(a, b), Date.now()); line($('#line'), t, A.days || Math.max(7, Math.ceil((Date.now() - first) / C.DAY) + 1)); }
  }
  const tabsBody = {
    summary(base, done) {
      const s = A.survey, now = Date.now(), wk = A.responses.filter(r => r.done), a = wk.filter(r => r.done > now - 7 * C.DAY).length, b = wk.filter(r => r.done > now - 14 * C.DAY && r.done <= now - 7 * C.DAY).length;
      const fin = base.filter(r => r.done).length, reach = C.reach(s, base), P = C.placeDimension(s), pn = {}; done.forEach(r => { const k = P.of(r)[0]; pn[k] = (pn[k] || 0) + 1; });
      const tops = s.questions.map(q => ({ q, x: C.hasOptions(q) || q.type === 'number' ? C.summarise(q, s, done) : null })).filter(t => t.x && t.x.answered);
      const best = t => t.q.type === 'number' ? { l: `Average ${one(t.x.mean)} ${t.q.unit}`, p: null } : t.q.type === 'rank' ? (r => ({ l: r.label, p: r.first, s: 'ranked it first' }))([...t.x.rows].sort((a, b) => b.score - a.score)[0]) : (r => ({ l: r.label, p: r.pct, s: 'chose it' }))([...t.x.rows].sort((a, b) => b.n - a.n)[0]);
      return `<div class="stats">${stat('people', 'g', 'Completed responses', int(done.length), `${int(base.length - fin)} started but did not finish`)}${stat('check', 'b', 'Completion rate', base.length ? p0(C.pct(fin, base.length)) : '–', A.f.length ? 'Before answer filters' : 'Of people who began')}${stat('clock', 'o', 'Median time', dur(C.median(done.map(r => r.done - r.start))), 'To complete the survey')}${stat('pulse', 'r', 'Last 7 days', int(a), b ? `${a >= b ? '+' : '−'}${int(Math.abs(a - b))} on the 7 days before` : 'All responses, unfiltered')}</div>
      <section class="card pad"><h2>Responses over time</h2><p class="muted">Completed responses in this view</p><div class="line" id="line"></div></section>
      <div class="two"><section class="card pad"><h2>How far people get</h2><p class="muted">Share of people who began and reached each question</p><div class="cols" role="img" aria-label="${p0(reach.at(-1) || 0)} reached the last question">${reach.map((v, i) => `<div data-tip="${esc(`Question ${i + 1}, ${label(s.questions[i])}: ${p0(v)}`)}"><i style="height:${v}%"></i></div>`).join('')}</div><div class="colx"><span>Question 1</span><span>Question ${reach.length}</span></div><p class="sm">${drop(reach, s)}</p></section>
      <section class="card pad"><h2>Collection points</h2><p class="muted">Share of completed responses</p>${s.points.length ? P.keys.filter(k => pn[k.id] || k.id !== '-').map(k => bar({ label: k.label, n: pn[k.id] || 0, pct: C.pct(pn[k.id] || 0, done.length) })).join('') : '<p class="sm">This survey has no collection points. Add them in Edit to give each place its own link.</p>'}</section></div>
      <section class="card"><div class="pad nb"><h2>Top result for each question</h2></div><div class="scroll"><table class="tbl"><thead><tr><th>Question</th><th>Leading answer</th><th class="num">Share</th><th class="num hs">Answered</th></tr></thead><tbody>${tops.map(t => { const b = best(t); return `<tr><td>${qn(t.q)}. ${esc(label(t.q))}</td><td><b>${esc(b.l)}</b></td><td class="num">${b.p == null ? '–' : `${p0(b.p)} <small class="muted">${b.s}</small>`}</td><td class="num hs">${int(t.x.answered)}</td></tr>`; }).join('')}</tbody></table></div></section>`;
    },
    questions(base, done) {
      return `<div class="row between qh"><h2>Results by question</h2><div class="seg wide np"><button data-a="sort" data-v="1" aria-pressed="${A.sort}">Highest first</button><button data-a="sort" data-v="" aria-pressed="${!A.sort}">Survey order</button></div></div><div class="qgrid">${A.survey.questions.map((q, i) => qresult(q, i, done)).join('')}</div>`;
    },
    compare(base, done) {
      const ds = dims(), P = C.placeDimension(A.survey), opts = ds.map(x => [x.q.id, `${x.i + 1}. ${label(x.q)}`]);
      const get = id => id === 'place' ? { q: { title: 'Collection point' }, d: P } : ds.find(x => x.q.id === id), cho = ds.filter(x => x.q.type === 'single' || x.q.type === 'multi');
      A.row = get(A.row) ? A.row : ([...cho].sort((a, b) => b.d.keys.length - a.d.keys.length)[0] || ds[0])?.q.id; A.col = get(A.col) ? A.col : A.survey.points.length ? 'place' : (cho[0] || ds[0])?.q.id;
      if (!A.row || !A.col) return `<section class="card">${empty('Nothing to compare', 'Comparisons need at least one choice or number question.')}</section>`;
      const r = get(A.row), c = get(A.col), t = C.crosstab(r.d, c.d, done), all = [...opts, ...(A.survey.points.length ? [['place', 'Collection point']] : [])];
      const low = t.cols.some(c => c.n < 30);
      return `<section class="card pad"><h2>Compare answers across groups</h2><p class="muted">Pick a question, then the groups to split it by. Each column shows percentages within that group.</p><div class="g2"><label class="fl">Question${sel('crow', opts, A.row, 'Question', 'crow')}</label><label class="fl">Split by${sel('ccol', all, A.col, 'Split by', 'ccol')}</label></div>
      ${t.cols.length ? `<div class="scroll"><table class="heat"><thead><tr><th>${esc(label(r.q))}</th><th>All<small>${int(t.all)}</small></th>${t.cols.map(c => `<th>${esc(c.label)}<small>${int(c.n)}${c.n < 30 ? '*' : ''}</small></th>`).join('')}</tr></thead><tbody>${t.rows.map(w => `<tr><th>${esc(w.label)}</th><td>${p0(w.pct)}</td>${w.cells.map((x, i) => `<td style="--a:${Math.min(62, x.pct * .72).toFixed(0)}%" data-tip="${esc(`${w.label}, ${t.cols[i].label}: ${int(x.n)} of ${int(t.cols[i].n)}`)}">${p0(x.pct)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="muted sm">${low ? '* Fewer than 30 responses in this group, so treat its percentages with care. ' : ''}${r.q.type === 'multi' ? 'People could choose several answers, so columns can add up to more than 100%.' : ''}</p>` : empty('No overlap', 'Nobody in this view answered both.')}</section>`;
    },
    responses(base, done) {
      const f = A.find.trim().toLowerCase(), rs = [...done].sort((a, b) => b.done - a.done).filter(r => !f || A.survey.questions.some(q => say(q, r).toLowerCase().includes(f)));
      const n = 25, last = Math.max(0, Math.ceil(rs.length / n) - 1); A.pg = Math.min(A.pg, last); A.rs = rs;
      const show = A.survey.questions.filter(q => q.type === 'single' || q.type === 'text' && q.short && !q.pii).slice(0, 2), pl = r => A.survey.points.find(p => p.id === r.place)?.label || '–';
      return `<section class="card"><div class="pad nb head"><h2>Individual responses</h2><label class="srch">${icon('search', 16)}<input id="find" type="search" placeholder="Search answers" aria-label="Search answers" value="${esc(A.find)}"></label></div>${rs.length ? `<div class="scroll"><table class="tbl"><thead><tr><th>Submitted</th><th class="hs">Collection point</th><th class="hs">Interviewer</th>${show.map(q => `<th>${esc(label(q))}</th>`).join('')}<th class="hs">Time taken</th><th class="acts">Details</th></tr></thead><tbody>${rs.slice(A.pg * n, A.pg * n + n).map((r, i) => `<tr><td>${when(r.done)}</td><td class="hs">${esc(pl(r))}</td><td class="hs">${esc(r.by || '–')}</td>${show.map(q => `<td>${esc(say(q, r) || '–')}</td>`).join('')}<td class="hs">${dur(r.done - r.start)}</td><td class="acts"><button class="lnk" data-a="rview" data-i="${A.pg * n + i}">View</button></td></tr>`).join('')}</tbody></table></div><div class="pad row between"><span class="muted">${int(A.pg * n + 1)} to ${int(Math.min(rs.length, A.pg * n + n))} of ${int(rs.length)}</span><span class="row"><button class="btn ghost" data-a="pg" data-v="-1" ${A.pg ? '' : 'disabled'}>Previous</button><button class="btn ghost" data-a="pg" data-v="1" ${A.pg < last ? '' : 'disabled'}>Next</button></span></div>` : empty('No answers match', 'Try another word.')}</section>`;
    }
  };
  function drop(r, s) {
    let k = 0, d = 0; r.forEach((v, i) => { const x = (i ? r[i - 1] : 100) - v; if (i && x > d) { d = x; k = i; } });
    return d >= 1 ? `Biggest drop: ${p0(d)} of people stop between question ${k} and question ${k + 1}, “${esc(label(s.questions[k]))}”.` : 'No single question stands out as a stopping point.';
  }
  const quotes = (list, n = 6) => `<div class="quotes">${list.slice(0, n).map(t => `<blockquote>${esc(t.text)}<small>${when(t.done)}</small></blockquote>`).join('')}</div>`;
  function qresult(q, i, done) {
    const x = C.summarise(q, A.survey, done), sort = r => A.sort ? [...r].sort((a, b) => q.type === 'rank' ? b.score - a.score : b.n - a.n) : r; let b = '', wide = false;
    if (!x.answered) b = '<p class="muted">No answers in this view.</p>';
    else if (q.pii) b = `<p class="muted">${icon('lock', 15)} ${int(x.answered)} collected. Personal details stay out of charts. See them under Responses.</p>`;
    else if (q.type === 'single' || q.type === 'multi') b = sort(x.rows).map(bar).join('') + (q.type === 'multi' ? '<p class="muted sm">People could choose several, so this can add up to more than 100%.</p>' : '');
    else if (q.type === 'rank') { wide = true; b = `<div class="scroll"><table class="tbl rkt"><thead><tr><th>Option</th><th>Preference score</th><th class="num">Ranked first</th><th class="num">Average rank</th></tr></thead><tbody>${sort(x.rows).map(r => `<tr data-tip="${esc(`${r.label}: ranked by ${int(r.n)} people`)}"><td>${esc(r.label)}</td><td><div class="mini"><span class="tr"><i style="width:${r.score}%"></i></span>${Math.round(r.score)}</div></td><td class="num">${p0(r.first)}</td><td class="num">${r.avg ? one(r.avg) : '–'}</td></tr>`).join('')}</tbody></table></div><p class="muted sm">Score out of 100: first place earns full points, each lower place earns less, and options left unranked earn none. Average rank counts only people who ranked the option.</p>`; }
    else if (q.type === 'number') { const m = Math.max(...x.bins.map(b => b.n)); b = `<div class="facts">${[['Average', one(x.mean)], ['Median', one(x.median)], ['Lowest', one(x.min)], ['Highest', one(x.max)]].map(([l, v]) => `<div><small>${l}</small><b>${v}</b></div>`).join('')}</div><div class="hist">${x.bins.map(b => `<div data-tip="${esc(`${b.label} ${q.unit}: ${int(b.n)} (${p0(b.pct)})`)}"><span>${p0(b.pct)}</span><i style="height:${b.n / m * 100}px"></i><small>${b.label}</small></div>`).join('')}</div>${q.unit ? `<p class="muted sm ctr">${esc(q.unit[0].toUpperCase() + q.unit.slice(1))}</p>` : ''}`; }
    else if (q.short) b = x.rows.slice(0, 8).map(bar).join('') + (x.rows.length > 8 ? `<button class="lnk np" data-a="texts" data-q="${q.id}">See all ${int(x.rows.length)} different answers</button>` : '');
    else { wide = true; b = `${x.words.length ? `<p class="muted sm">Words people used most, with the number of answers they appear in</p><div class="words">${x.words.map(w => `<button data-a="texts" data-q="${q.id}" data-w="${esc(w.word)}">${esc(w.word)} <b>${int(w.n)}</b></button>`).join('')}</div>` : ''}${quotes(x.texts, A.print ? 12 : 4)}${x.texts.length > 4 ? `<button class="btn soft np" data-a="texts" data-q="${q.id}">Read all ${int(x.texts.length)} answers</button>` : ''}`; }
    if (x.others?.length) { const m = new Map(); x.others.forEach(o => m.set(o.text, (m.get(o.text) || 0) + 1)); b += `<p class="oth2"><b>Others said:</b> ${[...m].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([t, n]) => esc(t) + (n > 1 ? ` (${int(n)})` : '')).join(', ')}</p>`; }
    return `<section class="card pad qr ${wide ? 'w' : ''}"><p class="ty">${icon(q.type, 15)}${q.type === 'text' && q.short ? 'Short answer' : C.TYPES[q.type].name}</p><h3>${i + 1}. ${esc(label(q))}</h3><p class="muted sm">${int(x.answered)} answered${x.asked > x.answered ? `, ${int(x.asked - x.answered)} skipped` : ''}${q.showIf ? `, asked to ${int(x.asked)} people` : ''}</p>${b}</section>`;
  }
  function texts(qid, word = '') {
    const q = A.survey.questions.find(q => q.id === qid), all = C.summarise(q, A.survey, scope().done).texts;
    const d = modal(`<h2>${esc(label(q))}</h2><label class="srch">${icon('search', 16)}<input type="search" id="tx" aria-label="Search answers" placeholder="Search answers" value="${esc(word)}"></label><p class="muted" id="txn"></p><div id="txl"></div>`, 'wide');
    const up = () => { const f = $('#tx', d).value.trim().toLowerCase(), l = all.filter(t => t.text.toLowerCase().includes(f)); $('#txn', d).textContent = `${int(l.length)} answers${l.length > 300 ? ', showing the latest 300. Export CSV for all.' : ''}`; $('#txl', d).innerHTML = quotes(l, 300); }; $('#tx', d).oninput = up; up();
  }
  function say(q, r) {
    const a = r.answers[q.id]; if (a == null) return ''; if (typeof a !== 'object') return String(a);
    const cs = C.choices(q), l = C.picks(a).map(k => (cs.find(c => c.id === k)?.label || '(removed option)') + (k === 'other' && a.other ? ': ' + a.other : ''));
    return q.type === 'rank' ? l.map((x, i) => `${i + 1}. ${x}`).join('; ') : l.join('; ');
  }
  function rview(i) {
    const r = A.rs[i]; if (!r) return;
    const d = modal(`<h2>Response from ${when(r.done)}</h2><p class="muted">${esc(A.survey.points.find(p => p.id === r.place)?.label || 'No collection point')}${r.by ? `, interviewed by ${esc(r.by)}` : ''}, took ${dur(r.done - r.start)}</p><dl class="ans">${A.survey.questions.filter(q => C.visible(q, A.survey, r.answers)).map(q => `<dt>${qn(q)}. ${esc(label(q))}</dt><dd>${esc(say(q, r)) || '<span class="muted">Not answered</span>'}</dd>`).join('')}</dl><div class="row between"><button class="btn ghost red" data-del>${icon('trash')}Delete</button><span class="row"><button class="btn ghost" data-go="-1" ${i ? '' : 'disabled'}>Previous</button><button class="btn ghost" data-go="1" ${i < A.rs.length - 1 ? '' : 'disabled'}>Next</button></span></div>`, 'wide');
    d.onclick = async e => {
      const g = e.target.closest('[data-go]'); if (g) { d.close(); return rview(i + Number(g.dataset.go)); }
      if (e.target.closest('[data-del]')) { d.close(); if (await ask('Delete this response?', 'It will be removed from all results. This cannot be undone.', 'Delete response', true)) { try { await api('removeResponse', r.id); A.responses = A.responses.filter(x => x.id !== r.id); drawA(); toast('Response deleted.'); } catch (x) { oops(x); } } }
    };
  }
  function csv() {
    const s = A.survey, rs = scope().done.sort((a, b) => a.done - b.done), c = v => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
    const iso = t => new Date(t + 5.5 * 36e5).toISOString().slice(0, 16).replace('T', ' ');
    const out = [['Response', 'Submitted (IST)', 'Minutes taken', 'Collection point', 'Interviewer', ...s.questions.map((q, i) => `${i + 1}. ${label(q)}`)], ...rs.map((r, i) => [i + 1, iso(r.done), ((r.done - r.start) / 6e4).toFixed(1), s.points.find(p => p.id === r.place)?.label, r.by, ...s.questions.map(q => say(q, r))])];
    download(fname(s) + '.csv', '\ufeff' + out.map(r => r.map(c).join(',')).join('\r\n'), 'text/csv'); toast(`Exported ${int(rs.length)} responses.`);
  }
  function addFilter() {
    const ds = dims(); if (!ds.length) return toast('This survey has no questions to filter by.');
    const d = modal(`<h2>Filter by answer</h2><label class="fl">Question${sel('fq', ds.map(x => [x.q.id, `${x.i + 1}. ${label(x.q)}`]), ds[0].q.id, 'Question')}</label><label class="fl">Answer<span id="fas"></span></label><p class="muted sm">Every chart will show only people who gave this answer.</p><div class="row end"><button class="btn" data-go>Add filter</button></div>`, 'small');
    const up = () => { $('#fas', d).innerHTML = sel('fa', ds.find(x => x.q.id === $('#fq', d).value).d.keys.map(k => [k.id, k.label]), '', 'Answer'); }; $('#fq', d).onchange = up; up();
    $('[data-go]', d).onclick = () => { const e = $('#fa', d); A.f.push({ q: $('#fq', d).value, k: e.value, l: e.selectedOptions[0].textContent }); A.pg = 0; d.close(); drawA(); };
  }

  /* ---------- events ---------- */
  const acts = {
    imtext: () => { M.text = $('#imt').value; return importRun(async () => { if (!M.text.trim()) throw new Error('Paste your questions first.'); return Importer.parseText(M.text, ''); }); }, imtpl: () => download('survey-template.csv', Importer.TEMPLATE, 'text/csv'), imback: () => { M.res = null; importPage(); scrollTo(0, 0); }, imgo: importCreate,
    qsrc: t => { Q.src = t.dataset.v; route(true); }, qink: t => { Q.ink = t.dataset.v; $$('.inks button').forEach(b => b.setAttribute('aria-pressed', b === t)); qrDraw(); }, qpng: qrPng, qsvg: () => { const t = qrTarget(); download(t.name + '-qr.svg', qrMake(t).svg, 'image/svg+xml'); }, qprint: () => qrPrint([qrTarget()]), qall: () => qrPrint(Q.s.points.map(p => qrTarget(p.id))), qcopy: () => copy(qrTarget().url),
    new: newSurvey, more: t => more(t.dataset.id), share: t => share(t.dataset.id).catch(oops), tab: t => { V.tab = t.dataset.v; route(true); }, view: t => { V.view = t.dataset.v; route(true); },
    async logout() { if (cloud) UI.signOut(); else await call('logout').catch(() => { }); login(); },
    add: t => { t.closest('dialog')?.close(); addQ(t.dataset.v); }, addmenu() { B.cur = null; const d = modal(`<h2>Choose a question type</h2>${types()}`, 'small'); d.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) { e.stopPropagation(); acts.add(b); } }); },
    open: t => { B.cur = curQ(t).id; drawQs(); }, shut: () => { B.cur = null; drawQs(); }, save: () => save(), publish, preview,
    type: t => { shape(curQ(t), t.dataset.v); tidy(); drawQs(); }, short: t => { curQ(t).short = !!t.dataset.v; drawQs(); },
    qup: t => { const i = B.s.questions.indexOf(curQ(t)); move(B.s.questions, i, -1); tidy(); drawQs(); }, qdn: t => { const i = B.s.questions.indexOf(curQ(t)); move(B.s.questions, i, 1); tidy(); drawQs(); },
    qdup: t => { const q = curQ(t), n = structuredClone(q); n.id = C.uid(8); n.section = ''; B.s.questions.splice(B.s.questions.indexOf(q) + 1, 0, n); B.cur = n.id; drawQs(); },
    qdel: t => { const old = JSON.stringify(B.s.questions), b = B, q = curQ(t), i = B.s.questions.indexOf(q); B.s.questions.splice(i, 1); B.cur = null; tidy(); drawQs(); toast('Question deleted.', () => { if (B === b) { B.s.questions = JSON.parse(old); B.cur = q.id; drawQs(); } }); },
    oadd: t => { const q = curQ(t), o = newOpt(); q.options.push(o); drawQs(); focus(`#o-${q.id}-${o.id}`); },
    odel: t => { const q = curQ(t), id = t.closest('.or').dataset.o; q.options = q.options.filter(o => o.id !== id); tidy(); drawQs(); },
    oup: t => { const q = curQ(t); move(q.options, q.options.findIndex(o => o.id === t.closest('.or').dataset.o), -1); drawQs(); }, odn: t => { const q = curQ(t); move(q.options, q.options.findIndex(o => o.id === t.closest('.or').dataset.o), 1); drawQs(); },
    fadd: addFilter, fdel: t => { A.f.splice(+t.dataset.i, 1); drawA(); }, fclear: () => { A.f = []; A.days = 0; A.place = ''; drawA(); }, sort: t => { A.sort = !!t.dataset.v; drawA(); }, csv, texts: t => texts(t.dataset.q, t.dataset.w), rview: t => rview(+t.dataset.i), pg: t => { A.pg += +t.dataset.v; drawA(); },
    print() { A.print = true; drawA(); setTimeout(() => { try { window.print(); } finally { A.print = false; drawA(); } }, 150); },
    async clearsample() { if (await ask('Remove sample responses?', 'Only the made-up responses are removed. The survey stays.', 'Remove', true)) { await api('clearSample', A.id); A.stale = true; route(); } }
  };
  app.addEventListener('click', e => { const t = e.target.closest('[data-a]'); if (!t || t.disabled) return; const r = acts[t.dataset.a]?.(t); r?.catch?.(oops); });
  app.addEventListener('input', e => {
    const t = e.target, d = t.dataset;
    if (t.id === 'im-title') M.res.title = t.value; else if (t.id === 'imt') M.text = t.value;
    else if (t.id === 'q') { V.q = t.value; $('#tb').innerHTML = here === 'surveys' ? surveysBody() : table(); }
    else if (t.id === 'q-by' || t.id === 'q-url' || t.id === 'q-title') { Q[t.id.slice(2)] = t.value; qrDraw(); }
    else if (t.id === 'find') { A.find = t.value; A.pg = 0; const p = t.selectionStart; $('#ab').innerHTML = tabsBody.responses(null, scope().done); const f = $('#find'); f.focus(); f.setSelectionRange(p, p); }
    else if (B && d.s) { B.s[d.s] = t.value; mark(); }
    else if (B && t.id === 'b-points') { const old = B.s.points; B.s.points = [...new Set(t.value.split('\n').map(x => x.trim()).filter(Boolean))].map((l, i) => ({ id: old.find(p => p.label === l)?.id || (B.pid ??= {})[l] || (B.pid[l] = C.uid(6)), label: l })); mark(); }
    else if (B && d.opt) { curQ(t).options.find(o => o.id === d.opt).label = t.value; mark(); }
    else if (B && d.k) { const q = curQ(t); q[d.k] = t.type === 'number' ? (t.value === '' ? null : Number(t.value)) : t.value; mark(); }
  });
  app.addEventListener('change', e => {
    const t = e.target, c = t.dataset.ch, v = t.value;
    if (t.id === 'imf') { const f = t.files[0]; if (f) importRun(() => Importer.readFile(f)); }
    else if (t.dataset.im) { const x = M.res.items[t.closest('.imq').dataset.i]; if (t.dataset.im === 'on') x.off = !t.checked; else { shape(x.q, v); x.notes = x.notes.filter(n => !/^Set to/.test(n)); } const y = scrollY, k = `.imq[data-i="${t.closest('.imq').dataset.i}"] [data-im=${t.dataset.im}]`; importPage(); scrollTo(0, y); $(k)?.focus({ preventScroll: true }); }
    else if (t.id === 'q-id') { Q.p = ''; Q.id = v; if (location.hash === '#/qr') route(true); else location.hash = '#/qr'; } else if (t.id === 'q-p') { Q.p = v; qrDraw(); } else if (t.id === 'q-mark' || t.id === 'q-place') { Q[t.id.slice(2)] = t.checked; qrDraw(); }
    else if (t.dataset.t) { curQ(t)[t.dataset.t] = t.checked; tidy(); drawQs(); }
    else if (c === 'days') { V.days = +v; route(true); } else if (c === 'adays') { A.days = +v; A.pg = 0; drawA(); } else if (c === 'aplace') { A.place = v; A.pg = 0; drawA(); } else if (c === 'crow') { A.row = v; drawA(); } else if (c === 'ccol') { A.col = v; drawA(); }
    else if (c === 'cq') { const q = curQ(t), s = B.s.questions.find(x => x.id === v); if (s) q.showIf = { q: v, o: C.choices(s)[0].id }; else delete q.showIf; drawQs(); } else if (c === 'co') { curQ(t).showIf.o = v; mark(); }
  });
  app.addEventListener('keydown', e => { const d = e.target.dataset; if (e.key === 'Enter' && !e.isComposing && d.opt) { e.preventDefault(); const q = curQ(e.target), i = q.options.findIndex(o => o.id === d.opt), o = newOpt(); q.options.splice(i + 1, 0, o); drawQs(); focus(`#o-${q.id}-${o.id}`); } });
  app.addEventListener('paste', e => {
    const d = e.target.dataset; if (!d?.opt) return; const l = e.clipboardData.getData('text').split(/\r?\n/).map(x => x.replace(/^[\s•\-*]+/, '').trim()).filter(Boolean); if (l.length < 2) return;
    e.preventDefault(); const q = curQ(e.target), i = q.options.findIndex(o => o.id === d.opt); if (!q.options[i].label) q.options[i].label = l.shift(); q.options.splice(i + 1, 0, ...l.map(newOpt)); q.options = q.options.filter(o => o.label); drawQs();
  });
  let drag = null;
  app.addEventListener('dragstart', e => { const g = e.target.closest?.('.grip'); if (g) { drag = curQ(g); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); e.dataTransfer.setDragImage(g.closest('.qc'), 10, 10); } });
  const over = e => { $$('.drop').forEach(x => x.classList.remove('drop', 'aft')); const c = drag && e.target.closest?.('.qc'); if (!c) return null; const b = c.getBoundingClientRect(); return { c, aft: e.clientY > b.top + b.height / 2 }; };
  app.addEventListener('dragover', e => { const o = over(e); if (o) { e.preventDefault(); o.c.classList.add('drop'); o.c.classList.toggle('aft', o.aft); } });
  app.addEventListener('drop', e => { const o = over(e); if (!o) return; e.preventDefault(); const t = curQ(o.c), a = B.s.questions; if (t !== drag) { a.splice(a.indexOf(drag), 1); a.splice(a.indexOf(t) + (o.aft ? 1 : 0), 0, drag); tidy(); drawQs(); } drag = null; });
  app.addEventListener('dragend', () => { drag = null; $$('.drop').forEach(x => x.classList.remove('drop', 'aft')); });
  addEventListener('beforeunload', e => { if (dirty()) e.preventDefault(); });

  /* ---------- sign in and routing ---------- */
  function login() {
    B = A = null; $$('dialog').forEach(d => d.close());
    let saved = ''; try { saved = localStorage.getItem('kt-email') || ''; } catch { }
    app.innerHTML = `<div class="login"><div class="lart">${scene()}</div><form class="card"><img src="${esc(logo())}" alt="Kerala, God’s Own Country" width="136" height="104"><h1>Survey portal</h1>${cloud ? `<label class="fl">Email<input class="inp" id="em" type="email" autocomplete="username" required value="${esc(saved)}"></label>` : ''}<div class="fl"><label for="pw">Password</label><div class="pwf"><input class="inp" id="pw" type="password" autocomplete="current-password" required><button type="button" id="pws" aria-pressed="false">${icon('eye')}<span>Show</span></button></div></div><label class="ck"><input type="checkbox" id="rem" ${saved ? 'checked' : ''}>Remember me on this device</label><p class="err" role="alert"></p><button class="btn">Sign in</button></form></div>`;
    $('#pws').onclick = () => { const p = $('#pw'), on = p.type === 'password'; p.type = on ? 'text' : 'password'; $('#pws').setAttribute('aria-pressed', on); $('#pws').innerHTML = `${icon(on ? 'eyeoff' : 'eye')}<span>${on ? 'Hide' : 'Show'}</span>`; p.focus(); };
    $(cloud && !saved ? '#em' : '#pw').focus(); $('form', app).onsubmit = async e => { e.preventDefault(); const keep = $('#rem').checked; try { if (cloud) { const em = $('#em').value.trim(); await UI.signIn(em, $('#pw').value, keep); try { await api('list'); } catch (x) { UI.signOut(); throw x; } try { keep ? localStorage.setItem('kt-email', em) : localStorage.removeItem('kt-email'); } catch { } } else await call('login', '', $('#pw').value, keep); route(); } catch (x) { $('.err', app).textContent = x.message; } };
  }
  let lastHash = location.hash, skip = false, turn = 0;
  async function route(stay) {
    if (skip) { skip = false; return; }
    if (stay !== true && dirty() && location.hash !== lastHash) {
      const want = location.hash; skip = true; location.hash = lastHash;
      if (await ask('Leave without saving?', 'Your changes to this survey have not been saved.', 'Leave', true)) { B = null; location.hash = want; } return;
    }
    const y = scrollY, mine = ++turn, [, a = '', id, tab] = location.hash.split('?')[0].split('/'), same = stay === true || (a === 'analytics' && id && lastHash.startsWith('#/analytics/' + id)); lastHash = location.hash;
    try {
      if (a === 's' && embedded) { B = null; app.innerHTML = '<p class="note pvn">Preview of the visitor form. <a href="#/surveys">Back to the portal</a></p><div id="vf"></div>'; await SurveyForm.page($('#vf'), id, new URLSearchParams(location.hash.split('?')[1])); if (A) A.stale = true; scrollTo(0, 0); return; }
      if (a !== 'edit') B = null; if (a !== 'analytics' || !id) A = null;
      if (stay !== true) await reload(); if (mine !== turn) return;
      if (a === 'edit') await builder(id); else if (a === 'analytics' && id) await analytics(id, tab); else if (a === 'qr') await qrPage(stay === true ? '' : id); else if (a === 'import') importPage(); else { here = a; (pages[a || 'overview'] || pages.overview)(); }
      document.title = (a === 'edit' ? 'Edit survey' : a === 'analytics' ? 'Analytics' : a === 'surveys' ? 'Surveys' : a === 'qr' ? 'QR codes' : a === 'import' ? 'Survey from a document' : 'Overview') + ' – Kerala Tourism surveys';
      scrollTo(0, same ? y : 0);
    } catch (e) { if (e.status === 401) login(); else { frame('', [['Not available']], `<section class="card">${empty('This page could not be opened', esc(e.message), '<a class="btn" href="#/">Go to overview</a>')}</section>`); } }
  }
  addEventListener('hashchange', route);
  (async () => { if (cloud) { if (!UI.session()) return login(); } else if (!embedded) { try { const s = await (await fetch('/api/session')).json(); demo = s.demo; if (!s.admin) return login(); } catch { } } route(); })();
})();

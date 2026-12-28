/* The survey as a visitor sees it. Also used for the builder's preview. */
const SurveyForm = (() => {
  'use strict';
  const { esc, icon, call, logo } = UI;

  function pagesOf(survey) {
    const pages = [];
    survey.questions.forEach(q => { if (!pages.length || q.section) pages.push({ title: q.section, qs: [] }); pages.at(-1).qs.push(q); });
    return pages;
  }

  function mount(el, survey, { onBegin = () => { }, onReach = () => { }, onSubmit, preview }) {
    const answers = {}, pages = pagesOf(survey); let page = 0, begun = false, busy = false, reached = -1;
    const at = new Map(survey.questions.map((q, i) => [q.id, i]));

    const field = q => {
      const a = answers[q.id], id = 'f-' + q.id, lab = `aria-labelledby="l-${q.id}"`;
      if (q.type === 'text') return q.short ? `<input class="inp" id="${id}" data-q="${q.id}" ${lab} maxlength="300" value="${esc(a)}" ${/e-?mail/i.test(q.title) ? 'type="email" autocomplete="email"' : ''}>` : `<textarea class="inp" id="${id}" data-q="${q.id}" ${lab} rows="4" maxlength="4000">${esc(a)}</textarea>`;
      if (q.type === 'number') return `<div class="numf"><input class="inp" id="${id}" data-q="${q.id}" ${lab} type="number" inputmode="decimal" step="any" ${q.min != null ? `min="${q.min}"` : ''} ${q.max != null ? `max="${q.max}"` : ''} value="${esc(a)}">${q.unit ? `<span>${esc(q.unit)}</span>` : ''}</div>`;
      const cs = Core.choices(q), sel = Core.picks(a);
      const other = sel.includes('other') ? `<input class="inp oth" data-other="${q.id}" aria-label="Please specify" placeholder="Please specify" maxlength="300" value="${esc(a.other)}">` : '';
      if (q.type === 'rank') return `<div class="opts two" role="group" ${lab}>${cs.map(c => { const i = sel.indexOf(c.id); return `<button type="button" class="opt ${i >= 0 ? 'on' : ''}" data-rank="${q.id}" data-v="${esc(c.id)}" aria-pressed="${i >= 0}"><b class="rk">${i >= 0 ? i + 1 : ''}</b><span>${esc(c.label)}</span></button>`; }).join('')}</div>${other}${sel.length ? `<button type="button" class="lnk" data-clear="${q.id}">Clear ranking</button>` : ''}`;
      const t = q.type === 'single' ? 'radio' : 'checkbox';
      return `<div class="opts ${cs.length > 4 ? 'two' : ''}" role="${t === 'radio' ? 'radiogroup' : 'group'}" ${lab}>${cs.map(c => `<label class="opt ${sel.includes(c.id) ? 'on' : ''}"><input type="${t}" name="${q.id}" data-pick="${q.id}" value="${esc(c.id)}" ${sel.includes(c.id) ? 'checked' : ''}><span>${esc(c.label)}</span></label>`).join('')}</div>${other}`;
    };
    const card = q => `<section class="fq" id="q-${q.id}" ${Core.visible(q, survey, answers) ? '' : 'hidden'}><h3 id="l-${q.id}">${esc(q.title || 'Untitled question')}${q.required ? '<i title="Required">*</i>' : ''}</h3>${q.help || q.limit ? `<p class="help">${esc(q.help)}${q.limit ? ` Pick up to ${q.limit}.` : ''}</p>` : ''}<div class="fld">${field(q)}</div><p class="err" role="alert"></p></section>`;

    function draw() {
      const p = pages[page], last = page === pages.length - 1;
      el.innerHTML = `<div class="prog" ${pages.length > 1 ? '' : 'hidden'} role="progressbar" aria-label="Survey progress" aria-valuemin="0" aria-valuemax="${pages.length}" aria-valuenow="${page + 1}"><span style="width:${(page + 1) / Math.max(1, pages.length) * 100}%"></span></div>
      ${page === 0 ? `<header class="fintro"><h1>${esc(survey.title || 'Untitled survey')}</h1>${survey.intro ? `<p>${esc(survey.intro)}</p>` : ''}</header>` : ''}
      ${p ? `${p.title ? `<h2 class="fsec">${esc(p.title)}</h2>` : ''}<form novalidate>${p.qs.map(card).join('')}<div class="fnav">${page ? '<button type="button" class="btn ghost" data-back>Back</button>' : '<span></span>'}<span class="muted">${pages.length > 1 ? `Part ${page + 1} of ${pages.length}` : ''}</span><button class="btn">${last ? 'Submit survey' : 'Next'}</button></div><p class="err" id="ferr" role="alert"></p></form>` : '<p class="muted">This survey has no questions yet.</p>'}`;
    }
    const byId = id => survey.questions.find(q => q.id === id);
    function touched(id) {
      if (!begun) { begun = true; onBegin(); }
      if (at.get(id) > reached) { reached = at.get(id); onReach(id); }
      el.querySelector(`#q-${CSS.escape(id)} > .err`).textContent = '';
      pages[page].qs.forEach(q => { el.querySelector(`#q-${CSS.escape(q.id)}`).hidden = !Core.visible(q, survey, answers); });
    }
    function redraw(q, focus) { const f = el.querySelector(`#q-${CSS.escape(q.id)} .fld`); f.innerHTML = field(q); if (focus) f.querySelector(focus)?.focus(); }
    function showErrors(errors) {
      const first = survey.questions.find(q => errors[q.id]); if (!first) return;
      const pg = pages.findIndex(p => p.qs.includes(first)); if (pg !== page) { page = pg; draw(); }
      pages[page].qs.forEach(q => { el.querySelector(`#q-${CSS.escape(q.id)} > .err`).textContent = errors[q.id] || ''; });
      const c = el.querySelector(`#q-${CSS.escape(first.id)}`); c.scrollIntoView({ block: 'center' }); c.querySelector('input,textarea,button')?.focus({ preventScroll: true });
    }
    const top = () => { (preview ? el.closest('.sheet') : document.scrollingElement).scrollTop = 0; };

    el.oninput = e => {
      const t = e.target;
      if (t.dataset.q) { const q = byId(t.dataset.q); answers[q.id] = q.type === 'number' ? (t.value === '' ? null : Number(t.value)) : t.value; touched(q.id); }
      else if (t.dataset.other) { answers[t.dataset.other].other = t.value; touched(t.dataset.other); }
    };
    el.onchange = e => {
      const t = e.target; if (!t.dataset.pick) return;
      const q = byId(t.dataset.pick), old = answers[q.id] || {}; let v;
      if (q.type === 'single') v = t.value;
      else {
        v = [...el.querySelectorAll(`[data-pick="${CSS.escape(q.id)}"]:checked`)].map(x => x.value);
        if (t.value === 'none' && t.checked) v = ['none']; else if (v.length > 1) v = v.filter(x => x !== 'none');
      }
      answers[q.id] = v.length ? { v, other: old.other } : undefined;
      const toOther = t.value === 'other' && t.checked;
      redraw(q, toOther ? '.oth' : `input[value="${CSS.escape(t.value)}"]`); touched(q.id);
    };
    el.onclick = e => {
      const r = e.target.closest('[data-rank]'), c = e.target.closest('[data-clear]');
      if (r) {
        const q = byId(r.dataset.rank), old = answers[q.id] || { v: [] }, id = r.dataset.v, had = old.v.includes(id);
        const v = had ? old.v.filter(x => x !== id) : [...old.v, id];
        answers[q.id] = v.length ? { v, other: old.other } : undefined;
        redraw(q, id === 'other' && !had ? '.oth' : `[data-v="${CSS.escape(id)}"]`); touched(q.id);
      } else if (c) { const q = byId(c.dataset.clear); answers[q.id] = undefined; redraw(q); touched(q.id); }
      else if (e.target.closest('[data-back]')) { page--; draw(); top(); }
    };
    el.onsubmit = async e => {
      e.preventDefault(); if (busy) return;
      const { errors } = Core.checkAnswers(survey, answers), mine = {};
      pages[page].qs.forEach(q => { if (errors[q.id]) mine[q.id] = errors[q.id]; });
      if (Object.keys(mine).length) return showErrors(mine);
      if (page < pages.length - 1) { page++; draw(); top(); return; }
      if (Object.keys(errors).length) return showErrors(errors);
      busy = true; const b = el.querySelector('.fnav .btn:last-child'); b.disabled = true; b.textContent = 'Sending…';
      try { await onSubmit(answers); } catch (x) {
        b.disabled = false; b.textContent = 'Submit survey';
        if (x.errors) showErrors(x.errors);
        const f = el.querySelector('#ferr'); if (f) f.textContent = x.message;
      }
      busy = false;
    };
    draw();
  }

  async function page(root, id, params) {
    const by = params.get('by'), place = params.get('p');
    const shell = (body) => { root.innerHTML = `<div class="fshell"><div class="fban">${UI.scene()}<img src="${esc(logo())}" alt="Kerala, God’s Own Country" width="124" height="95"></div><main class="fbody"><div id="fm">${body}</div></main></div>`; return root.querySelector('#fm'); };
    let s;
    try { s = await call('visitor', 'get', id); } catch (x) { shell(`<h1>Survey not available</h1><p>${esc(x.message)}</p>`); return; }
    document.title = s.title;
    if (s.closed) { shell(`<h1>${esc(s.title)}</h1><p>This survey has closed. Thank you for your interest.</p>`); return; }
    let next = null, sending = false, rid = null; // one promise per visitor, shared by progress and submit
    const begin = () => rid || (rid = call('visitor', 'start', id, { place, by }).catch(x => { rid = null; throw x; }));
    const el = shell('');
    mount(el, s, {
      onBegin: () => begin().catch(() => { }),
      onReach: async q => { // one update at a time; while one is on its way, only the newest question waits
        next = q; if (sending) return; sending = true;
        try { const r = await begin(); while (next) { const n = next; next = null; await call('visitor', 'progress', r, n); } } catch { }
        sending = false;
      },
      onSubmit: async a => {
        next = null; await call('visitor', 'submit', await begin(), a);
        el.oninput = el.onchange = el.onsubmit = null;
        el.innerHTML = `<div class="done">${icon('check', 52)}<h1>Thank you</h1><p>${esc(s.thanks || 'Your answers have been recorded.')}</p>${by ? '<button class="btn" data-again>Start next visitor</button>' : ''}</div>`;
        el.onclick = e => { if (e.target.closest('[data-again]')) page(root, id, params); };
        scrollTo(0, 0);
      }
    });
  }
  return { mount, page };
})();

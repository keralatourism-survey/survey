/* Turns a questionnaire document into a survey. Reads Word (.docx), PDF, Excel (.xlsx), CSV and plain text.
   Everything happens on this device: the document itself is never sent anywhere. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./core.js'));
  else root.Importer = make(root.Core);
})(typeof self !== 'undefined' ? self : this, function (Core) {
  'use strict';
  const fail = m => { throw new Error(m); };

  /* ---------- reading files ---------- */
  async function inflate(bytes) {
    const r = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = []; let n = 0;
    for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > 3e7) { r.cancel(); fail('That document is too large to read.'); } parts.push(value); }
    const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
  }
  async function unzip(buf) { // returns a reader for named parts of a .docx or .xlsx
    const b = new Uint8Array(buf), v = new DataView(b.buffer, b.byteOffset, b.length); let e = b.length - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) fail('That file could not be opened. It may be damaged or password-protected.');
    const at = new Map(); let p = v.getUint32(e + 16, true);
    for (let i = v.getUint16(e + 10, true); i > 0 && v.getUint32(p, true) === 0x02014b50; i--) {
      const nl = v.getUint16(p + 28, true); at.set(new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl)), { m: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), pos: v.getUint32(p + 42, true) });
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return async name => {
      const f = at.get(name); if (!f) return '';
      const s = f.pos + 30 + v.getUint16(f.pos + 26, true) + v.getUint16(f.pos + 28, true), raw = b.subarray(s, s + f.size);
      return new TextDecoder().decode(f.m === 8 ? await inflate(raw) : raw);
    };
  }
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  const dec = s => s.replace(/&(#x?[\da-f]+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m);
  const attr = (a, n) => (new RegExp(`\\b${n}="([^"]*)"`).exec(a) || [])[1];
  const TAGS = /<(\/?)([\w:]+)([^>]*?)(\/?)>|([^<]+)/g;

  async function docxLines(buf) {
    const part = await unzip(buf), xml = (await part('word/document.xml')).replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, '');
    if (!xml) fail('That does not look like a Word document.');
    const abs = {}, nums = {}, styles = {};
    const nx = await part('word/numbering.xml');
    for (const [, id, body] of nx.matchAll(/<w:abstractNum [^>]*?w:abstractNumId="(\d+)"[^>]*>([\s\S]*?)<\/w:abstractNum>/g)) abs[id] = [...body.matchAll(/<w:lvl [^>]*?w:ilvl="(\d+)"[\s\S]*?<w:numFmt w:val="(\w+)"/g)].reduce((o, m) => { o[m[1]] = m[2]; return o; }, {});
    for (const [, id, a] of nx.matchAll(/<w:num [^>]*?w:numId="(\d+)"[^>]*>\s*<w:abstractNumId w:val="(\d+)"/g)) nums[id] = abs[a] || {};
    for (const [, id, n] of (await part('word/styles.xml')).matchAll(/<w:style [^>]*?w:styleId="([^"]+)"[^>]*>\s*<w:name w:val="([^"]+)"/g)) styles[id] = n.toLowerCase();
    const out = [], stack = []; let p = null, inT = false, run = null, m; TAGS.lastIndex = 0;
    const emit = p => {
      const st = styles[p.style] || (p.style || '').toLowerCase(), fmt = p.num && p.num !== '0' ? nums[p.num]?.[p.lvl] || 'decimal' : /list ?bullet/.test(st) ? 'bullet' : /list ?number/.test(st) ? 'decimal' : null;
      p.text.split('\n').forEach((t, i) => out.push({ t, fmt: i ? null : fmt, num: p.num || st, lvl: +p.lvl || 0, head: /^(title|heading|subtitle)/.test(st), bold: p.all > 0 && p.b === p.all }));
    };
    while ((m = TAGS.exec(xml))) {
      const [, close, tag, a, self, text] = m;
      if (text !== undefined) { if (inT && p) { const t = dec(text); p.text += t; if (t.trim()) { p.all += t.length; if (run?.b) p.b += t.length; } } continue; }
      if (tag === 'w:p') { if (close) { if (p) emit(p); p = stack.pop() || null; } else { const n = { text: '', all: 0, b: 0, lvl: '0' }; if (self) emit(n); else { stack.push(p); p = n; } } }
      else if (tag === 'w:t') inT = !close && !self;
      else if (!p) continue;
      else if (tag === 'w:r') run = close ? null : {};
      else if (tag === 'w:b' && run && !/w:val="(0|false)"/.test(a)) run.b = true;
      else if (tag === 'w:tab' && run) p.text += '\t';
      else if ((tag === 'w:br' || tag === 'w:cr') && run) p.text += '\n';
      else if (tag === 'w:sym') p.text += '☐';
      else if (tag === 'w:pStyle') p.style = attr(a, 'w:val');
      else if (tag === 'w:numId') p.num = attr(a, 'w:val');
      else if (tag === 'w:ilvl') p.lvl = attr(a, 'w:val');
    }
    return out;
  }
  async function xlsxRows(buf) {
    const part = await unzip(buf), sx = await part('xl/worksheets/sheet1.xml'); if (!sx) fail('That does not look like an Excel workbook.');
    const txt = s => [...s.matchAll(/<t(?: [^>]*)?>([^<]*)<\/t>/g)].map(m => dec(m[1])).join('');
    const shared = [...(await part('xl/sharedStrings.xml')).matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => txt(m[1]));
    return [...sx.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map(r => {
      const row = [];
      for (const [, a, body] of r[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const col = [...(/[A-Z]+/.exec(attr(a, 'r') || '') || ['A'])[0]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1, val = (/<v>([^<]*)<\/v>/.exec(body || '') || [])[1];
        if (col < 200) row[col] = attr(a, 't') === 's' ? shared[+val] || '' : attr(a, 't') === 'inlineStr' ? txt(body) : dec(val || '');
      }
      return Array.from(row, x => x ?? '');
    });
  }
  function csvRows(text) {
    const first = text.split('\n')[0], sep = ['\t', ';', ','].map(s => [s, first.split(s).length]).sort((a, b) => b[1] - a[1])[0][0], rows = [[]]; let c = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const x = text[i];
      if (q) { if (x === '"') { if (text[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; }
      else if (x === '"' && !c) q = true; else if (x === sep) { rows.at(-1).push(c); c = ''; } else if (x === '\n') { rows.at(-1).push(c); rows.push([]); c = ''; } else if (x !== '\r') c += x;
    }
    rows.at(-1).push(c); return rows;
  }

  /* ---------- PDF: rebuild lines from where the text sits on the page ---------- */
  // pages: [{ items: [{ s, x, y, w, h, bold }] }], with y measured up from the bottom of the page
  function pdfLines(pages) {
    const all = pages.map(({ items }) => {
      const rows = [];
      for (const it of items.filter(i => i.s.trim()).sort((a, b) => b.y - a.y || a.x - b.x)) {
        const r = rows.at(-1); if (r && Math.abs(r.y - it.y) < Math.max(3, Math.min(r.h, it.h) * .45)) { r.its.push(it); r.h = Math.max(r.h, it.h); } else rows.push({ y: it.y, h: it.h, its: [it] });
      }
      return rows.map(r => {
        let t = '', end = null; const its = r.its.sort((a, b) => a.x - b.x);
        for (const i of its) { const gap = end === null ? 0 : i.x - end; t += (gap > r.h * 1.6 ? '\t' : gap > r.h * .12 && !/\s$/.test(t) ? ' ' : '') + i.s; end = Math.max(end ?? 0, i.x + i.w); }
        const txt = its.filter(i => /[\p{L}\d]/u.test(i.s));
        return { t: t.trim(), y: r.y, h: txt.length ? Math.max(...txt.map(i => i.h)) : r.h, x: its[0].x, end, bold: txt.length > 0 && txt.every(i => i.bold) };
      });
    });
    const seen = new Map(), key = l => Math.round(l.y / 4) + l.t.replace(/\d+/g, '#'); // running headers, footers and page numbers
    all.forEach(p => new Set(p.map(key)).forEach(k => seen.set(k, (seen.get(k) || 0) + 1)));
    const heights = all.flat().map(l => l.h).sort((a, b) => a - b), body = heights[heights.length >> 1] || 10, right = Math.max(0, ...all.flat().map(l => l.end)), out = [];
    all.forEach(p => {
      const rows = p.filter(l => !(all.length > 2 && seen.get(key(l)) > all.length / 2) && !/^(page\s*)?\d{1,3}(\s*(of|\/)\s*\d+)?$/i.test(l.t));
      const gaps = rows.slice(1).map((l, i) => rows[i].y - l.y).sort((a, b) => a - b), step = Math.min(gaps[gaps.length >> 2] || body * 1.2, body * 1.6);
      rows.forEach((l, i) => {
        const up = rows[i - 1], gap = up ? up.y - l.y : 0, last = out.at(-1);
        if (up && gap > Math.max(step * 1.5, body * 1.75, l.h > body * 1.18 ? l.h * 1.6 : 0)) out.push({ t: '' });
        else if (up && last?.t && up.end > right * .86 && !/[?:]$/.test(up.t) && Math.abs(up.h - l.h) < 1.5 && !box.test(l.t.slice(0, 3)) && !/^\s*(\(?[a-z\d]{1,3}[.)]|[-–*])\s/i.test(l.t)) { last.t += ' ' + l.t; return; } // a wrapped line
        else if (last?.head && last.t && l.h > body * 1.18 && Math.abs(up.h - l.h) < 1) { last.t += ' ' + l.t; return; } // a title on two lines
        out.push({ t: l.t, bold: l.bold, head: l.h > body * 1.18, pdf: true });
      });
      out.push({ t: '' });
    });
    return out;
  }
  async function readPdf(file) {
    if (typeof document === 'undefined' || window.PREVIEW) fail('PDF files can only be read in the live portal, not in this preview. Paste the text below instead.');
    let lib; try { lib = await import(new URL('vendor/pdf.min.mjs', document.baseURI).href); lib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.mjs', document.baseURI).href; } catch { fail('The PDF reader could not be loaded. Check your connection, or update your browser, and try again.'); }
    const task = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, verbosity: 0 }); let doc;
    try { doc = await task.promise; } catch (e) { fail(e?.name === 'PasswordException' ? 'This PDF is locked with a password. Save a copy without the password and try again.' : 'That PDF could not be opened. It may be damaged.'); }
    try {
      if (doc.numPages > 60) fail('That PDF has more than 60 pages. Upload only the pages with the questionnaire.');
      const pages = [];
      for (let n = 1; n <= doc.numPages; n++) {
        const p = await doc.getPage(n); await p.getOperatorList(); // this loads the fonts, whose names tell bold text and symbols apart
        const fonts = {}, name = f => { if (!(f in fonts)) try { fonts[f] = p.commonObjs.get(f)?.name || ''; } catch { fonts[f] = ''; } return fonts[f]; };
        const items = (await p.getTextContent()).items.filter(i => i.str !== undefined).map(i => {
          const f = name(i.fontName), sym = /wingding|webding|dingbat|^(\w+\+)?symbol/i.test(f) || /courier/i.test(f) && i.str.trim() === 'o';
          return { s: sym ? i.str.replace(/\S+/g, '☐') : i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: i.height || Math.abs(i.transform[3]), bold: /bold|black|heavy|semibold/i.test(f) };
        });
        for (const a of await p.getAnnotations()) if (a.checkBox || a.radioButton) items.push({ s: '☐', x: a.rect[0], y: a.rect[1] + 1, w: a.rect[2] - a.rect[0], h: Math.min(12, a.rect[3] - a.rect[1]) }); // boxes in a fillable form
        pages.push({ items });
      }
      if (pages.reduce((n, p) => n + p.items.reduce((m, i) => m + i.s.trim().length, 0), 0) < 20 * Math.min(pages.length, 3)) fail('This PDF is a scan or picture, so it has no text to read. Use the original Word file, or type or paste the questions below.');
      return parseLines(pdfLines(pages), file.name);
    } finally { task.destroy(); }
  }

  /* ---------- shared guesses ---------- */
  const BOX = '\\uF000-\\uF0FF☐☑☒□■▢▣○◯●◻◼◽◾❏❐❑❒⬜⬛•‣▪▫◦➢✓✔';
  const box = new RegExp(`[${BOX}]|\\[\\s{0,3}\\]|\\(\\s{0,3}\\)`), boxes = new RegExp(box.source, 'g');
  const BLANK = /(?:[.…_]\s?){3,}|…+|_{2,}/g, tidy = s => s.replace(/\s+/g, ' ').trim();
  const sentence = s => s === s.toUpperCase() && /[A-Z]/.test(s) ? s.toLowerCase().replace(/(^|\s)\p{L}/gu, (c, a, i) => i && !/survey|questionnaire|form/i.test(s) ? c : c.toUpperCase()) : s;
  const PII = /\bname\b|e-?mail|phone|mobile|whatsapp|contact|address|passport/i;
  const TYPE = [[/rank/i, 'rank'], [/number|numeric/i, 'number'], [/multi|mcq|several|all that apply|check ?box|select all|tick all|choose all/i, 'multi'], [/single|choose one|pick one|radio|one answer|yes\s*\/\s*no/i, 'single'], [/text|descri|open|short|long|comment/i, 'text']];
  const typeOf = s => (TYPE.find(([r]) => r.test(s || '')) || [])[1];
  const MARK = /[[(]\s*(multiple[^\])]*|mcq|multi[^\])]*|(?:select|tick|choose|check)\s+(?:all|one|any)[^\])]*|single[^\])]*|rank(?:ing)?|number|numeric|text|descripti(?:on|ve)|open[- ]?ended|(?:short|long) (?:answer|text)|required|mandatory|compulsory|optional)\s*[\])]/gi;

  function build(raw) { // raw: {title, opts:[text], type?, required?, help?, section?, short?}
    const notes = [], q = { id: Core.uid(8), title: '', help: raw.help || '', required: !!raw.required, section: raw.section || '' }, extra = [];
    let t = raw.title, type = raw.type;
    t = t.replace(MARK, (m, w) => { if (/required|mandatory|compulsory/i.test(w)) q.required = true; else if (!/optional/i.test(w)) { type ||= typeOf(w); if (/that apply/i.test(w)) q.help ||= 'Choose all that apply.'; if (/short/i.test(w)) raw.short = true; } return ''; });
    t = tidy(t.replace(/\(\s*1\s*,\s*2[^)]*\)?\s*$/, '').replace(BLANK, ' ')).replace(/\s+([?:,.])/g, '$1');
    if (/\*$/.test(t)) { q.required = true; t = tidy(t.replace(/\*+$/, '')); }
    q.title = t.replace(/\s*:$/, '');
    const opts = [];
    for (let o of raw.opts) {
      let more = null; o = o.replace(/[[(]\s*(?:please\s+)?(?:specify|mention|state|give details)[^\])]*[\])]?|\b(?:please|pls\.?)\s+(?:specify|mention|state)\b.*$/i, m => { more = m; return ''; });
      const blank = BLANK.test(o) || more; BLANK.lastIndex = 0; o = tidy(o.replace(BLANK, ' ')).replace(/[\s:,;-]+$/, '');
      if ((!o && blank) || /^(any\s+)?others?$/i.test(o)) { q.other = true; continue; }
      if (!o || opts.some(x => x.label.toLowerCase() === o.toLowerCase())) continue;
      const it = { id: Core.uid(6), label: o }; opts.push(it);
      if (more) { const d = tidy(more.replace(/\bno\.? of\b/i, 'number of').replace(/^[[(]\s*|\s*[\])]$/g, '').replace(/^(please\s+)?(specify|mention|state|give details)\s*:?/i, '')); extra.push({ o: it.id, title: d ? d[0].toUpperCase() + d.slice(1) : `Please tell us more about “${o}”` }); }
    }
    const scale = !opts.length && /\b(?:scale|rate|rating)\b.*?\b(\d)\s*(?:to|-|–)\s*(\d{1,2})\b/i.exec(t);
    if (scale && +scale[2] > +scale[1] && +scale[2] <= 10) { for (let i = +scale[1]; i <= +scale[2]; i++) opts.push({ id: Core.uid(6), label: String(i) }); type ||= 'single'; }
    const has = opts.length + (q.other ? 1 : 0) > 0;
    if (type === 'text' || type === 'number') { if (has) type = null; } // options win over a mistaken label
    if (!type) {
      if (has) {
        if (/\brank\b|order of (preference|importance)/i.test(t)) type = 'rank';
        else if (/all that apply|one or more|more than one|select all|tick all|choose any/i.test(t + ' ' + q.help)) type = 'multi';
        else if (opts.length > 3 && /^(which|what)\b.*\b(other|did you (like|enjoy|visit|do|use)|have you|are you visiting|activities|places|services|facilities)|^why\b|\breasons?\b/i.test(t)) { type = 'multi'; notes.push('Set to several answers. Change it if people should pick only one.'); }
        else type = 'single';
      } else {
        const stay = /\bhow long\b/i.test(t) && /holiday|trip|stay|visit|vacation|tour/i.test(t);
        type = /\bhow many\b|\bnumber of\b|\bno\.? of\b|^age\b|\bhow old\b/i.test(t) || stay ? 'number' : 'text';
        if (type === 'number') q.unit = stay ? 'days' : /^age\b|how old/i.test(t) ? 'years' : ((/how many (\w+)/i.exec(t) || /(?:number|no\.?) of (\w+)/i.exec(t) || [])[1] || '').toLowerCase();
      }
    }
    q.type = type;
    if (Core.hasOptions(q)) {
      q.options = opts; if (type !== 'multi') q.none = false; else { const i = opts.findIndex(o => /^none( of (these|the above))?$/i.test(o.label)); if (i >= 0) { opts.splice(i, 1); q.none = true; } }
      if (opts.length + (q.other ? 1 : 0) + (q.none ? 1 : 0) < 2) notes.push('Fewer than two options were found. Add the rest before you publish.');
    } else if (type === 'text') { q.short = raw.short ?? false; q.pii = PII.test(t) && t.length < 40; if (q.pii) q.short = true; }
    else { q.unit ??= ''; q.min = /^(times|days|years|people|persons|nights|visits)$/.test(q.unit) ? 0 : null; q.max = null; }
    return [{ q, notes }, ...(Core.hasOptions(q) && type !== 'rank' ? extra : []).map(x => { const [f] = build({ title: x.title, opts: [], short: true }); f.q.showIf = { q: q.id, o: x.o }; const o = opts.find(o => o.id === x.o); f.notes.push(`Shown only to people who answer “${o.label}”.`); return f; })];
  }

  /* ---------- free-form documents ---------- */
  const QNUM = /^\s*(?:q(?:uestion)?\s*\.?\s*)?(\d{1,3})\s*[.):\-–]\s*(?=\S)/i, QWORD = /^\s*q(?:uestion)?\s*\.?\s*\d{1,3}\s*[.):\-–]?\s+/i, LETTER = /^\s*\(?([a-z]|[ivx]{1,4})[.)]\s+/i;
  const STAFF = /\b(filled|completed|used?)\b.*\bby\b.*\b(team|staff|interviewer|investigator|office|enumerator|surveyor)|\b(for )?(office|official) use\b/i;
  function parseLines(lines, name = '') {
    lines = lines.map(l => ({ ...l, raw: (l.t || '').replace(/\u00a0/g, ' ') }));
    const typed = lines.filter(l => QNUM.test(l.raw) || QWORD.test(l.raw)).length >= 2, main = lines.find(l => l.fmt === 'decimal' && !l.lvl && l.raw.trim())?.num;
    const numbered = typed || main !== undefined, isQ = l => {
      const s = l.raw.trim(); if (!s || box.test(s.slice(0, 3))) return false;
      if (typed) return QNUM.test(s) || QWORD.test(s);
      if (main !== undefined) return l.fmt === 'decimal' && !l.lvl && (l.num === main || /\?/.test(s) || s.length > 70);
      return /\?\s*(\*|\([^)]*\)|\[[^\]]*\]|[.…_\s]*)*$/.test(s) && !LETTER.test(s);
    };
    const start = lines.findIndex(isQ), out = [], unused = [], intro = [], thanks = []; let title = '', cur = null, section = '', pend = false, staff = false, tail = false, detail = false;
    const heading = l => { const s = tidy(l.raw); return s.length > 2 && s.length <= 90 && !/[?:]$/.test(s) && (!/:/.test(s) || /^(section|part|page)\b/i.test(s)) && !box.test(s) && !BLANK_TEST(s) && (l.head || l.bold && s.length < 60 || s === s.toUpperCase() && /[A-Z]{3}/.test(s)); };
    const close = () => {
      if (!cur) return; const c = cur; cur = null;
      if (!c.opts.length && c.loose.length > 1 && c.loose.every(s => s.length <= 90 && !/[.:]$/.test(s))) c.opts = c.loose; else if (c.loose.length === 1 && !c.opts.length && c.loose[0].length < 200) c.help = c.loose[0].replace(/^\((.*)\)$/, '$1'); else unused.push(...c.loose);
      const parts = !c.opts.length ? c.title.split(BLANK).map(tidy).filter(s => /\p{L}{2}/u.test(s)) : [c.title];
      parts.forEach((t, i) => { out.push(...build({ ...c, title: t, section: i ? '' : c.section })); });
    };
    const open = t => { close(); cur = { title: t, opts: [], loose: [], section, gap: false }; section = ''; pend = false; };
    lines.forEach((l, i) => {
      const s = l.raw.trim();
      if (!s) { if (cur) cur.blank = true; if (cur && (cur.loose.length || cur.opts.length)) cur.gap = true; return; }
      if (STAFF.test(s)) { close(); staff = true; unused.push(tidy(s)); return; }
      if (staff) { if (!isQ(l) && !(heading(l) && l.head)) { unused.push(tidy(s.replace(BLANK, ' '))); return; } staff = false; }
      if (isQ(l)) { tail = false; let t = s; if (typed || QNUM.test(t)) t = QWORD.test(t) ? t.replace(QWORD, '') : t.replace(QNUM, ''); // options on the same line as the question
        const k = t.search(box); open(k > 5 ? t.slice(0, k) : t); if (k > 5) cur.opts.push(...t.slice(k).split(boxes).filter(x => x.trim())); return; }
      const before = start < 0 || i < start;
      if (/^thank(s| you)\b/i.test(s) && !before) { close(); thanks.push(tidy(s)); tail = true; return; }
      if (cur && (box.test(s) || pend || l.fmt && (l.fmt !== 'decimal' || typed || l.num !== main || l.lvl) || LETTER.test(s) || /^[-–*]\s+/.test(s))) {
        if (box.test(s) || pend) {
          let rest = s; const k = s.search(box); if (k > 0 && !pend) { const lead = tidy(s.slice(0, k)); if (lead && cur.opts.length && !/^[[(]/.test(lead)) cur.opts.push(lead); rest = s.slice(k); }
          const bits = rest.split(boxes); pend = !bits.at(-1).trim() && box.test(rest); bits.filter(x => x.trim()).forEach(x => cur.opts.push(x));
        } else { const t = s.replace(/^[-–*]\s+/, ''); const many = t.split(/\s{2,}|\t|\s(?=\(?[b-h][.)]\s)/).filter(x => x.trim()); (many.every(x => LETTER.test(x)) ? many : [t]).forEach(x => cur.opts.push(x.replace(LETTER, ''))); }
        return;
      }
      if (before && !detail) {
        if (/details|profile|about you/i.test(s) && heading(l)) { detail = true; section = sentence(tidy(s)); return; }
        const h = heading(l) || !title && !intro.length && s.length <= 90 && !/[.,:;!?]$/.test(s); if (h && (!title || !/survey|questionnaire|feedback/i.test(title) && /survey|questionnaire|feedback/i.test(s))) { if (title) intro.push(title); title = sentence(tidy(s)); } else if (!l.head) intro.push(tidy(s)); return;
      }
      if (tail && !l.head) { thanks.push(tidy(s)); return; }
      if (/^m(ale)?\s*[/|]\s*f(emale)?(\s*[/|]\s*others?)?$/i.test(s)) { // "M/F" on its own line, below "Sex:"
        const k = out.findLastIndex(x => /^(sex|gender)$/i.test(x.q.title) && x.q.type === 'text');
        if (k >= 0) { const old = out[k].q; out.splice(k, 1, ...build({ title: old.title, opts: ['Male', 'Female', ...(/other/i.test(s) ? ['Others'] : [])], section: old.section })); return; }
      }
      if (heading(l) && !(cur && !cur.opts.length && !cur.blank && !l.head && !l.bold)) { close(); section = sentence(tidy(s)); detail = true; tail = false; return; }
      if (/:/.test(s) && s.length <= 160 && (detail || !cur || cur.blank || cur.opts.length)) { // "Name: ____   Age: ____", "Sex: M/F"
        const segs = s.split(/\t+/).map(x => tidy(x.replace(BLANK, ' '))).filter(Boolean), cells = (segs.every(x => x.includes(':')) ? segs : [tidy(s.replace(BLANK, ' '))]).map(x => {
          const parts = x.split(/\s*:\s*/), last = parts.pop(), set = last.split(/\s*[/|,]\s*/);
          return parts.length && parts.every(p => p && p.length <= 45) && (!last || parts.length === 1 && set.length > 1 && set.length <= 8 && last.length <= 60) ? parts.map(p => ({ title: p, opts: last ? set.map(x => /^m$/i.test(x) ? 'Male' : /^f$/i.test(x) ? 'Female' : x) : [], short: true })) : null;
        });
        if (cells.every(Boolean)) {
          let sec = section; close(); section = '';
          cells.flat().forEach(c => { out.push(...build({ ...c, section: sec })); sec = ''; }); return;
        }
      }
      if (cur && !cur.gap && !cur.opts.length) cur.loose.push(...(l.pdf && /\t/.test(s) ? s.split(/\t+/) : [s]).map(tidy).filter(Boolean)); else if (cur && !numbered && !cur.opts.length && s.length < 60) cur.loose.push(tidy(s)); else unused.push(tidy(s));
    });
    close(); if (section) unused.push(section);
    return finish({ title: title || nameOf(name), intro: intro.join('\n\n'), thanks: thanks.join(' ') }, out, unused);
  }
  const BLANK_TEST = s => { BLANK.lastIndex = 0; const r = BLANK.test(s); BLANK.lastIndex = 0; return r; };
  const nameOf = n => tidy(n.replace(/\.\w+$/, '').replace(/^[0-9a-f]{8}-/, '').replace(/[_-]+/g, ' ')) || 'Imported survey';
  function finish(meta, items, unused) {
    if (!items.length) fail('No questions were found. Number the questions, or end each one with a question mark, and put each option on its own line.');
    return { title: meta.title, intro: meta.intro || '', thanks: meta.thanks || 'Thank you for taking part.', items: items.slice(0, 200), unused: [...new Set(unused.filter(u => /[\p{L}\d]/u.test(u)))], cut: Math.max(0, items.length - 200) };
  }

  /* ---------- spreadsheets: one question per row ---------- */
  function parseRows(rows, name = '') {
    rows = rows.map(r => r.map(c => String(c ?? '').trim())).filter(r => r.some(Boolean));
    const hi = rows.slice(0, 5).findIndex(r => r.some(c => /^questions?( text)?$/i.test(c))), head = hi >= 0 ? rows[hi].map(c => c.toLowerCase()) : null, col = re => head ? head.findIndex(c => re.test(c)) : -1;
    const iq = head ? col(/^questions?( text)?$/) : 0, it = col(/^(question )?type$|answer type/), ir = col(/required|mandatory/), is = col(/section|page|heading/), ih = col(/help|hint|note/), used = new Set([iq, it, ir, is, ih]), io = head ? head.map((c, i) => /option|choice|answer/.test(c) && !used.has(i) ? i : -1).filter(i => i >= 0) : null;
    const items = [], unused = hi > 0 ? rows.slice(0, hi).map(r => r.filter(Boolean).join(' ')) : []; let sec = '';
    for (const r of rows.slice(hi + 1)) {
      const t = (r[iq] || '').replace(QNUM, ''); if (!t) { unused.push(r.filter(Boolean).join(' | ')); continue; }
      const cells = (io ? io.map(i => r[i] || '') : r.slice(1)).filter(Boolean), opts = cells.length === 1 ? cells[0].split(/\s*[;|\n]\s*/).filter(Boolean) : cells, s = is >= 0 ? r[is] || '' : '';
      items.push(...build({ title: t, opts: opts.length === 1 && cells.length === 1 && /,/.test(opts[0]) ? opts[0].split(/\s*,\s*/) : opts, type: typeOf(r[it]), required: /^(y|yes|true|1|x|required)$/i.test(r[ir] || ''), help: r[ih] || '', section: s && s !== sec ? s : '', short: /short/i.test(r[it] || '') || undefined })); if (s) sec = s;
    }
    return finish({ title: nameOf(name) }, items, unused);
  }

  const parseText = (text, name) => parseLines(text.replace(/\r\n?/g, '\n').split('\n').map(t => ({ t })), name);
  async function readFile(file) {
    const ext = (/\.(\w+)$/.exec(file.name) || [])[1]?.toLowerCase();
    if (file.size > 15e6) fail('That file is larger than 15 MB. Remove large pictures and try again.');
    if (ext === 'docx') return parseLines(await docxLines(await file.arrayBuffer()), file.name);
    if (ext === 'xlsx') return parseRows(await xlsxRows(await file.arrayBuffer()), file.name);
    if (ext === 'csv' || ext === 'tsv') return parseRows(csvRows((await file.text()).replace(/^\ufeff/, '')), file.name);
    if (ext === 'txt' || ext === 'md') return parseText((await file.text()).replace(/^\ufeff/, ''), file.name);
    if (ext === 'doc' || ext === 'odt' || ext === 'rtf') fail('Open this file in Word, choose Save As, pick Word Document (.docx), then upload that copy.');
    if (ext === 'xls') fail('Open this file in Excel, choose Save As, pick Excel Workbook (.xlsx), then upload that copy.');
    if (ext === 'pdf') return readPdf(file);
    fail('That type of file is not supported. Use Word (.docx), PDF, Excel (.xlsx), CSV or text.');
  }
  const TEMPLATE = '\ufeffQuestion,Type,Options,Required,Section\r\nHow did you hear about Kerala?,Single choice,Friends; Social media; Travel agent; Others,Yes,Your trip\r\nWhat did you enjoy most?,Multiple choice,Beaches; Backwaters; Food; Culture; Others,No,Your trip\r\nRank these places,Ranking,Munnar; Kovalam; Alappuzha,No,Your trip\r\nHow many days did you stay?,Number,,No,About you\r\nAny suggestions?,Description,,No,About you\r\n';
  return { readFile, pdfLines, parseText, parseLines, parseRows, csvRows, docxLines, TEMPLATE };
});

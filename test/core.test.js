const test = require('node:test'), assert = require('node:assert/strict');
const C = require('../public/core.js'), T = require('../public/templates.js');
const setup = () => C.createService(C.memoryStore({ surveys: [], responses: [] }));
const base = { q1: { v: 'no' }, q2: { v: 'social-media' }, q3: { v: ['climate'] }, q10: { v: 'just-as-expected' }, p4: 'India' };

test('the visitor questionnaire is valid and can be published', () => {
  const s = setup(), d = s.admin.create(T.visitor()); assert.equal(d.questions.length, 25);
  assert.throws(() => s.visitor.get(d.id), /not opened/); s.admin.setStatus(d.id, 'active'); assert.equal(s.visitor.get(d.id).questions.length, 25);
});
test('responses are checked, counted once, and hidden answers are dropped', () => {
  const s = setup(), d = s.admin.create(T.visitor()); s.admin.setStatus(d.id, 'active'); const r = s.visitor.start(d.id, { place: 'munnar' });
  assert.throws(() => s.visitor.submit(r, {}), e => e.status === 422 && Object.keys(e.errors).length === 5);
  s.visitor.submit(r, { ...base, q1a: 4 }); s.visitor.submit(r, base);
  const { responses } = s.admin.results(d.id); assert.equal(responses.length, 1); assert.equal(responses[0].answers.q1a, undefined); assert.equal(responses[0].place, 'munnar');
});
test('closed and expired surveys refuse responses', () => {
  const s = setup(), d = s.admin.create(T.visitor()); s.admin.setStatus(d.id, 'active'); const r = s.visitor.start(d.id); s.admin.setStatus(d.id, 'closed');
  assert.throws(() => s.visitor.submit(r, base), /not accepting/);
  assert.equal(C.statusOf({ status: 'active', closes: '2020-01-01' }), 'closed');
});
test('percentages, ranking scores and number summaries', () => {
  const sv = { points: [], questions: C.normalise({ questions: [{ id: 'm', type: 'multi', title: 'm', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] }, { id: 'r', type: 'rank', title: 'r', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] }, { id: 'n', type: 'number', title: 'n' }] }).questions };
  const rs = [{ id: 1, done: 1, answers: { m: { v: ['a', 'b'] }, r: { v: ['b', 'a'] }, n: 2 } }, { id: 2, done: 2, answers: { m: { v: ['a'] }, r: { v: ['b'] }, n: 6 } }, { id: 3, done: 3, answers: {} }];
  const [m, r, n] = sv.questions.map(q => C.summarise(q, sv, rs));
  assert.deepEqual(m.rows.map(x => x.pct), [100, 50]); assert.equal(m.answered, 2); assert.equal(m.asked, 3);
  assert.deepEqual(r.rows.map(x => x.score), [25, 100]); assert.equal(n.mean, 4); assert.equal(n.median, 4); assert.equal(n.bins.reduce((a, b) => a + b.n, 0), 2);
});
test('conditions cannot point forward, and unknown types are refused', () => {
  assert.equal(C.normalise({ questions: [{ id: 'a', type: 'text', title: 'x', showIf: { q: 'b', o: 'y' } }, { id: 'b', type: 'single', title: 'y', options: [{ id: 'y', label: 'Y' }] }] }).questions[0].showIf, undefined);
  assert.throws(() => C.normalise({ questions: [{ type: 'constructor' }] }), /Unknown/);
});
test('the Edge Function uses the same rules as the portal', () => {
  const read = f => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', f), 'utf8');
  assert.equal(read('supabase/functions/portal/core.js'), read('public/core.js'), 'run: cp public/core.js supabase/functions/portal/core.js');
});

/* ---------- importing documents ---------- */
const I = require('../public/import.js');
const brief = r => r.items.map(({ q }) => [q.type, q.title, (q.options || []).map(o => o.label).join('|')]);
test('reads numbered text with lettered, bulleted and tick-box options', () => {
  const r = I.parseText('Stay feedback\n\n1. How was your stay? *\na) Good\nb) Poor\n2. What did you try? (select all that apply)\n- Boating\n- Others (please specify) ____\n3. Did you use a guide? ☐ Yes [Specify No. of days] ☐ No\n4. Tell us more\n\nABOUT YOU\nName: ____ Age: ____\nSex: M/F\n\nThank you!', '');
  assert.equal(r.title, 'Stay feedback'); assert.equal(r.thanks, 'Thank you!'); assert.deepEqual(r.unused, []);
  assert.deepEqual(brief(r), [['single', 'How was your stay?', 'Good|Poor'], ['multi', 'What did you try?', 'Boating'], ['single', 'Did you use a guide?', 'Yes|No'], ['number', 'Number of days', ''], ['text', 'Tell us more', ''], ['text', 'Name', ''], ['number', 'Age', ''], ['single', 'Sex', 'Male|Female']]);
  const q = r.items.map(x => x.q); assert.ok(q[0].required && q[1].other && q[5].pii); assert.equal(q[3].showIf.o, q[2].options[0].id); assert.match(q[5].section, /about you/i);
});
test('attaches M/F from the line below to the Sex question', () => {
  const r = I.parseLines([{ t: '1. Any suggestions?' }, { t: '' }, { t: 'PERSONAL DETAILS', bold: true }, { t: 'Name:\tSex:\tAge:', bold: true }, { t: 'M/F', bold: true }, { t: 'City:', bold: true }], '');
  assert.deepEqual(brief(r).slice(1), [['text', 'Name', ''], ['single', 'Sex', 'Male|Female'], ['number', 'Age', ''], ['text', 'City', '']]); assert.equal(r.items[4].q.section, '');
});
test('reads the spreadsheet template, and refuses text without questions', () => {
  assert.deepEqual(brief(I.parseRows(I.csvRows(I.TEMPLATE.slice(1)), '')).map(x => x[0]), ['single', 'multi', 'rank', 'number', 'text']);
  assert.throws(() => I.parseText('Just a note.', ''), /No questions/);
});
test('an imported survey is valid', () => {
  const s = setup(), r = I.parseText('1. Pick one\n☐ A\n☐ B\n2. Rank these\n☐ X\n☐ Y', ''), d = s.admin.create({ title: r.title, questions: r.items.map(x => x.q) });
  assert.equal(s.admin.setStatus(d.id, 'active').status, 'active'); assert.equal(d.questions[1].type, 'rank');
});

test('rebuilds questions from the position of text in a PDF', () => {
  const it = (s, x, y, w = s.length * 5) => ({ s, x, y, w, h: 10 }), head = { ...it('Beach survey', 200, 780), h: 16 };
  const r = I.parseLines(I.pdfLines([{ items: [head, { ...it('2025', 220, 762), h: 16 }, it('1. Having spent a few days on the beaches of Kerala, would you say your visit', 70, 740, 460), it('has been', 70, 727), it('☐', 90, 712, 8), it('Good', 100, 712), it('☐', 250, 712, 8), it('Poor', 260, 712), it('2. Any suggestions?', 70, 680), it('Page 1 of 1', 280, 30)] }]), '');
  assert.equal(r.title, 'Beach survey 2025'); assert.deepEqual(r.unused, []);
  assert.deepEqual(brief(r), [['single', 'Having spent a few days on the beaches of Kerala, would you say your visit has been', 'Good|Poor'], ['text', 'Any suggestions?', '']]);
});

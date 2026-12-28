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

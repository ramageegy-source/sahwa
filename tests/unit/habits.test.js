import { context } from './helpers.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { habitStatus, requiredDays, weeklyTargets } from '../../docs/js/core/habits.js';
import { addDays } from '../../docs/js/core/daykey.js';
import { suggestTargets, bodyErrors } from '../../docs/js/core/nutrition-targets.js';

const W = ['2027-01-02', '2027-01-09', '2027-01-16', '2027-01-23', '2027-01-30', '2027-02-06'];
const logs = (...counts) => counts.flatMap((n, w) =>
  Array.from({ length: n }, (_, i) => ({ habitId: 'h', dayKey: addDays(W[w], i), level: i % 2 ? 'min' : 'full', deletedAt: null })));
const status = (list, today, ctx = context()) => { const s = habitStatus('h', list, today, ctx); return [s.streak, s.credits]; };

test('أسبوع 5 من 7 ناجح ويمنح يومًا محفوظًا دون كسر السلسلة', () => {
  assert.deepEqual(status(logs(5), W[1]), [1, 1]);
  assert.deepEqual(status(logs(5, 6), W[2]), [2, 2]);
});

test('الرصيد يكمل الأسبوع الناقص ثم يُخصم', () => {
  assert.deepEqual(status(logs(5, 4), W[2]), [2, 0]);
  assert.deepEqual(status(logs(5, 5, 3), W[3]), [3, 0]);
});

test('نقص أكبر من الرصيد يكسر السلسلة ولا يحرق الرصيد', () => {
  assert.deepEqual(status(logs(5, 2), W[2]), [0, 1]);
  assert.deepEqual(status(logs(5, 0, 5), W[3]), [1, 2]);
});

test('الحد الأقصى للرصيد 3', () => {
  assert.deepEqual(status(logs(7, 7, 7, 7, 7), W[5]), [5, 3]);
});

test('كل نبطشية تخفض المطلوب يومًا بحد أدنى 3', () => {
  assert.equal(requiredDays(W[0], context({ shifts: ['2027-01-03'] })), 4);
  assert.equal(requiredDays(W[0], context({ shifts: ['2027-01-02', '2027-01-04', '2027-01-06'] })), 3);
  assert.deepEqual(status(logs(3), W[1], context({ shifts: ['2027-01-03', '2027-01-06'] })), [1, 1]);
});

test('أسبوع البداية يُحسب من أول يوم تسجيل', () => {
  const late = ['2027-01-06', '2027-01-07', '2027-01-08'].map((dayKey) => ({ habitId: 'h', dayKey, level: 'min', deletedAt: null }));
  assert.deepEqual(status(late, W[1]), [1, 1]);
});

test('الأسبوع الحالي لا يُحكم عليه قبل نهايته، والمحذوف لا يُحسب', () => {
  assert.deepEqual(status(logs(5, 1), '2027-01-10'), [1, 1]);
  assert.deepEqual(status(logs(5).map((l) => ({ ...l, deletedAt: 1 })), W[1]), [0, 0]);
});

test('أهداف التمرين الأسبوعية المفصّلة', () => {
  const habit = { id: 'h', targets: [{ key: 'gym', count: 3 }, { key: 'combat', count: 1 }] };
  const list = [['2027-01-02', 'gym'], ['2027-01-03', 'combat'], ['2026-12-31', 'gym']].map(([dayKey, variant]) => ({ habitId: 'h', dayKey, variant, level: 'full' }));
  assert.deepEqual(weeklyTargets(habit, list, '2027-01-05').map((t) => t.done), [1, 1]);
});

test('أهداف التغذية المقترحة: معادلة معروفة، بلا عجز في البداية، وبلا تخمين لو البيانات ناقصة', () => {
  const body = { age: 30, sex: 'male', weightKg: 80, heightCm: 180, activity: 'moderate' };
  const t = suggestTargets(body);
  assert.equal(t.calories, 2760); // (800 + 1125 − 150 + 5) × 1.55 = 2759
  assert.deepEqual([t.proteinLow, t.proteinHigh, t.protein], [130, 175, 155]);
  assert.ok(Math.abs(t.protein * 4 + t.carbs * 4 + t.fat * 9 - t.calories) < 50);
  assert.equal(suggestTargets({ ...body, age: null }), null);
  assert.ok(bodyErrors({ ...body, weightKg: 8 }).weightKg);
});

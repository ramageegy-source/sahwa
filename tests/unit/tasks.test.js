import { context, task } from './helpers.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { planRollover, needsSplit, closeChoicePatch, fits } from '../../docs/js/core/tasks.js';

const apply = (tasks, changes) => tasks.map((t) => ({ ...t, ...(changes.find((c) => c.id === t.id)?.patch ?? {}) }));

test('الترحيل عند أول فتح دون إغلاق أمس، ولا يتكرر في نفس اليوم', () => {
  const ctx = context();
  const tasks = [task({ id: 'a', plannedDayKey: '2027-01-04' }), task({ id: 'done', plannedDayKey: '2027-01-04', column: 'done' })];
  const first = planRollover(tasks, '2027-01-05', ctx);
  assert.deepEqual(first.map((c) => [c.id, c.patch.plannedDayKey, c.patch.rolledFrom]), [['a', '2027-01-05', ['2027-01-04']]]);
  assert.equal(planRollover(apply(tasks, first), '2027-01-05', ctx).length, 0);
});

test('ما يزيد عن السقف يرجع إلى «جاهز للدورة»', () => {
  const ctx = context();
  const tasks = [1, 2, 3].map((i) => task({ id: `y${i}`, plannedDayKey: '2027-01-04' })).concat(task({ id: 'today', plannedDayKey: '2027-01-05' }));
  const after = apply(tasks, planRollover(tasks, '2027-01-05', ctx));
  assert.equal(after.filter((t) => t.plannedDayKey === '2027-01-05').length, 3);
  assert.equal(after.filter((t) => t.column === 'ready').length, 1);
});

test('الدخول على يوم نبطشية لا يضيف مهامًا فوق المهمتين', () => {
  const ctx = context({ shifts: ['2027-01-05'] });
  const after = apply([task({ plannedDayKey: '2027-01-04' })], planRollover([task({ id: 't', plannedDayKey: '2027-01-04' })], '2027-01-05', ctx));
  assert.ok(after.every((t) => t.plannedDayKey !== '2027-01-05'));
});

test('بعد النبطشية لا تدخل مهمة عالية الطاقة', () => {
  const ctx = context({ shifts: ['2027-01-04'] });
  const tasks = [task({ id: 'h', energy: 'high', plannedDayKey: '2027-01-04' }), task({ id: 'l', energy: 'low', plannedDayKey: '2027-01-04' })];
  const after = apply(tasks, planRollover(tasks, '2027-01-05', ctx));
  assert.deepEqual(after.map((t) => t.column), ['ready', 'focus']);
});

test('الترحيل الثالث يطلب التقسيم، وأيام النبطشية لا تُحتسب', () => {
  const ctx = context({ shifts: ['2027-01-05'] });
  let t = task({ id: 'a', plannedDayKey: '2027-01-04' });
  const step = (from, to) => { t = { ...t, column: 'focus', plannedDayKey: from }; [t] = apply([t], planRollover([t], to, ctx)); };
  step('2027-01-04', '2027-01-05');
  step('2027-01-05', '2027-01-06');
  step('2027-01-06', '2027-01-07');
  assert.deepEqual(t.rolledFrom, ['2027-01-04']);
  step('2027-01-07', '2027-01-08');
  assert.equal(needsSplit(t), false);
  step('2027-01-08', '2027-01-09');
  assert.equal(needsSplit(t), true);
});

test('قبول 7 (جزء 1A): غياب أسبوع يعيد المتأخرات لـ«جاهز للدورة» بترحيل واحد فقط', () => {
  const ctx = context();
  const tasks = [1, 2, 3, 4].map((i) => task({ id: `t${i}`, plannedDayKey: '2027-01-04' }));
  const after = apply(tasks, planRollover(tasks, '2027-01-11', ctx));
  assert.ok(after.every((t) => t.column === 'ready' && t.plannedDayKey === null && t.rolledFrom.length === 1));
  assert.ok(!after.some(needsSplit));
});

test('إغلاق اليوم: الترحيل لبكرة يحترم سقفه', () => {
  const ctx = context({ shifts: ['2027-01-06'] });
  const t = task({ id: 'a', plannedDayKey: '2027-01-05' });
  assert.equal(closeChoicePatch(t, 'tomorrow', { today: '2027-01-05', tasks: [t], ctx }).column, 'ready');
  const free = context();
  assert.equal(closeChoicePatch(t, 'tomorrow', { today: '2027-01-05', tasks: [t], ctx: free }).plannedDayKey, '2027-01-06');
  assert.equal(fits(task({ energy: 'high' }), '2027-01-06', [], ctx), false);
});

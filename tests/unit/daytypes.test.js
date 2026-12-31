import { context, shift, task } from './helpers.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { dayType, segmentsFor, nowAndNext, templateFor } from '../../docs/js/core/daytypes.js';
import { suggestMoves, capacity } from '../../docs/js/core/tasks.js';

const at = (t) => new Date(t);
const span = (s) => [s.from, s.to].map((d) => `${d.getDate()}/${String(d.getHours()).padStart(2, '0')}`).join('→');

test('قبول 3: نبطشية 8 ص–8 ص تظهر صحيحة في اليومين', () => {
  const ctx = context({ shifts: ['2027-01-05'] });
  assert.equal(dayType('2027-01-05', ctx), 'oncall');
  assert.equal(dayType('2027-01-06', ctx), 'postcall');
  assert.equal(dayType('2027-01-07', ctx), 'normal');
  const first = segmentsFor('2027-01-05', ctx).filter((s) => s.kind === 'oncall');
  const second = segmentsFor('2027-01-06', ctx).filter((s) => s.kind === 'oncall');
  assert.deepEqual(first.map(span), ['5/08→6/05']);
  assert.deepEqual(second.map(span), ['6/05→6/08']);
  assert.equal(+first[0].start, +at('2027-01-05T08:00:00'));
  assert.equal(+second[0].end, +at('2027-01-06T08:00:00'));
  assert.equal(nowAndNext(at('2027-01-06T06:00:00'), ctx).now.kind, 'oncall');
  assert.equal(nowAndNext(at('2027-01-06T08:00:00'), ctx).now, null);
  assert.equal(nowAndNext(at('2027-01-06T08:30:00'), ctx).next.label, 'نوم الاستشفاء');
});

test('ليلة قبل النبطشية: النوم يمتد عبر منتصف الليل ولا يتكرر', () => {
  const ctx = context({ shifts: ['2027-01-05'] });
  const { now, next } = nowAndNext(at('2027-01-05T01:00:00'), ctx);
  assert.equal(now.kind, 'sleep');
  assert.equal(next.kind, 'oncall');
});

test('الأولويات: نبطشية ← بعد النبطشية ← إجازة ← عادي، والاختيار اليدوي يغلب', () => {
  // 2027-01-08 جمعة
  const ctx = context({ shifts: ['2027-01-07', '2027-01-08', '2027-01-14'], days: [{ id: 'day:2027-01-15', dayKey: '2027-01-15', typeOverride: 'off' }] });
  assert.equal(dayType('2027-01-08', ctx), 'oncall');
  assert.equal(dayType('2027-01-09', ctx), 'postcall');
  assert.equal(dayType('2027-01-15', ctx), 'off');
  assert.equal(dayType('2027-01-22', ctx), 'off');
  const friday = context({ shifts: ['2027-01-07'] });
  assert.equal(dayType('2027-01-08', friday), 'postcall');
});

test('نبطشية نهارية قصيرة لا تجعل اليوم التالي «بعد النبطشية»', () => {
  const day = context({ shifts: [shift('2027-01-05', 480, 720)] });
  assert.equal(dayType('2027-01-06', day), 'normal');
  const night = context({ shifts: [shift('2027-01-05', 1200, 720)] });
  assert.equal(dayType('2027-01-06', night), 'postcall');
});

test('حذف النبطشية يعيد اليومين لنوعهما', () => {
  const ctx = context({ shifts: [{ ...shift('2027-01-05'), deletedAt: 5 }] });
  assert.equal(dayType('2027-01-05', ctx), 'normal');
  assert.equal(dayType('2027-01-06', ctx), 'normal');
});

test('السقوف: نبطشية مهمتان ثابتتان، بعدها 2، عادي 3، إجازة 5 منها 2 عالية', () => {
  const ctx = context({ shifts: ['2027-01-05'] });
  const cap = (k) => { const c = capacity(k, [], ctx); return [c.cap, c.freeHigh, c.allowHeavy]; };
  assert.deepEqual(templateFor('2027-01-05', ctx).fixedTasks, ['cases', 'anki']);
  assert.deepEqual(cap('2027-01-05'), [0, 0, false]);
  assert.deepEqual(cap('2027-01-06'), [2, 0, false]);
  assert.deepEqual(cap('2027-01-07'), [3, 3, true]);
  assert.deepEqual(cap('2027-01-08'), [5, 2, true]);
});

test('موسم رمضان يستخدم قالبه، والنبطشية فيه تبقى نبطشية', () => {
  const ctx = context({ shifts: ['2027-02-10'] });
  assert.equal(templateFor('2027-02-14', ctx).id, 'tpl:normal:ramadan-2027');
  assert.equal(templateFor('2027-02-10', ctx).id, 'tpl:oncall');
  assert.equal(templateFor('2027-03-20', ctx).id, 'tpl:normal');
});

test('نقل المهام الثقيلة من النبطشية وبعدها لأقرب يوم فيه مكان', () => {
  const ctx = context({ shifts: ['2027-01-05'] });
  const tasks = [
    task({ id: 'high', energy: 'high', plannedDayKey: '2027-01-05' }),
    task({ id: 'gym', energy: 'mid', heavy: true, plannedDayKey: '2027-01-06' }),
    task({ id: 'light', energy: 'low', plannedDayKey: '2027-01-06' }),
    ...[1, 2].map((i) => task({ id: `full${i}`, plannedDayKey: '2027-01-07' })),
  ];
  const moves = suggestMoves(tasks, ctx, { today: '2027-01-05' });
  assert.deepEqual(moves.map((m) => [m.task.id, m.to]), [['high', '2027-01-07'], ['gym', '2027-01-08']]);
});

test('النقل لا يختار يومًا مضى، ويرجع للخلف لو كان أقرب', () => {
  const ctx = context({ shifts: ['2027-01-12'] });
  const t = [task({ id: 'a', energy: 'high', plannedDayKey: '2027-01-12' })];
  assert.equal(suggestMoves(t, ctx, { today: '2027-01-10' })[0].to, '2027-01-11');
  assert.equal(suggestMoves(t, ctx, { today: '2027-01-12' })[0].to, '2027-01-14');
});

test('المهام الخفيفة المخططة ليوم أصبح نبطشية تُعرض للنقل ولا تختفي', () => {
  const ctx = context({ shifts: ['2027-01-05'] });
  const tasks = [task({ id: 'l', energy: 'low', plannedDayKey: '2027-01-05' }), ...[1, 2, 3].map((i) => task({ id: `p${i}`, energy: 'low', plannedDayKey: '2027-01-06' }))];
  assert.deepEqual(suggestMoves(tasks, ctx, { today: '2027-01-05' }).map((m) => [m.task.id, m.to]), [['l', '2027-01-07'], ['p3', '2027-01-07']]);
});

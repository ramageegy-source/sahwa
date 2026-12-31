import { defaults } from './helpers.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as d from '../../docs/js/core/daykey.js';

const seasons = defaults('seasons');
const at = (text) => new Date(text);

test('قبول 4: وجبة 3 فجرًا تُحسب لليوم السابق', () => {
  assert.equal(d.logicalDayKey(at('2027-01-06T03:00:00')), '2027-01-05');
  assert.equal(d.mealDayKey(at('2027-01-06T03:00:00')), '2027-01-05');
  assert.equal(d.logicalDayKey(at('2027-01-06T04:59:00')), '2027-01-05');
  assert.equal(d.logicalDayKey(at('2027-01-06T05:00:00')), '2027-01-06');
  assert.equal(d.logicalDayKey(at('2027-01-01T03:00:00')), '2026-12-31');
});

test('رمضان: بداية اليوم 3 ص، والسحور يتبع يوم الصيام القادم دائمًا', () => {
  const o = { seasons };
  assert.equal(d.logicalDayKey(at('2027-02-10T02:59:00'), o), '2027-02-09');
  assert.equal(d.logicalDayKey(at('2027-02-10T03:00:00'), o), '2027-02-10');
  for (const t of ['2027-02-10T02:30:00', '2027-02-10T03:30:00', '2027-02-09T23:50:00']) {
    assert.equal(d.mealDayKey(at(t), { slot: 'suhoor', ...o }), '2027-02-10', t);
  }
  // الليلة السابقة لرمضان وأول يوم بعده
  assert.equal(d.logicalDayKey(at('2027-02-08T03:30:00'), o), '2027-02-08');
  assert.equal(d.logicalDayKey(at('2027-03-09T04:00:00'), o), '2027-03-08');
});

test('النوم: الأساسي ليوم الاستيقاظ حتى لو قبل 5 ص، والقيلولة لليوم المنطقي', () => {
  assert.equal(d.sleepDayKey(at('2027-01-06T04:30:00')), '2027-01-06');
  assert.equal(d.sleepDayKey(at('2027-01-06T02:00:00'), { nap: true }), '2027-01-05');
});

test('الأسبوع يبدأ السبت، ودورات 2027 الأربع متصلة دون أيام زائدة', () => {
  assert.equal(d.weekday('2027-01-02'), 6);
  assert.equal(d.weekStart('2027-01-02'), '2027-01-02');
  assert.equal(d.weekStart('2027-01-08'), '2027-01-02');
  assert.equal(d.weekStart('2027-01-01'), '2026-12-26');
  const cycles = defaults('cycles');
  cycles.forEach((c, i) => {
    assert.equal(d.diffDays(c.startKey, c.endKey), 90);
    assert.equal(d.weekday(c.startKey), 6);
    if (i) assert.equal(d.addDays(cycles[i - 1].endKey, 1), c.startKey);
  });
  assert.equal(cycles.at(-1).endKey, '2027-12-31');
});

test('تغيير التوقيت في مصر لا يكسر حساب الأيام', () => {
  assert.equal(at('2027-04-29T23:59:00').getTimezoneOffset(), -120, 'المنطقة الزمنية للاختبار ليست القاهرة');
  assert.equal(at('2027-04-30T06:00:00').getTimezoneOffset(), -180);
  assert.equal(d.addDays('2027-04-29', 1), '2027-04-30');
  assert.equal(d.addDays('2027-10-28', 1), '2027-10-29');
  assert.equal(d.diffDays('2027-04-01', '2027-11-01'), 214);
  const hours = (k) => { const w = d.dayWindow(k); return (w.end - w.start) / 36e5; };
  assert.equal(hours('2027-04-29'), 23);
  assert.equal(hours('2027-10-28'), 25);
  assert.equal(hours('2027-06-01'), 24);
  assert.equal(d.logicalDayKey(at('2027-04-30T01:30:00')), '2027-04-29');
});

test('الشهور والتحقق من المفاتيح والأوقات', () => {
  assert.equal(d.addMonths('2027-12', 1), '2028-01');
  assert.equal(d.addMonths('2027-01', -1), '2026-12');
  assert.equal(d.monthKeys('2028-02').length, 29);
  assert.ok(!d.isDayKey('2027-02-30') && !d.isDayKey('2027-2-3') && !d.isDayKey(null) && d.isDayKey('2027-02-28'));
  assert.equal(d.formatMinutes(1510), '01:10');
  assert.equal(d.parseTime('24:00'), null);
  assert.equal(d.parseTime('08:30'), 510);
});

import { device } from './helpers.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeDumps } from '../../docs/js/core/merge.js';
import { seedRecord } from '../../docs/js/core/records.js';
import { createClock } from '../../docs/js/core/clock.js';

const sync = (from, to) => { const r = mergeDumps(to.dump(), from.dump()); to.apply(r); return r; };
const both = (a, b) => { sync(a, b); sync(b, a); };

test('قبول 5: تعديلان على حقلين مختلفين من جهازين يبقيان معًا دون سؤال', () => {
  const phone = device('phone'); const tablet = device('tablet');
  phone.put('days', 'day:2027-01-05', { dayKey: '2027-01-05', energy: 3 });
  both(phone, tablet);
  phone.put('days', 'day:2027-01-05', { energy: 5 });
  tablet.put('days', 'day:2027-01-05', { note: 'ملاحظة' });
  const r = sync(phone, tablet);
  assert.equal(r.conflicts.length, 0);
  sync(tablet, phone);
  for (const d of [phone, tablet]) {
    assert.equal(d.get('days', 'day:2027-01-05').energy, 5);
    assert.equal(d.get('days', 'day:2027-01-05').note, 'ملاحظة');
    assert.equal(d.state.stores.days.length, 1);
  }
});

test('قبول 5: نفس الحقل بقيمتين مختلفتين يُعرض كتعارض، والأحدث ظاهر مؤقتًا', () => {
  const phone = device('phone', { now: () => 1000 }); const tablet = device('tablet', { now: () => 5000 });
  phone.put('tasks', 't', { title: 'أصل' });
  both(phone, tablet);
  phone.put('tasks', 't', { title: 'من الموبايل' });
  tablet.put('tasks', 't', { title: 'من التابلت' });
  const r = sync(tablet, phone);
  assert.equal(r.conflicts.length, 1);
  assert.deepEqual([r.conflicts[0].field, r.conflicts[0].local.value, r.conflicts[0].remote.value], ['title', 'من الموبايل', 'من التابلت']);
  assert.equal(phone.get('tasks', 't').title, 'من التابلت');
  // حل التعارض على الموبايل ينتقل للتابلت دون سؤال ثانٍ
  phone.put('tasks', 't', { title: 'من الموبايل' });
  assert.equal(sync(phone, tablet).conflicts.length, 0);
  assert.equal(tablet.get('tasks', 't').title, 'من الموبايل');
});

test('تعديل متتالٍ بعد مزامنة ليس تعارضًا', () => {
  const a = device('a'); const b = device('b');
  a.put('tasks', 't', { title: '1' });
  sync(a, b);
  b.put('tasks', 't', { title: '2' });
  assert.equal(sync(b, a).conflicts.length, 0);
  assert.equal(a.get('tasks', 't').title, '2');
});

test('ساعة جهاز متأخرة سنة لا تضيّع تعديله الأحدث', () => {
  const a = device('a', { now: () => 1e12 }); const b = device('b', { now: () => 1e12 - 3e10 });
  a.put('tasks', 't', { title: 'قديم' });
  sync(a, b);
  b.put('tasks', 't', { title: 'جديد' });
  sync(b, a);
  assert.equal(a.get('tasks', 't').title, 'جديد');
});

test('قبول 5: المحذوف لا يعود، ويُسأل المستخدم لو عُدّل على الجهاز الآخر', () => {
  const a = device('a'); const b = device('b');
  a.put('tasks', 't', { title: 'x' });
  both(a, b);
  a.remove('tasks', 't');
  assert.equal(sync(b, a).conflicts.length, 0);
  assert.ok(a.get('tasks', 't').deletedAt, 'نسخة قديمة أعادت المحذوف');
  b.put('tasks', 't', { title: 'y' });
  const r = sync(b, a);
  assert.ok(a.get('tasks', 't').deletedAt);
  assert.deepEqual(r.conflicts.map((c) => c.field), ['deletedAt']);
  sync(a, b);
  assert.ok(b.get('tasks', 't').deletedAt);
  // التراجع عن الحذف ينتقل
  b.put('tasks', 't', { deletedAt: null });
  sync(b, a);
  assert.equal(a.get('tasks', 't').deletedAt, null);
});

test('استيراد نفس الملف مرتين لا يغيّر ولا يكرر شيئًا', () => {
  const a = device('a'); const b = device('b');
  a.put('tasks', 't1', { title: '1' }); a.put('tasks', 't2', { title: '2' });
  assert.deepEqual(sync(a, b).stats, { added: 2, updated: 0, same: 0 });
  assert.deepEqual(sync(a, b).stats, { added: 0, updated: 0, same: 2 });
});

test('الترحيل التلقائي لا يغلب إنجاز المهمة على الجهاز الآخر ولا يسأل', () => {
  const phone = device('phone', { now: () => 1000 }); const tablet = device('tablet', { now: () => 9000 });
  phone.put('tasks', 't', { title: 'x', column: 'focus', plannedDayKey: '2027-01-05', rolledFrom: [] });
  both(phone, tablet);
  phone.put('tasks', 't', { column: 'done', doneDayKey: '2027-01-05' });
  tablet.put('tasks', 't', { column: 'ready', plannedDayKey: null, rolledFrom: ['2027-01-05'] }, { auto: true });
  assert.equal(sync(tablet, phone).conflicts.length, 0);
  assert.equal(sync(phone, tablet).conflicts.length, 0);
  assert.equal(phone.get('tasks', 't').column, 'done');
  assert.equal(tablet.get('tasks', 't').column, 'done');
});

test('أيام الترحيل من الجهازين تُدمج بالاتحاد دون عدّ مزدوج', () => {
  const a = device('a'); const b = device('b');
  a.put('tasks', 't', { rolledFrom: [] });
  both(a, b);
  a.put('tasks', 't', { rolledFrom: ['2027-01-05'] }, { auto: true });
  b.put('tasks', 't', { rolledFrom: ['2027-01-04', '2027-01-05'] }, { auto: true });
  both(a, b);
  assert.deepEqual(a.get('tasks', 't').rolledFrom, ['2027-01-04', '2027-01-05']);
  assert.deepEqual(b.get('tasks', 't').rolledFrom, ['2027-01-04', '2027-01-05']);
});

test('ملف البداية لا يغلب ما أدخله المستخدم ولا يسأله', () => {
  const a = device('a');
  a.put('settings', 'set:body', { age: 30 });
  const seed = { deviceId: 'seed', seen: { seed: 1 }, stores: { settings: [seedRecord('set:body', { age: 99, heightCm: 175 }, 1)] } };
  const r = mergeDumps(a.dump(), seed);
  assert.equal(r.conflicts.length, 0);
  a.apply(r);
  assert.equal(a.get('settings', 'set:body').age, 30);
  assert.equal(a.get('settings', 'set:body').heightCm, 175);
});

test('ثلاثة أجهزة تصل لنفس الحالة مهما كان ترتيب المزامنة', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((n, i) => device(n, { now: () => 1000 * (i + 1) }));
  a.put('tasks', 't', { title: '0' }); sync(a, b); sync(a, c);
  a.put('tasks', 't', { title: 'A' }); b.put('tasks', 't', { title: 'B' }); c.put('tasks', 't', { est: 10 });
  for (const [x, y] of [[a, b], [b, c], [c, a], [a, b], [b, c]]) sync(x, y);
  assert.equal(new Set([a, b, c].map((d) => JSON.stringify([d.get('tasks', 't').title, d.get('tasks', 't').est]))).size, 1);
});

test('الساعة لا ترجع للخلف', () => {
  let now = 100; const clock = createClock({ now: () => now });
  const x = clock.tick(); now = 50;
  assert.ok(clock.tick() > x);
});

test('حذف نفس السجل أو إغلاق نفس اليوم على الجهازين ليس تعارضًا', () => {
  const a = device('a'); const b = device('b', { now: () => 7000 });
  a.put('tasks', 't', { title: 'x' }); a.put('days', 'd', { energy: 3 });
  both(a, b);
  a.remove('tasks', 't'); b.remove('tasks', 't');
  a.put('days', 'd', { closedAt: 111 }); b.put('days', 'd', { closedAt: 222 });
  assert.equal(sync(a, b).conflicts.length, 0);
  assert.equal(sync(b, a).conflicts.length, 0);
});

test('مكان المهمة وحدة واحدة: نقلها على جهاز وترحيلها على آخر لا يخلط الحالتين', () => {
  const phone = device('phone', { now: () => 1000 }); const tablet = device('tablet', { now: () => 9000 });
  phone.put('tasks', 't', { title: 'x', column: 'focus', plannedDayKey: '2027-01-05', doneDayKey: null });
  both(phone, tablet);
  phone.put('tasks', 't', { plannedDayKey: '2027-01-20' });
  tablet.put('tasks', 't', { column: 'ready', plannedDayKey: null }, { auto: true });
  both(phone, tablet);
  for (const d of [phone, tablet]) assert.deepEqual([d.get('tasks', 't').column, d.get('tasks', 't').plannedDayKey], ['focus', '2027-01-20']);
});

test('تعارض مكان المهمة سؤال واحد لا ثلاثة، ويحمل كل الحقول المرتبطة', () => {
  const a = device('a'); const b = device('b', { now: () => 9000 });
  a.put('tasks', 't', { title: 'x', column: 'focus', plannedDayKey: '2027-01-05', doneDayKey: null });
  both(a, b);
  a.put('tasks', 't', { column: 'done', doneDayKey: '2027-01-05' });
  b.put('tasks', 't', { column: 'ready', plannedDayKey: null });
  const { conflicts } = sync(b, a);
  assert.equal(conflicts.length, 1);
  assert.deepEqual(conflicts[0].local.values, { column: 'done', plannedDayKey: '2027-01-05', doneDayKey: '2027-01-05' });
  assert.deepEqual(conflicts[0].remote.values, { column: 'ready', plannedDayKey: null, doneDayKey: null });
});

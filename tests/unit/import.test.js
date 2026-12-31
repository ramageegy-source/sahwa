import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateDump, SCHEMA_VERSION } from '../../docs/js/core/migrations.js';
import { parseDump, checkRecords, safeUrl, parseNumber, ImportError } from '../../docs/js/core/validate.js';

const old = readFileSync(new URL('../fixtures/dump-v0.json', import.meta.url), 'utf8');

test('قبول 6: ملف بإصدار أقدم يُرقّى دون فقد أي سجل أو حقل', () => {
  const before = parseDump(old);
  const after = migrateDump(before);
  assert.equal(after.schemaVersion, SCHEMA_VERSION);
  checkRecords(after);
  for (const [store, records] of Object.entries(before.stores)) {
    assert.equal(after.stores[store].length, records.length);
    records.forEach((r, i) => {
      const { day, ...rest } = r;
      const now = after.stores[store][i];
      for (const [k, v] of Object.entries(rest)) assert.deepEqual(now[k], v, `${store}.${k}`);
      if (day) assert.equal(now.plannedDayKey, day);
    });
  }
  assert.ok(after.stores.tasks.find((t) => t.id === 'old-deleted').deletedAt, 'المحذوف القديم يبقى محذوفًا');
  assert.equal(before.stores.tasks[0].day, '2026-12-30', 'الترقية عدّلت الملف الأصلي');
});

test('رفض الملفات غير الصالحة برسالة مفهومة', () => {
  const dump = (extra) => JSON.stringify({ app: 'sahwa', schemaVersion: 1, stores: {}, ...extra });
  assert.throws(() => parseDump('ليس JSON'), ImportError);
  assert.throws(() => parseDump('{"a":1}'), /صَحْوَة/);
  assert.throws(() => parseDump(dump({ schemaVersion: 99 })), /إصدار أحدث/);
  assert.throws(() => checkRecords(parseDump(dump({ stores: { hacks: [] } }))), /غير معروف/);
  assert.throws(() => checkRecords(parseDump(dump({ stores: { tasks: [{ id: 'x' }] } }))), /تالف/);
  const badDay = { id: 'x', createdAt: 1, updatedAt: 1, fts: {}, plannedDayKey: '2027-02-31' };
  assert.throws(() => checkRecords(parseDump(dump({ stores: { tasks: [badDay] } }))), /تالف/);
  assert.equal(Object.hasOwn(parseDump('{"app":"sahwa","stores":{},"__proto__":{"x":1}}'), '__proto__'), false);
});

test('الروابط والأرقام', () => {
  assert.equal(safeUrl('javascript:alert(1)'), null);
  assert.equal(safeUrl('https://example.com/a'), 'https://example.com/a');
  assert.equal(parseNumber('٧٥٫٥'), 75.5);
  assert.equal(parseNumber('12abc'), null);
  assert.equal(parseNumber(''), null);
});

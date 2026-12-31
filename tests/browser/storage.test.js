import { assert, dbName, drop, equal, rejects, sync, test, withRepos } from './harness.js';
import { createRepo } from '../../docs/js/data/repo.js';
import { DB_STEPS, openDb, txDone, wrap } from '../../docs/js/data/db.js';
import * as act from '../../docs/js/data/actions.js';
import { habitLogId } from '../../docs/js/core/habits.js';

const DAY = '2027-01-05';
const focus = (title, extra = {}) => ({ title, energy: 'mid', column: 'focus', plannedDayKey: DAY, rolledFrom: [], ...extra });

test('البيانات تبقى بعد إغلاق التطبيق وفتحه، ومعرّف الجهاز ثابت', async () => {
  const name = dbName();
  let repo = await createRepo({ name });
  await repo.put('tasks', 't', focus('باقية'));
  const id = repo.deviceId();
  repo.close();
  repo = await createRepo({ name });
  equal(repo.get('tasks', 't').title, 'باقية');
  equal(repo.deviceId(), id);
  equal(repo.list('tracks').filter((t) => t.enabled).length, 4);
  repo.close();
  await drop(name);
});

test('كل سجل يحمل id وcreatedAt وupdatedAt وdeviceId وdeletedAt', () => withRepos(1, async (repo) => {
  await repo.put('tasks', 't', focus('x'));
  const r = repo.get('tasks', 't');
  for (const k of ['id', 'createdAt', 'updatedAt', 'deviceId', 'deletedAt']) assert(k in r, k);
  equal(r.deviceId, repo.deviceId());
}));

test('قبول 6: ترقية القاعدة لإصدار أحدث تضيف ولا تفقد شيئًا', async () => {
  const name = dbName();
  const repo = await createRepo({ name });
  await repo.put('tasks', 't', focus('قبل الترقية', { extra: { a: 1 } }));
  await repo.remove('tasks', 't2').catch(() => {});
  const before = repo.dump().stores;
  repo.close();
  const steps = [...DB_STEPS, (db, tx) => { db.createObjectStore('phase1b', { keyPath: 'id' }); tx.objectStore('tasks').createIndex('goalId', 'goalId'); }];
  const db = await openDb({ name, steps });
  equal(db.version, 2);
  assert(db.objectStoreNames.contains('phase1b'));
  const tx = db.transaction(Object.keys(before));
  for (const [store, records] of Object.entries(before)) {
    const now = await wrap(tx.objectStore(store).getAll());
    const sort = (list) => [...list].sort((a, b) => (a.id < b.id ? -1 : 1));
    equal(sort(now), sort(records), store);
  }
  await txDone(tx).catch(() => {});
  db.close();
  await drop(name);
});

test('قبول 6: استيراد ملف بإصدار أقدم من التطبيق', () => withRepos(1, async (repo) => {
  const text = await (await fetch('./fixtures/dump-v0.json')).text();
  await repo.importText(text);
  equal(repo.get('tasks', 'old-1').plannedDayKey, '2026-12-30');
  equal(repo.get('tasks', 'old-1').customField, 'يبقى كما هو');
  equal(repo.get('tasks', 'old-deleted'), null);
  equal(repo.get('days', 'day:2026-12-30').energy, 4);
}));

test('قبول 5: دمج جهازين دون ضياع أو تكرار أو عودة محذوف', () => withRepos(2, async (phone, tablet) => {
  await phone.put('tasks', 'shared', focus('مشتركة'));
  await phone.put('tasks', 'gone', focus('ستُحذف'));
  await sync(phone, tablet);
  await phone.put('tasks', 'only-phone', focus('موبايل'));
  await phone.remove('tasks', 'gone');
  await tablet.put('tasks', 'only-tablet', focus('تابلت'));
  await tablet.put('tasks', 'shared', { estMin: 45 });
  await phone.put('tasks', 'shared', { energy: 'high' });
  await sync(phone, tablet);
  await sync(tablet, phone);
  for (const r of [phone, tablet]) {
    equal(r.list('tasks').map((t) => t.id).sort(), ['only-phone', 'only-tablet', 'shared']);
    equal([r.get('tasks', 'shared').estMin, r.get('tasks', 'shared').energy], [45, 'high']);
    equal(r.conflicts().length, 0);
    equal(r.list('tracks').length, 7, 'البيانات الافتراضية تكررت');
  }
}));

test('قبول 5: التعارض الحقيقي يُعرض، وحلّه ينتقل للجهاز الآخر', () => withRepos(2, async (a, b) => {
  await a.put('days', `day:${DAY}`, { dayKey: DAY, note: 'أصل' });
  await sync(a, b);
  await a.put('days', `day:${DAY}`, { note: 'من أ' });
  await b.put('days', `day:${DAY}`, { note: 'من ب' });
  const r = await sync(a, b);
  equal(r.conflicts, 1);
  const [c] = b.conflicts();
  await b.resolveConflict(c.id, c.local.value === 'من أ' ? 'local' : 'remote');
  equal(b.conflicts().length, 0);
  equal((await sync(b, a)).conflicts, 0);
  equal(a.get('days', `day:${DAY}`).note, 'من أ');
}));

test('التراجع عن الحذف', () => withRepos(1, async (repo) => {
  await repo.put('tasks', 't', focus('x'));
  const undo = await repo.remove('tasks', 't');
  equal(repo.get('tasks', 't'), null);
  assert(repo.raw('tasks', 't').deletedAt, 'لا يوجد أثر للمحذوف');
  await undo();
  equal(repo.get('tasks', 't').title, 'x');
}));

test('نسخة تلقائية قبل الاستيراد (آخر 3 فقط) واسترجاعها يعيد الوضع بالضبط', () => withRepos(2, async (a, b) => {
  await a.put('tasks', 't', focus('قبل'));
  await b.put('tasks', 'other', focus('مستوردة'));
  const before = a.dump().stores;
  await sync(b, a);
  assert(a.get('tasks', 'other'));
  const [backup] = await a.listBackups();
  await a.restoreBackup(backup.id);
  equal(a.dump().stores.tasks, before.tasks);
  for (let i = 0; i < 4; i += 1) await sync(b, a);
  equal((await a.listBackups()).length, 3);
}));

test('ملف تالف في منتصفه لا يغيّر شيئًا', () => withRepos(1, async (repo) => {
  await repo.put('tasks', 't', focus('سليمة'));
  const before = JSON.stringify(repo.dump().stores);
  const dump = repo.dump();
  dump.stores.tasks.push({ id: 'x', title: 'ناقصة' });
  await rejects(repo.importText(JSON.stringify(dump)), /تالف/);
  await rejects(repo.importText('{'), /صالح/);
  equal(JSON.stringify(repo.dump().stores), before);
  equal((await repo.listBackups()).length, 0);
}));

test('كتابات متزامنة لا تضيّع بعضها', () => withRepos(1, async (repo) => {
  await repo.put('tasks', 't', focus('x'));
  await Promise.all([repo.put('tasks', 't', { estMin: 5 }), repo.put('tasks', 't', { energy: 'low' }), ...Array.from({ length: 20 }, (_, i) => repo.put('tasks', `n${i}`, focus(`${i}`)))]);
  equal([repo.get('tasks', 't').estMin, repo.get('tasks', 't').energy, repo.list('tasks').length], [5, 'low', 21]);
}));

test('النبطشية بلمسة وإلغاؤها بلمسة، والسقف يمنع مهمة رابعة', () => withRepos(1, async (repo) => {
  await act.toggleShift(repo, DAY);
  equal(repo.list('shifts').length, 1);
  await act.toggleShift(repo, DAY);
  equal(repo.list('shifts').length, 0);
  await act.toggleShift(repo, DAY);
  equal(repo.list('shifts').length, 1);
  await act.toggleShift(repo, DAY);
  const placed = [];
  for (let i = 0; i < 4; i += 1) placed.push(await act.saveTask(repo, null, { title: `م${i}`, energy: 'mid' }, 'today', DAY));
  equal(placed, ['today', 'today', 'today', 'full']);
}));

test('الترحيل التلقائي يُكتب مرة واحدة ولا يُحتسب تعديلًا من المستخدم', () => withRepos(1, async (repo) => {
  await repo.put('tasks', 't', focus('x'));
  equal(await act.runRollover(repo, '2027-01-06'), { moved: 1, shelved: 0 });
  equal(await act.runRollover(repo, '2027-01-06'), { moved: 0, shelved: 0 });
  equal(repo.raw('tasks', 't').fts.plannedDayKey[2], 1);
}));

test('النوم الأساسي سجل واحد لليوم، وتغيير يومه ينقله دون تكرار', () => withRepos(1, async (repo) => {
  const at = (t) => new Date(t);
  await act.saveSleep(repo, { start: at('2027-01-04T23:00'), end: at('2027-01-05T06:30'), nap: false });
  await act.saveSleep(repo, { start: at('2027-01-04T23:30'), end: at('2027-01-05T06:30'), nap: false });
  equal(repo.list('sleepLogs').length, 1);
  equal(repo.list('sleepLogs')[0].minutes, 420);
  await act.saveSleep(repo, { id: `sleep:${DAY}`, start: at('2027-01-04T23:30'), end: at('2027-01-05T06:30'), nap: false, dayKey: '2027-01-04' });
  equal(repo.list('sleepLogs').map((s) => s.dayKey), ['2027-01-04']);
  await rejects(act.saveSleep(repo, { start: at('2027-01-05T06:30'), end: at('2027-01-05T06:30') }), /راجع/);
}));

test('مهمتا النبطشية: Anki تُسجل في العادة نفسها، والحالات علامة «تم» فقط', () => withRepos(1, async (repo) => {
  await act.toggleFixed(repo, 'cases', DAY);
  await act.toggleFixed(repo, 'anki', DAY);
  assert(act.fixedDone(repo, 'cases', DAY) && act.fixedDone(repo, 'anki', DAY));
  equal(repo.get('habitLogs', habitLogId('habit:anki', DAY)).level, 'min');
  await act.toggleFixed(repo, 'cases', DAY);
  assert(!act.fixedDone(repo, 'cases', DAY));
  equal(act.todayTasks(repo, DAY).length, 0);
}));

test('إغلاق اليوم يحفظ الطاقة ويرحّل أو يحذف حسب الاختيار، والتقسيم يستبدل الأصل', () => withRepos(1, async (repo) => {
  for (const id of ['a', 'b', 'c']) await repo.put('tasks', id, focus(id));
  await act.closeDay(repo, DAY, { energy: 4, topWin: 'إنجاز', choices: new Map([['a', 'tomorrow'], ['b', 'ready'], ['c', 'delete']]) });
  equal(repo.get('tasks', 'a').plannedDayKey, '2027-01-06');
  equal(repo.get('tasks', 'b').column, 'ready');
  equal(repo.get('tasks', 'c'), null);
  equal([act.dayRecord(repo, DAY).energy, act.dayRecord(repo, DAY).topWin], [4, 'إنجاز']);
  await act.splitTask(repo, repo.get('tasks', 'a'), ['ج1', 'ج2']);
  equal(repo.get('tasks', 'a'), null);
  equal(repo.list('tasks').map((t) => t.title).sort(), ['b', 'ج1', 'ج2']);
}));

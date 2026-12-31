// نقطة الوصول الوحيدة للبيانات: نسخة في الذاكرة للقراءة السريعة، وكل كتابة معاملة واحدة في IndexedDB.
import { createClock } from '../core/clock.js';
import { applyPatch } from '../core/records.js';
import { mergeDumps } from '../core/merge.js';
import { migrateDump, SCHEMA_VERSION } from '../core/migrations.js';
import { SYNC_STORES, checkRecords, parseDump } from '../core/validate.js';
import { defaultRecords } from './defaults.js';
import { DB_NAME, openDb, txDone, wrap } from './db.js';

const MAX_BACKUPS = 3;
export const newId = () => crypto.randomUUID();

export async function createRepo({ name = DB_NAME, now = Date.now, steps, onOutdated } = {}) {
  const db = await openDb({ name, steps });
  const cache = new Map(SYNC_STORES.map((s) => [s, new Map()]));
  const meta = new Map();
  const clock = createClock({ now });
  const listeners = new Set();
  const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel(`${name}-changes`) : null;
  let conflicts = [];
  let queue = Promise.resolve();

  db.onversionchange = () => {
    db.close();
    onOutdated?.();
  };

  async function load() {
    const tx = db.transaction([...SYNC_STORES, 'meta', 'conflicts']);
    const reads = SYNC_STORES.map((s) => wrap(tx.objectStore(s).getAll()));
    const metaRead = wrap(tx.objectStore('meta').getAll());
    const conflictRead = wrap(tx.objectStore('conflicts').getAll());
    const rows = await Promise.all(reads);
    rows.forEach((records, i) => cache.set(SYNC_STORES[i], new Map(records.map((r) => [r.id, r]))));
    meta.clear();
    for (const m of await metaRead) meta.set(m.key, m.value);
    conflicts = await conflictRead;
    clock.observe(meta.get('clock') ?? 0);
  }

  async function setup() {
    await load();
    const tx = db.transaction([...SYNC_STORES, 'meta'], 'readwrite');
    if (!meta.get('deviceId')) {
      meta.set('deviceId', newId());
      tx.objectStore('meta').put({ key: 'deviceId', value: meta.get('deviceId') });
    }
    for (const [store, record] of defaultRecords()) {
      if (cache.get(store).has(record.id)) continue;
      cache.get(store).set(record.id, record);
      tx.objectStore(store).put(record);
    }
    await txDone(tx);
  }

  const emit = () => listeners.forEach((fn) => fn());
  const announce = () => {
    channel?.postMessage('changed');
    emit();
  };
  channel?.addEventListener('message', () => serial(load).then(emit).catch(() => {}));

  /** ينفّذ العمليات بالترتيب حتى لا تكتب عمليتان على نفس النسخة */
  const serial = (work) => {
    const result = queue.then(work);
    queue = result.catch(() => {});
    return result;
  };

  const deviceId = () => meta.get('deviceId');
  const live = (r) => !r.deletedAt;

  function write(ops) {
    return serial(async () => {
      const pending = new Map();
      for (const { store, id, patch, auto } of ops) {
        const key = `${store}|${id}`;
        const current = pending.get(key)?.record ?? cache.get(store).get(id) ?? null;
        const record = applyPatch(current, { id, patch, ts: clock.tick(), deviceId: deviceId(), store, auto });
        if (record !== current) pending.set(key, { store, record });
      }
      if (!pending.size) return;
      const items = [...pending.values()];
      const tx = db.transaction([...new Set(items.map((i) => i.store)), 'meta'], 'readwrite');
      const done = txDone(tx);
      for (const { store, record } of items) tx.objectStore(store).put(record);
      tx.objectStore('meta').put({ key: 'clock', value: clock.last });
      await done;
      for (const { store, record } of items) cache.get(store).set(record.id, record);
      announce();
    });
  }

  const snapshot = () => ({
    app: 'sahwa',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date(now()).toISOString(),
    deviceId: deviceId(),
    seen: { ...meta.get('seen'), [deviceId()]: clock.last },
    stores: Object.fromEntries(SYNC_STORES.map((s) => [s, [...cache.get(s).values()]])),
  });

  async function setMeta(key, value) {
    const tx = db.transaction('meta', 'readwrite');
    tx.objectStore('meta').put({ key, value });
    await txDone(tx);
    meta.set(key, value);
  }

  await setup();

  return {
    name,
    deviceId,
    get: (store, id) => {
      const r = cache.get(store).get(id);
      return r && live(r) ? r : null;
    },
    raw: (store, id) => cache.get(store).get(id) ?? null,
    list: (store) => [...cache.get(store).values()].filter(live),
    write,
    put: (store, id, patch, options = {}) => write([{ store, id, patch, ...options }]),
    /** حذف ناعم، ويرجع دالة تراجع */
    async remove(store, id) {
      await write([{ store, id, patch: { deletedAt: now() } }]);
      return () => write([{ store, id, patch: { deletedAt: null } }]);
    },
    meta: (key) => meta.get(key),
    setMeta: async (key, value) => {
      await setMeta(key, value);
      announce();
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    dump: () => structuredClone(snapshot()),

    /** يدمج ولا يستبدل. النسخة التلقائية والدمج في معاملة واحدة: إما كلها أو لا شيء. */
    async importText(text) {
      const incoming = migrateDump(parseDump(text));
      checkRecords(incoming);
      return serial(async () => {
        const before = structuredClone(snapshot());
        const result = mergeDumps(before, incoming);
        const { [deviceId()]: _own, ...seen } = result.seen;
        const tx = db.transaction([...SYNC_STORES, 'meta', 'backups', 'conflicts'], 'readwrite');
        const done = txDone(tx);
        const backups = tx.objectStore('backups');
        backups.add({ createdAt: now(), reason: 'قبل الاستيراد', dump: { ...before, seen: meta.get('seen') ?? {} } });
        const keys = await wrap(backups.getAllKeys());
        for (const key of keys.slice(0, -MAX_BACKUPS)) backups.delete(key);
        for (const [store, records] of Object.entries(result.changed)) {
          for (const r of records) tx.objectStore(store).put(r);
        }
        for (const c of result.conflicts) tx.objectStore('conflicts').put(c);
        Object.values(incoming.stores).flat().forEach((r) => clock.observe(r.updatedAt));
        Object.values(result.seen).forEach((ts) => clock.observe(ts));
        const put = (key, value) => tx.objectStore('meta').put({ key, value });
        put('seen', seen);
        put('clock', clock.last);
        put('lastImportAt', now());
        await done;
        await load();
        announce();
        return { ...result.stats, conflicts: result.conflicts.length };
      });
    },

    listBackups: async () => {
      const all = await wrap(db.transaction('backups').objectStore('backups').getAll());
      return all.map(({ id, createdAt, reason, dump }) => ({
        id, createdAt, reason, count: Object.values(dump.stores).reduce((n, r) => n + r.length, 0),
      })).reverse();
    },

    /** يرجع بالبيانات كلها إلى نسخة تلقائية، بعد حفظ الوضع الحالي كنسخة أيضًا */
    restoreBackup(id) {
      return serial(async () => {
        const current = structuredClone(snapshot());
        const tx = db.transaction([...SYNC_STORES, 'meta', 'backups', 'conflicts'], 'readwrite');
        const done = txDone(tx);
        const backups = tx.objectStore('backups');
        const backup = await wrap(backups.get(id));
        if (!backup) {
          tx.abort();
          await done.catch(() => {});
          throw new Error('النسخة غير موجودة.');
        }
        backups.add({ createdAt: now(), reason: 'قبل الاسترجاع', dump: { ...current, seen: meta.get('seen') ?? {} } });
        const keys = await wrap(backups.getAllKeys());
        for (const key of keys.slice(0, -MAX_BACKUPS)) backups.delete(key);
        for (const store of SYNC_STORES) {
          tx.objectStore(store).clear();
          for (const r of backup.dump.stores[store] ?? []) tx.objectStore(store).put(r);
        }
        tx.objectStore('conflicts').clear();
        tx.objectStore('meta').put({ key: 'seen', value: backup.dump.seen ?? {} });
        await done;
        await load();
        announce();
      });
    },

    /** التعارضات التي لم تُحسم بعد (أي تعديل أحدث على الحقل يحسمها) */
    conflicts: () => conflicts.filter((c) => {
      const stamp = cache.get(c.store)?.get(c.recordId)?.fts?.[c.field];
      return !stamp || stamp[0] <= Math.max(c.local.ts, c.remote.ts);
    }),
    async resolveConflict(id, side) {
      const c = conflicts.find((x) => x.id === id);
      if (!c) return;
      const patch = c[side].values ?? { [c.field]: c[side].value };
      await write([{ store: c.store, id: c.recordId, patch }]);
      const tx = db.transaction('conflicts', 'readwrite');
      tx.objectStore('conflicts').delete(id);
      await txDone(tx);
      conflicts = conflicts.filter((x) => x.id !== id);
      announce();
    },
    close() {
      channel?.close();
      db.close();
    },
  };
}

// ترقية ملفات البيانات (النسخ الاحتياطية) من أي إصدار أقدم إلى الحالي.
// ترقية قاعدة IndexedDB نفسها في data/db.js.
export const SCHEMA_VERSION = 1;

const upgrades = {
  // 0 → 1: إضافة أوقات الحقول، وتوحيد اسم يوم المهمة.
  0(dump) {
    const stores = {};
    for (const [name, records] of Object.entries(dump.stores ?? {})) {
      stores[name] = records.map((old) => {
        const { day, ...rest } = old;
        const rec = name === 'tasks' && day !== undefined ? { ...rest, plannedDayKey: day } : { ...rest };
        const ts = rec.updatedAt ?? rec.createdAt ?? 0;
        const deviceId = rec.deviceId ?? dump.deviceId ?? 'unknown';
        const fts = {};
        for (const key of Object.keys(rec)) {
          if (!['id', 'createdAt', 'updatedAt', 'deviceId', 'fts'].includes(key)) fts[key] = [ts, deviceId];
        }
        return { deletedAt: null, ...rec, createdAt: rec.createdAt ?? ts, updatedAt: ts, deviceId, fts };
      });
    }
    const latest = Math.max(0, ...Object.values(stores).flat().map((r) => r.updatedAt));
    return { ...dump, stores, seen: dump.seen ?? (dump.deviceId ? { [dump.deviceId]: latest } : {}) };
  },
};

export function migrateDump(dump) {
  let current = dump;
  let version = Number.isInteger(dump.schemaVersion) ? dump.schemaVersion : 0;
  while (version < SCHEMA_VERSION) {
    current = upgrades[version](current);
    version += 1;
    current = { ...current, schemaVersion: version };
  }
  return current;
}

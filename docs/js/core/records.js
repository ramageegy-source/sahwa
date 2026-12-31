// غلاف السجل: id, createdAt, updatedAt, deviceId, deletedAt, fts
// fts[field] = [وقت, جهاز] أو [وقت, جهاز, 1] لو الكتابة آلية (ترحيل تلقائي مثلًا).

export const ENVELOPE = new Set(['id', 'createdAt', 'updatedAt', 'deviceId', 'fts']);
export const SEED_DEVICE = 'seed';

/** حقول لا معنى لأحدها دون الآخر: تُختم وتُدمج وتُسأل كوحدة واحدة */
export const GROUPS = {
  tasks: [['column', 'plannedDayKey', 'doneDayKey']],
  sleepLogs: [['start', 'end', 'minutes', 'dayKey', 'nap']],
  habitLogs: [['level', 'variant']],
};

const canonical = (v) => {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.keys(v).sort().map((k) => [k, canonical(v[k])]));
  }
  return v ?? null;
};
export const sameValue = (a, b) => a === b || JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

/** يطبق التعديل على الحقول التي تغيّرت فعلًا فقط. يرجع نفس السجل لو لا تغيير. */
export function applyPatch(record, { id, patch, ts, deviceId, store, auto = false }) {
  const base = record ?? { id, createdAt: ts, updatedAt: ts, deviceId, deletedAt: null, fts: {} };
  const changed = Object.keys(patch).filter(
    (k) => !ENVELOPE.has(k) && patch[k] !== undefined && (!(k in base) || !sameValue(base[k], patch[k])),
  );
  if (record && !changed.length) return record;
  const next = { ...base, fts: { ...base.fts }, updatedAt: ts, deviceId };
  for (const k of changed) next[k] = patch[k];
  const linked = (GROUPS[store] ?? []).filter((g) => g.some((k) => changed.includes(k))).flat().filter((k) => k in next);
  for (const k of new Set([...changed, ...linked])) next.fts[k] = auto ? [ts, deviceId, 1] : [ts, deviceId];
  return next;
}

/** سجل مبدئي بمعرّف ووقت ثابتين، فلا يتكرر عند تحميله على جهازين ولا يغلب أي تعديل حقيقي */
export function seedRecord(id, fields, ts = 0) {
  const fts = Object.fromEntries(Object.keys(fields).map((k) => [k, [ts, SEED_DEVICE]]));
  return { id, createdAt: ts, updatedAt: ts, deviceId: SEED_DEVICE, deletedAt: null, ...fields, fts };
}

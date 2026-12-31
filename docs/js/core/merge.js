// دمج على مستوى الحقل. الأحدث يفوز، والتعارض الحقيقي فقط يُعرض على المستخدم:
// حقل واحد عدّله جهازان بقيمتين مختلفتين دون أن يرى أحدهما تعديل الآخر.
import { ENVELOPE, GROUPS, SEED_DEVICE, sameValue } from './records.js';

/** حقول قوائم تُدمج بالاتحاد بدل اختيار إحدى القيمتين */
export const UNION_FIELDS = { tasks: ['rolledFrom'] };

/** حقول وقت معناها «حدث أم لا»: اختلاف اللحظة بين الجهازين ليس تعارضًا */
const FLAG_FIELDS = new Set(['deletedAt', 'closedAt']);
const agree = (field, a, b) => sameValue(a, b) || (FLAG_FIELDS.has(field) && Boolean(a) === Boolean(b));

const unseen = (stamp, seen) => stamp[1] !== SEED_DEVICE && stamp[0] > (seen?.[stamp[1]] ?? -1);

function pickField(field, local, remote, { localSeen, remoteSeen }) {
  const [l, r] = [local.stamp, remote.stamp];
  if (!l) return { side: 'remote' };
  if (!r) return { side: 'local' };
  if (l[0] === r[0] && l[1] === r[1]) return { side: 'local' };
  const newest = r[0] > l[0] || (r[0] === l[0] && r[1] > l[1]) ? 'remote' : 'local';
  if (agree(field, local.value, remote.value)) return { side: newest };

  // جهاز رأى تعديل الآخر واحتفظ بقيمته هو صاحب القرار، حتى لو وقته أقدم
  const remoteKnows = !unseen(l, remoteSeen);
  const localKnows = !unseen(r, localSeen);
  if (remoteKnows && !localKnows) return { side: 'remote' };
  if (localKnows && !remoteKnows) return { side: 'local' };

  // الكتابة الآلية لا تغلب قرار المستخدم ولا تُزعجه بسؤال
  if (Boolean(l[2]) !== Boolean(r[2])) return { side: l[2] ? 'remote' : 'local' };
  return { side: newest, conflict: !remoteKnows && !localKnows && !l[2] };
}

export function mergeRecord(store, local, remote, seen = {}) {
  if (!local) return { record: remote, conflicts: [] };
  const conflicts = [];
  const merged = { ...local, fts: { ...local.fts } };
  const union = UNION_FIELDS[store] ?? [];
  const fields = new Set([...Object.keys(local.fts ?? {}), ...Object.keys(remote.fts ?? {})]);

  for (const field of fields) {
    if (ENVELOPE.has(field)) continue;
    const l = { stamp: local.fts?.[field], value: local[field] };
    const r = { stamp: remote.fts?.[field], value: remote[field] };
    if (union.includes(field) && l.stamp && r.stamp) {
      merged[field] = [...new Set([...(l.value ?? []), ...(r.value ?? [])])].sort();
      merged.fts[field] = r.stamp[0] > l.stamp[0] ? r.stamp : l.stamp;
      continue;
    }
    const { side, conflict } = pickField(field, l, r, seen);
    if (side === 'remote') {
      merged[field] = r.value;
      merged.fts[field] = r.stamp;
    }
    if (conflict) conflicts.push(describe(store, local.id, field, l, r));
  }

  // حذف هنا وتعديل هناك في نفس الوقت: المحذوف لا يعود وحده، لكن يُسأل المستخدم
  if (merged.deletedAt && !conflicts.some((c) => c.field === 'deletedAt')) {
    const localDeleted = Boolean(local.deletedAt);
    if (localDeleted !== Boolean(remote.deletedAt)) {
      const [gone, live] = localDeleted ? [local, remote] : [remote, local];
      const [goneSeen, liveSeen] = localDeleted ? [seen.localSeen, seen.remoteSeen] : [seen.remoteSeen, seen.localSeen];
      const edited = Object.entries(live.fts ?? {}).some(([f, s]) => f !== 'deletedAt' && !s[2] && unseen(s, goneSeen));
      if (edited && unseen(gone.fts.deletedAt, liveSeen)) {
        conflicts.push(describe(store, local.id, 'deletedAt',
          { stamp: local.fts?.deletedAt ?? newestStamp(local), value: local.deletedAt },
          { stamp: remote.fts?.deletedAt ?? newestStamp(remote), value: remote.deletedAt }));
      }
    }
  }

  for (const group of GROUPS[store] ?? []) {
    const hits = conflicts.filter((c) => group.includes(c.field));
    if (!hits.length) continue;
    const values = (rec) => Object.fromEntries(group.map((k) => [k, rec[k] ?? null]));
    const one = describe(store, local.id, group[0],
      { stamp: [hits[0].local.ts, hits[0].local.deviceId], value: local[group[0]] },
      { stamp: [hits[0].remote.ts, hits[0].remote.deviceId], value: remote[group[0]] });
    one.local.values = values(local);
    one.remote.values = values(remote);
    conflicts.splice(0, conflicts.length, ...conflicts.filter((c) => !hits.includes(c)), one);
  }

  merged.createdAt = Math.min(local.createdAt, remote.createdAt);
  const newer = remote.updatedAt > local.updatedAt ? remote : local;
  merged.updatedAt = newer.updatedAt;
  merged.deviceId = newer.deviceId;
  return { record: merged, conflicts };
}

const newestStamp = (rec) => Object.values(rec.fts ?? {}).reduce((a, b) => (b[0] > a[0] ? b : a), [0, rec.deviceId]);

const describe = (store, recordId, field, l, r) => ({
  id: `${store}|${recordId}|${field}`,
  store, recordId, field,
  local: { value: l.value ?? null, ts: l.stamp[0], deviceId: l.stamp[1] },
  remote: { value: r.value ?? null, ts: r.stamp[0], deviceId: r.stamp[1] },
});

export function mergeSeen(a = {}, b = {}) {
  const out = { ...a };
  for (const [device, ts] of Object.entries(b)) out[device] = Math.max(out[device] ?? -1, ts);
  return out;
}

/** local/remote: { deviceId, seen, stores: { name: [records] } } — لا يعدّل المدخلات */
export function mergeDumps(local, remote) {
  const ctx = { localSeen: local.seen, remoteSeen: remote.seen };
  const changed = {};
  const conflicts = [];
  const stats = { added: 0, updated: 0, same: 0 };
  for (const [store, records] of Object.entries(remote.stores)) {
    const mine = new Map((local.stores[store] ?? []).map((r) => [r.id, r]));
    const out = [];
    for (const incoming of records) {
      const current = mine.get(incoming.id);
      const res = mergeRecord(store, current, incoming, ctx);
      conflicts.push(...res.conflicts);
      if (current && sameValue(current, res.record)) {
        stats.same += 1;
        continue;
      }
      stats[current ? 'updated' : 'added'] += 1;
      mine.set(incoming.id, res.record);
      out.push(res.record);
    }
    if (out.length) changed[store] = out;
  }
  return { changed, conflicts, stats, seen: mergeSeen(local.seen, remote.seen) };
}

process.env.TZ = 'Africa/Cairo';
const { buildContext } = await import('../../docs/js/core/daytypes.js');
const { defaultRecords } = await import('../../docs/js/data/defaults.js');
const { applyPatch } = await import('../../docs/js/core/records.js');
const { createClock } = await import('../../docs/js/core/clock.js');

export const defaults = (store) => defaultRecords().filter(([s]) => s === store).map(([, r]) => r);
export const shift = (dayKey, startMin = 480, durationMin = 1440) => ({ id: `shift:${dayKey}`, dayKey, startMin, durationMin, deletedAt: null });
export const context = ({ shifts = [], days = [], seasons = defaults('seasons'), offWeekdays = [5] } = {}) =>
  buildContext({ shifts: shifts.map((s) => (typeof s === 'string' ? shift(s) : s)), days, templates: defaults('dayTemplates'), seasons, offWeekdays });

let n = 0;
export const task = (fields) => {
  n += 1;
  return { id: `t${n}`, title: `مهمة ${n}`, column: 'focus', energy: 'mid', createdAt: n, updatedAt: n, deletedAt: null, rolledFrom: [], ...fields };
};

/** جهاز وهمي: نفس منطق التخزين والمزامنة لكن في الذاكرة */
export function device(name, { now = () => 1000 } = {}) {
  const clock = createClock({ now });
  const state = { deviceId: name, seen: {}, stores: {} };
  const list = (store) => (state.stores[store] ??= []);
  return {
    state, clock,
    put(store, id, patch, options = {}) {
      const all = list(store);
      const i = all.findIndex((r) => r.id === id);
      const next = applyPatch(all[i] ?? null, { id, patch, ts: clock.tick(), deviceId: name, store, ...options });
      if (i < 0) all.push(next); else all[i] = next;
      return next;
    },
    remove(store, id) { return this.put(store, id, { deletedAt: clock.last + 1 }); },
    get: (store, id) => list(store).find((r) => r.id === id),
    dump: () => structuredClone({ app: 'sahwa', schemaVersion: 1, deviceId: name, seen: { ...state.seen, [name]: clock.last }, stores: state.stores }),
    apply(result) {
      for (const [store, records] of Object.entries(result.changed)) {
        for (const r of records) {
          const all = list(store);
          const i = all.findIndex((x) => x.id === r.id);
          if (i < 0) all.push(r); else all[i] = r;
        }
      }
      state.seen = result.seen;
      Object.values(result.seen).forEach((ts) => clock.observe(ts));
    },
  };
}

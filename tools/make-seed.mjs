// node tools/make-seed.mjs plan.json private/seed-2027.json
// يحوّل خطة مكتوبة ببساطة إلى ملف بداية يستورده التطبيق. المعرّفات ثابتة، فاستيراده على الجهازين لا يكرر شيئًا.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { seedRecord, SEED_DEVICE } from '../docs/js/core/records.js';
import { SCHEMA_VERSION } from '../docs/js/core/migrations.js';
import { checkHeader, checkRecords } from '../docs/js/core/validate.js';

const hash = (kind, text) => `seed-${kind}-${createHash('sha256').update(text).digest('hex').slice(0, 12)}`;

export function makeSeed(plan) {
  const ts = plan.rev ?? 1; // زِد rev عند توليد نسخة أحدث من نفس الخطة
  const stores = { settings: [], goals: [], tasks: [], shifts: [], seasons: [] };
  const add = (store, id, fields, order = 0) => stores[store].push({ ...seedRecord(id, fields, ts), createdAt: order });
  for (const name of ['body', 'targets', 'schedule', 'links']) if (plan[name]) add('settings', `set:${name}`, plan[name]);
  (plan.goals ?? []).forEach(({ track, cycle, milestones, start = 0, ...g }, i) => add('goals', hash('goal', `${cycle}|${g.title}`), {
    title: g.title, trackId: track ? `track:${track}` : null, cycleId: `cycle:2027-${cycle}`,
    ...(milestones
      ? { type: 'milestones', milestones: milestones.map((title) => ({ id: hash('ms', `${g.title}|${title}`), title, done: false })) }
      : { type: 'number', unit: g.unit ?? '', startValue: start, current: start, target: g.target }),
  }, i));
  (plan.tasks ?? []).forEach(({ track, day, ...t }, i) => add('tasks', hash('task', t.title), {
    title: t.title, trackId: track ? `track:${track}` : null, energy: t.energy ?? 'mid', heavy: Boolean(t.heavy), estMin: t.estMin ?? null,
    column: day ? 'focus' : t.column ?? 'ready', plannedDayKey: day ?? null, rolledFrom: [],
  }, i));
  (plan.shifts ?? []).forEach((day) => add('shifts', `shift:${day}`, { dayKey: day, startMin: 480, durationMin: 1440 }));
  (plan.seasons ?? []).forEach(({ id, ...s }) => add('seasons', `season:${id}`, s));
  const dump = { app: 'sahwa', schemaVersion: SCHEMA_VERSION, exportedAt: null, deviceId: SEED_DEVICE, seen: { [SEED_DEVICE]: ts }, stores };
  checkHeader(dump);
  checkRecords(dump);
  return dump;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , from, to] = process.argv;
  writeFileSync(to, JSON.stringify(makeSeed(JSON.parse(readFileSync(from, 'utf8'))), null, 1));
  console.log(`كُتب ${to}`);
}

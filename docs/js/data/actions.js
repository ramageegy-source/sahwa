// عمليات التطبيق على البيانات. لا تعرف شيئًا عن الواجهة.
import { logicalDayKey, sleepDayKey } from '../core/daykey.js';
import { buildContext, shiftId } from '../core/daytypes.js';
import { capacity, closeChoicePatch, fits, planRollover, suggestMoves } from '../core/tasks.js';
import { habitLogId } from '../core/habits.js';
import { FIXED } from './defaults.js';
import { newId } from './repo.js';

export const setting = (repo, name) => repo.get('settings', `set:${name}`) ?? {};

export function contextOf(repo) {
  const schedule = setting(repo, 'schedule');
  return buildContext({
    shifts: repo.list('shifts'),
    days: repo.list('days'),
    templates: repo.list('dayTemplates'),
    seasons: repo.list('seasons'),
    dayStart: schedule.dayStart,
    offWeekdays: schedule.offWeekdays ?? [],
  });
}

export const todayKey = (repo, date = new Date()) => logicalDayKey(date, contextOf(repo));

// ---------- النبطشيات ----------
export async function toggleShift(repo, key) {
  if (repo.get('shifts', shiftId(key))) return repo.remove('shifts', shiftId(key));
  const { shiftStart = 480, shiftDuration = 1440 } = setting(repo, 'schedule');
  const old = repo.raw('shifts', shiftId(key));
  await repo.put('shifts', shiftId(key), {
    dayKey: key, startMin: old?.startMin ?? shiftStart, durationMin: old?.durationMin ?? shiftDuration, deletedAt: null,
  });
  return null;
}

export const setDayType = (repo, key, type) => repo.put('days', `day:${key}`, { dayKey: key, typeOverride: type, deletedAt: null });

export const movesNeeded = (repo, today) => suggestMoves(repo.list('tasks'), contextOf(repo), { today });

export const applyMoves = (repo, moves) => repo.write(moves.map(({ task, to }) => ({
  store: 'tasks', id: task.id, patch: to ? { plannedDayKey: to } : { column: 'ready', plannedDayKey: null },
})));

// ---------- المهام ----------
/** where: today | ready | ideas | keep | dayKey. يرجع المكان الفعلي بعد مراعاة السقف. */
export async function saveTask(repo, id, fields, where, today) {
  const tasks = repo.list('tasks');
  const ctx = contextOf(repo);
  const patch = { ...fields };
  const key = where === 'today' ? today : where;
  let placed = where;
  if (where === 'keep') {
    // تعديل بيانات المهمة دون تغيير مكانها
  } else if (where === 'ready' || where === 'ideas') {
    Object.assign(patch, { column: where, plannedDayKey: null });
  } else if (fits({ ...fields, id }, key, tasks, ctx)) {
    Object.assign(patch, { column: 'focus', plannedDayKey: key });
  } else {
    Object.assign(patch, { column: 'ready', plannedDayKey: null });
    placed = 'full';
  }
  if (!id) patch.rolledFrom = [];
  await repo.put('tasks', id ?? newId(), { ...patch, deletedAt: null });
  return placed;
}

export function toggleTask(repo, task, today) {
  if (task.column === 'done') {
    const back = task.plannedDayKey && task.plannedDayKey >= today ? 'focus' : 'ready';
    return repo.put('tasks', task.id, { column: back, doneDayKey: null, plannedDayKey: back === 'focus' ? task.plannedDayKey : null });
  }
  return repo.put('tasks', task.id, { column: 'done', doneDayKey: today });
}

/** تقسيم مهمة تأخرت: كل جزء مهمة جديدة في «جاهز للدورة»، والأصل يُحذف */
export function splitTask(repo, task, titles) {
  const { title: _t, ...rest } = pick(task, ['trackId', 'energy', 'goalId', 'heavy']);
  return repo.write([
    ...titles.map((title) => ({ store: 'tasks', id: newId(), patch: { ...rest, title, column: 'ready', plannedDayKey: null, rolledFrom: [], deletedAt: null } })),
    { store: 'tasks', id: task.id, patch: { deletedAt: Date.now() } },
  ]);
}
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

export async function runRollover(repo, today) {
  const changes = planRollover(repo.list('tasks'), today, contextOf(repo));
  if (changes.length) await repo.write(changes.map(({ id, patch }) => ({ store: 'tasks', id, patch, auto: true })));
  return { moved: changes.filter((c) => c.moved).length, shelved: changes.filter((c) => !c.moved).length };
}

export const todayTasks = (repo, today) => repo.list('tasks')
  .filter((t) => !t.fixedKey && ((t.column === 'focus' && t.plannedDayKey === today) || (t.column === 'done' && t.doneDayKey === today)));

export const roomToday = (repo, today) => capacity(today, repo.list('tasks'), contextOf(repo));

// ---------- المهام الثابتة (النبطشية) ----------
export const fixedTaskId = (key, day) => `fixed:${key}:${day}`;

export function fixedDone(repo, key, day) {
  const def = FIXED[key];
  if (def.habitId) return Boolean(repo.get('habitLogs', habitLogId(def.habitId, day))?.level);
  return repo.get('tasks', fixedTaskId(key, day))?.column === 'done';
}

export function toggleFixed(repo, key, day) {
  const def = FIXED[key];
  const done = fixedDone(repo, key, day);
  if (def.habitId) return logHabit(repo, def.habitId, day, done ? null : 'min');
  return repo.put('tasks', fixedTaskId(key, day), {
    fixedKey: key, title: def.title, column: done ? 'ready' : 'done', doneDayKey: done ? null : day, deletedAt: null,
  });
}

// ---------- العادات ----------
export function logHabit(repo, habitId, day, level, variant = null) {
  const id = habitLogId(habitId, day);
  if (!level) return repo.get('habitLogs', id) ? repo.remove('habitLogs', id) : Promise.resolve();
  return repo.put('habitLogs', id, { habitId, dayKey: day, level, variant, deletedAt: null });
}

// ---------- النوم ----------
export const sleepFor = (repo, day) => repo.list('sleepLogs').filter((s) => s.dayKey === day);
export const mainSleep = (repo, day) => repo.get('sleepLogs', `sleep:${day}`);

/** النوم الأساسي سجل واحد لكل يوم استيقاظ، والقيلولات سجلات مستقلة */
export async function saveSleep(repo, { id, start, end, nap, dayKey }) {
  const minutes = Math.round((end - start) / 6e4);
  if (!(minutes > 0 && minutes <= 1200)) throw new Error('راجع وقتي النوم والاستيقاظ.');
  const day = dayKey ?? sleepDayKey(end, { nap, ...contextOf(repo) });
  const target = nap ? (id && !id.startsWith('sleep:') ? id : `nap:${newId()}`) : `sleep:${day}`;
  const ops = [{ store: 'sleepLogs', id: target, patch: { start: +start, end: +end, minutes, nap: Boolean(nap), dayKey: day, deletedAt: null } }];
  if (id && id !== target) ops.push({ store: 'sleepLogs', id, patch: { deletedAt: Date.now() } });
  await repo.write(ops);
  return day;
}

export const sleepMinutes = (repo, day) => sleepFor(repo, day).reduce((n, s) => n + s.minutes, 0);

// ---------- إغلاق اليوم ----------
export const dayRecord = (repo, day) => repo.get('days', `day:${day}`);

/** choices: Map(taskId → tomorrow | ready | delete) */
export function closeDay(repo, day, { energy, topWin, note, choices = new Map() }) {
  const ctx = contextOf(repo);
  let tasks = repo.list('tasks');
  const ops = [];
  for (const [id, choice] of choices) {
    const task = tasks.find((t) => t.id === id);
    if (!task) continue;
    const patch = choice === 'delete' ? { deletedAt: Date.now() } : closeChoicePatch(task, choice, { today: day, tasks, ctx });
    tasks = tasks.map((t) => (t.id === id ? { ...t, ...patch } : t));
    ops.push({ store: 'tasks', id, patch });
  }
  ops.push({ store: 'days', id: `day:${day}`, patch: { dayKey: day, energy: energy ?? null, topWin: topWin || null, note: note || null, closedAt: Date.now(), deletedAt: null } });
  return repo.write(ops);
}

// ---------- الأهداف ----------
export const MAX_GOALS = 3;
export const currentCycle = (repo, today) => {
  const cycles = repo.list('cycles').sort((a, b) => (a.startKey < b.startKey ? -1 : 1));
  return cycles.find((c) => c.startKey <= today && today <= c.endKey) ?? cycles.find((c) => c.startKey > today) ?? cycles.at(-1) ?? null;
};
export const goalsOf = (repo, cycleId) => repo.list('goals').filter((g) => g.cycleId === cycleId).sort((a, b) => a.createdAt - b.createdAt);

export function goalProgress(goal) {
  if (goal.type === 'milestones') {
    const list = goal.milestones ?? [];
    return list.length ? list.filter((m) => m.done).length / list.length : 0;
  }
  const { startValue = 0, current = startValue, target } = goal;
  if (!Number.isFinite(target) || target === startValue) return 0;
  return Math.min(1, Math.max(0, ((current ?? startValue) - startValue) / (target - startValue)));
}


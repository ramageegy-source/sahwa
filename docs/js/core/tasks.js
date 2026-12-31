// السقف اليومي والترحيل وإغلاق اليوم واقتراح نقل المهام الثقيلة حول النبطشيات.
import { addDays, diffDays } from './daykey.js';
import { dayType, templateFor } from './daytypes.js';

export const COLUMNS = { ideas: 'صندوق الأفكار', ready: 'جاهز للدورة', focus: 'تركيز اليوم', waiting: 'بانتظار طرف آخر', done: 'تم' };
export const ROLL_LIMIT = 3;
export const RETURN_GAP = 3;
const COUNTED = new Set(['normal', 'off']);
const live = (t) => !t.deletedAt;

export const isHeavy = (t) => t.energy === 'high' || Boolean(t.heavy);
export const needsSplit = (t) => live(t) && t.column !== 'done' && (t.rolledFrom?.length ?? 0) >= ROLL_LIMIT;

export const plannedFor = (tasks, key) =>
  tasks.filter((t) => live(t) && !t.fixedKey && t.plannedDayKey === key && ['focus', 'done'].includes(t.column));

/** المتاح في يوم معين بعد المهام الثابتة والمخططة */
export function capacity(key, tasks, ctx) {
  const template = templateFor(key, ctx);
  const planned = plannedFor(tasks, key);
  const cap = Math.max(0, (template?.taskCap ?? 3) - (template?.fixedTasks?.length ?? 0));
  const highCap = template?.highCap ?? cap;
  return {
    cap,
    used: planned.length,
    free: Math.max(0, cap - planned.length),
    freeHigh: Math.max(0, highCap - planned.filter((t) => t.energy === 'high').length),
    allowHeavy: template?.allowHeavy ?? true,
  };
}

export function fits(task, key, tasks, ctx) {
  const others = tasks.filter((t) => t.id !== task.id);
  const room = capacity(key, others, ctx);
  if (!room.free) return false;
  if (task.energy === 'high' && !room.freeHigh) return false;
  return !(task.heavy && !room.allowHeavy);
}

const energyRank = { high: 0, mid: 1, low: 2 };
const byPriority = (a, b) =>
  (a.order ?? 0) - (b.order ?? 0)
  || (energyRank[a.energy] ?? 1) - (energyRank[b.energy] ?? 1)
  || a.createdAt - b.createdAt
  || (a.id < b.id ? -1 : 1);

/** يوم الترحيل يُحتسب مرة واحدة، ومن الأيام العادية والإجازات فقط */
export function rolledFromAfter(task, ctx) {
  const from = new Set(task.rolledFrom ?? []);
  if (task.plannedDayKey && COUNTED.has(dayType(task.plannedDayKey, ctx))) from.add(task.plannedDayKey);
  return [...from].sort();
}

/**
 * الترحيل التلقائي عند أول فتح في يوم جديد، سواء أُغلق أمس أم لا.
 * يرجع تعديلات فقط: [{ id, patch }]. نفس المدخلات تعطي نفس الناتج على أي جهاز.
 */
export function planRollover(tasks, today, ctx) {
  const late = tasks
    .filter((t) => live(t) && !t.fixedKey && t.column === 'focus' && t.plannedDayKey && t.plannedDayKey < today)
    .sort(byPriority);
  let current = tasks;
  const changes = [];
  for (const task of late) {
    const patch = { rolledFrom: rolledFromAfter(task, ctx) };
    const absent = diffDays(task.plannedDayKey, today) >= RETURN_GAP;
    if (!absent && fits(task, today, current, ctx)) {
      patch.plannedDayKey = today;
    } else {
      patch.column = 'ready';
      patch.plannedDayKey = null;
    }
    current = current.map((t) => (t.id === task.id ? { ...t, ...patch } : t));
    changes.push({ id: task.id, patch, moved: patch.plannedDayKey === today });
  }
  return changes;
}

/** أقرب يوم عادي أو إجازة فيه مكان: الأمام أولًا ثم الخلف، ولا شيء قبل اليوم */
export function nearestOpenDay(task, tasks, ctx, { today, horizon = 30 } = {}) {
  const from = task.plannedDayKey ?? today;
  for (let distance = 1; distance <= horizon; distance += 1) {
    for (const key of [addDays(from, distance), addDays(from, -distance)]) {
      if (key < today || !COUNTED.has(dayType(key, ctx))) continue;
      if (fits(task, key, tasks, ctx)) return key;
    }
  }
  return null;
}

/** المهام التي لا يحتملها يوم النبطشية أو بعدها: الثقيلة أولًا ثم ما يزيد عن السقف، مع يوم بديل لكل مهمة */
export function suggestMoves(tasks, ctx, { today }) {
  const planned = tasks.filter((t) => live(t) && !t.fixedKey && t.column === 'focus' && t.plannedDayKey >= today);
  const affected = [];
  for (const key of [...new Set(planned.map((t) => t.plannedDayKey))].sort()) {
    if (COUNTED.has(dayType(key, ctx))) continue;
    let { cap } = capacity(key, [], ctx);
    for (const t of planned.filter((x) => x.plannedDayKey === key).sort(byPriority)) {
      if (isHeavy(t) || cap === 0) affected.push(t);
      else cap -= 1;
    }
  }
  let current = tasks;
  return affected.map((task) => {
    const to = nearestOpenDay(task, current, ctx, { today });
    if (to) current = current.map((t) => (t.id === task.id ? { ...t, plannedDayKey: to } : t));
    return { task, from: task.plannedDayKey, to };
  });
}

/** نقل مهمة بعينها عند إغلاق اليوم */
export function closeChoicePatch(task, choice, { today, tasks, ctx }) {
  const rolledFrom = rolledFromAfter(task, ctx);
  const tomorrow = addDays(today, 1);
  if (choice === 'tomorrow' && fits(task, tomorrow, tasks, ctx)) return { plannedDayKey: tomorrow, rolledFrom };
  return { column: 'ready', plannedDayKey: null, rolledFrom };
}

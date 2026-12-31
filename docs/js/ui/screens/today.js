import { button, h } from '../dom.js';
import { icon } from '../icons.js';
import { app, trackVar } from '../state.js';
import { count, duration, fmtDay, num, timeRange } from '../format.js';
import { toast } from '../toast.js';
import { bar, card, checkbox, enabledHabits, habitRow, notice, taskItem, tasksWord } from '../parts.js';
import { closeSheet, dayTypeSheet } from '../sheets/day.js';
import { movesSheet, taskSheet } from '../sheets/task.js';
import { goalSheet, progressSheet } from '../sheets/goal.js';
import { resolveSleep, sleepDefaults, sleepSheet } from '../sheets/sleep.js';
import { FIXED } from '../../data/defaults.js';
import {
  MAX_GOALS, currentCycle, dayRecord, fixedDone, goalProgress, goalsOf, mainSleep, movesNeeded, roomToday,
  saveSleep, saveTask, setting, todayTasks, toggleFixed,
} from '../../data/actions.js';
import { DAY_TYPE_LABEL, MODE_LABEL, dayType, nowAndNext, templateFor } from '../../core/daytypes.js';
import { calendarKey, minuteOfDay } from '../../core/daykey.js';

const EVENING = 18 * 60;

export function todayScreen() {
  const { repo, now, today, ctx } = app;
  const type = dayType(today, ctx);
  const minute = minuteOfDay(now);
  const closed = Boolean(dayRecord(repo, today)?.closedAt);
  const evening = minute >= EVENING || calendarKey(now) !== today;
  const oncall = type === 'oncall';

  const head = h('header', { class: 'head' },
    h('div', { class: 'grow' },
      h('h1', {}, fmtDay(today)),
      button([`${DAY_TYPE_LABEL[type]} · وضع ${MODE_LABEL[type]}`, icon('edit', 14)], () => dayTypeSheet(today), { class: 'day-chip', 'aria-label': `${DAY_TYPE_LABEL[type]}، تغيير نوع اليوم` })),
    h('a', { href: '#/shifts', class: 'icon-btn', 'aria-label': 'النبطشيات' }, icon('calendar')),
    h('a', { href: '#/settings', class: 'icon-btn', 'aria-label': 'الإعدادات' }, icon('settings'), repo.conflicts().length ? h('i', { class: 'badge' }) : null));

  if (oncall) return [head, h('div', { class: 'narrow stack' }, fixedCard(today))];

  const moves = movesNeeded(repo, today);
  const conflicts = repo.conflicts().length;
  const alerts = [
    conflicts > 0 && notice('bell', `${count(conflicts, 'تعارض', 'تعارضان', 'تعارضات')} بين الجهازين محتاج قرارك`, h('a', { href: '#/conflicts', class: 'btn' }, 'راجع')),
    moves.length > 0 && notice('calendar', `${tasksWord(moves.length)} في أيام النبطشيات`, button('انقلها', () => movesSheet(moves), { class: 'btn' })),
  ];
  const closing = evening && !closed && notice('sunset', 'خلّصت يومك؟', button('إغلاق اليوم', () => { closeSheet(); }, { class: 'btn' }));
  const grid = h('div', { class: 'grid center' },
    h('div', { class: 'stack' }, tasksCard(today)),
    h('div', { class: 'stack' }, nowCard(now, ctx), goalsCard(today)),
    h('div', { class: 'stack' }, card('العادات', {}, h('div', {}, enabledHabits().map((x) => habitRow(x)))),
      !evening && !closed && button('إغلاق اليوم بدري', () => { closeSheet(); }, { class: 'btn plain wide' })));
  return [head, h('div', { class: 'stack' }, alerts, sleepCard(now, minute, type), closing, grid)];
}

/** تظهر صباحًا (وطوال ما بعد النبطشية) وتختفي بعد التسجيل */
function sleepCard(now, minute, type) {
  const wakeKey = calendarKey(now);
  if (minute < 180 || minute >= (type === 'postcall' ? 1200 : 840) || mainSleep(app.repo, wakeKey)) return null;
  const guess = sleepDefaults(wakeKey);
  const { start, end, minutes } = resolveSleep(wakeKey, guess.start, guess.end);
  const ready = end <= now;
  return card(type === 'postcall' ? 'النوم أولًا' : 'نمت كام ساعة؟', { class: 'sleep-card' },
    ready && h('div', { class: 'row' }, timeRange(start, end), h('span', { class: 'muted' }, duration(minutes))),
    h('div', { class: 'actions' },
      ready && button('تأكيد', async () => { await saveSleep(app.repo, { start, end, nap: false }); toast('اتسجل النوم'); }, { class: 'btn primary' }),
      button(ready ? 'تعديل' : 'سجّل نومك', () => { sleepSheet(); }, { class: 'btn' })));
}

function fixedCard(today) {
  const { repo, ctx } = app;
  const keys = templateFor(today, ctx).fixedTasks;
  const osteon = setting(repo, 'links').osteonUrl;
  const extra = todayTasks(repo, today).filter((t) => t.column === 'done');
  return card('مهام اليوم', { action: num(`${keys.filter((k) => fixedDone(repo, k, today)).length}/${keys.length}`, { class: 'muted' }) },
    h('ul', { class: 'items' }, keys.map((key) => {
      const def = FIXED[key];
      const done = fixedDone(repo, key, today);
      return h('li', { class: `item ${done ? 'done' : ''}` },
        checkbox(def.title, done, () => toggleFixed(repo, key, today)),
        h('div', { class: 'body' }, h('span', { class: 'title' }, def.title)),
        key === 'cases' && osteon && h('a', { href: osteon, target: '_blank', rel: 'noopener noreferrer', class: 'btn' }, icon('link', 18), 'Osteon'));
    }), extra.map((t) => taskItem(t))));
}

function tasksCard(today) {
  const { repo } = app;
  const tasks = todayTasks(repo, today).sort((a, b) => (a.column === 'done') - (b.column === 'done') || a.createdAt - b.createdAt);
  const room = roomToday(repo, today);
  const ready = repo.list('tasks').filter((t) => t.column === 'ready' && !t.fixedKey).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3);
  const pick = async (t) => {
    const { id, title, trackId, energy, heavy, estMin } = t;
    const placed = await saveTask(repo, id, { title, trackId, energy, heavy, estMin }, 'today', today);
    if (placed === 'full') toast('المهمة دي مش مناسبة لوضع اليوم');
  };
  const done = tasks.filter((t) => t.column === 'done').length;
  return card('مهام اليوم', { action: num(`${done}/${Math.max(room.cap, tasks.length)}`, { class: 'muted', 'aria-label': `${done} من ${room.cap}` }) },
    tasks.length > 0 && h('ul', { class: 'items' }, tasks.map((t) => taskItem(t))),
    tasks.length === 0 && h('p', { class: 'muted' }, `سقف اليوم ${tasksWord(room.cap)}.`),
    room.free > 0 && ready.length > 0 && h('div', { class: 'stack' }, h('h3', { class: 'muted' }, 'من الجاهز'),
      h('ul', { class: 'items' }, ready.map((t) => taskItem(t, { action: button(icon('plus', 20), () => pick(t), { class: 'icon-btn', 'aria-label': `أضف «${t.title}» لليوم` }) })))),
    room.free > 0 && button([icon('plus', 18), 'مهمة جديدة'], () => { taskSheet(); }, { class: 'btn wide' }));
}

function nowCard(now, ctx) {
  const { now: current, next } = nowAndNext(now, ctx);
  if (!current && !next) return null;
  const line = (label, seg) => [h('span', { class: 'small muted' }, label), h('span', { class: 'strong clip' }, seg.label), h('span', { class: 'small muted' }, timeRange(seg.start, seg.end))];
  return card('الآن والتالي', { class: 'now-card' },
    current && h('div', { class: 'now' }, line('الآن', current)),
    current && bar((now - current.start) / (current.end - current.start), { class: 'time' }),
    current && h('p', { class: 'small muted' }, `باقي ${duration((current.end - now) / 6e4)}`),
    !current && h('p', { class: 'muted' }, 'وقت حر'),
    next && h('div', { class: 'now' }, line('التالي', next)));
}

function goalsCard(today) {
  const cycle = currentCycle(app.repo, today);
  const goals = cycle ? goalsOf(app.repo, cycle.id) : [];
  return card('الأهداف', { action: cycle && h('span', { class: 'small muted' }, cycle.name) },
    goals.map((g) => goalLine(g)),
    !goals.length && cycle && button([icon('plus', 18), 'هدف جديد'], () => { goalSheet(null, cycle.id); }, { class: 'btn wide' }),
    !goals.length && h('p', { class: 'small muted' }, `من هدف إلى ${MAX_GOALS} أهداف للربع.`));
}

export function goalLine(goal) {
  const ratio = goalProgress(goal);
  const text = goal.type === 'milestones'
    ? `${goal.milestones.filter((m) => m.done).length}/${goal.milestones.length}`
    : `${goal.current ?? goal.startValue}/${goal.target}`;
  return button([
    h('span', { class: 'row between' }, h('span', { class: 'clip' }, goal.title), h('span', { class: 'small muted' }, num(text), goal.unit && goal.type === 'number' ? ` ${goal.unit}` : '')),
    bar(ratio)], () => { progressSheet(goal); }, { class: 'goal-line', vars: trackVar(app.track(goal.trackId)), 'data-fk': `goal:${goal.id}` });
}

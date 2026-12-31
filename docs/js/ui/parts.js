// أجزاء مشتركة بين الشاشات.
import { button, h } from './dom.js';
import { icon } from './icons.js';
import { app, trackVar } from './state.js';
import { count, fmtRelative, num } from './format.js';
import { toast } from './toast.js';
import { taskSheet, splitSheet } from './sheets/task.js';
import { habitEditSheet } from './sheets/habit.js';
import { logHabit, toggleTask } from '../data/actions.js';
import { needsSplit } from '../core/tasks.js';
import { habitStatus, habitLogId, weeklyTargets } from '../core/habits.js';

export const card = (title, { action, ...props } = {}, ...children) => h('section', { ...props, class: `card ${props.class ?? ''}`.trim() },
  title && h('header', {}, h('h2', {}, title), action), children);

export const bar = (ratio, props = {}) => h('div', { ...props, class: `bar ${props.class ?? ''} ${ratio >= 1 ? 'full' : ''}` },
  h('i', { vars: { width: `${Math.round(ratio * 100)}%` } }));

export const checkbox = (label, checked, onToggle, vars = {}) => button(h('i', {}, icon('check', 16)), onToggle,
  { class: 'check', role: 'checkbox', 'aria-checked': String(checked), 'aria-label': label, 'data-fk': `check:${label}`, vars });

const ENERGY_LABEL = { low: 'خفيفة', mid: null, high: 'طاقة عالية' };

export function taskItem(task, { showDay = false, action } = {}) {
  const track = app.track(task.trackId);
  const today = app.today;
  const done = task.column === 'done';
  const meta = [
    track && h('span', {}, h('i', { class: 'dot', vars: trackVar(track) }), track.name),
    ENERGY_LABEL[task.energy] && h('span', {}, ENERGY_LABEL[task.energy]),
    task.estMin && h('span', {}, num(task.estMin), ' د'),
    showDay && task.plannedDayKey && h('span', {}, fmtRelative(task.plannedDayKey, today)),
  ].filter(Boolean);
  return h('li', { class: `item ${done ? 'done' : ''}` },
    checkbox(task.title, done, async () => {
      await toggleTask(app.repo, task, today);
      if (!done) toast('تمت', { action: 'تراجع', onAction: () => toggleTask(app.repo, app.repo.get('tasks', task.id), today) });
    }, trackVar(track)),
    button([h('span', { class: 'title clip' }, task.title), meta.length ? h('span', { class: 'meta' }, meta) : null], () => { taskSheet(task); }, { class: 'body' }),
    needsSplit(task) ? button('قسّمها', () => { splitSheet(task); }, { class: 'btn plain' }) : action);
}

export function habitRow(habit, { editable = false } = {}) {
  const { repo, today, ctx } = app;
  const logs = repo.list('habitLogs');
  const status = habitStatus(habit.id, logs, today, ctx);
  const log = repo.get('habitLogs', habitLogId(habit.id, today));
  const level = (label, value, variant = null, full = label) => {
    const on = log?.level === value && (log.variant ?? null) === variant;
    return button(label, () => logHabit(repo, habit.id, today, on ? null : value, variant),
      { class: 'level', 'aria-pressed': String(on), 'aria-label': `${habit.name}: ${full}`, title: full, 'data-fk': `${habit.id}:${label}` });
  };
  const targets = weeklyTargets(habit, logs, today);
  return h('div', { class: 'habit', vars: trackVar(app.track(habit.trackId)) },
    h('div', { class: 'name' }, icon(habit.icon, 20), h('span', { class: 'strong' }, habit.name),
      editable && button(icon('edit', 18), () => habitEditSheet(habit), { class: 'icon-btn', 'aria-label': `تعديل ${habit.name}` })),
    h('div', { class: 'small muted' }, status.streak ? [num(status.streak), ` ${status.streak >= 3 && status.streak <= 10 ? 'أسابيع' : 'أسبوع'}`, status.credits ? [' · رصيد ', num(status.credits)] : null] : null),
    h('div', {},
      h('div', { class: 'week', role: 'img', 'aria-label': `هذا الأسبوع ${status.hits} من ${status.required}` },
        status.week.map((d) => h('i', { class: `${d.level ?? ''} ${d.oncall ? 'oncall' : ''}` }))),
      h('div', { class: 'small muted' }, targets.length
        ? targets.map((t, i) => [i ? ' · ' : '', `${t.label} `, num(`${t.done}/${t.count}`)])
        : [num(`${Math.min(status.hits, status.required)}/${status.required}`), ' هذا الأسبوع'])),
    h('div', { class: 'levels' },
      level('حد أدنى', 'min', null, habit.minLabel),
      habit.targets?.length ? habit.targets.map((t) => level(t.label, 'full', t.key)) : level('كامل', 'full', null, habit.fullLabel)));
}

export const enabledHabits = () => app.repo.list('habits').filter((x) => x.enabled).sort((a, b) => a.order - b.order);

export const notice = (iconName, message, ...actions) => h('div', { class: `notice ${iconName === 'sunset' ? 'calm' : ''}` }, icon(iconName), h('span', { class: 'grow' }, message), actions);

export const backHead = (title, ...actions) => h('header', { class: 'head' },
  h('a', { href: '#/today', class: 'icon-btn', 'aria-label': 'رجوع لليوم' }, icon('back')), h('h1', { class: 'grow' }, title), actions);

export const tasksWord = (n) => count(n, 'مهمة', 'مهمتان', 'مهام');

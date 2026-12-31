import { button, h } from '../dom.js';
import { icon } from '../icons.js';
import { app } from '../state.js';
import { toast } from '../toast.js';
import { card, notice, taskItem, tasksWord } from '../parts.js';
import { movesSheet, taskSheet } from '../sheets/task.js';
import { movesNeeded, roomToday, saveTask, todayTasks } from '../../data/actions.js';
import { COLUMNS } from '../../core/tasks.js';
import { addDays } from '../../core/daykey.js';

export function tasksScreen() {
  const { repo, today } = app;
  const all = repo.list('tasks').filter((t) => !t.fixedKey);
  const by = (fn) => all.filter(fn).sort((a, b) => (a.plannedDayKey ?? '') < (b.plannedDayKey ?? '') ? -1 : 1);
  const room = roomToday(repo, today);
  const toToday = (t) => room.free > 0 && button(icon('plus', 20), async () => {
    const { id, title, trackId, energy, heavy, estMin } = t;
    const placed = await saveTask(repo, id, { title, trackId, energy, heavy, estMin }, 'today', today);
    toast(placed === 'full' ? 'المهمة دي مش مناسبة لوضع اليوم' : 'أُضيفت لليوم');
  }, { class: 'icon-btn', 'aria-label': `أضف «${t.title}» لليوم` });
  const list = (tasks, options) => h('ul', { class: 'items' }, tasks.map((t) => taskItem(t, options?.(t))));
  const section = (title, tasks, options, empty) => (tasks.length || empty) && card(title, { action: h('span', { class: 'small muted' }, tasks.length ? tasksWord(tasks.length) : '') },
    tasks.length ? list(tasks, options) : h('p', { class: 'muted small' }, empty));

  const moves = movesNeeded(repo, today);
  const done = by((t) => t.column === 'done' && t.doneDayKey >= addDays(today, -7) && t.doneDayKey !== today).reverse();
  return [
    h('header', { class: 'head' }, h('h1', { class: 'grow' }, 'المهام'), button(icon('plus'), () => { taskSheet(null, { where: 'ready' }); }, { class: 'icon-btn', 'aria-label': 'مهمة جديدة' })),
    h('div', { class: 'stack' },
      moves.length > 0 && notice('calendar', `${tasksWord(moves.length)} في أيام النبطشيات`, button('انقلها', () => movesSheet(moves), { class: 'btn' })),
      h('div', { class: 'grid' },
        h('div', { class: 'stack' },
          section('اليوم', todayTasks(repo, today), null, room.cap ? 'لا مهام لليوم بعد.' : 'يوم نبطشية: المهمتان الثابتتان فقط.'),
          section('أيام قادمة', by((t) => t.column === 'focus' && t.plannedDayKey > today), () => ({ showDay: true })),
          section(COLUMNS.waiting, by((t) => t.column === 'waiting'))),
        h('div', { class: 'stack' },
          section(COLUMNS.ready, by((t) => t.column === 'ready'), (t) => ({ action: toToday(t) }), 'المهام الجاهزة للتنفيذ تظهر هنا.'),
          section(COLUMNS.ideas, by((t) => t.column === 'ideas'), (t) => ({ action: toToday(t) })),
          done.length > 0 && h('details', { class: 'card', 'data-keep': 'done' }, h('summary', { class: 'strong' }, `تم آخر 7 أيام: ${tasksWord(done.length)}`), list(done))))),
  ];
}

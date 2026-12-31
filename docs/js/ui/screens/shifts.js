import { button, h } from '../dom.js';
import { icon } from '../icons.js';
import { app } from '../state.js';
import { count, duration, fmtDay, fmtMonth, num, timeRange } from '../format.js';
import { backHead, card, notice, tasksWord } from '../parts.js';
import { shiftSheet } from '../sheets/setup.js';
import { movesSheet } from '../sheets/task.js';
import { movesNeeded, toggleShift } from '../../data/actions.js';
import { DAY_TYPE_LABEL, dayType } from '../../core/daytypes.js';
import { addMonths, atLocal, monthKeys, monthOf, weekday } from '../../core/daykey.js';

let month = null;
const NAMES = ['سبت', 'أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة'];
const SHORT = { oncall: 'نبطشية', postcall: 'بعدها', off: 'إجازة', normal: '' };

/** شبكة الشهر: لمسة واحدة تحدد النبطشية، واليوم التالي يتعلّم وحده */
export function monthGrid(redraw) {
  const { repo, ctx, today } = app;
  month ??= monthOf(today);
  const keys = monthKeys(month);
  const step = (n) => () => { month = addMonths(month, n); redraw(); };
  return h('div', { class: 'stack' },
    h('div', { class: 'row between' },
      button(icon('back'), step(-1), { class: 'icon-btn', 'aria-label': 'الشهر السابق', 'data-fk': 'prev' }),
      h('h2', { 'aria-live': 'polite' }, fmtMonth(month)),
      button(icon('forward'), step(1), { class: 'icon-btn', 'aria-label': 'الشهر التالي', 'data-fk': 'next' })),
    h('div', { class: 'month' },
      NAMES.map((n) => h('span', { 'aria-hidden': 'true' }, n)),
      Array.from({ length: (weekday(keys[0]) + 1) % 7 }, () => h('i')),
      keys.map((key) => {
        const type = dayType(key, ctx);
        return button(h('span', {}, num(Number(key.slice(8))), SHORT[type]), () => toggleShift(repo, key), {
          class: `cell ${type} ${key === today ? 'today' : ''}`, 'data-key': key, 'data-fk': key,
          'aria-pressed': String(type === 'oncall'), 'aria-label': `${fmtDay(key)}، ${DAY_TYPE_LABEL[type]}`,
        });
      })));
}

export function shiftsScreen({ redraw }) {
  const { repo, today } = app;
  const grid = monthGrid(redraw);
  const shifts = repo.list('shifts').filter((s) => monthOf(s.dayKey) === month).sort((a, b) => (a.dayKey < b.dayKey ? -1 : 1));
  const moves = movesNeeded(repo, today);
  return [
    backHead('النبطشيات'),
    h('div', { class: 'stack' },
      moves.length > 0 && notice('calendar', `${tasksWord(moves.length)} في أيام النبطشيات`, button('انقلها', () => movesSheet(moves), { class: 'btn' })),
      h('div', { class: 'grid lead' },
        card(null, {}, grid),
        card(shifts.length ? count(shifts.length, 'نبطشية', 'نبطشيتان', 'نبطشيات') : 'لا نبطشيات هذا الشهر', {},
          !shifts.length && h('p', { class: 'muted small' }, 'المس أي يوم في الشهر لتحديده نبطشية.'),
          h('ul', { class: 'items' }, shifts.map((s) => {
            const start = atLocal(s.dayKey, s.startMin);
            return h('li', { class: 'item' },
              button([h('span', {}, fmtDay(s.dayKey)), h('span', { class: 'meta' }, timeRange(start, atLocal(s.dayKey, s.startMin + s.durationMin)), h('span', {}, duration(s.durationMin)))], () => shiftSheet(s), { class: 'body' }),
              icon('edit', 18));
          }))))),
  ];
}

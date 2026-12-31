import { button, h } from '../dom.js';
import { icon } from '../icons.js';
import { app } from '../state.js';
import { fmtRelative, num } from '../format.js';
import { card } from '../parts.js';
import { choices } from '../forms.js';
import { goalLine } from './today.js';
import { goalSheet } from '../sheets/goal.js';
import { MAX_GOALS, currentCycle, goalsOf } from '../../data/actions.js';
import { diffDays } from '../../core/daykey.js';

let selected = null;

export function goalsScreen({ redraw }) {
  const { repo, today } = app;
  const cycles = repo.list('cycles').sort((a, b) => (a.startKey < b.startKey ? -1 : 1));
  const cycle = cycles.find((c) => c.id === selected) ?? currentCycle(repo, today);
  const goals = goalsOf(repo, cycle.id);
  const week = Math.floor(diffDays(cycle.startKey, today) / 7) + 1;
  const status = week < 1 ? `يبدأ ${fmtRelative(cycle.startKey, today)}` : week > 13 ? 'انتهى' : ['الأسبوع ', num(`${week}/13`)];
  return [
    h('header', { class: 'head' }, h('h1', { class: 'grow' }, 'الأهداف')),
    h('div', { class: 'narrow stack' },
      choices('الدورة', cycles.map((c) => [c.id, c.name]), cycle.id, (id) => { selected = id; redraw(); }),
      card(cycle.name, { action: h('span', { class: 'small muted' }, status) },
        goals.map((g) => h('div', { class: 'row' }, h('div', { class: 'grow' }, goalLine(g)),
          button(icon('edit', 18), () => { goalSheet(g, cycle.id); }, { class: 'icon-btn', 'aria-label': `تعديل ${g.title}` }))),
        !goals.length && h('p', { class: 'muted' }, 'اختر هدفًا واحدًا على الأقل، يُقاس برقم أو بمحطات.'),
        goals.length < MAX_GOALS
          ? button([icon('plus', 18), 'هدف جديد'], () => { goalSheet(null, cycle.id); }, { class: 'btn wide' })
          : h('p', { class: 'small muted' }, `${MAX_GOALS} أهداف هي الحد الأقصى للربع.`))),
  ];
}

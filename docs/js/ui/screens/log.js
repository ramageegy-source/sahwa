import { button, h } from '../dom.js';
import { icon } from '../icons.js';
import { app } from '../state.js';
import { duration, fmtRelative, timeRange } from '../format.js';
import { card, enabledHabits, habitRow } from '../parts.js';
import { sleepSheet } from '../sheets/sleep.js';

export function logScreen() {
  const { repo, today } = app;
  const sleeps = repo.list('sleepLogs').sort((a, b) => b.end - a.end).slice(0, 14);
  return [
    h('header', { class: 'head' }, h('h1', { class: 'grow' }, 'السجل')),
    h('div', { class: 'grid' },
      card('العادات', {}, h('div', {}, enabledHabits().map((x) => habitRow(x, { editable: true }))),
        h('p', { class: 'small muted' }, 'الأسبوع ينجح بـ 5 أيام، وكل نبطشية تخفّض المطلوب يومًا (بحد أدنى 3). كل أسبوع ناجح يعطيك يومًا محفوظًا يكمل أسبوعًا ناقصًا.')),
      card('النوم', { action: button(icon('plus', 20), () => { sleepSheet(); }, { class: 'icon-btn', 'aria-label': 'تسجيل نوم' }) },
        sleeps.length ? h('ul', { class: 'items' }, sleeps.map((s) => h('li', { class: 'item' },
          button([h('span', {}, fmtRelative(s.dayKey, today), s.nap ? h('span', { class: 'muted' }, ' · قيلولة') : null), h('span', { class: 'meta' }, timeRange(s.start, s.end))], () => { sleepSheet(s); }, { class: 'body' }),
          h('span', { class: 'strong' }, duration(s.minutes)))))
          : h('p', { class: 'muted small' }, 'سجّل أول ليلة نوم وستظهر هنا.'))),
  ];
}

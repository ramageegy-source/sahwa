import { button, h } from '../dom.js';
import { icon } from '../icons.js';
import { field, number, text } from '../forms.js';
import { openSheet } from '../sheet.js';
import { toast } from '../toast.js';
import { app } from '../state.js';
import { fmtRelative } from '../format.js';
import { logHabit } from '../../data/actions.js';
import { habitLogId } from '../../core/habits.js';
import { addDays } from '../../core/daykey.js';
import { parseNumber } from '../../core/validate.js';

/** تسجيل عادة بضغطة. التمرين يعرض جيم/قتالي، والباقي كامل/حد أدنى. */
export function habitSheet(habitId, startDay = app.today) {
  const habit = app.repo.get('habits', habitId);
  if (!habit) return;
  let day = startDay;
  openSheet(habit.name, ({ close, draw }) => {
    const log = app.repo.get('habitLogs', habitLogId(habitId, day));
    const save = (level, variant) => async () => {
      const same = log?.level === level && (log.variant ?? null) === (variant ?? null);
      await logHabit(app.repo, habitId, day, same ? null : level, variant);
      close();
      toast(same ? 'أُلغي التسجيل' : `اتسجّل: ${habit.name}`);
    };
    const option = (label, level, variant) => button(
      [h('span', { class: 'grow' }, label), log?.level === level && (log.variant ?? null) === (variant ?? null) && icon('check', 20)],
      save(level, variant), { class: 'setting' });
    const full = habit.targets?.length ? habit.targets.map((t) => option(t.label, 'full', t.key)) : [option(habit.fullLabel, 'full', null)];
    return [
      h('div', {}, full, option(`الحد الأدنى: ${habit.minLabel}`, 'min', null)),
      h('div', { class: 'row small muted' },
        button(icon('back', 20), () => { day = addDays(day, -1); draw(); }, { class: 'icon-btn', 'aria-label': 'اليوم السابق' }),
        h('span', {}, fmtRelative(day, app.today)),
        button(icon('forward', 20), () => { day = addDays(day, 1); draw(); }, { class: 'icon-btn', 'aria-label': 'اليوم التالي', disabled: day >= app.today })),
    ];
  });
}

export function habitEditSheet(habit) {
  const draft = { name: habit.name, fullLabel: habit.fullLabel, minLabel: habit.minLabel };
  const counts = (habit.targets ?? []).map((t) => String(t.count));
  let error = '';
  openSheet(`تعديل: ${habit.name}`, ({ close, draw }) => [
    field('الاسم', text(draft.name, (v) => { draft.name = v; })),
    field('المستوى الكامل', text(draft.fullLabel, (v) => { draft.fullLabel = v; })),
    field('الحد الأدنى', text(draft.minLabel, (v) => { draft.minLabel = v; })),
    ...(habit.targets ?? []).map((t, i) => field(`${t.label}: مرات أسبوعيًا`, number(counts[i], (v) => { counts[i] = v; }))),
    error && h('p', { class: 'error', role: 'alert' }, error),
    button('حفظ', async () => {
      const values = counts.map(parseNumber);
      if (!draft.name.trim() || values.some((v) => !Number.isInteger(v) || v < 0 || v > 14)) { error = 'راجع الاسم وعدد المرات'; return draw(); }
      await app.repo.put('habits', habit.id, { ...draft, targets: (habit.targets ?? []).map((t, i) => ({ ...t, count: values[i] })) });
      close();
    }, { class: 'btn primary wide' }),
  ]);
}

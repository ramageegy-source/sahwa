import { button, h } from '../dom.js';
import { icon } from '../icons.js';
import { choices, field, timeStep } from '../forms.js';
import { openSheet } from '../sheet.js';
import { toast } from '../toast.js';
import { app } from '../state.js';
import { duration, fmtRelative } from '../format.js';
import { mainSleep, saveSleep } from '../../data/actions.js';
import { templateFor } from '../../core/daytypes.js';
import { addDays, atLocal, calendarKey, minuteOfDay, sleepDayKey } from '../../core/daykey.js';

/** الوقت المقترح: آخر نوم مسجل، وإلا وقت النوم في قالب اليوم */
export function sleepDefaults(wakeKey) {
  const ctx = app.ctx;
  const block = templateFor(wakeKey, ctx)?.blocks.find((b) => b.kind === 'sleep' && b.start >= 360 && b.start < 1080);
  const past = app.repo.list('sleepLogs').filter((s) => !s.nap).sort((a, b) => b.end - a.end)[0];
  if (block && minuteOfDay(app.now) >= block.start + block.duration) return { start: block.start, end: block.start + block.duration };
  if (past) return { start: minuteOfDay(past.start), end: minuteOfDay(past.end) };
  return { start: 23 * 60, end: 6 * 60 + 30 };
}

export function resolveSleep(wakeKey, startMin, endMin) {
  const end = atLocal(wakeKey, endMin);
  const start = atLocal(startMin < endMin ? wakeKey : addDays(wakeKey, -1), startMin);
  return { start, end, minutes: Math.round((end - start) / 6e4) };
}

export function sleepSheet(entry = null) {
  const wakeKey = entry ? calendarKey(entry.end) : calendarKey(app.now);
  const initial = entry ? { start: minuteOfDay(entry.start), end: minuteOfDay(entry.end) } : sleepDefaults(wakeKey);
  const draft = { ...initial, nap: entry?.nap ?? Boolean(mainSleep(app.repo, wakeKey)), dayKey: entry?.dayKey ?? null };
  let error = '';

  openSheet(entry ? 'تعديل النوم' : 'تسجيل النوم', ({ close, draw }) => {
    const calc = () => resolveSleep(wakeKey, draft.start, draft.end);
    const autoDay = () => sleepDayKey(calc().end, { nap: draft.nap, ...app.ctx });
    const total = h('p', { class: 'strong', 'aria-live': 'polite' });
    const dayLabel = h('span', { class: 'grow' });
    const refresh = () => {
      total.textContent = duration(calc().minutes);
      dayLabel.textContent = `يُحسب ليوم: ${fmtRelative(draft.dayKey ?? autoDay(), app.today)}`;
    };
    const moveDay = (n) => () => { draft.dayKey = addDays(draft.dayKey ?? autoDay(), n); refresh(); };
    refresh();
    return [
      choices('النوع', [[false, 'النوم الأساسي'], [true, 'قيلولة']], draft.nap, (v) => { draft.nap = v; draft.dayKey = null; refresh(); }),
      h('div', { class: 'two times' },
        field('نمت', timeStep('وقت النوم', draft.start, (v) => { draft.start = v; refresh(); })),
        field('صحيت', timeStep('وقت الاستيقاظ', draft.end, (v) => { draft.end = v; refresh(); }))),
      total,
      h('div', { class: 'row muted small' }, dayLabel,
        button(icon('back', 20), moveDay(-1), { class: 'icon-btn', 'aria-label': 'اليوم السابق' }),
        button(icon('forward', 20), moveDay(1), { class: 'icon-btn', 'aria-label': 'اليوم التالي' })),
      error && h('p', { class: 'error', role: 'alert' }, error),
      h('div', { class: 'actions' },
        button('حفظ', async () => {
          const { start, end } = calc();
          if (end > Date.now() + 5 * 6e4) { error = 'وقت الاستيقاظ لسه ما جاش. راجع الوقت.'; return draw(); }
          await saveSleep(app.repo, { id: entry?.id, start, end, nap: draft.nap, dayKey: draft.dayKey });
          close();
          toast('اتسجل النوم');
        }, { class: 'btn primary' }),
        entry && button(icon('trash', 20), async () => {
          const undo = await app.repo.remove('sleepLogs', entry.id);
          close();
          toast('حُذف السجل', { action: 'تراجع', onAction: undo });
        }, { class: 'icon-btn', 'aria-label': 'حذف سجل النوم' })),
    ];
  });
}

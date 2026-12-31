import { button, h } from '../dom.js';
import { area, choices, field, text } from '../forms.js';
import { openSheet } from '../sheet.js';
import { toast } from '../toast.js';
import { app } from '../state.js';
import { fmtDay } from '../format.js';
import { closeDay, dayRecord, setDayType, todayTasks } from '../../data/actions.js';
import { fits } from '../../core/tasks.js';
import { addDays } from '../../core/daykey.js';
import { DAY_TYPES, DAY_TYPE_LABEL, MODE_LABEL, autoDayType } from '../../core/daytypes.js';

export function dayTypeSheet(key) {
  const current = dayRecord(app.repo, key)?.typeOverride ?? null;
  openSheet(fmtDay(key), ({ close }) => [
    h('div', {}, [null, ...DAY_TYPES].map((type) => button(
      [h('span', { class: 'body' },
        h('span', {}, type ? DAY_TYPE_LABEL[type] : 'تلقائي'),
        h('span', { class: 'small muted' }, type ? `وضع ${MODE_LABEL[type]}` : `حسب جدول النبطشيات: ${DAY_TYPE_LABEL[autoDayType(key, app.ctx)]}`))],
      async () => { await setDayType(app.repo, key, type); close(); },
      { class: 'setting', 'aria-pressed': String(type === current) }))),
    key === app.today && button('إغلاق اليوم', () => { close(); closeSheet(); }, { class: 'btn wide' }),
  ]);
}

/** إغلاق اليوم في 30 ثانية */
export function closeSheet() {
  const day = app.today;
  const old = dayRecord(app.repo, day) ?? {};
  const open = todayTasks(app.repo, day).filter((t) => t.column !== 'done');
  const { ctx } = app;
  const tomorrow = addDays(day, 1);
  // من غير مهام اليوم نفسها، حتى يظهر السقف الحقيقي لبكرة
  let planned = app.repo.list('tasks');
  const picks = new Map(open.map((t) => {
    const ok = fits(t, tomorrow, planned, ctx);
    if (ok) planned = planned.map((x) => (x.id === t.id ? { ...x, plannedDayKey: tomorrow } : x));
    return [t.id, ok ? 'tomorrow' : 'ready'];
  }));
  const draft = { energy: old.energy ?? null, topWin: old.topWin ?? '', note: old.note ?? '' };
  openSheet('إغلاق اليوم', ({ close }) => [
    ...open.map((t) => field(t.title, choices(t.title, [picks.get(t.id) === 'tomorrow' && ['tomorrow', 'بكرة'], ['ready', 'جاهز للدورة'], ['delete', 'حذف']].filter(Boolean), picks.get(t.id), (v) => picks.set(t.id, v)))),
    field('طاقتك النهارده', choices('الطاقة', [1, 2, 3, 4, 5].map((n) => [n, String(n)]), draft.energy, (v) => { draft.energy = v; }), { hint: '1 مرهق جدًا، 5 ممتاز' }),
    field('أهم إنجاز', text(draft.topWin, (v) => { draft.topWin = v; }, { maxlength: 200 })),
    field('ملاحظة', area(draft.note, (v) => { draft.note = v; }, { maxlength: 1000 }), { hint: 'من غير أي بيانات مرضى' }),
    button('إغلاق اليوم', async () => {
      await closeDay(app.repo, day, { ...draft, topWin: draft.topWin.trim(), note: draft.note.trim(), choices: picks });
      close();
      toast('اليوم اتقفل. تصبح على خير.');
    }, { class: 'btn primary wide' }),
  ]);
}

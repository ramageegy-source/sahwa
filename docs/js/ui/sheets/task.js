import { button, h } from '../dom.js';
import { icon } from '../icons.js';
import { choices, date, field, number, text, toggle } from '../forms.js';
import { openSheet } from '../sheet.js';
import { toast } from '../toast.js';
import { app, trackVar } from '../state.js';
import { fmtRelative } from '../format.js';
import { applyMoves, saveTask, splitTask } from '../../data/actions.js';
import { needsSplit } from '../../core/tasks.js';
import { isDayKey } from '../../core/daykey.js';
import { DAY_TYPE_LABEL, dayType } from '../../core/daytypes.js';
import { parseNumber } from '../../core/validate.js';

const ENERGY = [['low', 'خفيفة'], ['mid', 'متوسطة'], ['high', 'عالية']];

export function taskSheet(task = null, preset = {}) {
  const today = app.today;
  const draft = {
    title: task?.title ?? '', trackId: task?.trackId ?? null, energy: task?.energy ?? 'mid',
    heavy: task?.heavy ?? false, estMin: task?.estMin ?? null, goalId: task?.goalId ?? null,
  };
  const fixedPlace = task?.column === 'done' || task?.column === 'waiting';
  const planned = task?.column === 'focus' ? task.plannedDayKey : null;
  let where = fixedPlace ? 'keep' : preset.where ?? (planned ? (planned === today ? 'today' : 'day') : task?.column === 'ideas' ? 'ideas' : task ? 'ready' : 'today');
  let day = planned ?? '';
  let est = draft.estMin ?? '';
  let error = '';

  return openSheet(task ? 'تعديل المهمة' : 'مهمة جديدة', ({ close, draw }) => {
    const save = async () => {
      error = !draft.title.trim() ? 'اكتب المهمة أولًا' : where === 'day' && !isDayKey(day) ? 'اختر اليوم' : '';
      const minutes = est === '' ? null : parseNumber(est);
      if (!error && est !== '' && !(minutes > 0)) error = 'المدة رقم بالدقائق';
      if (error) return draw();
      const target = where === 'day' ? day : where;
      const placed = await saveTask(app.repo, task?.id, { ...draft, title: draft.title.trim(), estMin: minutes }, target, today);
      close();
      if (placed === 'full') {
        const key = where === 'today' ? today : day;
        toast(`${fmtRelative(key, today)} (${DAY_TYPE_LABEL[dayType(key, app.ctx)]}) لا يتسع لها. حفظناها في «جاهز للدورة».`);
      } else if (!task) toast('أُضيفت المهمة');
    };
    const dayField = h('div', { hidden: where !== 'day' }, field('اليوم', date(day, (v) => { day = v; }, { min: today })));
    return [
      field('المهمة', text(draft.title, (v) => { draft.title = v; }, { maxlength: 200, autofocus: !task, enterkeyhint: 'done', onKeydown: (e) => { if (e.key === 'Enter') save(); } })),
      error && h('p', { class: 'error', role: 'alert' }, error),
      !fixedPlace && field('متى', choices('متى', [['today', 'اليوم'], ['day', 'يوم آخر'], ['ready', 'جاهز للدورة'], ['ideas', 'صندوق الأفكار']], where, (v) => { where = v; dayField.hidden = v !== 'day'; })),
      dayField,
      field('الطاقة', choices('الطاقة', ENERGY, draft.energy, (v) => { draft.energy = v; })),
      field('المسار', choices('المسار', [[null, 'بدون'], ...app.tracks().map((t) => [t.id, t.name, h('i', { class: 'dot', vars: trackVar(t) })])], draft.trackId, (v) => { draft.trackId = v; })),
      h('details', { open: Boolean(draft.heavy || draft.estMin) }, h('summary', { class: 'muted small' }, 'تفاصيل أكثر'),
        h('div', { class: 'stack' },
          field('المدة المتوقعة (دقيقة)', number(est, (v) => { est = v; })),
          toggle('مجهود بدني ثقيل', 'أوزان أو سبارينج: لا يوضع بعد النبطشية', draft.heavy, (v) => { draft.heavy = v; }))),
      h('div', { class: 'actions' },
        button(task ? 'حفظ' : 'إضافة', save, { class: 'btn primary' }),
        task && button(icon('trash', 20), () => { close(); return removeTask(task); }, { class: 'icon-btn', 'aria-label': 'حذف المهمة' })),
      task && needsSplit(task) && button('قسّمها لأجزاء أصغر', () => { close(); splitSheet(task); }, { class: 'btn wide' }),
    ];
  });
}

export async function removeTask(task) {
  const undo = await app.repo.remove('tasks', task.id);
  toast('حُذفت المهمة', { action: 'تراجع', onAction: undo });
}

/** عند الترحيل الثالث: قسّم أو احذف */
export function splitSheet(task) {
  const parts = ['', ''];
  let error = '';
  openSheet('المهمة دي محتاجة تتقسّم', ({ close, draw }) => [
    h('p', {}, h('span', { class: 'strong clip' }, task.title)),
    h('p', { class: 'muted small' }, 'اترحّلت 3 مرات. جزء صغير تقدر تخلصه أحسن من مهمة كبيرة بتتأجل.'),
    ...parts.map((p, i) => field(`الجزء ${i + 1}`, text(p, (v) => { parts[i] = v; }, { maxlength: 200 }))),
    parts.length < 5 && button('جزء آخر', () => { parts.push(''); draw(); }, { class: 'btn plain' }),
    error && h('p', { class: 'error', role: 'alert' }, error),
    h('div', { class: 'actions' },
      button('تقسيم', async () => {
        const titles = parts.map((p) => p.trim()).filter(Boolean);
        if (!titles.length) { error = 'اكتب جزءًا واحدًا على الأقل'; return draw(); }
        await splitTask(app.repo, task, titles);
        close();
        toast('الأجزاء الجديدة في «جاهز للدورة»');
      }, { class: 'btn primary' }),
      button('حذف المهمة', () => { close(); return removeTask(task); }, { class: 'btn' })),
  ]);
}

/** نقل المهام التي لا تناسب يوم النبطشية وما بعده */
export function movesSheet(moves) {
  const today = app.today;
  openSheet('نقل حول النبطشية', ({ close }) => [
    h('p', { class: 'muted small' }, 'المهام دي مش مناسبة ليوم النبطشية أو اللي بعده:'),
    h('ul', { class: 'items' }, moves.map((m) => h('li', { class: 'item' }, h('div', { class: 'body' },
      h('span', { class: 'clip' }, m.task.title),
      h('span', { class: 'small muted' }, `من ${fmtRelative(m.from, today)} إلى ${m.to ? fmtRelative(m.to, today) : '«جاهز للدورة»'}`))))),
    h('div', { class: 'actions' },
      button('انقلها كلها', async () => { await applyMoves(app.repo, moves); close(); toast('اتنقلت'); }, { class: 'btn primary' }),
      button('سيبها', close, { class: 'btn' })),
  ]);
}


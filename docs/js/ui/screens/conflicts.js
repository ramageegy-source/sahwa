import { button, h } from '../dom.js';
import { app } from '../state.js';
import { duration, fmtDay, fmtStamp } from '../format.js';
import { backHead, card } from '../parts.js';
import { isDayKey, formatMinutes } from '../../core/daykey.js';
import { DAY_TYPE_LABEL } from '../../core/daytypes.js';
import { COLUMNS } from '../../core/tasks.js';

const FIELD = {
  title: 'العنوان', column: 'المكان', plannedDayKey: 'اليوم', doneDayKey: 'يوم الإنجاز', trackId: 'المسار', energy: 'الطاقة', estMin: 'المدة', heavy: 'مجهود ثقيل',
  note: 'الملاحظة', topWin: 'أهم إنجاز', typeOverride: 'نوع اليوم', closedAt: 'إغلاق اليوم', level: 'المستوى', variant: 'النوع', start: 'البداية', end: 'النهاية',
  minutes: 'المدة', startMin: 'البداية', durationMin: 'المدة', name: 'الاسم', deletedAt: 'الحذف', current: 'التقدم', target: 'الهدف', milestones: 'المحطات',
  age: 'العمر', weightKg: 'الوزن', heightCm: 'الطول', activity: 'النشاط', dayStart: 'بداية اليوم', offWeekdays: 'أيام الإجازة', from: 'من', to: 'إلى',
  calories: 'السعرات', protein: 'البروتين', carbs: 'الكارب', fat: 'الدهون', fiber: 'الألياف', waterMl: 'الماء', blocks: 'المواعيد', taskCap: 'سقف المهام', osteonUrl: 'رابط Osteon',
};
const STORE = { tasks: 'مهمة', days: 'يوم', shifts: 'نبطشية', habitLogs: 'عادة', sleepLogs: 'نوم', goals: 'هدف', habits: 'عادة', settings: 'إعداد', tracks: 'مسار', dayTemplates: 'قالب', seasons: 'موسم', cycles: 'دورة' };
const WORDS = { low: 'خفيفة', mid: 'متوسطة', high: 'عالية', min: 'حد أدنى', full: 'كامل', gym: 'جيم', combat: 'قتالي', male: 'ذكر', female: 'أنثى', ...COLUMNS };

function showSide(c, side) {
  const v = side.values;
  if (!v) return show(c, side.value);
  if (c.store === 'sleepLogs') return `${fmtStamp(v.start)} إلى ${fmtStamp(v.end)}`;
  if (c.store === 'habitLogs') return [WORDS[v.level], WORDS[v.variant]].filter(Boolean).join('، ');
  return [COLUMNS[v.column], v.column === 'done' ? v.doneDayKey && fmtDay(v.doneDayKey) : v.plannedDayKey && fmtDay(v.plannedDayKey)].filter(Boolean).join('، ');
}

function show(c, value) {
  if (c.field === 'deletedAt') return value ? 'محذوف' : 'موجود';
  if (value == null || value === '') return 'فارغ';
  if (c.field === 'typeOverride') return DAY_TYPE_LABEL[value];
  if (c.field === 'trackId') return app.repo.raw('tracks', value)?.name ?? 'مسار';
  if (isDayKey(value)) return fmtDay(value);
  if (['start', 'end', 'closedAt'].includes(c.field)) return fmtStamp(value);
  if (['minutes', 'durationMin'].includes(c.field)) return duration(value);
  if (['startMin', 'dayStart'].includes(c.field)) return formatMinutes(value);
  if (typeof value === 'boolean') return value ? 'نعم' : 'لا';
  if (Array.isArray(value)) return value.map((v) => (v && typeof v === 'object' ? `${v.done ? '✓ ' : ''}${v.title ?? v.label ?? ''}` : v)).join('، ') || 'فارغ';
  return WORDS[value] ?? String(value);
}

function subject(c) {
  const r = app.repo.raw(c.store, c.recordId) ?? {};
  if (r.title || r.name) return r.title ?? r.name;
  if (r.habitId) return `${app.repo.raw('habits', r.habitId)?.name ?? ''}، ${fmtDay(r.dayKey)}`;
  return r.dayKey ? fmtDay(r.dayKey) : '';
}

export function conflictsScreen() {
  const list = app.repo.conflicts();
  const mine = app.repo.deviceId();
  const option = (c, side) => button([
    h('span', { class: 'body' },
      h('span', { class: 'clip strong' }, showSide(c, c[side])),
      h('span', { class: 'small muted' }, c[side].deviceId === mine ? 'هذا الجهاز' : 'الجهاز الآخر', c[side].ts > 1e11 ? ` · ${fmtStamp(c[side].ts)}` : ''))],
  () => app.repo.resolveConflict(c.id, side), { class: 'setting' });
  return [
    backHead('تعارضات المزامنة'),
    h('div', { class: 'narrow stack' },
      h('p', { class: 'muted' }, list.length ? 'نفس الخانة اتعدلت على الجهازين. اختر القيمة الصحيحة. لحد ما تختار، الأحدث هو الظاهر.' : 'لا تعارضات. كل شيء متطابق.'),
      list.map((c) => card(`${STORE[c.store] ?? ''}: ${subject(c)}`, {}, h('p', { class: 'small muted' }, FIELD[c.field] ?? c.field), h('div', {}, option(c, 'local'), option(c, 'remote'))))),
  ];
}

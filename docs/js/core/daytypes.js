// نوع اليوم يُحسب ولا يُخزَّن: اختيار يدوي ← نبطشية ← بعد النبطشية ← إجازة ← عادي.
import { activeSeason, addDays, atLocal, calendarKey, dayWindow, isDayKey } from './daykey.js';

export const DAY_TYPES = ['oncall', 'postcall', 'off', 'normal'];
export const DAY_TYPE_LABEL = { oncall: 'نبطشية', postcall: 'بعد النبطشية', off: 'إجازة', normal: 'يوم عادي' };
export const MODE_LABEL = { oncall: 'الحد الأدنى', postcall: 'الاستشفاء', off: 'البناء', normal: 'الضغط' };

export const shiftId = (key) => `shift:${key}`;
const live = (r) => r && !r.deletedAt;

/** نبطشية تمتد بعد منتصف الليل تجعل اليوم التالي «بعد النبطشية» */
export const crossesMidnight = (shift) => shift.startMin + shift.durationMin > 1440;

/** ctx: { shifts: Map(dayKey→shift), days: Map(dayKey→day), offWeekdays: [0-6] } */
export function autoDayType(key, ctx) {
  if (live(ctx.shifts.get(key))) return 'oncall';
  const previous = ctx.shifts.get(addDays(key, -1));
  if (live(previous) && crossesMidnight(previous)) return 'postcall';
  if (ctx.offWeekdays.includes(new Date(`${key}T00:00:00Z`).getUTCDay())) return 'off';
  return 'normal';
}

export function dayType(key, ctx) {
  const manual = ctx.days.get(key)?.typeOverride;
  return DAY_TYPES.includes(manual) ? manual : autoDayType(key, ctx);
}

/** قالب الموسم (رمضان، امتحانات) يسبق القالب العام لنفس نوع اليوم */
export function templateFor(key, ctx) {
  const type = dayType(key, ctx);
  const season = activeSeason(key, ctx.seasons);
  const options = ctx.templates.filter((t) => live(t) && t.dayType === type);
  return (season && options.find((t) => t.seasonId === season.id)) || options.find((t) => !t.seasonId);
}

/** كل الكتل التي تلمس اليوم، مقصوصة على نافذته، مع النطاق الأصلي للعرض */
export function segmentsFor(key, ctx) {
  const window = dayWindow(key, ctx);
  const days = [addDays(key, -1), key, addDays(key, 1)];
  const calls = days.filter((d) => live(ctx.shifts.get(d))).map((day) => {
    const shift = ctx.shifts.get(day);
    return {
      kind: 'oncall', label: 'نبطشية', dayKey: day,
      start: atLocal(day, shift.startMin), end: atLocal(day, shift.startMin + shift.durationMin),
    };
  });
  const blocks = days.flatMap((day) => (templateFor(day, ctx)?.blocks ?? []).map((b) => ({
    kind: b.kind, label: b.label, dayKey: day,
    start: atLocal(day, b.start), end: atLocal(day, b.start + b.duration),
  })));
  // النبطشية تسبق أي كتلة أخرى تتقاطع معها
  return [...calls, ...blocks.flatMap((b) => subtract(b, calls))]
    .map((s) => ({ ...s, from: new Date(Math.max(s.start, window.start)), to: new Date(Math.min(s.end, window.end)) }))
    .filter((s) => s.from < s.to)
    .sort((x, y) => x.from - y.from || x.to - y.to);
}

function subtract(block, blockers) {
  let parts = [block];
  for (const b of blockers) {
    parts = parts.flatMap((p) => {
      if (b.end <= p.start || b.start >= p.end) return [p];
      const rest = [];
      if (b.start > p.start) rest.push({ ...p, end: b.start });
      if (b.end < p.end) rest.push({ ...p, start: b.end });
      return rest;
    });
  }
  return parts;
}

export function nowAndNext(date, ctx) {
  const today = calendarKey(date);
  const seen = new Set();
  const all = [addDays(today, -1), today, addDays(today, 1)]
    .flatMap((k) => segmentsFor(k, ctx))
    .filter((s) => {
      const id = `${s.kind}|${s.label}|${+s.start}|${+s.end}`;
      return seen.has(id) ? false : seen.add(id);
    })
    .sort((a, b) => a.start - b.start);
  const current = all.filter((s) => s.start <= date && date < s.end);
  return {
    now: current.find((s) => s.kind === 'oncall') ?? current.at(-1) ?? null,
    next: all.find((s) => s.start > date) ?? null,
  };
}

/** يحوّل السجلات إلى سياق الحساب */
export function buildContext({ shifts = [], days = [], templates = [], seasons = [], dayStart, offWeekdays = [5] }) {
  const byDay = (list) => new Map(list.filter(live).map((r) => [r.dayKey ?? r.id.split(':')[1], r]));
  return {
    shifts: byDay(shifts),
    days: byDay(days),
    templates: templates.filter(live),
    seasons: seasons.filter((s) => live(s) && isDayKey(s.from) && isDayKey(s.to)),
    dayStart,
    offWeekdays,
  };
}

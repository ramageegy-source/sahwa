// السلسلة بالأسابيع: 5 أيام من 7 على الأقل، وكل نبطشية تخفض المطلوب يومًا (بحد أدنى 3).
// كل أسبوع ناجح يمنح يومًا محفوظًا (بحد أقصى 3) يكمل أسبوعًا ناقصًا. كل شيء محسوب من السجل.
import { addDays, diffDays, weekKeys, weekStart } from './daykey.js';
import { dayType } from './daytypes.js';

export const WEEK_GOAL = 5;
export const WEEK_FLOOR = 3;
export const MAX_CREDITS = 3;
export const habitLogId = (habitId, key) => `hl:${habitId}:${key}`;

const live = (l) => !l.deletedAt && (l.level === 'min' || l.level === 'full');

export function requiredDays(start, ctx, firstKey = start) {
  const calls = weekKeys(start).filter((k) => dayType(k, ctx) === 'oncall').length;
  const required = Math.max(WEEK_FLOOR, WEEK_GOAL - calls);
  // أسبوع البداية يُحسب من أول يوم تسجيل لا من السبت
  const available = 7 - Math.max(0, diffDays(start, firstKey));
  return Math.min(required, available);
}

export function habitStatus(habitId, logs, today, ctx) {
  const mine = logs.filter((l) => l.habitId === habitId && live(l) && l.dayKey <= today);
  const days = new Map(mine.map((l) => [l.dayKey, l]));
  const thisWeek = weekStart(today);
  const status = { streak: 0, credits: 0, saved: [], today: days.get(today)?.level ?? null };
  const hitsIn = (start) => weekKeys(start).filter((k) => days.has(k)).length;

  if (days.size) {
    const first = [...days.keys()].sort()[0];
    for (let start = weekStart(first); start < thisWeek; start = addDays(start, 7)) {
      const missing = requiredDays(start, ctx, first) - hitsIn(start);
      if (missing <= 0) {
        status.streak += 1;
        status.credits = Math.min(MAX_CREDITS, status.credits + 1);
      } else if (missing <= status.credits) {
        status.streak += 1;
        status.credits -= missing;
        status.saved.push({ week: start, days: missing });
      } else {
        status.streak = 0;
      }
    }
    status.required = requiredDays(thisWeek, ctx, first);
  } else {
    status.required = requiredDays(thisWeek, ctx, today);
  }

  status.hits = hitsIn(thisWeek);
  status.won = status.hits >= status.required;
  if (status.won) {
    status.streak += 1;
    status.credits = Math.min(MAX_CREDITS, status.credits + 1);
  }
  status.week = weekKeys(thisWeek).map((key) => ({
    key,
    level: days.get(key)?.level ?? null,
    oncall: dayType(key, ctx) === 'oncall',
    future: key > today,
  }));
  return status;
}

/** تقدم الأهداف الأسبوعية المفصّلة (3 جيم + 1 قتالي) */
export function weeklyTargets(habit, logs, today) {
  const keys = new Set(weekKeys(today));
  const mine = logs.filter((l) => l.habitId === habit.id && live(l) && keys.has(l.dayKey));
  return (habit.targets ?? []).map((t) => ({ ...t, done: mine.filter((l) => l.variant === t.key).length }));
}

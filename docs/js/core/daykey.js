// كل حسابات اليوم بتوقيت الجهاز المحلي. اليوم المنطقي يبدأ 5 ص (3 ص في رمضان).
// الحساب دائمًا بالتقويم لا بضرب 24 ساعة، لأن يومي تغيير التوقيت 23 و25 ساعة.

export const DEFAULT_DAY_START = 5 * 60;
const KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const pad = (n) => String(n).padStart(2, '0');

export function isDayKey(value) {
  const m = typeof value === 'string' && KEY_RE.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

function utc(key) {
  const m = KEY_RE.exec(key);
  if (!m) throw new Error(`dayKey غير صالح: ${key}`);
  return Date.UTC(+m[1], +m[2] - 1, +m[3]);
}

const fromUtc = (ms) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (key, n) => fromUtc(utc(key) + n * 864e5);
export const diffDays = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
/** 0 = الأحد … 6 = السبت */
export const weekday = (key) => new Date(utc(key)).getUTCDay();
/** الأسبوع يبدأ السبت */
export const weekStart = (key) => addDays(key, -((weekday(key) + 1) % 7));
export const weekKeys = (key) => range(weekStart(key), 7);
export const range = (from, count) => Array.from({ length: count }, (_, i) => addDays(from, i));
export const monthOf = (key) => key.slice(0, 7);
export const monthLength = (month) => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate();
export const monthKeys = (month) => range(`${month}-01`, monthLength(month));
export function addMonths(month, n) {
  const total = +month.slice(0, 4) * 12 + (+month.slice(5, 7) - 1) + n;
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`;
}

/** تاريخ التقويم المحلي للحظة معينة */
export function calendarKey(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** لحظة محلية من يوم + دقائق منذ منتصف الليل (قد تتجاوز 1440) */
export function atLocal(key, minutes) {
  const m = KEY_RE.exec(key);
  return new Date(+m[1], +m[2] - 1, +m[3], 0, minutes);
}

export const minuteOfDay = (date) => {
  const d = new Date(date);
  return d.getHours() * 60 + d.getMinutes();
};

export const activeSeason = (key, seasons = []) =>
  seasons.find((s) => !s.deletedAt && s.from <= key && key <= s.to) ?? null;

export function dayStartFor(key, { dayStart = DEFAULT_DAY_START, seasons = [] } = {}) {
  return activeSeason(key, seasons)?.dayStart ?? dayStart;
}

/** اليوم المنطقي: ما قبل بداية اليوم يُحسب لليوم السابق */
export function logicalDayKey(date, options) {
  const key = calendarKey(date);
  return minuteOfDay(date) < dayStartFor(key, options) ? addDays(key, -1) : key;
}

export function dayWindow(key, options) {
  const next = addDays(key, 1);
  return { start: atLocal(key, dayStartFor(key, options)), end: atLocal(next, dayStartFor(next, options)) };
}

/** السحور يتبع يوم الصيام القادم أيًّا كان وقته، وباقي الوجبات تتبع اليوم المنطقي */
export function mealDayKey(date, { slot, ...options } = {}) {
  if (slot !== 'suhoor') return logicalDayKey(date, options);
  const key = calendarKey(date);
  return minuteOfDay(date) >= 12 * 60 ? addDays(key, 1) : key;
}

/** النوم الأساسي يتبع تاريخ الاستيقاظ، والقيلولة تتبع اليوم المنطقي */
export const sleepDayKey = (wakeAt, { nap = false, ...options } = {}) =>
  nap ? logicalDayKey(wakeAt, options) : calendarKey(wakeAt);

export const formatMinutes = (total) => {
  const m = ((total % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
};
export const formatTime = (date) => formatMinutes(minuteOfDay(date));
export function parseTime(text) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(text ?? '');
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  return +m[1] * 60 + +m[2];
}

import { h } from './dom.js';
import { atLocal, diffDays, formatTime } from '../core/daykey.js';

const LOCALE = 'ar-EG-u-nu-latn-ca-gregory';
const dayLong = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
const monthName = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric' });
const stamp = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

const noon = (key) => atLocal(key, 720);
export const fmtDay = (key) => dayLong.format(noon(key));
export const fmtMonth = (month) => monthName.format(noon(`${month}-15`));
export const fmtStamp = (ts) => stamp.format(ts);
export function fmtRelative(key, today) {
  const n = diffDays(today, key);
  if (n === 0) return 'اليوم';
  if (n === 1) return 'غدًا';
  if (n === -1) return 'أمس';
  return fmtDay(key);
}

export const num = (value, props = {}) => h('span', { dir: 'ltr', ...props, class: `num ${props.class ?? ''}`.trim() }, String(value));
/** نطاق وقت معزول الاتجاه: 08:30–10:30 لا ينقلب داخل النص العربي */
export const timeRange = (start, end) => num(`${formatTime(start)}–${formatTime(end)}`);

export function duration(minutes) {
  const [hrs, min] = [Math.floor(minutes / 60), Math.round(minutes % 60)];
  return [hrs && `${hrs} س`, min && `${min} د`].filter(Boolean).join(' و') || '0 د';
}

/** العدد العربي: count(3, 'مهمة', 'مهمتان', 'مهام') → «3 مهام» */
export function count(n, one, two, few) {
  if (n === 1) return `${one} ${/[ةى]$/.test(one) ? 'واحدة' : 'واحد'}`;
  if (n === 2) return two;
  const r = n % 100;
  return `${n} ${r >= 3 && r <= 10 ? few : one}`;
}

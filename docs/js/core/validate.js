// فحص أي ملف قبل استيراده. الملف قادم من خارج التطبيق فلا يُوثق في شكله.
import { isDayKey } from './daykey.js';
import { SCHEMA_VERSION } from './migrations.js';

export const SYNC_STORES = [
  'settings', 'tracks', 'dayTemplates', 'seasons', 'shifts', 'days', 'tasks',
  'cycles', 'goals', 'habits', 'habitLogs', 'sleepLogs',
];
const DAY_FIELDS = ['dayKey', 'plannedDayKey', 'doneDayKey', 'from', 'to', 'startKey', 'endKey'];
const UNSAFE = new Set(['__proto__', 'constructor', 'prototype']);

export class ImportError extends Error {}

export function parseDump(text) {
  let dump;
  try {
    dump = JSON.parse(text, (k, v) => (UNSAFE.has(k) ? undefined : v));
  } catch {
    throw new ImportError('الملف ليس ملف بيانات صالحًا.');
  }
  checkHeader(dump);
  return dump;
}

export function checkHeader(dump) {
  if (!dump || typeof dump !== 'object' || dump.app !== 'sahwa' || !dump.stores || typeof dump.stores !== 'object') {
    throw new ImportError('هذا ليس ملف بيانات «صَحْوَة».');
  }
  if ((dump.schemaVersion ?? 0) > SCHEMA_VERSION) {
    throw new ImportError('الملف من إصدار أحدث. حدّث التطبيق على هذا الجهاز أولًا ثم أعد الاستيراد.');
  }
}

const validStamp = (s) => Array.isArray(s) && Number.isFinite(s[0]) && typeof s[1] === 'string';

export function checkRecords(dump) {
  for (const [store, records] of Object.entries(dump.stores)) {
    if (!SYNC_STORES.includes(store)) throw new ImportError(`قسم غير معروف في الملف: ${store}`);
    if (!Array.isArray(records)) throw new ImportError(`قسم تالف في الملف: ${store}`);
    for (const r of records) {
      const ok = r && typeof r.id === 'string' && r.id && Number.isFinite(r.updatedAt) && Number.isFinite(r.createdAt)
        && r.fts && typeof r.fts === 'object' && Object.values(r.fts).every(validStamp)
        && DAY_FIELDS.every((f) => r[f] == null || isDayKey(r[f]));
      if (!ok) throw new ImportError(`سجل تالف في قسم ${store}. لم يتغير شيء في بياناتك.`);
    }
  }
}

/** روابط http/https فقط */
export function safeUrl(text) {
  try {
    const url = new URL(String(text).trim());
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

/** يقبل الأرقام العربية المشرقية والفاصلة العشرية العربية */
export const normalizeDigits = (text) =>
  String(text ?? '')
    .replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660)
    .replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0)
    .replace(/٫/g, '.');

export function parseNumber(text) {
  const clean = normalizeDigits(text).trim();
  if (!/^-?\d+(\.\d+)?$/.test(clean)) return null;
  return Number(clean);
}

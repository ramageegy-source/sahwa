// IndexedDB: فتح القاعدة وترقيتها. كل مرحلة جديدة تضيف خطوة ترقية ولا تعدّل القديمة.
import { SYNC_STORES } from '../core/validate.js';

export const DB_NAME = 'sahwa';
export const LOCAL_STORES = ['meta', 'backups', 'conflicts'];

const INDEXES = {
  seasons: ['from'],
  shifts: ['dayKey'],
  tasks: ['plannedDayKey', 'column', 'trackId'],
  goals: ['cycleId'],
  habitLogs: ['dayKey', 'habitId'],
  sleepLogs: ['dayKey'],
};

/** الخطوة رقم n ترقّي القاعدة من الإصدار n إلى n+1 */
export const DB_STEPS = [
  (db) => {
    for (const name of SYNC_STORES) {
      const store = db.createObjectStore(name, { keyPath: 'id' });
      for (const field of INDEXES[name] ?? []) store.createIndex(field, field);
    }
    db.createObjectStore('meta', { keyPath: 'key' });
    db.createObjectStore('backups', { keyPath: 'id', autoIncrement: true });
    db.createObjectStore('conflicts', { keyPath: 'id' });
  },
];

export const wrap = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

export const txDone = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onerror = () => reject(tx.error);
  tx.onabort = () => reject(tx.error ?? new Error('أُلغيت عملية الحفظ'));
});

export function openDb({ name = DB_NAME, steps = DB_STEPS, onBlocked } = {}) {
  const request = indexedDB.open(name, steps.length);
  request.onupgradeneeded = (event) => {
    for (let v = event.oldVersion; v < steps.length; v += 1) steps[v](request.result, request.transaction);
  };
  request.onblocked = () => onBlocked?.();
  return wrap(request);
}

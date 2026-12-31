import { createRepo } from '../../docs/js/data/repo.js';

export const tests = [];
export const test = (name, fn) => tests.push([name, fn]);
export const assert = (ok, message = 'توقّع غير متحقق') => { if (!ok) throw new Error(message); };
export const equal = (a, b, message = '') => {
  const [x, y] = [a, b].map((v) => JSON.stringify(v));
  if (x !== y) throw new Error(`${message} الفعلي ${x} والمتوقع ${y}`);
};
export async function rejects(promise, pattern) {
  try { await promise; } catch (e) { assert(pattern.test(e.message), `رسالة غير متوقعة: ${e.message}`); return; }
  throw new Error('كان يجب أن تفشل العملية');
}

let n = 0;
export const dbName = () => `sahwa-test-${Date.now()}-${(n += 1)}`;
export const drop = (name) => new Promise((resolve) => { const r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = r.onblocked = resolve; });
export async function withRepos(count, fn, options = {}) {
  const repos = [];
  for (let i = 0; i < count; i += 1) repos.push(await createRepo({ name: dbName(), ...options }));
  try { await fn(...repos); } finally {
    for (const r of repos) { r.close(); await drop(r.name); }
  }
}
export const sync = (from, to) => to.importText(JSON.stringify(from.dump()));

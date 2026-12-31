import { tests } from './harness.js';
import './storage.test.js';
import './ui.test.js';

const results = document.getElementById('results');
let failed = 0;
for (const [name, fn] of tests) {
  const li = document.createElement('li');
  try {
    await fn();
    li.textContent = `✓ ${name}`;
  } catch (error) {
    failed += 1;
    li.className = 'bad';
    li.textContent = `✗ ${name}\n${error.stack ?? error}`;
  }
  results.append(li);
}
document.getElementById('summary').textContent = failed ? `فشل ${failed} من ${tests.length}` : `نجحت كل الاختبارات (${tests.length})`;
window.testResult = { total: tests.length, failed, errors: [...document.querySelectorAll('.bad')].map((l) => l.textContent) };

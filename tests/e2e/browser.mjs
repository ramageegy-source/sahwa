import { createRequire } from 'node:module';

let playwright;
try { playwright = createRequire(import.meta.url)('playwright'); } catch {
  console.error('Playwright غير موجود على هذا الجهاز. شغّل node tools/serve.mjs وافتح tests/runner.html في المتصفح.');
  process.exit(2);
}
export const { chromium } = playwright;

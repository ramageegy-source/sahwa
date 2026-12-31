// يشغّل tests/runner.html في متصفح حقيقي بتوقيت القاهرة.
import { chromium } from './browser.mjs';
import { serve } from '../../tools/serve.mjs';

const { port, server } = await serve();
const browser = await chromium.launch();
const page = await browser.newPage({ timezoneId: 'Africa/Cairo', locale: 'ar-EG' });
page.on('pageerror', (e) => console.error('خطأ:', e.message));
await page.goto(`http://127.0.0.1:${port}/repo/tests/runner.html`);
await page.waitForFunction(() => window.testResult, null, { timeout: 60_000 });
const result = await page.evaluate(() => window.testResult);
console.log(await page.locator('#results').innerText());
console.log(await page.locator('#summary').innerText());
await browser.close();
server.close();
process.exit(result.failed ? 1 : 0);

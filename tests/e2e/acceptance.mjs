// اختبارات القبول على التطبيق الحقيقي في Chromium، منشورًا على مسار فرعي /sahwa/ مثل GitHub Pages.
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from './browser.mjs';
import { serve } from '../../tools/serve.mjs';

const path = (p) => fileURLToPath(new URL(p, import.meta.url));
const shots = path('./shots/');
mkdirSync(shots, { recursive: true });
const work = mkdtempSync(join(tmpdir(), 'sahwa-'));
const docsCopy = join(work, 'docs');
cpSync(path('../../docs'), docsCopy, { recursive: true });

const { port, server, state } = await serve(0, { docsDir: docsCopy });
const base = `http://127.0.0.1:${port}/sahwa/`;
const browser = await chromium.launch();
const PHONE = { width: 390, height: 844 };
const TABLET = { width: 1200, height: 850 };

async function open({ at = '2027-01-05T09:10:00', viewport = PHONE, colorScheme = 'dark', onboarded = true } = {}) {
  const context = await browser.newContext({ viewport, colorScheme, locale: 'ar-EG', timezoneId: 'Africa/Cairo', hasTouch: true, acceptDownloads: true });
  const errors = [];
  const tab = async (time = at, hash = '') => {
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.clock.setFixedTime(new Date(`${time}+02:00`));
    await page.goto(base + hash);
    await page.locator('h1').first().waitFor();
    return page;
  };
  const page = await tab();
  if (onboarded) await skipWelcome(page);
  return { context, page, tab, errors };
}
async function skipWelcome(page) {
  await page.getByRole('button', { name: 'تخطَّ' }).click();
  await page.getByRole('button', { name: 'التالي', exact: true }).click();
  await page.getByRole('button', { name: 'ابدأ' }).click();
  await page.getByRole('heading', { name: 'مهام اليوم' }).waitFor();
}
const rows = (page, store) => page.evaluate((s) => new Promise((resolve) => {
  const r = indexedDB.open('sahwa');
  r.onsuccess = () => { const q = r.result.transaction(s).objectStore(s).getAll(); q.onsuccess = () => { r.result.close(); resolve(q.result); }; };
}), store);
async function addTask(page, title, { energy, where } = {}) {
  await page.getByRole('button', { name: 'إضافة سريعة' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'مهمة' }).click();
  await page.getByLabel('المهمة', { exact: true }).fill(title);
  if (energy) await page.getByRole('radio', { name: energy, exact: true }).click();
  if (where) await page.getByRole('radio', { name: where, exact: true }).click();
  await page.getByRole('button', { name: 'إضافة', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
}
const upload = async (page, label, file) => {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: label }).click();
  await (await chooser).setFiles(file);
};
const go = async (page, hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForTimeout(80); };
const ready = (page) => page.evaluate(async () => { await navigator.serviceWorker.ready; });

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('قبول 1: يعمل بالكامل في وضع الطيران والخادم مغلق', async () => {
  const { context, page, tab, errors } = await open();
  await ready(page);
  await page.close();
  await context.setOffline(true);
  const saved = state.docsDir;
  state.docsDir = join(work, 'missing');
  try {
    const off = await tab();
    await addTask(off, 'مهمة أوفلاين');
    await off.getByText('مهمة أوفلاين').waitFor();
    for (const s of ['tasks', 'log', 'goals', 'shifts', 'settings', 'conflicts']) { await go(off, `#/${s}`); await off.locator('h1').first().waitFor(); }
    const fonts = await off.evaluate(async () => { await document.fonts.load('600 16px "IBM Plex Sans Arabic"', 'صحوة'); await document.fonts.load('400 16px "JetBrains Mono"', '08:30'); return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replaceAll('"', '')); });
    assert.ok(fonts.includes('IBM Plex Sans Arabic') && fonts.includes('JetBrains Mono'), `الخطوط: ${fonts}`);
    // التحديث القسري دون اتصال يفشل بهدوء ولا يحذف التطبيق
    await go(off, '#/settings');
    await off.getByRole('button', { name: 'تحديث الكاش قسريًا' }).click();
    await off.getByRole('button', { name: 'تحديث', exact: true }).click();
    await off.getByText('لم يتغير شيء').waitFor();
    await off.reload();
    await off.locator('h1').first().waitFor();
    const again = await tab();
    await again.getByText('مهمة أوفلاين').waitFor();
    assert.deepEqual(errors.filter((e) => !/ERR_INTERNET|Failed to (update|load)|لا يوجد اتصال/.test(e)), []);
  } finally { state.docsDir = saved; }
  await context.close();
});

test('قبول 2: أول تشغيل في 3 خطوات، وملف البداية يملأ شاشة اليوم', async () => {
  const { context, page, errors } = await open({ onboarded: false });
  await page.getByRole('radio', { name: 'ذكر' }).click();
  await page.getByLabel('العمر').fill('٣٠');
  await page.getByLabel('الوزن (كجم)').fill('80');
  await page.getByLabel('الطول (سم)').fill('180');
  await page.getByRole('radio', { name: /متوسط/ }).click();
  await page.getByRole('button', { name: 'احسب الأهداف' }).click();
  assert.equal(await page.getByLabel('سعرات (سعر)').inputValue(), '2760');
  await page.screenshot({ path: `${shots}welcome-targets.png` });
  await page.getByRole('button', { name: 'تمام، التالي' }).click();
  await page.locator('[data-key="2027-01-19"]').click();
  await page.locator('[data-key="2027-01-20"].postcall').waitFor();
  await page.screenshot({ path: `${shots}welcome-shifts.png` });
  await page.getByRole('button', { name: 'التالي', exact: true }).click();
  await upload(page, 'اختيار الملف', path('../fixtures/seed-sample.json'));
  await page.getByRole('heading', { name: 'مهام اليوم' }).waitFor();
  for (const text of ['مهمة تجريبية اليوم', 'مهمة تجريبية جاهزة', 'هدف تجريبي بالأرقام', 'هدف تجريبي بالمحطات']) await page.getByText(text, { exact: true }).waitFor();
  assert.equal((await rows(page, 'shifts')).length, 2);
  // استيراد نفس الملف مرة ثانية لا يكرر
  await go(page, '#/settings');
  await upload(page, 'استيراد ملف', path('../fixtures/seed-sample.json'));
  await page.getByText('كل ما في الملف موجود عندك بالفعل').waitFor();
  assert.equal((await rows(page, 'tasks')).length, 2);
  await go(page, '#/today');
  await page.screenshot({ path: `${shots}today-seeded.png`, fullPage: true });
  assert.deepEqual(errors, []);
  await context.close();
});

test('قبول 3: نبطشية 8 ص–8 ص صحيحة في اليومين، ويوم النبطشية مهمتان وزر الإضافة فقط', async () => {
  const { context, page, tab, errors } = await open({ at: '2027-01-04T10:00:00' });
  await go(page, '#/settings');
  await page.getByRole('button', { name: /اختصار Osteon/ }).click();
  await page.getByLabel('الرابط').fill('javascript:alert(1)');
  await page.getByRole('button', { name: 'حفظ' }).click();
  await page.getByText('لازم يبدأ بـ').waitFor();
  await page.getByLabel('الرابط').fill('https://example.com/osteon');
  await page.getByRole('button', { name: 'حفظ' }).click();
  await go(page, '#/shifts');
  await page.locator('[data-key="2027-01-05"]').click();
  await page.locator('[data-key="2027-01-05"].oncall').waitFor();
  await page.locator('[data-key="2027-01-06"].postcall').waitFor();
  await page.screenshot({ path: `${shots}shifts.png`, fullPage: true });
  await page.close();

  const oncall = await tab('2027-01-05T10:00:00');
  await oncall.getByText('نبطشية · وضع الحد الأدنى').waitFor();
  assert.equal(await oncall.locator('.card').count(), 1);
  assert.equal(await oncall.locator('.card .item').count(), 2);
  assert.equal(await oncall.getByRole('link', { name: 'Osteon' }).getAttribute('href'), 'https://example.com/osteon');
  await oncall.getByRole('checkbox', { name: 'تسجيل الحالات' }).click();
  await oncall.getByRole('checkbox', { name: 'مراجعة Anki' }).click();
  await oncall.locator('.card header .num', { hasText: '2/2' }).waitFor();
  assert.ok(await oncall.getByRole('button', { name: 'إضافة سريعة' }).isVisible());
  await oncall.screenshot({ path: `${shots}today-oncall.png` });

  const dawn = await tab('2027-01-06T06:00:00');
  await dawn.getByText('بعد النبطشية · وضع الاستشفاء').waitFor();
  const now = dawn.locator('.now-card .now').first();
  assert.match(await now.innerText(), /نبطشية/);
  assert.equal(await now.locator('.num').innerText(), '08:00–08:00');
  const later = await tab('2027-01-06T14:30:00');
  await later.getByText('النوم أولًا').waitFor();
  assert.doesNotMatch(await later.locator('.now-card').innerText(), /نبطشية/);
  await later.screenshot({ path: `${shots}today-postcall.png`, fullPage: true });
  assert.deepEqual(errors, []);
  await context.close();
});

test('نقل المهام الثقيلة من يوم أصبح نبطشية بضغطة واحدة', async () => {
  const { context, page } = await open({ at: '2027-01-05T07:30:00' });
  await addTask(page, 'مهمة ثقيلة', { energy: 'عالية' });
  await go(page, '#/shifts');
  await page.locator('[data-key="2027-01-05"]').click();
  await page.getByRole('button', { name: 'انقلها', exact: true }).click();
  await page.getByRole('button', { name: 'انقلها كلها' }).click();
  await page.getByText('اتنقلت').waitFor();
  assert.equal((await rows(page, 'tasks'))[0].plannedDayKey, '2027-01-07');
  await context.close();
});

test('قبول 4: تسجيل 3 فجرًا يُحسب لليوم السابق في الواجهة', async () => {
  const { context, page } = await open({ at: '2027-01-06T03:00:00' });
  await page.getByRole('heading', { name: /5 يناير/ }).waitFor();
  await page.getByRole('button', { name: 'التغذية: البروتين + 2 لتر ماء' }).click();
  await page.locator('[aria-pressed="true"][data-fk^="habit:nutrition"]').waitFor();
  assert.deepEqual((await rows(page, 'habitLogs')).map((r) => r.dayKey), ['2027-01-05']);
  await context.close();
});

test('قبول 5: مزامنة ملف بين الموبايل والتابلت وعرض التعارض وحله', async () => {
  const phone = await open();
  const tablet = await open({ viewport: TABLET });
  const send = async (from, to) => {
    await go(from.page, '#/settings');
    const [file] = await Promise.all([from.page.waitForEvent('download'), from.page.getByRole('button', { name: /تصدير نسخة/ }).click()]);
    const target = join(work, `${Math.random()}.txt`);
    await file.saveAs(target);
    await go(to.page, '#/settings');
    await upload(to.page, 'استيراد ملف', target);
    await to.page.locator('.toast').filter({ hasText: /تم الدمج|موجود/ }).waitFor();
  };
  await addTask(phone.page, 'مهمة مشتركة');
  await addTask(phone.page, 'مهمة ستُحذف');
  await send(phone, tablet);
  const rename = async (page, from, to) => {
    await go(page, '#/tasks');
    await page.getByRole('button', { name: from, exact: true }).click();
    await page.getByLabel('المهمة', { exact: true }).fill(to);
    await page.getByRole('button', { name: 'حفظ' }).click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
  };
  await rename(phone.page, 'مهمة مشتركة', 'اسم الموبايل');
  await rename(tablet.page, 'مهمة مشتركة', 'اسم التابلت');
  await go(phone.page, '#/tasks');
  await phone.page.getByRole('button', { name: 'مهمة ستُحذف', exact: true }).click();
  await phone.page.getByRole('button', { name: 'حذف المهمة' }).click();
  await addTask(tablet.page, 'مهمة التابلت');
  await send(phone, tablet);
  await go(tablet.page, '#/conflicts');
  await tablet.page.screenshot({ path: `${shots}conflicts-tablet.png` });
  await tablet.page.getByRole('button', { name: /اسم الموبايل/ }).click();
  await tablet.page.getByText('لا تعارضات').waitFor();
  await send(tablet, phone);
  for (const { page } of [phone, tablet]) {
    await go(page, '#/tasks');
    const live = (await rows(page, 'tasks')).filter((t) => !t.deletedAt).map((t) => t.title).sort();
    assert.deepEqual(live, ['اسم الموبايل', 'مهمة التابلت']);
  }
  assert.deepEqual([...phone.errors, ...tablet.errors], []);
  await phone.context.close();
  await tablet.context.close();
});

test('قبول 7 (جزء 1A): غياب أسبوع يرجّع المتأخرات بهدوء دون أي أحمر', async () => {
  const { context, page, tab } = await open();
  for (const t of ['أ', 'ب', 'ج']) await addTask(page, `مهمة ${t}`);
  await page.close();
  const back = await tab('2027-01-13T09:00:00');
  await back.getByText('3 مهام رجعت لـ«جاهز للدورة»').waitFor();
  assert.ok((await rows(back, 'tasks')).every((t) => t.column === 'ready' && !t.plannedDayKey));
  const alarming = await back.evaluate(() => [...document.querySelectorAll('#main *')].filter((el) => {
    const [r, g, b] = getComputedStyle(el).color.match(/\d+/g).map(Number);
    return r > 200 && g < 110 && b < 110;
  }).length);
  assert.equal(alarming, 0);
  assert.doesNotMatch(await back.locator('#main').innerText(), /متأخر|فات/);
  await back.screenshot({ path: `${shots}today-after-week.png`, fullPage: true });
  await context.close();
});

test('الترحيل لليوم التالي تلقائي، ومنتصف اليوم المنطقي لا يرحّل', async () => {
  const { context, page, tab } = await open({ at: '2027-01-05T22:00:00' });
  await addTask(page, 'مهمة أمس');
  await page.getByText('خلّصت يومك؟').waitFor();
  const late = await tab('2027-01-06T01:30:00');
  await late.getByRole('heading', { name: /5 يناير/ }).waitFor();
  assert.equal((await rows(late, 'tasks'))[0].plannedDayKey, '2027-01-05');
  const morning = await tab('2027-01-06T07:00:00');
  await morning.getByText('مهمة واحدة انتقلت لليوم').waitFor();
  assert.equal((await rows(morning, 'tasks'))[0].plannedDayKey, '2027-01-06');
  await context.close();
});

test('تعديل مهمة منجزة لا يلغي إنجازها، وإغلاق اليوم لا يعرض «بكرة» لو بكرة نبطشية', async () => {
  const { context, page, errors } = await open({ at: '2027-01-05T20:00:00' });
  await addTask(page, 'منجزة');
  await addTask(page, 'مفتوحة');
  await page.getByRole('checkbox', { name: 'منجزة' }).click();
  await page.locator('.item.done').waitFor();
  await page.getByRole('button', { name: 'منجزة', exact: true }).click();
  await page.getByLabel('المهمة', { exact: true }).fill('منجزة ومعدلة');
  await page.getByRole('button', { name: 'حفظ' }).click();
  await page.locator('.item.done', { hasText: 'منجزة ومعدلة' }).waitFor();
  await go(page, '#/shifts');
  await page.locator('[data-key="2027-01-06"]').click();
  await go(page, '#/today');
  await page.getByRole('button', { name: 'إغلاق اليوم' }).click();
  const sheet = page.getByRole('dialog');
  assert.equal(await sheet.getByRole('radio', { name: 'بكرة' }).count(), 0);
  await sheet.getByRole('radio', { name: '4' }).click();
  await sheet.getByLabel('أهم إنجاز').fill('إنجاز اليوم');
  await page.screenshot({ path: `${shots}sheet-close.png` });
  await sheet.getByRole('button', { name: 'إغلاق اليوم' }).click();
  await page.getByText('خلّصت يومك؟').waitFor({ state: 'detached' });
  const tasks = await rows(page, 'tasks');
  assert.equal(tasks.find((t) => t.title === 'مفتوحة').column, 'ready');
  assert.deepEqual((await rows(page, 'days')).map((d) => [d.energy, d.topWin]), [[4, 'إنجاز اليوم']]);
  assert.deepEqual(errors, []);
  await context.close();
});

test('بطاقة النوم: تأكيد بضغطة واحدة ثم تختفي', async () => {
  const { context, page } = await open({ at: '2027-01-05T07:00:00' });
  await page.locator('.sleep-card').getByRole('button', { name: 'تأكيد' }).click();
  await page.locator('.sleep-card').waitFor({ state: 'detached' });
  const [s] = await rows(page, 'sleepLogs');
  assert.deepEqual([s.id, s.minutes], ['sleep:2027-01-05', 450]);
  await context.close();
});

test('قبول 11: اختصارات الأيقونة تفتح اللوحة الصحيحة، والتطبيق مغلق أو مفتوح', async () => {
  const { context, page, tab, errors } = await open();
  const { shortcuts } = JSON.parse(readFileSync(path('../../docs/manifest.json'), 'utf8'));
  const expected = { 'وجبة': 'التغذية', 'نوم': 'تسجيل النوم', 'تمرين': 'التمرين' };
  assert.deepEqual(shortcuts.map((s) => s.name), Object.keys(expected));
  for (const s of shortcuts) {
    const url = new URL(s.url, base);
    const cold = await tab(undefined, url.href.slice(base.length));
    await cold.getByRole('dialog', { name: expected[s.name] }).waitFor();
    assert.equal(new URL(cold.url()).hash, '#/today');
    await cold.close();
    await page.evaluate((h) => { location.hash = h; }, url.hash);
    await page.getByRole('dialog', { name: expected[s.name] }).waitFor();
    assert.equal(await page.getByRole('dialog').count(), 1);
  }
  await page.getByRole('button', { name: 'جيم' }).last().click();
  await page.getByText('اتسجّل: التمرين').waitFor();
  assert.equal((await rows(page, 'habitLogs'))[0].variant, 'gym');
  assert.deepEqual(errors, []);
  await context.close();
});

test('تحديث النسخة: إشعار ثم تحديث كامل دون فقد بيانات ولا مسح كاش تطبيق آخر', async () => {
  const { context, page } = await open();
  await ready(page);
  await addTask(page, 'قبل التحديث');
  await page.evaluate(() => caches.open('osteon-v1'));
  for (const f of ['sw.js', 'js/pwa.js']) writeFileSync(join(docsCopy, f), readFileSync(join(docsCopy, f), 'utf8').replace(/VERSION = '[^']+'/, "VERSION = 'test.2'"));
  await page.reload();
  await page.locator('h1').first().waitFor();
  await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
  await page.getByText('فيه نسخة جديدة').waitFor();
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'تحديث', exact: true }).click()]);
  await page.getByText('قبل التحديث').waitFor();
  assert.deepEqual((await page.evaluate(() => caches.keys())).sort(), ['osteon-v1', 'sahwa-test.2']);
  await go(page, '#/settings');
  await page.getByText('test.2').waitFor();
  // التحديث القسري مع اتصال
  await page.getByRole('button', { name: 'تحديث الكاش قسريًا' }).click();
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'تحديث', exact: true }).click()]);
  await go(page, '#/today');
  await page.getByText('قبل التحديث').waitFor();
  await context.close();
});

test('التجاوب: لا تمرير أفقي، وأهداف اللمس 44px، على كل المقاسات والشاشات', async () => {
  const { context, page, errors } = await open({ at: '2027-01-05T19:00:00' });
  await go(page, '#/settings');
  await upload(page, 'استيراد ملف', path('../fixtures/seed-sample.json'));
  await page.locator('.toast').waitFor();
  const problems = [];
  const audit = async (label) => {
    problems.push(...(await page.evaluate((where) => {
      const out = [];
      if (document.documentElement.scrollWidth > innerWidth) out.push(`${where}: تمرير أفقي ${document.documentElement.scrollWidth} > ${innerWidth}`);
      const root = document.querySelector('dialog[open]') ?? document;
      if (root.scrollWidth > root.clientWidth) out.push(`${where}: اللوحة أعرض من الشاشة ${root.scrollWidth} > ${root.clientWidth}`);
      for (const el of root.querySelectorAll('button, a[href], summary, input:not([type=file])')) {
        const r = el.getBoundingClientRect();
        if (!r.width || getComputedStyle(el).visibility === 'hidden') continue;
        if (r.height < 43.5 || r.width < (innerWidth < 360 ? 38 : 43.5)) out.push(`${where}: «${el.getAttribute('aria-label') ?? el.textContent.trim().slice(0, 30)}» ${Math.round(r.width)}×${Math.round(r.height)}`);
      }
      return out;
    }, label)));
  };
  for (const [width, height] of [[320, 640], [360, 780], [390, 844], [768, 1024], [1024, 768], [1357, 960]]) {
    await page.setViewportSize({ width, height });
    for (const s of ['today', 'tasks', 'log', 'goals', 'shifts', 'settings']) {
      await go(page, `#/${s}`);
      await audit(`${s} ${width}`);
      if ([390, 768, 1357].includes(width)) await page.screenshot({ path: `${shots}${s}-${width}.png`, fullPage: true });
    }
    for (const kind of ['task', 'sleep', 'workout']) {
      await go(page, `#/add/${kind}`);
      await page.waitForTimeout(220);
      await audit(`لوحة ${kind} ${width}`);
      if (width === 390) await page.screenshot({ path: `${shots}sheet-${kind}.png` });
      await page.keyboard.press('Escape');
    }
  }
  assert.deepEqual([...new Set(problems)], []);
  assert.deepEqual(errors, []);
  await context.close();
});

test('كل لوحات الإعدادات تفتح سليمة: لا نص تالف، ولا تجاوز للعرض، وأهداف لمس كافية', async () => {
  const { context, page, errors } = await open();
  await go(page, '#/settings');
  const names = await page.locator('main .setting:not([role=switch])').allInnerTexts();
  const icons = ['قالب جديد', 'موسم جديد'];
  const skip = /تصدير|مشاركة|جدول النبطشيات/;
  const problems = [];
  let opened = 0;
  const inspect = async (label) => {
    const sheet = page.getByRole('dialog');
    await sheet.waitFor();
    opened += 1;
    const text = await sheet.innerText();
    if (/\[object|undefined|NaN|null/.test(text)) problems.push(`${label}: ${text.match(/\[object|undefined|NaN|null/)[0]}`);
    problems.push(...(await sheet.evaluate((el, where) => [
      ...(el.scrollWidth > el.clientWidth ? [`${where}: أعرض من الشاشة`] : []),
      ...[...el.querySelectorAll('button')].filter((b) => b.offsetWidth && (b.offsetHeight < 43.5 || b.offsetWidth < 43.5)).map((b) => `${where}: زر صغير «${b.textContent || b.ariaLabel}»`),
    ], label)));
    if (label.includes('اليوم العادي')) await page.screenshot({ path: `${shots}sheet-template.png` });
    await page.keyboard.press('Escape');
    await sheet.waitFor({ state: 'detached' });
  };
  for (let i = 0; i < names.length; i += 1) {
    if (skip.test(names[i])) continue;
    await page.locator('main .setting:not([role=switch])').nth(i).click();
    await inspect(names[i].replace(/\n/g, ' '));
  }
  for (const name of icons) { await page.getByRole('button', { name }).click(); await inspect(name); }
  // تعديل القالب ينعكس على اليوم
  await page.getByRole('button', { name: /^اليوم العادي 3/ }).click();
  await page.getByLabel('سقف المهام').fill('٤');
  await page.getByRole('button', { name: 'حفظ' }).click();
  await go(page, '#/today');
  await page.getByText('سقف اليوم 4 مهام').waitFor();
  assert.ok(opened >= 14, `فُتحت ${opened} لوحة فقط`);
  assert.deepEqual(problems, []);
  assert.deepEqual(errors, []);
  await context.close();
});

test('الوضع النهاري والاختيار محفوظ، والتخزين المحلي للمظهر فقط', async () => {
  const { context, page, tab } = await open({ viewport: TABLET });
  await go(page, '#/settings');
  await page.getByRole('radio', { name: 'نهاري' }).click();
  const again = await tab();
  assert.equal(await again.evaluate(() => document.documentElement.dataset.theme), 'light');
  assert.deepEqual(await again.evaluate(() => Object.keys(localStorage)), ['sahwa-theme']);
  await again.screenshot({ path: `${shots}today-light-tablet.png` });
  await context.close();
});

let failed = 0;
for (const [name, fn] of tests.filter(([n]) => !process.argv[2] || n.includes(process.argv[2]))) {
  try {
    await fn();
    console.log(`✓ ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`✗ ${name}\n  ${String(error.stack ?? error).split('\n').slice(0, 60).join('\n  ')}`);
  }
}
console.log(failed ? `فشل ${failed}` : 'نجحت كل اختبارات القبول');
await browser.close();
server.close();
rmSync(work, { recursive: true, force: true });
process.exit(failed ? 1 : 0);

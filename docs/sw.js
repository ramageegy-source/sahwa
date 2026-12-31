// كاش واحد لكل إصدار: إما كل ملفات الإصدار الجديد أو كل القديم، ولا خلط بينهما.
// القائمة والإصدار يولّدهما tools/release.mjs، واختبار project.test.js يتأكد من تطابقهما.
const VERSION = '1a.1';
const PREFIX = 'sahwa-';
const CACHE = `${PREFIX}${VERSION}`;
const FILES = [
  './',
  './css/base.css',
  './css/components.css',
  './css/layout.css',
  './css/tokens.css',
  './fonts/IBMPlexSansArabic-400-arabic.woff2',
  './fonts/IBMPlexSansArabic-400-latin.woff2',
  './fonts/IBMPlexSansArabic-500-arabic.woff2',
  './fonts/IBMPlexSansArabic-500-latin.woff2',
  './fonts/IBMPlexSansArabic-600-arabic.woff2',
  './fonts/IBMPlexSansArabic-600-latin.woff2',
  './fonts/IBMPlexSansArabic-700-arabic.woff2',
  './fonts/IBMPlexSansArabic-700-latin.woff2',
  './fonts/JetBrainsMono-400-latin.woff2',
  './fonts/JetBrainsMono-600-latin.woff2',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon.svg',
  './icons/maskable-192.png',
  './icons/maskable-512.png',
  './icons/shortcut-meal.png',
  './icons/shortcut-sleep.png',
  './icons/shortcut-workout.png',
  './index.html',
  './js/app.js',
  './js/core/clock.js',
  './js/core/daykey.js',
  './js/core/daytypes.js',
  './js/core/habits.js',
  './js/core/merge.js',
  './js/core/migrations.js',
  './js/core/nutrition-targets.js',
  './js/core/records.js',
  './js/core/tasks.js',
  './js/core/validate.js',
  './js/data/actions.js',
  './js/data/db.js',
  './js/data/defaults.js',
  './js/data/repo.js',
  './js/data/share.js',
  './js/pwa.js',
  './js/theme-boot.js',
  './js/ui/dom.js',
  './js/ui/format.js',
  './js/ui/forms.js',
  './js/ui/icons.js',
  './js/ui/parts.js',
  './js/ui/screens/conflicts.js',
  './js/ui/screens/goals.js',
  './js/ui/screens/log.js',
  './js/ui/screens/onboarding.js',
  './js/ui/screens/settings.js',
  './js/ui/screens/shifts.js',
  './js/ui/screens/tasks.js',
  './js/ui/screens/today.js',
  './js/ui/sheet.js',
  './js/ui/sheets/add.js',
  './js/ui/sheets/day.js',
  './js/ui/sheets/goal.js',
  './js/ui/sheets/habit.js',
  './js/ui/sheets/setup.js',
  './js/ui/sheets/sleep.js',
  './js/ui/sheets/task.js',
  './js/ui/state.js',
  './js/ui/theme.js',
  './js/ui/toast.js',
  './manifest.json',
];

const fresh = () => FILES.map((url) => new Request(url, { cache: 'reload' }));

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(fresh())));
});

self.addEventListener('activate', (event) => {
  // لا يُمسح إلا كاش «صَحْوَة»: التطبيقات على نفس النطاق تتشارك التخزين
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith(PREFIX) && n !== CACHE).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = request.mode === 'navigate' ? './index.html' : request;
    return (await cache.match(key, { ignoreSearch: true })) ?? fetch(request);
  })());
});

async function refresh() {
  const temp = `${CACHE}-new`;
  try {
    const next = await caches.open(temp);
    await next.addAll(fresh());
    const cache = await caches.open(CACHE);
    for (const request of await next.keys()) await cache.put(request, await next.match(request));
    return true;
  } catch {
    return false;
  } finally {
    await caches.delete(temp);
  }
}

self.addEventListener('message', (event) => {
  if (event.data === 'activate') self.skipWaiting();
  if (event.data === 'refresh') event.waitUntil(refresh().then((ok) => event.ports[0]?.postMessage(ok)));
});

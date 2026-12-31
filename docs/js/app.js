import { applyTheme } from './ui/theme.js';
import { button, fill, h } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { app } from './ui/state.js';
import { toast } from './ui/toast.js';
import { ADD, addSheet } from './ui/sheets/add.js';
import { todayScreen } from './ui/screens/today.js';
import { tasksScreen } from './ui/screens/tasks.js';
import { logScreen } from './ui/screens/log.js';
import { goalsScreen } from './ui/screens/goals.js';
import { shiftsScreen } from './ui/screens/shifts.js';
import { settingsScreen } from './ui/screens/settings.js';
import { conflictsScreen } from './ui/screens/conflicts.js';
import { onboardingScreen } from './ui/screens/onboarding.js';
import { createRepo } from './data/repo.js';
import { runRollover } from './data/actions.js';
import { tasksWord } from './ui/parts.js';
import { startPwa } from './pwa.js';

const SCREENS = {
  today: todayScreen, tasks: tasksScreen, log: logScreen, goals: goalsScreen,
  shifts: shiftsScreen, settings: settingsScreen, conflicts: conflictsScreen, welcome: onboardingScreen,
};
const TABS = [['today', 'اليوم'], ['tasks', 'المهام'], ['log', 'السجل'], ['goals', 'الأهداف']];

const main = document.getElementById('main');
const nav = document.getElementById('nav');
let screen = null;
let rolledDay = null;

nav.append(
  h('span', { class: 'brand' }, h('img', { src: './icons/icon.svg', alt: 'صَحْوَة', width: 40, height: 40 })),
  ...TABS.map(([id, label]) => h('a', { href: `#/${id}`, 'data-tab': id }, icon(id, 24), label)));
document.getElementById('fab').append(button(icon('plus', 26), addSheet, { class: 'fab', 'aria-label': 'إضافة سريعة' }));

function render() {
  const focus = document.activeElement?.closest?.('[data-fk]')?.dataset.fk;
  const open = new Set([...main.querySelectorAll('details[open][data-keep]')].map((d) => d.dataset.keep));
  fill(main, SCREENS[screen]({ redraw: render }));
  main.querySelectorAll('details[data-keep]').forEach((d) => { d.open = open.has(d.dataset.keep); });
  if (focus) main.querySelector(`[data-fk="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
  document.body.classList.toggle('bare', screen === 'welcome');
  nav.querySelectorAll('[data-tab]').forEach((a) => {
    if (a.dataset.tab === screen) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

function route() {
  const [, name = 'today', kind] = location.hash.split('/');
  if (name === 'add') {
    // اختصارات أيقونة التطبيق: افتح شاشة اليوم ثم اللوحة المطلوبة
    history.replaceState(null, '', '#/today');
    screen = 'today';
    render();
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    ADD[kind]?.open();
    return;
  }
  const next = !app.repo.meta('onboardedAt') ? 'welcome' : SCREENS[name] && name !== 'welcome' ? name : 'today';
  const moved = next !== screen;
  screen = next;
  render();
  if (moved) scrollTo(0, 0);
}

/** أول فتح في يوم جديد: ترحيل تلقائي حتى لو لم يُغلق أمس */
async function checkDay() {
  const { today } = app;
  if (rolledDay === today) return;
  rolledDay = today;
  const { moved, shelved } = await runRollover(app.repo, today);
  if (moved + shelved === 0) return;
  toast([moved && `${tasksWord(moved)} انتقلت لليوم`, shelved && `${tasksWord(shelved)} رجعت لـ«جاهز للدورة»`].filter(Boolean).join('، '));
}

async function tick() {
  await checkDay();
  if (screen === 'today' && !document.querySelector('dialog[open]')) render();
}

function fatal(title, detail) {
  main.replaceChildren(h('section', { class: 'card' }, h('h1', {}, title), h('p', { class: 'muted' }, detail), button('إعادة الفتح', () => location.reload(), { class: 'btn primary' })));
}

async function start() {
  applyTheme();
  document.addEventListener('app-error', (e) => toast(e.detail?.message || 'تعذر الحفظ. حاول مرة أخرى.'));
  app.repo = await createRepo({ onOutdated: () => fatal('فيه نسخة أحدث مفتوحة', 'أعد فتح هذه النافذة لتكمل عليها.') });
  await checkDay();
  if (app.repo.meta('onboardedAt')) navigator.storage?.persist?.().catch(() => {});
  app.repo.subscribe(render);
  addEventListener('hashchange', route);
  route();
  setInterval(() => tick().catch(console.error), 30_000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick().catch(console.error); });
  startPwa().catch((error) => console.warn('PWA', error));
}

start().catch((error) => {
  console.error(error);
  fatal('تعذر فتح البيانات', 'غالبًا المتصفح في وضع التصفح الخفي أو مساحة الجهاز ممتلئة. بياناتك لم تُحذف.');
});

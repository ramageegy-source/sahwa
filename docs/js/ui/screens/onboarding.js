import { button, h } from '../dom.js';
import { app } from '../state.js';
import { toast } from '../toast.js';
import { importButton } from './settings.js';
import { monthGrid } from './shifts.js';
import { bodyForm, targetsForm } from '../sheets/setup.js';

let step = 0;
let suggested = null;
let form = null;

const TITLES = ['أهلًا بيك في صَحْوَة', 'نبطشيات الشهر', 'ملف البداية'];

/** ثلاث خطوات، كل واحدة قابلة للتخطي */
export function onboardingScreen({ redraw }) {
  const go = (n) => { step = n; form = null; redraw(); };
  const finish = async () => {
    await app.repo.setMeta('onboardedAt', Date.now());
    navigator.storage?.persist?.();
    location.hash = '#/today';
  };
  const bodies = [bodyStep, shiftStep, fileStep];
  return [
    h('div', { class: 'stack' },
      h('div', { class: 'steps', role: 'img', 'aria-label': `الخطوة ${step + 1} من 3` }, [0, 1, 2].map((i) => h('i', { class: i <= step ? 'on' : '' }))),
      h('h1', {}, TITLES[step]),
      bodies[step]({ go, finish, redraw })),
  ];
}

function bodyStep({ go, redraw }) {
  if (suggested) {
    form ??= targetsForm(suggested);
    return [h('p', { class: 'muted' }, 'أهداف مقترحة، عدّل أي رقم:'), form.node,
      h('div', { class: 'actions' },
        button('تمام، التالي', async () => { if (await form.submit()) { suggested = null; go(1); } }, { class: 'btn primary' }),
        button('رجوع', () => { suggested = null; form = null; redraw(); }, { class: 'btn' }))];
  }
  form ??= bodyForm();
  return [h('p', { class: 'muted' }, 'بيانات جسمك لحساب أهداف التغذية. تبقى على جهازك فقط.'), form.node,
    h('div', { class: 'actions' },
      button('احسب الأهداف', async () => { const s = await form.submit(); if (s) { suggested = s; form = null; redraw(); } }, { class: 'btn primary' }),
      button('تخطَّ', () => go(1), { class: 'btn' }))];
}

const shiftStep = ({ go, redraw }) => [
  h('p', { class: 'muted' }, 'المس أيام النبطشية. اليوم اللي بعدها يتعلّم لوحده.'),
  h('div', { class: 'card' }, monthGrid(redraw)),
  h('div', { class: 'actions' }, button('التالي', () => go(2), { class: 'btn primary' }), button('رجوع', () => go(0), { class: 'btn' }))];

const fileStep = ({ go, finish }) => [
  h('p', { class: 'muted' }, 'عندك ملف بيانات (JSON) من الخطة أو من جهازك التاني؟ استورده الآن.'),
  importButton('اختيار الملف', { class: 'btn wide' }, async () => { await finish(); }),
  h('div', { class: 'actions' }, button('ابدأ', async () => { await finish(); toast('جاهز. بياناتك محفوظة على الجهاز.'); }, { class: 'btn primary' }), button('رجوع', () => go(1), { class: 'btn' }))];

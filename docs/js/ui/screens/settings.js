import { button, h } from '../dom.js';
import { icon } from '../icons.js';
import { app, trackVar } from '../state.js';
import { fmtDay, fmtStamp, num } from '../format.js';
import { choices, toggle } from '../forms.js';
import { backHead, card, tasksWord } from '../parts.js';
import { confirmSheet, openSheet } from '../sheet.js';
import { toast } from '../toast.js';
import { setTheme, themeChoice } from '../theme.js';
import { bodySheet, linksSheet, scheduleSheet, seasonSheet, targetsSheet, templateSheet } from '../sheets/setup.js';
import { canShare, download, share } from '../../data/share.js';
import { forceRefresh, VERSION } from '../../pwa.js';
import { setting } from '../../data/actions.js';
import { formatMinutes } from '../../core/daykey.js';

const row = (title, hint, onClick, extra) => button([h('span', { class: 'body' }, h('span', {}, title), hint && h('span', { class: 'small muted clip' }, hint)), extra ?? icon('forward', 18)], onClick, { class: 'setting' });

/** زر استيراد مشترك مع أول تشغيل */
export function importButton(label, props, onDone) {
  const input = h('input', { type: 'file', accept: '.json,.txt,application/json,text/plain', hidden: true, onChange: async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const r = await app.repo.importText(await file.text());
      const parts = [r.added && `${r.added} جديد`, r.updated && `${r.updated} محدّث`, r.conflicts && `${r.conflicts} يحتاج قرارك`].filter(Boolean);
      toast(parts.length ? `تم الدمج: ${parts.join('، ')}` : 'كل ما في الملف موجود عندك بالفعل');
      onDone?.(r);
    } catch (error) {
      toast(error.message);
    }
  } });
  return h('span', {}, input, button(label, () => input.click(), props));
}

export function settingsScreen() {
  const { repo } = app;
  const schedule = setting(repo, 'schedule');
  const body = setting(repo, 'body');
  const targets = setting(repo, 'targets');
  const conflicts = repo.conflicts().length;
  const tracks = repo.list('tracks').sort((a, b) => a.order - b.order);
  const lastExport = repo.meta('lastExportAt');
  const storage = h('p', { class: 'small muted' });
  navigator.storage?.persisted?.().then((ok) => { storage.textContent = ok ? 'التخزين محمي من المسح التلقائي.' : 'المتصفح لم يضمن حماية التخزين بعد. ثبّت التطبيق على الشاشة الرئيسية وصدّر نسخة بانتظام.'; });

  return [
    backHead('الإعدادات'),
    h('div', { class: 'grid' },
      h('div', { class: 'stack' },
        card('المظهر', {}, choices('المظهر', [['auto', 'حسب الجهاز'], ['dark', 'داكن'], ['light', 'نهاري']], themeChoice(), setTheme)),
        card('البيانات والمزامنة', {},
          h('div', {},
            conflicts > 0 && row('تعارضات تحتاج قرارك', `${conflicts}`, () => { location.hash = '#/conflicts'; }),
            canShare() && row('مشاركة مع الجهاز الآخر', 'أرسل الملف ثم استورده هناك. يدمج ولا يستبدل.', async () => { if (await share(repo)) toast('اتشارك الملف'); }, icon('share', 20)),
            row('تصدير نسخة احتياطية', lastExport ? `آخر نسخة ${fmtStamp(lastExport)}` : 'لم تُصدَّر أي نسخة بعد', async () => { await download(repo); toast('نزلت النسخة. احفظها في Drive.'); }),
            row('النسخ التلقائية', 'نسخة قبل كل استيراد، آخر 3', backupsSheet)),
          importButton('استيراد ملف', { class: 'btn wide' }), storage),
        card('الجسم والتغذية', {}, h('div', {},
          row('بيانات الجسم', body.weightKg ? [num(body.weightKg), ' كجم · ', num(body.heightCm), ' سم'] : 'لم تُدخل بعد', bodySheet),
          row('أهداف التغذية', targets.calories ? [num(targets.calories), ' سعر · بروتين ', num(targets.protein ?? '؟'), ' جم'] : 'لم تُحدد بعد', () => targetsSheet()))),
        card('التطبيق', {}, h('p', { class: 'small muted' }, 'الإصدار ', num(VERSION)),
          button('تحديث الكاش قسريًا', () => confirmSheet('تحديث الكاش', 'يعيد تحميل ملفات التطبيق من الإنترنت. بياناتك لا تُمس.', 'تحديث', forceRefresh), { class: 'btn wide' }))),
      h('div', { class: 'stack' },
        card('اليوم والنبطشيات', {}, h('div', {},
          row('جدول النبطشيات', null, () => { location.hash = '#/shifts'; }),
          row('مواعيد اليوم والإجازة', ['بداية اليوم ', num(formatMinutes(schedule.dayStart))], scheduleSheet),
          row('اختصار Osteon', setting(repo, 'links').osteonUrl ? 'مضاف' : 'غير مضاف', linksSheet))),
        card('المسارات', {}, h('div', {}, tracks.map((t) => toggle([h('i', { class: 'dot', vars: { ...trackVar(t), display: 'inline-block', 'margin-inline-end': '8px' } }), t.name], null, t.enabled, (v) => repo.put('tracks', t.id, { enabled: v }))))),
        card('التركيز هذا الأسبوع', {}, h('p', { class: 'small muted' }, 'مساران أو ثلاثة، والباقي صيانة.'),
          h('div', { class: 'chips' }, tracks.filter((t) => t.enabled).map((t) => button([h('i', { class: 'dot', vars: trackVar(t) }), t.name], async () => {
            if (!t.focus && tracks.filter((x) => x.enabled && x.focus).length >= 3) return toast('ثلاثة مسارات بالكثير. أوقف واحدًا أولًا.');
            await repo.put('tracks', t.id, { focus: !t.focus });
          }, { class: 'chip', 'aria-pressed': String(Boolean(t.focus)), 'data-fk': t.id })))),
        card('قوالب الأيام', { action: button(icon('plus', 20), () => templateSheet(null), { class: 'icon-btn', 'aria-label': 'قالب جديد' }) },
          h('div', {}, repo.list('dayTemplates').map((t) => row(t.name, `${tasksWord(t.taskCap)} على الأكثر`, () => templateSheet(t))))),
        card('المواسم', { action: button(icon('plus', 20), () => seasonSheet(null), { class: 'icon-btn', 'aria-label': 'موسم جديد' }) },
          h('div', {}, repo.list('seasons').map((s) => row(s.name, `${fmtDay(s.from)} إلى ${fmtDay(s.to)}${s.estimated ? ' (تقديري)' : ''}`, () => seasonSheet(s))))))),
  ];
}

async function backupsSheet() {
  const backups = await app.repo.listBackups();
  openSheet('النسخ التلقائية', ({ close }) => (backups.length
    ? h('div', {}, backups.map((b) => row(fmtStamp(b.createdAt), `${b.reason} · ${b.count} سجل`, () => {
      close();
      confirmSheet('استرجاع النسخة', 'ترجع كل بياناتك لما كانت عليه في هذه النسخة. وضعك الحالي يُحفظ كنسخة أيضًا.', 'استرجاع', async () => {
        await app.repo.restoreBackup(b.id);
        toast('رجعت البيانات للنسخة المختارة');
      });
    })))
    : h('p', { class: 'muted' }, 'لا نسخ بعد. تُحفظ نسخة تلقائيًا قبل أي استيراد.')));
}

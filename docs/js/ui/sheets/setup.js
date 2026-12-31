// لوحات الإعداد: الجسم والأهداف الغذائية، مواعيد اليوم، القوالب، المواسم، النبطشية، Osteon.
import { button, fill, h } from '../dom.js';
import { icon } from '../icons.js';
import { choices, date, field, number, text, timeStep, toggle } from '../forms.js';
import { openSheet } from '../sheet.js';
import { toast } from '../toast.js';
import { app } from '../state.js';
import { fmtDay, num } from '../format.js';
import { setting } from '../../data/actions.js';
import { newId } from '../../data/repo.js';
import { ACTIVITY, bodyErrors, suggestTargets } from '../../core/nutrition-targets.js';
import { DAY_TYPES, DAY_TYPE_LABEL } from '../../core/daytypes.js';
import { isDayKey } from '../../core/daykey.js';
import { parseNumber, safeUrl } from '../../core/validate.js';

export const TARGET_FIELDS = [['calories', 'سعرات', 'سعر'], ['protein', 'بروتين', 'جم'], ['carbs', 'كارب', 'جم'], ['fat', 'دهون', 'جم'], ['fiber', 'ألياف', 'جم'], ['waterMl', 'ماء', 'مل']];
const actions = (...items) => h('div', { class: 'actions' }, items);

/** نموذج الجسم مشترك بين أول تشغيل والإعدادات. يرجع { node, submit } */
export function bodyForm() {
  const draft = { ...pickBody(setting(app.repo, 'body')) };
  const raw = { age: draft.age ?? '', weightKg: draft.weightKg ?? '', heightCm: draft.heightCm ?? '' };
  const node = h('div', { class: 'stack' });
  const draw = (errors = {}) => fill(node,
    
    field('النوع', choices('النوع', [['male', 'ذكر'], ['female', 'أنثى']], draft.sex, (v) => { draft.sex = v; }), { error: errors.sex }),
    field('العمر', number(raw.age, (v) => { raw.age = v; }), { error: errors.age }),
    h('div', { class: 'two' },
      field('الوزن (كجم)', number(raw.weightKg, (v) => { raw.weightKg = v; }), { error: errors.weightKg }),
      field('الطول (سم)', number(raw.heightCm, (v) => { raw.heightCm = v; }), { error: errors.heightCm })),
    field('النشاط', choices('النشاط', Object.entries(ACTIVITY).map(([k, a]) => [k, a.label]), draft.activity, (v) => { draft.activity = v; }), { error: errors.activity }));
  draw();
  return {
    node,
    async submit() {
      Object.keys(raw).forEach((k) => { draft[k] = parseNumber(raw[k]); });
      const errors = bodyErrors(draft);
      if (Object.keys(errors).length) { draw(errors); return null; }
      await app.repo.put('settings', 'set:body', draft);
      return suggestTargets(draft);
    },
  };
}
const pickBody = ({ age = null, sex = null, weightKg = null, heightCm = null, activity = null }) => ({ age, sex, weightKg, heightCm, activity });

export function targetsForm(suggested) {
  const saved = setting(app.repo, 'targets');
  const raw = Object.fromEntries(TARGET_FIELDS.map(([k]) => [k, suggested?.[k] ?? saved[k] ?? '']));
  const node = h('div', { class: 'stack' });
  const draw = (error) => fill(node,
    
    suggested && h('p', { class: 'small muted' }, 'تقدير لسعرات الثبات من غير أي عجز. أول أسبوعين تسجيل بس، وبعدها تتحسب من أرقامك الفعلية. البروتين المقترح بين ',
      num(`${suggested.proteinLow}–${suggested.proteinHigh}`), ' جم.'),
    h('div', { class: 'two' }, TARGET_FIELDS.map(([k, label, unit]) => field(`${label} (${unit})`, number(raw[k], (v) => { raw[k] = v; })))),
    error && h('p', { class: 'error', role: 'alert' }, error));
  draw();
  return {
    node,
    async submit() {
      const values = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v === '' ? null : parseNumber(v)]));
      if (Object.entries(values).some(([k, v]) => (raw[k] !== '' && v === null) || v < 0)) { draw('اكتب أرقامًا فقط، أو اترك الخانة فارغة'); return false; }
      await app.repo.put('settings', 'set:targets', values);
      return true;
    },
  };
}

export function bodySheet() {
  const form = bodyForm();
  openSheet('بيانات الجسم', ({ close }) => [form.node, button('حفظ واقتراح الأهداف', async () => {
    const suggested = await form.submit();
    if (suggested) { close(); targetsSheet(suggested); }
  }, { class: 'btn primary wide' })]);
}

export function targetsSheet(suggested = null) {
  const form = targetsForm(suggested);
  openSheet('أهداف التغذية', ({ close }) => [form.node, button('حفظ', async () => { if (await form.submit()) close(); }, { class: 'btn primary wide' })]);
}

const WEEKDAYS = [[6, 'السبت'], [0, 'الأحد'], [1, 'الاثنين'], [2, 'الثلاثاء'], [3, 'الأربعاء'], [4, 'الخميس'], [5, 'الجمعة']];

export function scheduleSheet() {
  const s = setting(app.repo, 'schedule');
  const draft = { dayStart: s.dayStart, shiftStart: s.shiftStart };
  const off = new Set(s.offWeekdays);
  let hours = String(s.shiftDuration / 60);
  let error = '';
  openSheet('مواعيد اليوم', ({ close, draw }) => [
    field('أيام الإجازة الأسبوعية', h('div', { class: 'chips' }, WEEKDAYS.map(([n, name]) => h('button', {
      type: 'button', class: 'chip', 'aria-pressed': String(off.has(n)),
      onClick: (e) => { if (off.has(n)) off.delete(n); else off.add(n); e.currentTarget.setAttribute('aria-pressed', String(off.has(n))); },
    }, name)))),
    field('بداية اليوم', timeStep('بداية اليوم', draft.dayStart, (v) => { draft.dayStart = v; }), { hint: 'أي تسجيل قبلها يُحسب لليوم السابق. السجلات القديمة لا تتغير.' }),
    h('div', { class: 'two times' },
      field('بداية النبطشية', timeStep('بداية النبطشية', draft.shiftStart, (v) => { draft.shiftStart = v; })),
      field('مدتها (ساعة)', number(hours, (v) => { hours = v; }))),
    error && h('p', { class: 'error', role: 'alert' }, error),
    button('حفظ', async () => {
      const h24 = parseNumber(hours);
      if (!(h24 > 0 && h24 <= 24)) { error = 'مدة النبطشية من 1 إلى 24 ساعة'; return draw(); }
      if (draft.dayStart > 9 * 60) { error = 'بداية اليوم لازم تكون قبل 9 صباحًا'; return draw(); }
      await app.repo.put('settings', 'set:schedule', { ...draft, shiftDuration: Math.round(h24 * 60), offWeekdays: [...off].sort() });
      close();
    }, { class: 'btn primary wide' }),
  ]);
}

export function shiftSheet(shift) {
  const draft = { startMin: shift.startMin };
  let hours = String(shift.durationMin / 60);
  let error = '';
  openSheet(`نبطشية ${fmtDay(shift.dayKey)}`, ({ close, draw }) => [
    h('div', { class: 'two times' },
      field('البداية', timeStep('بداية النبطشية', draft.startMin, (v) => { draft.startMin = v; })),
      field('المدة (ساعة)', number(hours, (v) => { hours = v; }))),
    error && h('p', { class: 'error', role: 'alert' }, error),
    actions(
      button('حفظ', async () => {
        const value = parseNumber(hours);
        if (!(value > 0 && value <= 24)) { error = 'المدة من 1 إلى 24 ساعة. لو نبطشيتين ورا بعض علّم اليومين.'; return draw(); }
        await app.repo.put('shifts', shift.id, { startMin: draft.startMin, durationMin: Math.round(value * 60) });
        close();
      }, { class: 'btn primary' }),
      button(icon('trash', 20), async () => {
        const undo = await app.repo.remove('shifts', shift.id);
        close();
        toast('أُلغيت النبطشية', { action: 'تراجع', onAction: undo });
      }, { class: 'icon-btn', 'aria-label': 'إلغاء النبطشية' })),
  ]);
}

export function linksSheet() {
  let url = setting(app.repo, 'links').osteonUrl ?? '';
  let error = '';
  openSheet('اختصار Osteon', ({ close, draw }) => [
    field('الرابط', text(url, (v) => { url = v; }, { type: 'url', inputmode: 'url', dir: 'ltr', placeholder: 'https://' }), { error, hint: 'اختياري. يظهر كزر يوم النبطشية ويفتح خارج التطبيق.' }),
    button('حفظ', async () => {
      const clean = url.trim() ? safeUrl(url) : null;
      if (url.trim() && !clean) { error = 'الرابط لازم يبدأ بـ https://'; return draw(); }
      await app.repo.put('settings', 'set:links', { osteonUrl: clean });
      close();
    }, { class: 'btn primary wide' }),
  ]);
}

const KINDS = [['work', 'مستشفى'], ['focus', 'تركيز'], ['sleep', 'نوم'], ['meal', 'أكل'], ['review', 'مراجعة'], ['other', 'أخرى']];

export function templateSheet(template) {
  const draft = {
    name: template?.name ?? '', dayType: template?.dayType ?? 'normal', seasonId: template?.seasonId ?? null,
    allowHeavy: template?.allowHeavy ?? true, fixedTasks: template?.fixedTasks ?? [],
    blocks: (template?.blocks ?? []).map((b) => ({ ...b })),
  };
  let cap = String(template?.taskCap ?? 3);
  let high = template?.highCap == null ? '' : String(template.highCap);
  let error = '';
  const seasons = app.repo.list('seasons');
  openSheet(template ? template.name : 'قالب جديد', ({ close, draw }) => [
    field('الاسم', text(draft.name, (v) => { draft.name = v; }, { maxlength: 60 })),
    !template && field('لأي يوم', choices('نوع اليوم', DAY_TYPES.map((t) => [t, DAY_TYPE_LABEL[t]]), draft.dayType, (v) => { draft.dayType = v; })),
    !template && field('في أي موسم', choices('الموسم', seasons.map((s) => [s.id, s.name]), draft.seasonId, (v) => { draft.seasonId = v; })),
    h('div', { class: 'two' },
      field('سقف المهام', number(cap, (v) => { cap = v; })),
      field('منها عالية الطاقة', number(high, (v) => { high = v; }, { placeholder: 'بلا حد' }))),
    toggle('يسمح بالمجهود البدني الثقيل', null, draft.allowHeavy, (v) => { draft.allowHeavy = v; }),
    h('h3', {}, 'مواعيد اليوم'),
    draft.blocks.map((b, i) => h('div', { class: 'card' },
      h('div', { class: 'row' }, h('div', { class: 'grow' }, text(b.label, (v) => { b.label = v; }, { 'aria-label': 'اسم الموعد', maxlength: 60 })),
        button(icon('trash', 20), () => { draft.blocks.splice(i, 1); draw(); }, { class: 'icon-btn', 'aria-label': `حذف ${b.label}` })),
      choices('النوع', KINDS, b.kind, (v) => { b.kind = v; }),
      h('div', { class: 'two times' },
        field('من', timeStep('من', b.start, (v) => { b.start = v; })),
        field('المدة (دقيقة)', number(b.duration, (v) => { b.duration = v; }))))),
    button('إضافة موعد', () => { draft.blocks.push({ kind: 'other', label: '', start: 960, duration: 60 }); draw(); }, { class: 'btn wide' }),
    error && h('p', { class: 'error', role: 'alert' }, error),
    actions(
      button('حفظ', async () => {
        const taskCap = parseNumber(cap);
        const highCap = high === '' ? null : parseNumber(high);
        const blocks = draft.blocks.map((b) => ({ ...b, label: b.label.trim(), duration: parseNumber(b.duration) }));
        const valid = (n) => Number.isInteger(n) && n >= 0 && n <= 10;
        error = !draft.name.trim() ? 'اكتب اسم القالب'
          : !template && !draft.seasonId ? 'اختر الموسم الذي يعمل فيه القالب (أضف موسمًا من الإعدادات أولًا)'
            : !valid(taskCap) || (highCap !== null && !valid(highCap)) ? 'السقف رقم من 0 إلى 10'
              : blocks.some((b) => !b.label || !(b.duration > 0 && b.duration <= 1440)) ? 'كل موعد يحتاج اسمًا ومدة بالدقائق' : '';
        if (error) return draw();
        await app.repo.put('dayTemplates', template?.id ?? newId(), { ...draft, name: draft.name.trim(), taskCap, highCap, blocks, deletedAt: null });
        close();
      }, { class: 'btn primary' }),
      template?.seasonId && button(icon('trash', 20), async () => {
        const undo = await app.repo.remove('dayTemplates', template.id);
        close();
        toast('حُذف القالب', { action: 'تراجع', onAction: undo });
      }, { class: 'icon-btn', 'aria-label': 'حذف القالب' })),
  ]);
}

export function seasonSheet(season) {
  const draft = { name: season?.name ?? '', from: season?.from ?? '', to: season?.to ?? '', dayStart: season?.dayStart ?? setting(app.repo, 'schedule').dayStart };
  let error = '';
  openSheet(season ? season.name : 'موسم جديد', ({ close, draw }) => [
    season?.estimated && h('p', { class: 'small muted' }, 'التاريخ تقديري. عدّله بعد إعلان الرؤية.'),
    field('الاسم', text(draft.name, (v) => { draft.name = v; }, { placeholder: 'امتحانات، رمضان…', maxlength: 40 })),
    h('div', { class: 'two' }, field('من', date(draft.from, (v) => { draft.from = v; })), field('إلى', date(draft.to, (v) => { draft.to = v; }))),
    field('بداية اليوم في الموسم', timeStep('بداية اليوم', draft.dayStart, (v) => { draft.dayStart = v; })),
    error && h('p', { class: 'error', role: 'alert' }, error),
    actions(
      button('حفظ', async () => {
        error = !draft.name.trim() ? 'اكتب اسم الموسم' : !isDayKey(draft.from) || !isDayKey(draft.to) || draft.from > draft.to ? 'راجع تاريخي البداية والنهاية' : '';
        if (error) return draw();
        await app.repo.put('seasons', season?.id ?? newId(), { ...draft, name: draft.name.trim(), estimated: false, deletedAt: null });
        close();
      }, { class: 'btn primary' }),
      season && button(icon('trash', 20), async () => {
        const undo = await app.repo.remove('seasons', season.id);
        close();
        toast('حُذف الموسم', { action: 'تراجع', onAction: undo });
      }, { class: 'icon-btn', 'aria-label': 'حذف الموسم' })),
  ]);
}

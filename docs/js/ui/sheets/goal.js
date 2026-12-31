import { button, h } from '../dom.js';
import { icon } from '../icons.js';
import { choices, field, number, text } from '../forms.js';
import { openSheet } from '../sheet.js';
import { toast } from '../toast.js';
import { app, trackVar } from '../state.js';
import { newId } from '../../data/repo.js';
import { parseNumber } from '../../core/validate.js';

export function goalSheet(goal, cycleId) {
  const draft = {
    title: goal?.title ?? '', trackId: goal?.trackId ?? null, type: goal?.type ?? 'number', unit: goal?.unit ?? '',
    startValue: goal?.startValue ?? 0, target: goal?.target ?? '',
    milestones: goal?.milestones?.length ? goal.milestones.map((m) => ({ ...m })) : [1, 2, 3].map(() => ({ id: newId(), title: '', done: false })),
  };
  let error = '';
  openSheet(goal ? 'تعديل الهدف' : 'هدف جديد', ({ close, draw }) => [
    field('الهدف', text(draft.title, (v) => { draft.title = v; }, { maxlength: 160 })),
    field('المسار', choices('المسار', app.tracks().map((t) => [t.id, t.name, h('i', { class: 'dot', vars: trackVar(t) })]), draft.trackId, (v) => { draft.trackId = v; })),
    field('يُقاس بـ', choices('القياس', [['number', 'رقم'], ['milestones', 'محطات']], draft.type, (v) => { draft.type = v; draw(); })),
    draft.type === 'number' && h('div', { class: 'two' },
      field('من', number(draft.startValue, (v) => { draft.startValue = v; })),
      field('إلى', number(draft.target, (v) => { draft.target = v; }))),
    draft.type === 'number' && field('الوحدة', text(draft.unit, (v) => { draft.unit = v; }, { placeholder: 'صفحة، كجم، سؤال…', maxlength: 30 })),
    draft.type === 'milestones' && h('div', { class: 'stack' },
      draft.milestones.map((m, i) => field(`محطة ${i + 1}`, text(m.title, (v) => { m.title = v; }, { maxlength: 160 }))),
      draft.milestones.length < 12 && button('محطة أخرى', () => { draft.milestones.push({ id: newId(), title: '', done: false }); draw(); }, { class: 'btn plain' })),
    error && h('p', { class: 'error', role: 'alert' }, error),
    h('div', { class: 'actions' },
      button('حفظ', async () => {
        const startValue = parseNumber(draft.startValue);
        const target = parseNumber(draft.target);
        const milestones = draft.milestones.map((m) => ({ ...m, title: m.title.trim() })).filter((m) => m.title);
        error = !draft.title.trim() ? 'اكتب الهدف'
          : draft.type === 'number' && (startValue === null || target === null || startValue === target) ? 'اكتب رقم البداية ورقم الهدف، ولازم يكونوا مختلفين'
            : draft.type === 'milestones' && !milestones.length ? 'اكتب محطة واحدة على الأقل' : '';
        if (error) return draw();
        const common = { title: draft.title.trim(), trackId: draft.trackId, type: draft.type, cycleId, deletedAt: null };
        await app.repo.put('goals', goal?.id ?? newId(), draft.type === 'number'
          ? { ...common, unit: draft.unit.trim(), startValue, target, current: goal?.type === 'number' ? goal.current : startValue }
          : { ...common, milestones });
        close();
      }, { class: 'btn primary' }),
      goal && button(icon('trash', 20), async () => {
        const undo = await app.repo.remove('goals', goal.id);
        close();
        toast('حُذف الهدف', { action: 'تراجع', onAction: undo });
      }, { class: 'icon-btn', 'aria-label': 'حذف الهدف' })),
  ]);
}

export function progressSheet(goal) {
  let value = goal.current ?? goal.startValue;
  let error = '';
  openSheet(goal.title, ({ close, draw }) => (goal.type === 'milestones'
    ? h('div', {}, goal.milestones.map((m) => button(
      [h('span', { class: 'grow clip' }, m.title), h('span', { class: 'check', 'aria-hidden': 'true', 'aria-checked': String(m.done) }, h('i', {}, icon('check', 16)))],
      async () => {
        goal = { ...goal, milestones: goal.milestones.map((x) => (x.id === m.id ? { ...x, done: !x.done } : x)) };
        await app.repo.put('goals', goal.id, { milestones: goal.milestones });
        draw();
      }, { class: 'setting', role: 'checkbox', 'aria-checked': String(m.done) })))
    : [
      field(`وصلت لكام؟ ${goal.unit ? `(${goal.unit})` : ''}`, number(value, (v) => { value = v; }), { error, hint: `الهدف ${goal.target}` }),
      button('حفظ', async () => {
        const n = parseNumber(value);
        if (n === null) { error = 'اكتب رقمًا'; return draw(); }
        await app.repo.put('goals', goal.id, { current: n });
        close();
      }, { class: 'btn primary wide' }),
    ]));
}

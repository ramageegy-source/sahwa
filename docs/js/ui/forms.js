import { button, h } from './dom.js';
import { formatMinutes, parseTime } from '../core/daykey.js';
import { normalizeDigits } from '../core/validate.js';

let seq = 0;
export function field(label, input, { hint, error } = {}) {
  const id = `f${(seq += 1)}`;
  const native = /^(INPUT|TEXTAREA|SELECT)$/.test(input.tagName);
  if (native) input.id = id;
  if (error) { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', `${id}-e`); }
  return h('div', { class: 'field' },
    h(native ? 'label' : 'span', native ? { for: id } : { class: 'label' }, label),
    input,
    hint && h('span', { class: 'small muted' }, hint),
    error && h('span', { class: 'error', id: `${id}-e` }, error));
}

export const text = (value, onInput, props = {}) =>
  h('input', { class: 'input', type: 'text', autocomplete: 'off', value: value ?? '', onInput: (e) => onInput(e.target.value), ...props });

export const area = (value, onInput, props = {}) =>
  h('textarea', { class: 'input', rows: 2, value: value ?? '', onInput: (e) => onInput(e.target.value), ...props });

/** رقم: نص بلوحة أرقام، يقبل ١٢٣ و123 */
export const number = (value, onInput, props = {}) =>
  h('input', { class: 'input num', type: 'text', inputmode: 'decimal', autocomplete: 'off', value: value ?? '', onInput: (e) => onInput(normalizeDigits(e.target.value).trim()), ...props });

export const date = (value, onInput, props = {}) =>
  h('input', { class: 'input num', type: 'date', value: value ?? '', onInput: (e) => onInput(e.target.value), ...props });

/** اختيار واحد. options: [[value, label, icon?]] */
export function choices(label, options, value, onChange) {
  const group = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': label });
  for (const [key, name, extra] of options) {
    group.append(h('button', {
      type: 'button', class: 'chip', role: 'radio', 'aria-checked': String(key === value),
      onClick: (e) => {
        group.querySelectorAll('[role=radio]').forEach((b) => b.setAttribute('aria-checked', String(b === e.currentTarget)));
        onChange(key);
      },
    }, extra, name));
  }
  return group;
}

/** وقت مع زري ±15 دقيقة */
export function timeStep(label, minutes, onChange) {
  let current = minutes;
  const input = h('input', { type: 'time', 'aria-label': label, value: formatMinutes(current), onInput: (e) => {
    const parsed = parseTime(e.target.value);
    if (parsed !== null) { current = parsed; onChange(current); }
  } });
  const shift = (n) => () => {
    current = (current + n + 1440) % 1440;
    input.value = formatMinutes(current);
    onChange(current);
  };
  return h('div', { class: 'time-step' },
    button('−', shift(-15), { 'aria-label': `${label}: أقل 15 دقيقة` }), input,
    button('+', shift(15), { 'aria-label': `${label}: أكثر 15 دقيقة` }));
}

export const toggle = (label, hint, on, onChange) => h('button', {
  type: 'button', class: 'setting', role: 'switch', 'aria-checked': String(on),
  onClick: (e) => {
    const next = e.currentTarget.getAttribute('aria-checked') !== 'true';
    e.currentTarget.setAttribute('aria-checked', String(next));
    onChange(next);
  },
}, h('span', { class: 'body' }, h('span', {}, label), hint && h('span', { class: 'small muted' }, hint)), h('span', { class: 'switch' }));

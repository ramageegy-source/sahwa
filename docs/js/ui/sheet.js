import { button, fill, h } from './dom.js';
import { icon } from './icons.js';

/** لوحة سفلية فوق <dialog>: حبس التركيز وEsc وزر الرجوع من المتصفح نفسه */
export function openSheet(title, build) {
  const dialog = h('dialog', { class: 'sheet', 'aria-label': title });
  const close = () => dialog.close();
  const inner = h('div', { class: 'sheet-in' });
  const draw = () => fill(inner,
    h('header', {}, h('h2', { tabindex: '-1' }, title), button(icon('close'), close, { class: 'icon-btn', 'aria-label': 'إغلاق' })),
    build({ close, draw }));
  draw();
  dialog.append(inner);
  dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });
  dialog.addEventListener('close', () => {
    const toasts = dialog.querySelector('.toasts');
    if (toasts) document.body.append(toasts);
    dialog.remove();
  });
  document.body.append(dialog);
  dialog.showModal();
  (dialog.querySelector('input[autofocus]') ?? dialog.querySelector('h2')).focus();
  return close;
}

export function confirmSheet(title, text, yes, onYes) {
  return openSheet(title, ({ close }) => [
    h('p', { class: 'muted' }, text),
    h('div', { class: 'actions' },
      button(yes, async () => { await onYes(); close(); }, { class: 'btn primary' }),
      button('إلغاء', close, { class: 'btn' })),
  ]);
}

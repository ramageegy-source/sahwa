import { button, h } from './dom.js';

let box;
export function toast(message, { action, onAction, sticky = false } = {}) {
  box ??= document.body.appendChild(h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }));
  // داخل لوحة مفتوحة يجب أن يظهر التنبيه فوقها
  const host = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body;
  if (box.parentElement !== host) host.append(box);
  const el = h('div', { class: 'toast' }, h('span', {}, message));
  const close = () => {
    el.remove();
    if (box.parentElement !== document.body) document.body.append(box);
  };
  if (action) el.append(button(action, async () => { close(); await onAction(); }));
  box.replaceChildren(el);
  if (!sticky) setTimeout(close, action ? 7000 : 3500);
  return close;
}

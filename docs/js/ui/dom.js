// بناء العناصر. كل نص يدخل كنص عادي لا HTML، فلا يمكن لملف مستورد حقن كود.
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value == null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === 'class') el.className = value;
    else if (key === 'vars') Object.entries(value).forEach(([k, v]) => el.style.setProperty(k, v));
    else if (key === 'value') el.value = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  return fill(el, ...children);
}

/** يستبدل محتوى العنصر، ويتجاهل القيم الفارغة على أي عمق فلا تظهر «null» للمستخدم */
export function fill(el, ...children) {
  el.replaceChildren(...children.flat(Infinity).filter((c) => c != null && c !== false && c !== ''));
  return el;
}

/** زر يمنع الضغط المزدوج أثناء الحفظ ويعرض الخطأ لو فشل */
export function button(label, onClick, props = {}) {
  const el = h('button', { type: 'button', ...props }, label);
  el.addEventListener('click', async (event) => {
    if (el.dataset.busy) return;
    el.dataset.busy = '1';
    try {
      await onClick(event);
    } catch (error) {
      console.error(error);
      el.dispatchEvent(new CustomEvent('app-error', { bubbles: true, composed: true, detail: error }));
    } finally {
      delete el.dataset.busy;
    }
  });
  return el;
}

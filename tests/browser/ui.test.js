import { assert, equal, test } from './harness.js';
import { h } from '../../docs/js/ui/dom.js';
import { count, duration, timeRange } from '../../docs/js/ui/format.js';

const stage = () => { const el = document.getElementById('stage'); el.replaceChildren(); return el; };
const rectOf = (node, from, to) => { const r = document.createRange(); r.setStart(node, from); r.setEnd(node, to); return r.getBoundingClientRect(); };

test('قبول 10: النطاق 08:30–10:30 لا ينقلب داخل النص العربي', () => {
  const range = timeRange(new Date(2027, 0, 5, 8, 30), new Date(2027, 0, 5, 10, 30));
  stage().append(h('p', {}, 'العمل العميق من ', range, ' ثم راحة 15 دقيقة'));
  const text = range.firstChild;
  equal(text.data, '08:30–10:30');
  const start = rectOf(text, 0, 5);
  const end = rectOf(text, 6, 11);
  assert(start.right <= end.left, `البداية عند ${start.left} والنهاية عند ${end.left}`);
  assert(getComputedStyle(range).unicodeBidi.includes('isolate') && getComputedStyle(range).direction === 'ltr');
});

test('أي نص مستورد يظهر كنص ولا يُنفّذ', () => {
  const el = stage();
  el.append(h('p', {}, '<img src=x onerror="window.hacked=1">'));
  equal(el.querySelectorAll('img').length, 0);
  assert(!window.hacked);
});

test('العدد العربي والمدد', () => {
  equal([1, 2, 3, 10, 11, 100].map((n) => count(n, 'مهمة', 'مهمتان', 'مهام')), ['مهمة واحدة', 'مهمتان', '3 مهام', '10 مهام', '11 مهمة', '100 مهمة']);
  equal(count(1, 'تعارض', 'تعارضان', 'تعارضات'), 'تعارض واحد');
  equal([450, 60, 0, 25].map(duration), ['7 س و30 د', '1 س', '0 د', '25 د']);
});

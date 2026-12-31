// قواعد البناء: مسارات نسبية، لا CDN، الكاش يطابق الملفات، لا بيانات شخصية، تباين الألوان.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../', import.meta.url));
const docs = join(root, 'docs');
const read = (p) => readFileSync(join(docs, p), 'utf8');
const files = readdirSync(docs, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile()).map((f) => relative(docs, join(f.parentPath, f.name)));
const code = files.filter((f) => /\.(js|css|html|json)$/.test(f));

test('كل المسارات في index.html وmanifest.json وsw.js تبدأ بـ ./', () => {
  const html = [...read('index.html').matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
  const manifest = JSON.parse(read('manifest.json'));
  const inManifest = [manifest.start_url, manifest.scope, ...manifest.icons.map((i) => i.src), ...manifest.shortcuts.flatMap((s) => [s.url, ...s.icons.map((i) => i.src)])];
  const sw = [...read('sw.js').matchAll(/^\s+'([^']+)',$/gm)].map((m) => m[1]);
  assert.ok(html.length > 5 && sw.length > 30);
  for (const path of [...html, ...inManifest, ...sw]) assert.match(path, /^\.\//, path);
});

test('لا مسارات مطلقة ولا مصادر خارجية في كود التطبيق', () => {
  for (const f of code) {
    const text = read(f);
    assert.doesNotMatch(text, /(?:from|import)\s*\(?['"]\//, f);
    assert.doesNotMatch(text, /url\(['"]?(?:\/|https?:)/, f);
    const urls = (text.match(/https?:\/\/[^\s'"`)]+/g) ?? []).filter((u) => !u.startsWith('http://www.w3.org/'));
    assert.deepEqual(urls, [], f);
  }
});

test('قائمة الكاش في sw.js تطابق ملفات التطبيق بالضبط', () => {
  const listed = [...read('sw.js').matchAll(/^\s+'\.\/([^']*)',$/gm)].map((m) => m[1]).filter(Boolean).sort();
  const expected = files.filter((f) => !/^(sw\.js|\.nojekyll)$|\.(md|txt)$/.test(f)).sort();
  assert.deepEqual(listed, expected);
});

test('كل import يشير إلى ملف موجود', () => {
  for (const f of files.filter((x) => x.endsWith('.js'))) {
    for (const [, path] of read(f).matchAll(/from '(\.[^']+)'/g)) assert.ok(existsSync(join(docs, f, '..', path)), `${f} → ${path}`);
  }
});

test('لا بيانات شخصية ولا مفاتيح في المنشور، والملف الشخصي مستثنى', () => {
  for (const f of code) assert.doesNotMatch(read(f), /[\w.]+@[\w-]+\.\w{2,}|api[_-]?key\s*[:=]|AIza|sk-[a-z0-9]{10}/i, f);
  assert.ok(!files.some((f) => /seed-|private|backup-/.test(f)));
  assert.match(readFileSync(join(root, '.gitignore'), 'utf8'), /^private\/$/m);
});

test('LocalStorage للمظهر فقط، ولا jsPDF', () => {
  for (const f of code) {
    if (!/theme/.test(f)) assert.doesNotMatch(read(f), /localStorage/, f);
    assert.doesNotMatch(read(f), /jspdf/i, f);
  }
});

test('تباين الألوان مقروء في الوضعين (4.5:1 للنصوص والمسارات على البطاقات)', () => {
  const css = read('css/tokens.css');
  const block = (name) => css.slice(css.indexOf(`/* ${name} */`), css.indexOf(`/* نهاية ${name} */`));
  const lum = (h) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const name of ['داكن', 'نهاري']) {
    const vars = Object.fromEntries([...block(name).matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2]]));
    const checked = Object.keys(vars).filter((k) => /^(text|muted|gold|cyan|alert|c-)/.test(k));
    assert.ok(checked.length >= 12, name);
    for (const k of checked) for (const bg of ['card', 'raised']) assert.ok(ratio(vars[k], vars[bg]) >= 4.5, `${name} ${k} على ${bg}: ${ratio(vars[k], vars[bg]).toFixed(2)}`);
  }
});

test('رقم الإصدار واحد في sw.js وpwa.js', () => {
  const v = (f) => /VERSION = '([^']+)'/.exec(read(f))[1];
  assert.equal(v('sw.js'), v('js/pwa.js'));
});

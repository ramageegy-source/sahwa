// node tools/release.mjs [الإصدار]  — يحدّث قائمة ملفات الكاش ورقم الإصدار قبل النشر.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const docs = fileURLToPath(new URL('../docs', import.meta.url));
const files = readdirSync(docs, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile()).map((f) => relative(docs, join(f.parentPath, f.name)).replaceAll('\\', '/'))
  .filter((f) => !/^(sw\.js|\.nojekyll)$|\.(md|txt)$/.test(f)).sort();

const edit = (path, fn) => writeFileSync(join(docs, path), fn(readFileSync(join(docs, path), 'utf8')));
const version = process.argv[2];
edit('sw.js', (s) => {
  const list = ['./', ...files.map((f) => `./${f}`)].map((f) => `  '${f}',`).join('\n');
  const out = s.replace(/const FILES = \[[\s\S]*?\n\];/, `const FILES = [\n${list}\n];`);
  return version ? out.replace(/const VERSION = '[^']*'/, `const VERSION = '${version}'`) : out;
});
if (version) edit('js/pwa.js', (s) => s.replace(/VERSION = '[^']*'/, `VERSION = '${version}'`));
console.log(`${files.length} ملفًا في الكاش${version ? `، الإصدار ${version}` : ''}`);

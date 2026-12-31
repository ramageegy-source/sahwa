// خادم محلي للتجربة: node tools/serve.mjs  ثم http://localhost:8080/sahwa/
// يخدم docs/ على مسار فرعي مثل GitHub Pages، وجذر المشروع على /repo/ لصفحة الاختبارات.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };

export function serve(port = 0, { docsDir = join(root, 'docs') } = {}) {
  const state = { docsDir };
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const [base, prefix] = path.startsWith('/sahwa/') ? [state.docsDir, '/sahwa/'] : path.startsWith('/repo/') ? [root, '/repo/'] : [];
    const file = base && normalize(join(base, path.slice(prefix.length) || 'index.html'));
    try {
      if (!file || !file.startsWith(normalize(base)) || file.split(sep).includes('private')) throw new Error('404');
      const body = await readFile(file.endsWith(sep) ? join(file, 'index.html') : file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'max-age=600' }).end(body);
    } catch {
      res.writeHead(404).end('404');
    }
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ server, state, port: server.address().port })));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { port } = await serve(8080);
  console.log(`التطبيق: http://localhost:${port}/sahwa/\nالاختبارات: http://localhost:${port}/repo/tests/runner.html`);
}

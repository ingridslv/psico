import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import handler, { seedDatabase } from './api/blog.js';

process.env.LOCAL_BLOG = '1';
if (!process.env.DATABASE_URL) {
  process.env.ADMIN_PASSWORD ||= 'demo-local';
  process.env.SESSION_SECRET ||= (await import('node:crypto')).randomBytes(32).toString('hex');
  const { mkdir, open } = await import('node:fs/promises');
  const seedMarker = resolve(process.env.LOCAL_DB_PATH || '.data/blog', '../seeded');
  await mkdir(resolve(seedMarker, '..'), { recursive: true });
  try {
    const marker = await open(seedMarker, 'wx');
    try { await seedDatabase(); } catch (error) {
      await marker.close();
      await (await import('node:fs/promises')).unlink(seedMarker);
      throw error;
    }
    await marker.close();
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
}

const root = resolve('public');
const mime = { '.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript; charset=utf-8', '.jpg':'image/jpeg', '.png':'image/png', '.webp':'image/webp', '.woff2':'font/woff2', '.svg':'image/svg+xml' };
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const path = decodeURIComponent(url.pathname);
    if (/^\/proposta(?:\.html|\/)?$/.test(path)) {
      return res.writeHead(308, { Location: '/' + url.search }).end();
    }
    if (path === '/api/blog') return await handler(req, res);
    const routes = new Map([
      ['/', '/index.html'], ['/admin', '/admin.html'],
      ['/sobre', '/sobre.html'], ['/sobre/', '/sobre.html'],
      ['/artigos', '/artigos.html'], ['/artigos/', '/artigos.html']
    ]);
    const file = routes.get(path) ?? (/^\/artigos\/[^/]+$/.test(path) ? '/artigo.html' : path);
    const target = resolve(root, '.' + file);
    if (!target.startsWith(root + sep)) throw new Error();
    const contents = await readFile(target);
    res.setHeader('Content-Type', mime[extname(target)] || 'application/octet-stream');
    res.end(contents);
  } catch {
    res.writeHead(404).end('Página não encontrada.');
  }
}).listen(Number(process.env.PORT || 3000), '127.0.0.1', () => console.log(`Blog em http://127.0.0.1:${process.env.PORT || 3000}`));

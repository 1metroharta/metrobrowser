// MetroSearch — локальный статический сервер (само приложение работает в браузере).
// Нужен только для запуска на своей машине: `npm start`.

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

function reply(res, status, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, {
    'content-type': type,
    'cache-control': 'no-cache',
    'x-content-type-options': 'nosniff',
  });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    reply(res, 405, 'Method Not Allowed');
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, `http://${req.headers.host || 'localhost'}`).pathname);
  } catch {
    reply(res, 400, 'Bad Request');
    return;
  }

  if (pathname === '/' || pathname === '/index.html') {
    pathname = '/index.html';
  }

  const file = path.join(ROOT, pathname);
  const relative = path.relative(ROOT, file);
  if (relative.startsWith('..') || path.isAbsolute(relative) || relative.startsWith('.')) {
    reply(res, 403, 'Forbidden');
    return;
  }
  if (/^(server\.js|package(-lock)?\.json)$/.test(relative)) {
    reply(res, 404, 'Not found');
    return;
  }

  try {
    const data = await fs.readFile(file);
    reply(res, 200, data, TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream');
  } catch {
    // Маршрутизация у приложения в query-параметрах, поэтому любые пути отдаём в index.html.
    try {
      const html = await fs.readFile(path.join(ROOT, 'index.html'));
      reply(res, 200, html, TYPES['.html']);
    } catch {
      reply(res, 404, 'Not found');
    }
  }
});

server.listen(PORT, HOST, () => {
  console.log(`MetroSearch: http://${HOST}:${PORT}`);
});

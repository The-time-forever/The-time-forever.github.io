import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { extname, join, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { once } from 'node:events';

// A loopback origin with predictable compression and caching. Avoid Playwright routing,
// which disables the HTTP cache. CSP prevents analytics and third-party requests.
export async function serveBuild() {
  const files = new Map();
  const requests = [];
  const types = {
    '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
    '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml',
    '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.ico': 'image/x-icon',
  };
  for (const file of readdirSync('dist', { recursive: true, withFileTypes: true })) {
    if (!file.isFile()) continue;
    const path = join(file.parentPath, file.name);
    const key = '/' + path.split(sep).slice(1).join('/');
    files.set(key, path);
  }
  const cache = new Map();
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    requests.push(url.pathname + url.search);
    let key;
    try {
      key = decodeURIComponent(url.pathname);
    } catch {
      return res.writeHead(400).end();
    }
    if (key.endsWith('/')) key += 'index.html';
    if (!files.has(key)) return res.writeHead(404).end();
    const ext = extname(key);
    const gzip = ['.html', '.css', '.js', '.svg'].includes(ext);
    if (!cache.has(key)) {
      const contents = readFileSync(files.get(key));
      cache.set(key, gzip ? gzipSync(contents) : contents);
    }
    const headers = {
      'Content-Type': types[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=600',
      'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:",
    };
    if (gzip) headers['Content-Encoding'] = 'gzip';
    res.writeHead(200, headers).end(cache.get(key));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { origin: 'http://127.0.0.1:' + server.address().port, requests, server };
}

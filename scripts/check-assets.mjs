import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';
import { load } from 'cheerio';
import { checkSize, config, kib, report } from './performance-common.mjs';

const limits = config.assetsKiB;
const rows = [];
const failures = [];
const site = 'https://the-time-forever.github.io';

for (const file of readdirSync('dist', { recursive: true })) {
  if (!file.endsWith('.html')) continue;
  const route = '/' + file.split(sep).join('/').replace(/index\.html$/, '');
  const html = readFileSync(join('dist', file));
  const $ = load(html.toString());
  const bytes = { html: html.length, fontCss: 0, otherCss: 0, scripts: 0, mathjax: 0, icon: 0 };
  const seen = new Set();
  for (const el of $('script[src],link[rel="stylesheet"],link[rel="icon"]')) {
    const url = new URL(el.attribs.src || el.attribs.href, site + route);
    if (url.origin !== site || seen.has(url.href)) continue;
    seen.add(url.href);
    const path = decodeURIComponent(url.pathname);
    if (path.split(/[\\/]/).includes('..')) throw Error('Invalid asset ' + path);
    const key = el.name === 'script' ? (el.attribs.id === 'MathJax-script' ? 'mathjax' : 'scripts')
      : el.attribs.rel === 'icon' ? 'icon' : path.startsWith('/_astro/fonts-') ? 'fontCss' : 'otherCss';
    bytes[key] += statSync(join('dist', path)).size;
  }
  if ($('.masthead').length && !bytes.fontCss) failures.push(route + ' missing font CSS');
  for (const [key, size] of Object.entries(bytes)) {
    failures.push(...checkSize(route + ' ' + key, size, limits[key]));
  }
  rows.push({ route, bytes });
}
for (const { path } of Object.values(config.pages)) {
  if (!rows.some(row => row.route === path)) failures.push('Missing sample ' + path);
}
report('asset-budget', { limits, rows }, [
  rows.length + ' HTML documents',
  '', '| Asset | Maximum KiB | Limit KiB |', '|---|---:|---:|',
  ...Object.entries(limits).map(([key, limit]) =>
    '| ' + key + ' | ' + kib(Math.max(...rows.map(row => row.bytes[key]))) + ' | ' + limit + ' |'),
], failures);

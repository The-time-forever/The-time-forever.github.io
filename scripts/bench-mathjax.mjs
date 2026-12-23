import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { load } from 'cheerio';
import { chromium } from 'playwright-core';
import { config, report } from './performance-common.mjs';

// Isolate script evaluation and engine startup from network, fonts and article layout.
const html = readFileSync(join('dist', config.pages.math.path, 'index.html'), 'utf8');
const optimized = load(html)('#MathJax-script').attr('src');
const full = '/assets/js/mathjax.js';
if (!optimized || optimized === full) throw Error('Build the verified MathJax subset first');
const sources = [full, optimized].map(url => readFileSync(join('dist', url), 'utf8'));
const data = [];
const lines = ['| CPU slowdown | Full ms | Subset ms |', '|---|---:|---:|'];
const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const rate of [1, config.weak.cpuRate]) {
    const samples = [[], []];
    for (let i = 0; i < 7; i++) {
      for (const index of [i % 2, 1 - i % 2]) {
        const page = await browser.newPage();
        const session = await page.context().newCDPSession(page);
        await session.send('Emulation.setCPUThrottlingRate', { rate });
        const elapsed = await page.evaluate(async source => {
          window.MathJax = { startup: { typeset: false }, svg: { fontCache: 'global' } };
          const script = document.createElement('script');
          script.textContent = source;
          const start = performance.now();
          document.head.appendChild(script);
          await MathJax.startup.promise;
          return Math.round(performance.now() - start);
        }, sources[index]);
        samples[index].push(elapsed);
        await page.close();
      }
    }
    const medians = samples.map(values => [...values].sort((a, b) => a - b)[3]);
    data.push({ rate, samples, medians });
    lines.push([rate, ...medians].join(' | '));
  }
} finally {
  await browser.close();
}
report('math-engine', { browser: browser.version(), full, optimized, data }, lines, []);

import { chromium } from 'playwright-core';
import observe from './observe-performance.cjs';
import { cacheFailures, checkSize, config, kib, report } from './performance-common.mjs';
import { serveBuild } from './performance-server.mjs';

const weak = process.argv.includes('--weak');
const mathOnly = process.argv.includes('--math');
const profile = weak ? config.weak : { runs: mathOnly ? 3 : 1 };
const failures = [];
const warnings = [];
const cold = [];
const journey = [];
const summary = [];
const browser = await chromium.launch({ channel: 'chrome' });
const { server, origin, requests } = await serveBuild();

async function openPage() {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  page.setDefaultTimeout(30000);
  page.on('pageerror', error => failures.push(page.url() + ' ' + error.message));
  page.on('response', response => {
    if (response.status() >= 400) failures.push(response.url() + ' HTTP ' + response.status());
  });
  await page.addInitScript(observe);
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const selector = document.querySelector('#MathJax-script') ? 'mjx-container svg'
        : document.querySelector('.mermaid') ? '.mermaid svg' : null;
      if (!selector) return;
      const observer = new MutationObserver(record);
      function record() {
        if (!document.querySelector(selector)) return;
        window.metrics.firstContent = Math.round(performance.now());
        observer.disconnect();
      }
      observer.observe(document.querySelector('.prose'), { subtree: true, childList: true });
      record();
    });
  });
  if (weak) {
    const session = await page.context().newCDPSession(page);
    await session.send('Network.enable');
    await session.send('Network.emulateNetworkConditions', {
      offline: false, latency: profile.latencyMs,
      downloadThroughput: profile.downloadMbps * 125000,
      uploadThroughput: profile.uploadMbps * 125000,
    });
    await session.send('Emulation.setCPUThrottlingRate', { rate: profile.cpuRate });
  }
  return page;
}

async function visit(page, key) {
  const { path, limitKiB } = config.pages[key];
  const start = requests.length;
  await page.goto(origin + path);
  if (key === 'math') {
    await page.waitForFunction(() => Boolean(window.MathJax?.startup?.promise));
    await page.evaluate(async () => {
      await MathJax.startup.promise;
      window.metrics.mathInitial = Math.round(performance.now());
    });
    await page.waitForSelector('mjx-container svg');
  }
  if (key === 'diagram') await page.waitForSelector('.mermaid svg');
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(350);
  const row = await page.evaluate(() => {
    const resources = ['navigation', 'resource'].flatMap(type => performance.getEntriesByType(type))
      .filter(e => new URL(e.name).origin === location.origin)
      .map(e => ({
        url: e.name.slice(location.origin.length), bytes: e.decodedBodySize,
        encoded: e.encodedBodySize, transfer: e.transferSize,
      }));
    return {
      ...window.metrics, fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
      overflow: document.documentElement.scrollWidth - innerWidth,
      equations: document.querySelectorAll('mjx-container').length,
      diagrams: document.querySelectorAll('.mermaid svg').length,
      resources,
    };
  });
  row.key = key;
  row.requests = requests.slice(start);
  row.decoded = row.resources.reduce((s, e) => s + e.bytes, 0);
  row.transfer = row.resources.reduce((s, e) => s + e.transfer, 0);
  row.shiftSum = row.shifts;
  if (!row.lcp || !row.fcp || !row.decoded || !row.transfer) failures.push(key + ' incomplete metrics');
  if (row.overflow > 0) failures.push(key + ' overflow ' + row.overflow + 'px');
  if (key === 'tabs' && row.requests.some(url => url.startsWith('/post-images/'))) failures.push('Hidden screenshot loaded');
  if (row.requests.includes('/assets/js/mermaid.min.js')) failures.push('Runtime Mermaid library loaded');
  failures.push(...checkSize(key, row.decoded, limitKiB));
  // Freeze cold-start metrics before jumping to the last unrendered formula.
  if (key === 'math') {
    const script = await page.evaluate(() => {
      const url = document.querySelector('#MathJax-script').src;
      const entry = performance.getEntriesByName(url, 'resource')[0];
      return {
        mathScriptBytes: entry.decodedBodySize,
        mathScriptEncoded: entry.encodedBodySize,
        mathRequest: Math.round(entry.duration),
        mathAfterDownload: Math.round(window.metrics.mathInitial - entry.responseEnd),
      };
    });
    Object.assign(row, script);
    row.mathJump = await page.evaluate(() => {
      const target = [...document.querySelector('.prose').children].reverse().find(block =>
        !block.querySelector('mjx-container') && /\$[^$]+\$/.test(block.textContent));
      if (!target) throw Error('No deferred formula found in the long math sample');
      return new Promise((resolve, reject) => {
        const start = performance.now();
        const timeout = setTimeout(() => reject(Error('Deferred formula timed out')), 10000);
        const observer = new MutationObserver(() => {
          if (!target.querySelector('mjx-container svg')) return;
          observer.disconnect();
          clearTimeout(timeout);
          resolve(Math.round(performance.now() - start));
        });
        observer.observe(target, { childList: true, subtree: true });
        target.scrollIntoView({ block: 'center', behavior: 'instant' });
      });
    });
  }
  return row;
}

try {
  for (const key of mathOnly ? ['math'] : Object.keys(config.pages)) {
    const runs = [];
    for (let i = 0; i < profile.runs; i++) {
      const page = await openPage();
      const row = await visit(page, key);
      cold.push(row);
      runs.push(row);
      await page.close();
    }
    const median = field => runs.map(r => r[field]).sort((a, b) => a - b)[Math.floor(runs.length / 2)];
    const metrics = Object.fromEntries(['decoded', 'transfer', 'fcp', 'lcp', 'longest', 'blocking', 'shiftSum']
      .map(field => [field, median(field)]));
    if (key === 'math' || key === 'diagram') metrics.firstContent = median('firstContent');
    if (key === 'math') {
      for (const field of ['mathScriptBytes', 'mathScriptEncoded', 'mathRequest', 'mathAfterDownload']) {
        metrics[field] = median(field);
      }
      metrics.mathInitial = median('mathInitial');
      metrics.equations = median('equations');
      metrics.mathJump = median('mathJump');
    }
    metrics.growth = Math.round((metrics.decoded / 1024 / config.pages[key].baselineKiB - 1) * 1000) / 10;
    if (metrics.growth > config.growthWarningPercent) warnings.push(key + ' grew ' + metrics.growth + '%');
    summary.push({ key, ...metrics });
    console.log(key, kib(metrics.decoded), 'KiB, LCP', metrics.lcp);
    for (const [field, limit] of Object.entries(config.warnings)) {
      if (metrics[field] > limit) warnings.push(key + ' ' + field + ' ' + metrics[field] + ' > ' + limit);
    }
  }
  if (!mathOnly) {
    const page = await openPage();
    for (const key of ['home', 'archive', 'article', 'diagram', 'article']) {
      journey.push(await visit(page, key));
    }
    failures.push(...cacheFailures(journey));
  }
} catch (error) {
  failures.push(error.stack);
} finally {
  await browser.close();
  server.close();
}

const name = weak ? 'weak-network' : 'mobile-budget';
report(mathOnly ? 'math-' + name : name, {
  browser: browser.version(), profile, summary, cold, journey,
}, [
  '| Cold | KiB / limit | Growth | Transfer KiB | FCP ms | LCP ms | Blocking ms | Longest ms | Shift sum | First SVG ms | Initial math ms | Initial count | Jump ms |',
  '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
  ...summary.map(m => [m.key, kib(m.decoded) + ' / ' + config.pages[m.key].limitKiB,
    m.growth + '%', kib(m.transfer), m.fcp, m.lcp, m.blocking, m.longest, m.shiftSum.toFixed(4),
    m.firstContent ?? '-', m.mathInitial ?? '-', m.equations ?? '-', m.mathJump ?? '-'].join(' | ')),
  ...summary.filter(m => m.key === 'math').map(m =>
    '\nMathJax · ' + kib(m.mathScriptBytes) + ' KiB (' + kib(m.mathScriptEncoded) +
    ' KiB encoded), request ' + m.mathRequest + ' ms, response end to initial math ' + m.mathAfterDownload + ' ms'),
  ...(mathOnly ? [] : ['', '| Journey | Transfer KiB | Server requests | LCP ms |', '|---|---:|---:|---:|']),
  ...journey.map(r => [r.key, kib(r.transfer), r.requests.length, r.lcp].join(' | ')),
], failures, warnings);

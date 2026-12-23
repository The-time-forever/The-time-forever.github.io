const { chromium } = require('playwright-core');
const origin = new URL(process.argv[2] || 'http://127.0.0.1:4328').origin;
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin)) {
  throw Error('Use a local Astro preview URL with a port');
}
const routes = Object.values(require('./performance.json').pages).map(page => page.path);

async function measure(browser, path, width) {
  const page = await browser.newPage({
    viewport: { width, height: width === 390 ? 844 : 900 },
    deviceScaleFactor: width === 390 ? 2 : 1,
  });
  const blocked = new Set();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    blocked.add(url.hostname);
    return route.abort();
  });
  await page.addInitScript(require('./observe-performance.cjs'));
  const response = await page.goto(origin + path);
  if (!response.ok()) throw Error(path + ' ' + response.status());
  await page.waitForTimeout(2200);
  const result = await page.evaluate(() => ({
    ...window.metrics,
    fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
    overflow: document.documentElement.scrollWidth - innerWidth,
    equations: document.querySelectorAll('mjx-container').length,
    diagrams: document.querySelectorAll('.mermaid svg').length,
    resources: ['navigation', 'resource'].flatMap(type => performance.getEntriesByType(type))
      .filter(e => new URL(e.name).origin === location.origin)
      .map(e => [new URL(e.name).pathname, e.decodedBodySize]),
  }));
  result.blocked = [...blocked];
  if (path === '/posts/') {
    await page.click('.search-trigger');
    result.search = await page.evaluate(async () => {
      const field = document.querySelector('#post-search');
      const start = performance.now();
      field.value = 'git';
      field.dispatchEvent(new Event('input'));
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return [performance.now() - start, document.querySelector('#result-count').textContent];
    });
  }
  if (path.includes('project-frontend')) {
    await page.locator('.mermaid').first().scrollIntoViewIfNeeded({ timeout: 3000 });
    await page.waitForSelector('.mermaid svg', { timeout: 5000 });
    result.afterScroll = await page.locator('.mermaid svg').count();
  }
  if (path === '/') {
    result.actions = await page.evaluate(async () => {
      const theme = document.documentElement.dataset.theme;
      document.querySelector('.theme-toggle').click();
      document.querySelector('[data-open-guestbook]').click();
      await new Promise(resolve => setTimeout(resolve, 500));
      return [theme, document.documentElement.dataset.theme, document.activeElement.id];
    });
  }
  const row = { path, width, ...result, errors };
  console.log(JSON.stringify(row));
  await page.close();
  return row;
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    for (const width of [390, 1440]) {
      for (const path of routes) {
        const rows = [];
        for (let i = 0; i < 3; i++) rows.push(await measure(browser, path, width));
        const median = fn => rows.map(fn).sort((a, b) => a - b)[1];
        const kib = pattern => Math.round(median(row => row.resources.reduce(
          (total, [url, size]) => total + (pattern.test(url) ? size : 0), 0
        )) / 1024);
        console.error(width, path, {
          fcp: median(r => r.fcp), lcp: median(r => r.lcp),
          blocking: median(r => r.blocking), shiftSum: median(r => r.shifts),
          totalKiB: kib(/./), fontKiB: kib(/fonts-|\.woff2$/),
          fontCssKiB: kib(/\/fonts-.*\.css$/),
          longest: median(r => r.longest),
          maxOverflow: Math.max(...rows.map(r => r.overflow)),
          errors: rows.flatMap(r => r.errors),
        });
      }
    }
  } finally {
    await browser.close();
  }
})();

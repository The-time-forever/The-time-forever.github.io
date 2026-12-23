import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { chromium } from 'playwright-core';
import { serveBuild } from './performance-server.mjs';

const articles = readdirSync('dist/posts', { recursive: true })
  .filter(file => file.endsWith('index.html') && readFileSync(join('dist/posts', file), 'utf8').includes('id="MathJax-script"'))
  .map(file => '/posts/' + file.split(sep).slice(0, -1).join('/') + '/');
assert.ok(articles.length, 'Build the site before checking math articles');

async function snapshot(page) {
  return page.evaluate(() => {
    const nodes = [...document.querySelectorAll('.prose mjx-container')];
    return {
      text: nodes.map(node => node.textContent),
      wide: document.querySelectorAll('.wide-formula').length,
      errors: document.querySelectorAll('mjx-container [data-mml-node="merror"]').length,
      missing: [...document.querySelectorAll('mjx-container use')]
        .filter(use => !document.getElementById(use.href.baseVal.slice(1))).length,
    };
  });
}

const browser = await chromium.launch({ channel: 'chrome' });
const { origin, server } = await serveBuild();
try {
  for (const path of articles) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    async function load() {
      await page.goto(origin + path);
      await page.waitForSelector('mjx-container svg');
      await page.evaluate(() => MathJax.startup.promise);
    }
    await load();
    const initial = await page.locator('mjx-container').count();
    assert.equal(await page.locator('mjx-assistive-mml').count(), initial);
    await page.locator('mjx-container').first().click({ button: 'right' });
    await page.locator('[role="menu"]:visible').first().waitFor({ timeout: 5000 });
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+f');
    const complete = await snapshot(page);
    assert.equal(complete.errors + complete.missing, 0);
    assert.ok(initial < complete.text.length, path + ' should defer offscreen math');

    await load();
    // Pin the element before MathJax replaces the TeX text used to find it.
    const target = await page.locator('.prose > *').filter({ hasText: /\$[^$]+\$/ }).last().elementHandle();
    await target.evaluate(node => node.scrollIntoView({ block: 'center' }));
    await target.waitForSelector('mjx-container svg', { timeout: 5000 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.pdf({ format: 'A4' });
    assert.deepEqual(await snapshot(page), complete);
    for (const width of [320, 360, 390, 430, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.equal(overflow, 0, path + ' overflow at ' + width);
    }
    await page.addInitScript(() => { delete window.IntersectionObserver; });
    await load();
    assert.deepEqual(await snapshot(page), complete);
    assert.deepEqual(errors, []);
    console.log(path, initial, 'initial,', complete.text.length, 'total');
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}

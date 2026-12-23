import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseExpressionAt } from 'acorn';
import { load } from 'cheerio';
import { chromium } from 'playwright-core';

const original = '/assets/js/mathjax.js';
const digest = text => createHash('sha256').update(text).digest('hex');

// MathJax 3.2.2 SVG AddPaths(metrics, paths, substitutions). Keep all metrics,
// composite characters and size variants for stretching delimiters.
export function subsetPaths(source, used) {
  const replacements = [];
  let total = 0;
  let removed = 0;
  for (const match of source.matchAll(/AddPaths\)\(\w+\.(\w+),\{/g)) {
    if (['largeop', 'smallop', 'texSize3', 'texSize4'].includes(match[1])) continue;
    const start = match.index + match[0].length - 1;
    const expression = parseExpressionAt(source, start, { ecmaVersion: 2022 });
    const table = expression.type === 'SequenceExpression' ? expression.expressions[0] : expression;
    if (table.type !== 'ObjectExpression') throw Error('Unexpected MathJax path table');
    const entries = [];
    for (const prop of table.properties) {
      const path = prop.value?.value;
      if (typeof path !== 'string' || !Number.isInteger(prop.key?.value)) {
        throw Error('Unexpected MathJax path entry');
      }
      total++;
      if (!path || used.has('M' + path + 'Z')) entries.push(source.slice(prop.start, prop.end));
      else removed++;
    }
    replacements.push({ start, end: table.end, code: '{' + entries.join(',') + '}' });
  }
  if (!total) throw Error('No MathJax SVG path tables found');
  for (const { start, end, code } of replacements.reverse()) {
    source = source.slice(0, start) + code + source.slice(end);
  }
  return { source, removed, total };
}

// Render the full article, including blocks that the reader normally loads on scroll.
async function render(browser, article, script) {
  const page = await browser.newPage();
  try {
    await page.route('**/*', route => route.abort());
    await page.setContent(article.prose);
    await page.addScriptTag({ content: article.config });
    await page.evaluate(() => { delete window.IntersectionObserver; });
    await page.addScriptTag({ content: script });
    await page.waitForFunction(() => Boolean(window.MathJax?.startup?.promise), null, { timeout: 5000 });
    const { paths, output, count } = await page.evaluate(async () => {
      await MathJax.startup.promise;
      const nodes = [...document.querySelectorAll('mjx-container')];
      if (!nodes.length || document.querySelector('mjx-container [data-mml-node="merror"]')) {
        throw Error('Incomplete formula render');
      }
      const paths = [...document.querySelectorAll('defs path[d]')].map(node => node.getAttribute('d'));
      return { paths, output: nodes.map(node => node.outerHTML).join(''), count: nodes.length };
    });
    return { paths, count, signature: digest(JSON.stringify(paths) + output) };
  } finally {
    await page.close();
  }
}

async function generate(dir, logger) {
  const articles = [];
  for (const file of await readdir(dir, { recursive: true })) {
    if (!file.endsWith('.html')) continue;
    const path = join(dir, file);
    const html = await readFile(path, 'utf8');
    if (!html.includes('id="MathJax-script"')) continue;
    const $ = load(html);
    const script = $('#MathJax-script');
    if (script.attr('src') !== original) continue;
    const config = script.prev('script').text();
    if (!config.includes('MathJax =')) throw Error('Missing MathJax config in ' + file);
    const prose = $('.prose');
    prose.find('script, iframe, img').remove();
    articles.push({ path, html, config, prose: $.html(prose) });
  }
  if (!articles.length) return;

  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const full = await readFile(join(dir, original), 'utf8');
    const used = new Set();
    let count = 0;
    for (const article of articles) {
      const result = await render(browser, article, full);
      for (const path of result.paths) used.add(path);
      article.signature = result.signature;
      count += result.count;
    }
    if (!count || !used.size) throw Error('Empty MathJax reference render');
    const { source, removed, total } = subsetPaths(full, used);
    for (const article of articles) {
      const result = await render(browser, article, source);
      if (result.signature !== article.signature) throw Error('MathJax output changed in ' + article.path);
    }
    const url = '/assets/js/mathjax.' + digest(source).slice(0, 16) + '.js';
    logger.info(count + ' equations verified, removed ' + removed + '/' + total + ' candidate SVG paths');
    return { source, url, articles };
  } finally {
    await browser.close();
  }
}

export default function mathjax() {
  return {
    name: 'mathjax-svg-subset',
    hooks: {
      async 'astro:build:done'({ dir, logger }) {
        const root = fileURLToPath(dir);
        let bundle;
        try {
          bundle = await generate(root, logger);
        } catch (error) {
          logger.warn('Using full MathJax: ' + error.message);
          return;
        }
        if (!bundle) return;
        await writeFile(join(root, bundle.url), bundle.source);
        for (const { path, html } of bundle.articles) {
          await writeFile(path, html.replace('src="' + original + '"', 'src="' + bundle.url + '"'));
        }
      },
    },
  };
}

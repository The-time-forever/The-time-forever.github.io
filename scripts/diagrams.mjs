import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from 'cheerio';
import { chromium } from 'playwright-core';

async function generate(dir, logger) {
  const posts = [];
  for (const file of await readdir(dir, { recursive: true })) {
    if (!file.endsWith('.html')) continue;
    const path = join(dir, file);
    const html = await readFile(path, 'utf8');
    if (!html.includes('/assets/js/mermaid-renderer.js')) continue;
    const $ = load(html, { sourceCodeLocationInfo: true });
    const blocks = $('pre[data-language="mermaid"] > code, pre > code.language-mermaid')
      .toArray().map(code => ({ source: $(code).text(), ...code.parent.sourceCodeLocation }));
    if (blocks.length) posts.push({ path, html, blocks });
  }
  if (!posts.length) return;

  // 生产构建复用站点的渲染器和配色。无 Chrome 的环境保留客户端渲染。
  let browser;
  try {
    browser = await chromium.launch({ channel: 'chrome' });
  } catch (error) {
    logger.warn('Mermaid will render in the browser: ' + error.message.split('\n')[0]);
    return;
  }
  try {
    const page = await browser.newPage();
    await page.route('**/*', route => route.abort());
    await page.addScriptTag({ path: 'public/assets/js/mermaid.min.js' });
    await page.addScriptTag({ path: 'public/assets/js/mermaid-renderer.js' });
    // CI 主机可能没有中文系统字体，使用已有字库测量中文标签。
    const font = await readFile('src/assets/fonts/lxgw-neo-xihei.woff2', 'base64');
    await page.addStyleTag({ content: "@font-face{font-family:'trebuchet ms';unicode-range:U+3000-9FFF,U+FF00-FFEF;src:url(data:font/woff2;base64," + font + ")}" });
    await page.evaluate(() => document.fonts.load('16px "trebuchet ms"', '中文'));

    for (const post of posts) {
      let html = post.html;
      for (const [index, block] of post.blocks.entries()) {
        for (const theme of ['light', 'dark']) {
          const result = await page.evaluate(async ({ theme, source, index }) => {
            mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', ...window.mermaidConfigs[theme] });
            const { svg } = await mermaid.render('diagram-' + index, source);
            const template = document.createElement('template');
            template.innerHTML = svg;
            const { width, height } = template.content.querySelector('svg').viewBox.baseVal;
            return { svg, width, height };
          }, { theme, source: block.source, index });
          if (!(result.width > 0 && result.height > 0)) throw Error('Missing Mermaid viewBox in ' + post.path);
          const hash = createHash('sha256').update(result.svg).digest('hex').slice(0, 16);
          const url = '/_astro/diagram-' + hash + '.svg';
          await writeFile(join(dir, url), result.svg);
          block[theme] = url;
          block.width = result.width;
          block.height = result.height;
        }
      }
      // 从后向前替换，保留其余 Astro 输出和字体标记。
      for (const block of post.blocks.reverse()) {
        const placeholder = '<div class="mermaid" data-light="' + block.light + '" data-dark="' + block.dark +
          '"><div style="max-width:' + block.width + 'px;aspect-ratio:' + block.width + '/' + block.height + ';margin:auto"></div></div>';
        html = html.slice(0, block.startOffset) + placeholder + html.slice(block.endOffset);
      }
      await writeFile(post.path, html);
    }
  } finally {
    await browser.close();
  }
}

export default function diagrams() {
  return {
    name: 'static-diagrams',
    hooks: { 'astro:build:done': ({ dir, logger }) => generate(fileURLToPath(dir), logger) },
  };
}

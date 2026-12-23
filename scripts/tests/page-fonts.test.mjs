import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { load } from 'cheerio';
import { create } from 'fontkit';
import pageFonts from '../page-fonts.mjs';

test('an unknown page gets current heading and body glyphs on every build', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'astro-fonts-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, '新增文章.html');
  for (const title of ['鹭鸶与霁峦', '蝴蝶振翅']) {
    await writeFile(file, `<meta name="page-fonts" content="auto">
      <div class="masthead">The Time Forever</div><nav class="nav">首页</nav>
      <main class="story"><header class="story-head"><h1>${title} &amp; Astro</h1></header>
      <div class="prose"><h2>翡翠</h2><p>雾凇璀璨</p></div></main>`);
    await pageFonts().hooks['astro:build:done']({ dir: pathToFileURL(dir), logger: console });
    const $ = load(await readFile(file, 'utf8'));
    const rules = $('style').text().split('@font-face');
    assert.equal($('link[as=font]').length, 1);
    for (const [family, text, inline] of [
      ['Masthead', 'The Time Forever', true],
      ['Critical Serif', '首页' + title + ' & Astro', true],
      ['Noto Serif SC Page', '翡翠', false],
      ['LXGW Neo XiHei Page', '雾凇璀璨', false],
    ]) {
      const rule = rules.find(r => r.startsWith(`{font-family:'${family}'`));
      const url = rule.match(/url\(([^)]+)\)/)[1];
      assert.equal(url.startsWith('data:'), inline);
      const bytes = inline ? Buffer.from(url.split(',')[1], 'base64') : await readFile(join(dir, url));
      const font = create(bytes);
      for (const ch of text) assert.ok(font.hasGlyphForCodePoint(ch.codePointAt(0)), family + ' missing ' + ch);
    }
  }
});

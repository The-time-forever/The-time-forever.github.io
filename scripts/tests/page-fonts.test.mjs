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
  const han = create(await readFile('src/assets/fonts/lxgw-neo-xihei.woff2')).characterSet
    .filter(c => c >= 0x4e00 && c < 0x9fff).slice(0, 520);
  for (const title of ['鹭鸶与霁峦', '蝴蝶振翅']) {
    await writeFile(file, `<meta name="page-fonts" content="auto"><template data-content-fonts="auto"></template>
      <div class="masthead">The Time Forever</div><nav class="nav">首页</nav>
      <main class="story"><header class="story-head"><h1>${title} &amp; Astro</h1></header>
      <aside class="outline"><summary>目录 <i>Contents</i></summary></aside>
      <div class="prose"><h2>翡翠</h2><p>雾凇璀璨</p><code>const x = 42;</code>
        <p>${String.fromCodePoint(...han)}</p>
      </div></main>`);
    await pageFonts().hooks['astro:build:done']({ dir: pathToFileURL(dir), logger: console });
    const $ = load(await readFile(file, 'utf8'));
    const urls = $('link[rel=stylesheet]').map((_, el) => el.attribs.href).get();
    const styles = await Promise.all(urls.map(url => readFile(join(dir, url), 'utf8')));
    const rules = styles.join('').split('@font-face');
    assert.ok(!$.html().includes('base64,'));
    assert.deepEqual($('link[as=style]').map((_, el) => el.attribs.href).get(), urls.slice(1));
    assert.equal($('link[as=font]').length, 0);
    for (const [family, text, inline] of [
      ['Masthead', 'The Time Forever', true],
      ['Critical Serif', '首页', true],
      ['Noto Serif SC Page', '翡翠' + title + ' & Astro', true],
      ['Cormorant Garamond', 'Contents', true],
      ['Zhuque Fangsong Headings', '目录', true],
      ['IBM Plex Mono', 'const x = 42;', true],
      ['LXGW Neo XiHei Page', '雾凇璀璨', true],
      ['LXGW Neo XiHei Page', String.fromCodePoint(han.at(-1)), false],
    ]) {
      const rule = rules.find(r => r.startsWith(`{font-family:'${family}'`) && r.includes('url(data:') === inline);
      assert.ok(rule);
      if (!inline) assert.match(rule, /unicode-range:U\+/);
      const url = rule.match(/url\(([^)]+)\)/)[1];
      assert.equal(url.startsWith('data:'), inline);
      const bytes = inline ? Buffer.from(url.split(',')[1], 'base64') : await readFile(join(dir, url));
      const font = create(bytes);
      for (const ch of text) assert.ok(font.hasGlyphForCodePoint(ch.codePointAt(0)), family + ' missing ' + ch);
    }
  }
});

test('shared glyphs beyond the smaller inline budget stay reusable across articles', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'astro-reading-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const han = create(await readFile('src/assets/fonts/lxgw-neo-xihei.woff2')).characterSet
    .filter(c => c >= 0x4e00 && c < 0x9fff);
  for (let i = 0; i < 3; i++) {
    const text = String.fromCodePoint(...han.slice(i * 200, i * 200 + 180));
    await writeFile(join(dir, i + '.html'), `<meta name="page-fonts" content="auto">
      <template data-content-fonts="auto"></template>
      <main class="story"><div class="prose"><p>${text}共同</p></div></main>`);
  }
  await pageFonts().hooks['astro:build:done']({ dir: pathToFileURL(dir), logger: console });
  const $ = load(await readFile(join(dir, '0.html'), 'utf8'));
  const css = async kind => readFile(join(dir, $(`link[rel="stylesheet"][href*="fonts-${kind}-"]`).attr('href')), 'utf8');
  assert.match(await css('reading'), /U\+5171/);
  assert.match(await css('page'), new RegExp('U\\+' + han[160].toString(16)));
});

test('shared sheets survive page-specific edits and use distinct glyph ranges', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'astro-shared-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const files = ['甲', '乙', '丙'].map(name => join(dir, name + '.html'));
  async function build(title) {
    for (const [index, file] of files.entries()) {
      await writeFile(file, `<meta name="page-fonts" content="auto">
        <div class="masthead">The Time Forever</div><nav class="nav">首页</nav>
        <template data-content-fonts="auto"></template>
        <main class="story"><header class="story-head"><h1>${index ? index : title}</h1></header>
        <div class="prose"><p>共同文字 ${index}</p></div></main>`);
    }
    await pageFonts().hooks['astro:build:done']({ dir: pathToFileURL(dir), logger: console });
    return Promise.all(files.map(async file => {
      const $ = load(await readFile(file, 'utf8'));
      return $('link[rel=stylesheet]').map((_, el) => el.attribs.href).get();
    }));
  }
  const before = await build('春');
  const after = await build('秋');
  const [site, page, reading] = before[0];
  assert.match(site, /fonts-site-/);
  assert.match(reading, /fonts-reading-/);
  assert.ok([...before, ...after].every(urls => urls[0] === site && urls[2] === reading));
  assert.notEqual(after[0][1], page);
  assert.deepEqual(before.slice(1), after.slice(1));
  const shared = await readFile(join(dir, reading), 'utf8');
  assert.match(shared, /unicode-range:.*U\+5171/);
  const css = await readFile(join(dir, page), 'utf8');
  const data = css.match(/'LXGW Neo XiHei Page'[^}]*base64,([^)]+)/)[1];
  assert.equal(create(Buffer.from(data, 'base64')).hasGlyphForCodePoint(0x5171), false);
});

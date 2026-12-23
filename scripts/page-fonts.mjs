import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from 'cheerio';
import { create } from 'fontkit';
import subsetFont from 'subset-font';

const marker = '<meta name="page-fonts" content="auto">';
const fontsource = 'node_modules/@fontsource/';
const unique = text => [...new Set(text.replace(/\s+/g, ' '))].sort().join('');

function face(name, url, weight, style = 'normal', range = '') {
  const display = url.startsWith('data:') ? 'block' : 'swap';
  const local = name === 'LXGW Neo XiHei Page' ? "local('LXGW Neo XiHei')," : '';
  return `@font-face{font-family:'${name}';font-weight:${weight};font-style:${style};font-display:${display};src:${local}url(${url}) format('woff2');${range}}`;
}

async function generate(dir, logger) {
  const bodoni = await readFile(fontsource + 'bodoni-moda/files/bodoni-moda-latin-700-normal.woff2');
  const noto = await readFile(fontsource + 'noto-serif-sc/files/noto-serif-sc-chinese-simplified-700-normal.woff2');
  const lxgw = await readFile('src/assets/fonts/lxgw-neo-xihei.woff2');
  const zhuque = await readFile('src/assets/fonts/zhuque-fangsong-headings.woff2');
  const italic = await readFile(fontsource + 'cormorant-garamond/files/cormorant-garamond-latin-600-italic.woff2');
  const cache = new Map();
  await mkdir(join(dir, '_astro'), { recursive: true });

  async function subset(source, text, inline = false) {
    const chars = unique(text);
    const key = inline + ':' + chars;
    if (!cache.has(source)) cache.set(source, new Map());
    const entries = cache.get(source);
    if (!entries.has(key)) {
      const bytes = await subsetFont(source, chars, { targetFormat: 'woff2' });
      const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
      const path = `/_astro/${hash}.woff2`;
      if (!inline) await writeFile(join(dir, path), bytes);
      entries.set(key, inline ? 'data:font/woff2;base64,' + bytes.toString('base64') : path);
    }
    return entries.get(key);
  }

  // Fontsource 的简体包未包含部分箭头和扩展汉字，按需补齐原字体分片。
  const common = create(noto);
  const shards = JSON.parse(await readFile(fontsource + 'noto-serif-sc/unicode.json', 'utf8'));
  const sources = new Map();
  async function serif(name, text, inline) {
    let css = face(name, await subset(noto, text, inline), 700);
    const missing = new Set([...unique(text)].map(c => c.codePointAt(0)).filter(c => !common.hasGlyphForCodePoint(c)));
    for (const [label, ranges] of Object.entries(shards)) {
      if (!missing.size) break;
      const id = label.replace(/^\[|\]$/g, '');
      const points = ranges.split(',').map(r => r.trim().slice(2).split('-').map(x => parseInt(x, 16)));
      const matches = [...missing].filter(c => points.some(([a, b = a]) => c >= a && c <= b));
      if (!matches.length) continue;
      if (!sources.has(id)) sources.set(id, await readFile(fontsource + `noto-serif-sc/files/noto-serif-sc-${id}-700-normal.woff2`));
      const src = sources.get(id);
      const font = create(src);
      const codes = matches.filter(c => font.hasGlyphForCodePoint(c));
      if (!codes.length) continue;
      codes.forEach(c => missing.delete(c));
      const url = await subset(src, String.fromCodePoint(...codes), inline);
      css += face(name, url, 700, 'normal', `unicode-range:${codes.map(c => 'U+' + c.toString(16)).join(',')};`);
    }
    return css;
  }

  for (const file of await readdir(dir, { recursive: true })) {
    if (!file.endsWith('.html')) continue;
    const path = join(dir, file);
    const html = await readFile(path, 'utf8');
    if (!html.includes(marker)) {
      if (html.includes('class="masthead"')) throw new Error('Missing page-fonts marker in ' + file);
      continue;
    }
    const $ = load(html);
    $('script,style,svg,pre,code').remove();
    const title = $('.identity,.nav,.story-head h1').text();
    let css = face('Masthead', await subset(bodoni, $('.masthead').text(), true), 700);
    css += await serif('Critical Serif', title, true);
    css += ".masthead{--display:'Masthead','Bodoni Moda','Times New Roman',serif}.nav,.identity,.story-head h1{--serif:'Critical Serif','Noto Serif SC Page','Noto Serif SC','Songti SC',SimSun,serif}";
    const heading = $('.archive-head h1,#about-title,.not-found h1');
    if (heading.length) {
      css += face('Critical Heading', await subset(zhuque, heading.text(), true), 400);
      css += ".archive-head h1,#about-title,.not-found h1{font-family:'Critical Heading','Zhuque Fangsong Headings','Zhuque Fangsong',var(--serif)}";
      if (heading.find('i').length) {
        css += face('Critical Italic', await subset(italic, heading.find('i').text(), true), 600, 'italic');
        css += ".archive-head h1 i,#about-title i{font-family:'Critical Italic','Cormorant Garamond',Georgia,serif}";
      }
    }
    if (css.length > 16 * 1024) logger.warn(`${file}: inline fonts ${css.length} bytes`);
    // 只从需要该字族的区域收集文字，排除已经内联的文章标题。
    const serifText = $([
      '.prose :is(h1,h2,h3,h4,h5,h6,strong,th)', '.topics a', '.archive-link', '.story-end',
      'main h3', '.section-topline a', '.filters', '.error-actions', '.intro p', '.links', 'dt', '.chapter h2',
    ].join(',')).text();
    css += await serif('Noto Serif SC Page', serifText + ($('.links').length ? '↗' : ''), false);
    const bodyText = $('.story,.profile,.resume,.archive,.archive-tools,.archive-head,#archive-search,.error-description,.featured-post p,main li p,#guestbook-panel').text();
    const body = await subset(lxgw, bodyText + '0123456789 次阅读 暂时无法加载留言，请稍后重试。');
    css += face('LXGW Neo XiHei Page', body, 400);
    const preload = $('.story').length ? `<link rel="preload" href="${body}" as="font" type="font/woff2" crossorigin>` : '';
    await writeFile(path, html.replace(marker, () => preload + '<style>' + css + '</style>'));
  }
}

export default function pageFonts() {
  return {
    name: 'page-fonts',
    hooks: { 'astro:build:done': ({ dir, logger }) => generate(fileURLToPath(dir), logger) },
  };
}

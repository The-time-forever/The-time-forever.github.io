import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from 'cheerio';
import { create } from 'fontkit';
import subsetFont from 'subset-font';

const marker = '<meta name="page-fonts" content="auto">';
const contentMarker = '<template data-content-fonts="auto"></template>';
const fontsource = 'node_modules/@fontsource/';
const unique = text => [...new Set(text.replace(/\s+/g, ' '))].sort().join('');

function face(name, url, weight, style = 'normal', range = '') {
  const display = url.startsWith('data:') ? 'block' : 'swap';
  const local = name === 'LXGW Neo XiHei Page' ? "local('LXGW Neo XiHei')," : '';
  return `@font-face{font-family:'${name}';font-weight:${weight};font-style:${style};font-display:${display};src:${local}url(${url}) format('woff2');${range}}`;
}

// 只将后文的汉字拆出，避免拆开拉丁字母后改变字距。
function splitText(text, opening, limit) {
  const used = new Set(text);
  const first = new Set();
  for (const c of opening) {
    if (used.has(c) && /\p{Script=Han}/u.test(c)) first.add(c);
    if (first.size === limit) break;
  }
  const chars = [...unique(text)];
  const rest = chars.filter(c => /\p{Script=Han}/u.test(c) && !first.has(c));
  if (rest.length < 32) return [text, ''];
  const later = new Set(rest);
  return [chars.filter(c => !later.has(c)).join(''), rest.join('')];
}

function rangeFor(text) {
  const codes = [...text].map(c => c.codePointAt(0).toString(16));
  return 'unicode-range:' + codes.map(code => 'U+' + code).join(',') + ';';
}

function without(text, excluded) {
  const skip = new Set(excluded);
  return [...unique(text)].filter(c => !skip.has(c)).join('');
}

function frequentHan(pages, early, late) {
  if (pages.length < 3) return '';
  const counts = new Map();
  for (const page of pages) {
    const opening = new Set(page[early]);
    for (const c of new Set(page[early] + page[late])) {
      if (!/\p{Script=Han}/u.test(c) || '已复制失败'.includes(c)) continue;
      const count = counts.get(c) ?? { total: 0, early: 0 };
      count.total++;
      if (opening.has(c)) count.early++;
      counts.set(c, count);
    }
  }
  return [...counts].filter(([, count]) =>
    count.total >= pages.length * 0.8 && count.early >= pages.length * 0.4
  ).map(([c]) => c).sort().join('');
}

async function generate(dir, logger) {
  const bodoni = await readFile(fontsource + 'bodoni-moda/files/bodoni-moda-latin-700-normal.woff2');
  const noto = await readFile(fontsource + 'noto-serif-sc/files/noto-serif-sc-chinese-simplified-700-normal.woff2');
  const lxgw = await readFile('src/assets/fonts/lxgw-neo-xihei.woff2');
  const zhuque = await readFile('src/assets/fonts/zhuque-fangsong-headings.woff2');
  const italic = await readFile(fontsource + 'cormorant-garamond/files/cormorant-garamond-latin-600-italic.woff2');
  const script = await readFile(fontsource + 'pinyon-script/files/pinyon-script-latin-400-normal.woff2');
  const mono = await readFile(fontsource + 'ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2');
  const signature = await readFile(fontsource + 'bodoni-moda/files/bodoni-moda-latin-800-normal.woff2');
  const numbers = await readFile(fontsource + 'bodoni-moda/files/bodoni-moda-latin-700-italic.woff2');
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
  async function serif(name, text, inline, range = '') {
    let css = face(name, await subset(noto, text, inline), 700, 'normal', range);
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

  function collect(html) {
    const $ = load(html);
    const code = $('pre,code').text();
    $('script,style,svg,pre,code').remove();
    const article = $('.story').length > 0;
    const title = $('.story-head h1').text();
    const masthead = $('.masthead').text();
    const nav = $('.identity,.nav').text();
    const accents = [
      ['Pinyon Script', script, 400, 'normal', $('.letterhead i').text()],
      ['Bodoni Moda', signature, 800, 'normal', $('.signature,.guestbook-header').text()],
      ['Bodoni Moda', numbers, 700, 'italic', $('.number,.year,.error-code').text()],
      ['Cormorant Garamond', italic, 600, 'italic', $('main i,.error-caption').text()],
      ['IBM Plex Mono', mono, 400, 'normal', code + '0123456789-+−#' + $('main time').text()],
      ['Zhuque Fangsong Headings', zhuque, 400, 'normal',
        $('.outline summary,.section-topline h2,.archive-head,.search-close,#archive-search label,#about-title,.not-found h1,.letterhead h2').text()],
    ];
    // 单独保留文章标题，避免长标题挤占正文首屏字形的名额。
    const serifText = $([
      '.prose :is(h1,h2,h3,h4,h5,h6,strong,th)', '.topics a', '.archive-link', '.story-end',
      'main h3', '.section-topline a', '.filters', '.error-actions', '.intro p', '.links', 'dt', '.chapter h2',
    ].join(',')).text();
    const intro = $('.prose').text().slice(0, 600);
    const lead = $('.topics,.byline,.outline,.archive-head,.archive-tools,.profile,.error-description').text()
      + intro + $('.entry,.featured-post,#articles li').slice(0, 7).text() + $('.resume').text().slice(0, 400);
    const serifLead = $('.topics a,.archive-link,.section-topline a,.filters,.intro p,.links,.error-actions').text()
      + intro + $('main h3,.chapter h2,dt').slice(0, 9).text();
    const [firstSerif, moreSerif] = splitText(serifText + ($('.links').length ? '↗' : ''), serifLead, 125);
    // 复制按钮由客户端创建，保留原页面字库对按钮文字的覆盖范围。
    const storyText = $('.story').text();
    const buttonText = code ? [...'已复制失败'].filter(c => storyText.includes(c)).join('') : '';
    // 排除已由标题、日期等其他字体绘制的文字。
    $('.story-head h1,.topics a,.outline summary,.archive-link,.story-end,.byline time,.outline nav span,'
      + '.prose :is(h1,h2,h3,h4,h5,h6,strong,th),.entry h3,.entry time,.archive-head h1,'
      + '.intro p,.school,.links,.chapter h2,dt,.letterhead,.guestbook-header').remove();
    const bodyText = $('.story,.profile,.resume,.archive,.archive-tools,.archive-head,#archive-search,.error-description,.featured-post p,main li p,#guestbook-panel').text();
    const [start, rest] = splitText(bodyText + buttonText + '0123456789 次阅读 暂时无法加载留言，请稍后重试。', lead, 330);
    return { article, title, masthead, nav, accents, firstSerif, moreSerif, start, rest, lead, serifLead };
  }

  const pages = [];
  for (const file of await readdir(dir, { recursive: true })) {
    if (!file.endsWith('.html')) continue;
    const path = join(dir, file);
    const html = await readFile(path, 'utf8');
    if (!html.includes(marker)) {
      if (html.includes('class="masthead"')) throw new Error('Missing page-fonts marker in ' + file);
      continue;
    }
    if (!html.includes(contentMarker)) throw new Error('Missing content font slot in ' + file);
    pages.push({ path, file, ...collect(html) });
  }

  // 只共享在多数文章中使用且常在首屏出现的字，避免把整站字库发给每位访客。
  const articles = pages.filter(page => page.article);
  const sharedBody = frequentHan(articles, 'start', 'rest');
  const sharedSerif = frequentHan(articles, 'firstSerif', 'moreSerif');
  // 共享字表使用较长的开头统计，单页只把靠前的字形内嵌到阻塞渲染的 CSS。
  for (const page of articles) {
    [page.start, page.rest] = splitText(page.start + page.rest, page.lead, 140);
    [page.firstSerif, page.moreSerif] = splitText(page.firstSerif + page.moreSerif, page.serifLead, 55);
  }
  let reading = '';
  if (sharedBody) reading += face('LXGW Neo XiHei Page', await subset(lxgw, sharedBody, true), 400, 'normal', rangeFor(sharedBody));
  if (sharedSerif) reading += await serif('Noto Serif SC Page', sharedSerif, true, rangeFor(sharedSerif));

  const sheets = new Set();
  async function stylesheet(kind, css) {
    if (!css) return '';
    const hash = createHash('sha256').update(css).digest('hex').slice(0, 16);
    const url = `/_astro/fonts-${kind}-${hash}.css`;
    if (!sheets.has(url)) {
      await writeFile(join(dir, url), css);
      sheets.add(url);
    }
    return url;
  }

  const readingUrl = await stylesheet('reading', reading);
  for (const page of pages) {
    const { path, file, article, masthead, nav, title, accents } = page;
    let site = face('Masthead', await subset(bodoni, masthead, true), 700);
    site += await serif('Critical Serif', nav, true);
    site += ".masthead{--display:'Masthead','Bodoni Moda','Times New Roman',serif}.nav,.identity{--serif:'Critical Serif','Noto Serif SC Page','Noto Serif SC','Songti SC',SimSun,serif}";
    let content = '';
    for (const [family, source, weight, style, text] of accents) {
      if (!text.trim()) continue;
      const rule = face(family, await subset(source, text, true), weight, style);
      if (source === script || source === signature) site += rule;
      else content += rule;
    }

    // 标题与正文小标题共用同一字族。先去掉共享字，再去掉首屏已覆盖的字。
    const body = article ? sharedBody : '';
    const headings = article ? sharedSerif : '';
    const first = without(page.firstSerif + title, headings);
    const later = without(page.moreSerif, headings + title);
    const start = without(page.start, body);
    const rest = without(page.rest, body);
    if (first) content += await serif('Noto Serif SC Page', first, true);
    if (later) content += await serif('Noto Serif SC Page', later, false, rangeFor(later));
    content += face('LXGW Neo XiHei Page', await subset(lxgw, start, true), 400);
    if (rest) content += face('LXGW Neo XiHei Page', await subset(lxgw, rest), 400, 'normal', rangeFor(rest));

    if (content.length > 160 * 1024) logger.warn(`${file}: font CSS exceeds 160 KiB`);
    // 同字族后声明的 unicode-range 优先，公共字形放在页面默认字形之后。
    const siteUrl = await stylesheet('site', site);
    const urls = [await stylesheet('page', content)];
    if (article && readingUrl) urls.push(readingUrl);
    const preload = urls.map(url => `<link rel="preload" as="style" href="${url}">`).join('');
    const links = urls.map(url => `<link rel="stylesheet" href="${url}">`).join('');
    const html = await readFile(path, 'utf8');
    await writeFile(path, html
      .replace(marker, `<link rel="stylesheet" href="${siteUrl}">${preload}`)
      .replace(contentMarker, links));
  }
}

export default function pageFonts() {
  return {
    name: 'page-fonts',
    hooks: { 'astro:build:done': ({ dir, logger }) => generate(fileURLToPath(dir), logger) },
  };
}

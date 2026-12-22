import { defineConfig } from 'astro/config';
import { fileURLToPath } from 'node:url';
import sitemap from '@astrojs/sitemap';
import { unified } from '@astrojs/markdown-remark';
import remarkToc from 'remark-toc';
import remarkSlug from 'remark-slug';
import remarkMath from 'remark-math';
import kramdownToc from './src/utils/remark-kramdown-toc.ts';
import remarkMathPassthrough from './src/utils/remark-math-passthrough.ts';

// 对第三方字体包的 CSS 统一使用 optional，避免字体后到时替换回退字体。
function optionalFontDisplay() {
  const fontCssPackages = [
    '/node_modules/@fontsource/',
    '/node_modules/@free-fonts/zhuque-fangsong/',
    '/node_modules/cn-fontsource-lxgw-neo-xi-hei-regular/',
  ];

  return {
    name: 'optional-font-display',
    enforce: 'pre',
    transform(code, id) {
      const file = id.replace(/\\/g, '/').split('?')[0];
      if (!file.endsWith('.css') || !fontCssPackages.some(prefix => file.includes(prefix))) {
        return null;
      }

      let css = code;
      if (/font-display\s*:/.test(css)) {
        css = css.replace(/font-display\s*:\s*[a-z-]+/gi, 'font-display: optional');
      } else {
        css = css.replace(/@font-face\s*\{/gi, '@font-face {font-display: optional;');
      }

      // 只保留 woff2，避免构建产物和声明中携带不会请求的 woff 回退。
      css = css.replace(
        /(url\([^)]+\.woff2\)\s*format\(['"]woff2['"]\))\s*,\s*url\([^)]+\.woff\)\s*format\(['"]woff['"]\)/gi,
        '$1'
      );

      return { code: css, map: null };
    },
  };
}

// https://astro.build/config
export default defineConfig({
  site: 'https://the-time-forever.github.io',
  integrations: [sitemap()],
  markdown: {
    processor: unified({
      remarkPlugins: [
        remarkMath,
        remarkMathPassthrough,
        remarkSlug,
        kramdownToc,
        [remarkToc, { heading: '目录', tight: true, ordered: false }],
      ],
    }),
    shikiConfig: {
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
    },
  },
  vite: {
    plugins: [optionalFontDisplay()],
    build: {
      // 字体文件保持独立请求，避免 base64 内联膨胀渲染阻塞 CSS。
      assetsInlineLimit: 0,
    },
    resolve: {
      alias: {
        // picomatch is CommonJS, but Astro loads content collections in an ESM-only runner.
        picomatch: fileURLToPath(new URL('./src/utils/picomatch-compat.mjs', import.meta.url)),
      },
    },
  },
});

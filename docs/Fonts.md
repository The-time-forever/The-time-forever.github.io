# 字体构建与检查

正常发文只需运行 `npm run build`。生产构建由 [page-fonts.mjs](../scripts/page-fonts.mjs) 在 Astro 输出 HTML 后处理，自动读取站名、导航、文章标题、各级标题、正文及列表文字。新增文章、修改标题或更换永久链接都无需维护页面清单。开发服务器直接使用依赖里的字体分片，测量首屏请用生产构建。

- 站名和中文导航分别取自 Bodoni Moda 700、Noto Serif SC 700。文章标题与导航共用内联子集。归档、关于、404 的固定标题沿用朱雀仿宋，英文副标题沿用 Cormorant Garamond。
- 文章页预加载一个霞鹜新晰黑正文子集。其余外部字体沿用 swap。内联字体样式超过 16 KiB 时构建会提示，保留完整标题。
- 新增使用自定义字体的组件时检查脚本里的文字选择器。CSS 伪元素、客户端插入的文字需要单独纳入字符集。字体源本身没有的字符继续走页面的字体回退链。
- 页面相关的 WOFF2 只写入 dist/_astro，文件名随内容变化。旧的 public/assets/fonts 和 src/data/page-fonts.json 已退出构建。
- [霞鹜新晰黑](https://github.com/lxgw/LxgwNeoXiHei) 的本地构建源来自 cn-fontsource-lxgw-neo-xi-hei-regular 1.0.1 的 199 个分片，字体版本 1.007。升级字库时，安装 fonttools 和 brotli 后运行 `python scripts/merge_lxgw.py`，再检查生成的源文件。日常构建和部署无需 Python 字体工具。

## 验证

运行 `node --test scripts/tests/page-fonts.test.mjs`，检查新页面和标题修改后生成的字形。运行 `npm run build` 和 `npm run preview`，用浏览器禁用缓存并限速，对比首次内容绘制和字体加载时间。检查窄屏目录初始折叠、宽屏目录展开和跨断点切换。测量体积时将压缩后的 HTML 和实际下载的字体一起统计。

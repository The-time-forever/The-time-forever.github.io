# 字体构建与检查

正常发文只需运行 `npm run build`。生产构建由 [page-fonts.mjs](../scripts/page-fonts.mjs) 在 Astro 输出 HTML 后处理，自动读取站名、导航、文章标题、各级标题、正文及列表文字。新增文章、修改标题或更换永久链接都无需维护页面清单。开发服务器直接使用依赖里的字体分片，测量首屏请用生产构建。

- 首屏 WOFF2 以数据 URL 放入带内容哈希的 CSS。全站复用 `fonts-site-*.css` 中的站名、导航、页脚签名和留言板英文标题。每页的 `fonts-page-*.css` 包含标题、正文开头和装饰字形。归档、关于、404 的固定标题沿用朱雀仿宋，英文副标题沿用 Cormorant Garamond。
- 至少有三篇文章时，按字体统计汉字在不同文章中的覆盖率。正文或小标题中出现率达到 80%、且首屏出现率达到 40% 的汉字进入文章共享的 `fonts-reading-*.css`。构建时从页面子集剔除这些字形。阅读样式表最后声明，以便其 unicode-range 优先匹配。新增文章可能改变共享字表及资源地址。
- 页头应用全站样式表，同时预加载页面和阅读样式表。[ContentFonts.astro](../src/components/ContentFonts.astro) 在页眉后、首页大图后应用已预加载的样式，并开始解码首屏字体。网络慢时页眉可以先显示，正文会等样式表到达。每个使用 BaseLayout 的生产页面都要提供一次这个组件。
- 共享字表按文章开头 600 个字符、目录和页面组件估算，使用 330 个正文汉字和 125 个衬线汉字的上限。统计完成后，文章页按相同阅读顺序以 140 和 55 为上限重新分片，从各分片移除共享字形。其他页面保留原上限。文章标题另行完整收集。剩余不足 32 个汉字时一并嵌入样式表。拉丁字母留在同一子集，避免拆开字距调整。
- 其余汉字通过 unicode-range 选择外部 WOFF2，沿用 swap。深链接、超长目录或快速滚动时可能在下载完成前看到回退字体。页面字体 CSS 超过 160 KiB 时构建会提示。
- 新增使用自定义字体的组件时检查脚本里的文字选择器。CSS 伪元素、客户端插入的文字需要单独纳入字符集。字体源本身没有的字符继续走页面的字体回退链。
- 页面相关的 WOFF2 只写入 dist/_astro，文件名随内容变化。旧的 public/assets/fonts 和 src/data/page-fonts.json 已退出构建。
- [霞鹜新晰黑](https://github.com/lxgw/LxgwNeoXiHei) 的本地构建源来自 cn-fontsource-lxgw-neo-xi-hei-regular 1.0.1 的 199 个分片，字体版本 1.007。升级字库时，安装 fonttools 和 brotli 后运行 `python scripts/merge_lxgw.py`，再检查生成的源文件。日常构建和部署无需 Python 字体工具。

## 验证

运行 `node --test scripts/tests/page-fonts.test.mjs`，检查新页面、改标题、长文分片和装饰字形。运行 `npm run build` 和 `npm run preview`，用浏览器禁用缓存并限速，对比首次内容绘制和字体加载时间。检查窄屏目录初始折叠、宽屏目录展开和跨断点切换。跨页测试时开启缓存，在同一浏览器上下文依次访问首页、归档和两篇不同文章。第二篇文章应复用全站和阅读样式表。核对服务器请求记录和浏览器缓存命中，统计压缩后的 HTML、实际传输的字体 CSS 及外部 WOFF2。首次内容绘制和正文字体就绪应分开记录。

检查换字时，可分别延迟字体 CSS 和外部 WOFF2 请求，分别在请求完成前和 document.fonts.ready 之后用 Chrome DevTools Protocol 的 Page.captureScreenshot 截取相同视口，屏蔽随时间变化的画布。部分截图工具默认等待字体就绪，可能遗漏回退字体。

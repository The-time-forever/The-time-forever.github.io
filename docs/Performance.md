# 博客性能监测与预算

日常改动先运行生产构建，再检查手机端阅读和跨页缓存。调整脚本、字体或图片加载策略时，追加弱网测试。历次改动、对照数据和视觉验收见[性能优化记录](PerformanceHistory.md)。

## 触发方式

| 入口 | 覆盖范围 | 失败处理 |
| --- | --- | --- |
| `npm run build` | Astro 构建完成后自动执行 `npm run perf:assets`，逐个检查 dist 下的 HTML 和直接引用的同源资源 | 超预算返回非零退出码。月历更新脚本的构建失败回滚机制继续生效 |
| `npm run perf:check` | 8 个手机入口各冷启动 1 次，再走 5 步连续访问 | [部署工作流](../.github/workflows/deploy.yml) 在 PR、main 推送和手动部署时运行，失败会阻止 Pages 发布 |
| `npm run perf:monitor` | 8 个入口各独立弱网冷启动 3 次，另走 1 轮弱网连续访问 | [每周监测](../.github/workflows/performance.yml) 每周一 03:37 UTC（北京时间 11:37）运行，也可手动触发。仅测试，无部署权限 |

本地先用 Node 24 和 `npm ci` 安装锁定依赖。浏览器检查与图表预渲染使用系统 Chrome。下面两个浏览器命令会自动在回环地址开启临时端口，测试完成后关闭。若只验证已构建的文件，可跳过第一行。

```powershell
npm run build
npm run perf:check
npm run perf:monitor
node --test scripts/tests/performance.test.mjs scripts/tests/page-fonts.test.mjs
```

在 GitHub Actions 的运行摘要中查看峰值、页面中位数、告警和失败项。部署检查报告保留 30 天，每周弱网报告保留 90 天。下载不同提交的报告，对比相同模式、同一页的 summary 和 cold。报告包含浏览器版本和配置。本地 JSON 写在忽略目录 `.astro/performance/`，同名文件每次覆盖，需留档时另存。

- `asset-budget.json` 记录每个 HTML 的直接引用体积。
- `mobile-budget.json` 和 `weak-network.json` 包含冷启动详情、连续访问记录、浏览器资源时间条目中的字节数、服务端请求路径以及失败和告警列表。
- [早期评估脚本](PerformanceHistory.md#4-复测与持续跟踪)保留桌面与移动端对比用途。它会通过 Playwright 路由拦截外部请求，单独打开的页面无法验证跨页缓存。

## 判定标准

预算、样本路径、固定基线和弱网参数集中在 [performance.json](../scripts/performance.json)。大小按 1 KiB = 1,024 字节计算。脚本用原始字节比较，显示时四舍五入。静态检查统计每个 HTML 直接引用的本地文件，同页相同 URL 去重。资源表不含延迟请求和响应式候选图片，浏览器检查另行统计实际选中的资源。

| 单个文档的检查项 | 2026-12-23 构建峰值（27 份 HTML） KiB | 上限 KiB |
| --- | ---: | ---: |
| HTML | 161.0 | 200 |
| 字体 CSS | 117.9 | 150 |
| 其他 CSS | 17.1 | 48 |
| 直接引用的普通脚本 | 21.7 | 64 |
| MathJax | 1,239.1 | 2,150 |
| 标签页图标 | 5.7 | 12 |

**阻断条件**包括静态或浏览器资源超限、样本缺失、关键绘制指标缺失、整页横向溢出、同源 HTTP 错误、未捕获页面异常、图表或公式加载超时、默认标签提前请求教程截图、客户端加载 Mermaid 大库，以及关键共享资源的缓存检查失败。若 CI 意外加载 Mermaid 大库，先检查构建日志中的 Chrome 启动信息。

**提示条件**包括相对固定基线的资源增长超过 15%、LCP 超过 2,500 ms、采样窗口的无输入布局偏移累计超过 0.1 或最长任务超过 100 ms。时间指标受硬件与调度影响，先对照原始样本再判断。变更文章链接时同步维护样本路径。预算和基线分别维护，只有确认内容变化合理并复测后再修改基线，以便发现多次小幅增长。

## 采样与缓存口径

[测试服务器](../scripts/performance-server.mjs) 仅提供 dist 内的静态文件。HTML 使用 no-store，其他资源缓存 600 秒。HTML、CSS、JS、SVG 使用 gzip。通过测试响应头限制外部请求，保留浏览器原生缓存，避免向访问统计写入测试流量。该策略只作用于实验环境，GitHub Pages 的实际响应头、第三方耗时及真实访客体验需要另测。

[浏览器测试](../scripts/performance-lab.mjs) 使用 390 × 844、DPR 2。弱网组下行 4 Mbps、上行 1 Mbps、延迟参数 150 ms，CPU 速度降为约四分之一。每次冷启动都使用新的浏览器上下文。等待页面加载、字体就绪、公式或图表出现以及网络空闲后再采样。数学页冷启动等待首轮排版，再单独检查文末跳转。

资源预算使用 decodedBodySize 合计。传输量使用浏览器 transferSize 合计，含浏览器估算的协议开销。连续访问在同一标签页通过导航打开各 URL，最后重新导航至第一篇文章，不使用浏览器后退。缓存命中要求前序存在同一 URL 的请求，本页获得非空资源、传输量为零，且服务端未再收到该 URL 的请求。每次跨页核对全站字体 CSS、公共排版 CSS 和主题脚本，文章之间再核对阅读字体 CSS 与正文 CSS，重访时检查页面专属字体 CSS。

## 图表和公式的构建检查

- [Mermaid](../scripts/diagrams.mjs) 在构建时生成亮色和暗色 SVG。若日志提示回退到浏览器渲染，检查系统 Chrome，重新构建后在两种主题下滚动查看图表。
- [MathJax](../scripts/mathjax.mjs) 收集全站公式使用的 SVG 字形，逐篇比对精简前后的公式 DOM 和路径。缺少 Chrome 或比对失败时使用原版，数学页资源增长可能触发告警。原版保留在发布目录，评估下载成本时查看浏览器实际请求。
- 字体更新后按[字体说明](Fonts.md)检查共享字形和页面子集。

## MathJax 专项复测

在同一生产构建上依次运行以下命令。

```powershell
node scripts/check-math.mjs
node scripts/bench-mathjax.mjs
npm run perf:check -- --math
npm run perf:monitor -- --math
```

[功能检查](../scripts/check-math.mjs) 自动发现构建后的数学文章，在本机 Chrome 中检查跳转、打印、查找、宽度与完整排版。两个专项性能命令只测复变函数样本，各运行 3 次，不执行跨页缓存流程。结果写入 `.astro/performance/math-mobile-budget.json` 和 `.astro/performance/math-weak-network.json`。常规部署检查和每周弱网监测也会采集初始公式数与跳转延迟。历史报告中的 mathDone 对应全文完成时间，当前 mathInitial 对应首轮完成时间，mathJump 单独记录文末目标的排版等待。

独立启动测试写入 `math-engine.json`，用于区分引擎启动与页面下载、排版耗时。对照样例见[MathJax 组件精简](PerformanceHistory.md#10-mathjax-组件精简)。

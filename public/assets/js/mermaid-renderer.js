// 两套主题配置：与文章的象牙白和朱砂色协调。
        window.mermaidConfigs = {
            dark: {
                theme: 'dark',
                themeVariables: {
                    // 主要颜色 - 使用浅朱砂色
                    primaryColor: '#f08b76',
                    primaryTextColor: '#f1ebe1',
                    primaryBorderColor: '#ef927f',

                    // 次要颜色 - 使用深色但不太暗
                    secondaryColor: '#413832',
                    secondaryTextColor: '#f1ebe1',
                    secondaryBorderColor: '#f08b76',

                    // 第三颜色
                    tertiaryColor: '#28221f',
                    tertiaryTextColor: '#f1ebe1',
                    tertiaryBorderColor: '#f08b76',

                    // 线条颜色
                    lineColor: '#ef927f',

                    // 文字颜色 - 使用暖白色
                    textColor: '#f1ebe1',
                    mainBkg: '#302a26',

                    // Git 图表特定颜色
                    git0: '#f08b76',
                    git1: '#7c4dff',
                    git2: '#ff6b6b',
                    git3: '#4ecdc4',
                    git4: '#ffd93d',
                    git5: '#95e1d3',
                    git6: '#f38181',
                    git7: '#aa96da',

                    // Git 分支名称文字颜色（gitInv 控制分支名称标签的文字颜色）
                    gitInv0: '#000000',
                    gitInv1: '#000000',
                    gitInv2: '#000000',
                    gitInv3: '#000000',
                    gitInv4: '#000000',
                    gitInv5: '#000000',
                    gitInv6: '#000000',
                    gitInv7: '#000000',

                    // 提交点颜色 - 使用黑色文字以便在亮色背景上显示
                    commitLabelColor: '#000000',
                    commitLabelBackground: '#f08b76',
                    commitLabelFontSize: '14px',

                    // 标签颜色 - 使用黑色文字
                    tagLabelColor: '#000000',
                    tagLabelBackground: '#f08b76',
                    tagLabelBorder: '#ef927f',
                    tagLabelFontSize: '12px',

                    // Git 标签文字颜色（确保所有标签都是黑色）
                    gitTagLabelColor: '#000000',
                    gitTagLabelBackground: '#f08b76',
                    gitTagLabelBorder: '#ef927f',

                    // 分支标签颜色
                    gitBranchLabel0: '#000000',
                    gitBranchLabel1: '#000000',
                    gitBranchLabel2: '#000000',
                    gitBranchLabel3: '#000000',
                    gitBranchLabel4: '#000000',
                    gitBranchLabel5: '#000000',
                    gitBranchLabel6: '#000000',
                    gitBranchLabel7: '#000000',

                    // 节点颜色
                    nodeBorder: '#ef927f',
                    nodeTextColor: '#f1ebe1',

                    // 边框和背景
                    clusterBkg: '#302a26',
                    clusterBorder: '#f08b76',

                    // 标题颜色
                    titleColor: '#f1ebe1',

                    // 边缘标签
                    edgeLabelBackground: '#302a26',

                    // 活动状态
                    activeTaskBkgColor: '#f08b76',
                    activeTaskBorderColor: '#ef927f',

                    // 网格颜色
                    gridColor: '#333333',

                    // 序列图颜色
                    actorBorder: '#ef927f',
                    actorBkg: '#302a26',
                    actorTextColor: '#f1ebe1',
                    actorLineColor: '#f08b76',
                    signalColor: '#f1ebe1',
                    signalTextColor: '#f1ebe1',
                    labelBoxBkgColor: '#302a26',
                    labelBoxBorderColor: '#ef927f',
                    labelTextColor: '#f1ebe1',
                    loopTextColor: '#f1ebe1',
                    noteBorderColor: '#ef927f',
                    noteBkgColor: '#302a26',
                    noteTextColor: '#f1ebe1',
                    activationBorderColor: '#ef927f',
                    activationBkgColor: '#413832',
                    sequenceNumberColor: '#f1ebe1'
                }
            },
            light: {
                theme: 'default',
                themeVariables: {
                    primaryColor: '#f4e9e0',
                    primaryTextColor: '#201d1b',
                    primaryBorderColor: '#a63828',
                    secondaryColor: '#eeebe4',
                    secondaryTextColor: '#2b2b2b',
                    secondaryBorderColor: '#847468',
                    tertiaryColor: '#f4f4f2',
                    tertiaryTextColor: '#2b2b2b',
                    tertiaryBorderColor: '#c9c9c4',
                    lineColor: '#a63828',
                    textColor: '#2b2b2b',
                    mainBkg: '#f4e9e0',
                    nodeBorder: '#a63828',
                    nodeTextColor: '#201d1b',
                    clusterBkg: '#f0efec',
                    clusterBorder: '#a63828',
                    titleColor: '#1a1a1a',
                    edgeLabelBackground: '#f8f6f0',
                    actorBorder: '#a63828',
                    actorBkg: '#f4e9e0',
                    actorTextColor: '#201d1b',
                    actorLineColor: '#a63828',
                    signalColor: '#2b2b2b',
                    signalTextColor: '#2b2b2b',
                    labelBoxBkgColor: '#f4e9e0',
                    labelBoxBorderColor: '#a63828',
                    labelTextColor: '#2b2b2b',
                    loopTextColor: '#2b2b2b',
                    noteBorderColor: '#a63828',
                    noteBkgColor: '#fff8e6',
                    noteTextColor: '#2b2b2b',
                    activationBorderColor: '#a63828',
                    activationBkgColor: '#ecdcd1',
                    sequenceNumberColor: '#f1ebe1',
                    git0: '#a63828',
                    git1: '#7c4dff',
                    git2: '#d1495b',
                    git3: '#2a9d8f',
                    git4: '#e9c46a',
                    git5: '#457b9d',
                    git6: '#e76f51',
                    git7: '#6d597a'
                }
            }
        };

        // 按当前主题渲染 / 重渲染所有 Mermaid 图（初次渲染与切换时都调用）
        window.renderMermaidForTheme = function (theme) {
            if (typeof mermaid === 'undefined') return;
            var cfg = window.mermaidConfigs[theme] || window.mermaidConfigs.dark;
            mermaid.initialize({
                startOnLoad: false,
                securityLevel: 'strict',
                theme: cfg.theme,
                themeVariables: cfg.themeVariables
            });
            var nodes = document.querySelectorAll('.mermaid');
            nodes.forEach(function (node) {
                var src = node.getAttribute('data-src');
                if (src === null) {
                    // 首次：把源码存入 data-src，供后续切换重渲染
                    src = node.textContent;
                    node.setAttribute('data-src', src);
                }
                node.removeAttribute('data-processed');
                node.textContent = src;
            });
            if (nodes.length) {
                mermaid.init(undefined, nodes);
            }
        };

document.addEventListener('DOMContentLoaded', function() {
            const diagrams = document.querySelectorAll('.mermaid[data-light][data-dark]');
            if (diagrams.length) {
                const nearby = new Set();
                async function show(node, theme) {
                    const url = node.dataset[theme];
                    if (node.dataset.requested === url) return;
                    node.dataset.requested = url;
                    try {
                        const response = await fetch(url, { mode: 'same-origin' });
                        if (!response.ok) throw Error(response.status);
                        const svg = await response.text();
                        if (node.dataset.requested !== url) return;
                        if (!svg.startsWith('<svg ')) throw Error('Invalid diagram');
                        node.innerHTML = svg;
                    } catch {
                        if (node.dataset.requested !== url) return;
                        delete node.dataset.requested;
                        const image = new Image();
                        image.alt = '图表加载失败';
                        image.src = url;
                        node.replaceChildren(image);
                    }
                }
                const currentTheme = () => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
                window.renderMermaidForTheme = theme => nearby.forEach(node => show(node, theme));
                // 打印时也要包含尚未滚动到的图。
                window.addEventListener('beforeprint', () => {
                    diagrams.forEach(node => show(node, currentTheme()));
                });
                if ('IntersectionObserver' in window) {
                    const observer = new IntersectionObserver(entries => {
                        for (const { target, isIntersecting } of entries) {
                            if (isIntersecting) {
                                nearby.add(target);
                                show(target, currentTheme());
                            } else nearby.delete(target);
                        }
                    }, { rootMargin: '600px' });
                    diagrams.forEach(node => observer.observe(node));
                } else {
                    diagrams.forEach(node => nearby.add(node));
                    window.renderMermaidForTheme(currentTheme());
                }
                return;
            }
            // 同时兼容原始 Markdown 输出和 Shiki 的 pre[data-language="mermaid"] 输出。
            document.querySelectorAll('pre code.language-mermaid, pre[data-language="mermaid"] > code').forEach(function(block) {
                const code = block.textContent;
                const mermaidDiv = document.createElement('div');
                mermaidDiv.className = 'mermaid';
                mermaidDiv.setAttribute('data-src', code); // 存源码供主题切换重渲染
                mermaidDiv.textContent = code;
                block.parentElement.replaceWith(mermaidDiv);
            });

            var mermaidNodes = document.querySelectorAll('.mermaid');
            if (!mermaidNodes.length) return;

            // Mermaid 库懒加载：图进入视口时才加载 mermaid.min.js（约 2.8MB）
            var mermaidLoaded = false;
            function loadMermaid() {
                if (mermaidLoaded) return;
                mermaidLoaded = true;
                var s = document.createElement('script');
                s.src = '/assets/js/mermaid.min.js';
                s.onload = function() {
                    var theme = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
                    if (typeof window.renderMermaidForTheme === 'function') {
                        window.renderMermaidForTheme(theme);
                    }
                };
                document.body.appendChild(s);
            }

            if ('IntersectionObserver' in window) {
                var io = new IntersectionObserver(function(entries) {
                    entries.forEach(function(entry) {
                        if (entry.isIntersecting) {
                            io.disconnect();
                            loadMermaid();
                        }
                    });
                }, { rootMargin: '200px' });
                mermaidNodes.forEach(function(n) { io.observe(n); });
            } else {
                // 回退：无 IntersectionObserver 时直接加载
                loadMermaid();
            }
        });

---
title: "当模型离开熟悉的 Harness"
date: 2026-08-29
author: Adam
featured: true
description: 从 Pi 编辑工具里多出来的一个字段说起，看看同一个模型换套工具为何会多花约 40 倍的 token，以及怎样检验模型对熟悉接口的依赖。
permalink: /posts/2026/08/29/harness-overfit-llms/
categories: [技术]
tags: [Agent Harness, Harness Overfitting, 智能体评测]
---
要替换的旧代码找对了，新代码也写对了，结果模型临提交时又往编辑请求里添了一行 `oldText2: ""`，整个请求被 Pi 拒了。

读 Armin Ronacher 的复盘 [1]，我觉得最离谱的是，早在 Claude Opus 4.5 那会儿，模型用起 Pi 的编辑工具就已经很顺手了。到了 Opus 4.8 和 Sonnet 5，反倒开始往里塞一些压根没定义过的字段。

比如要把 `A` 改成 `B`，Claude Code 用一对字段就能表示这次替换。Pi 支持一次改好几处，所以把每一对文本放进 `edits` 数组。省略文件路径，两边的写法大致如下。

![左边是 Claude Code 的 old_string 和 new_string，右边是 Pi 的 edits 数组，其中多出来的 oldText2 会导致校验失败。](/post-images/2026-08-29-harness-overfit-llms/schema.webp)

右图里的 `oldText2` 哪怕留空也过不了校验。多写一个字段，整次编辑白做。

偏偏这个问题还很难复现。Ronacher 新开会话让模型改文件，怎么试都没事，直到拿到一段用户读文件、排查问题、准备改多行代码的会话记录，让 Opus 4.8 接着往下做，才抓到了这个错误 [1]。

在那段会话里，大约五次就有一次出错。光是把历史里的思考记录去掉，出错频率就降了一半。开启严格工具调用后，他在这组测试里一次也没再碰到。

整篇复盘里最值钱的，恐怕就是那段聊天记录。

## 模型能看到什么？

比如模型要读一份两万行的日志。工具可以把整份日志塞回对话，也可以只给它看末尾两百行，顺便告诉它怎么往前翻。

全塞进去，接下来十几轮对话可能都得带着这两万行日志。只给末尾两百行倒是省了，可程序崩溃时刷了满屏的报错，最早那条异常说不定刚好被截在外面。

决定这些事情的那层软件，通常叫作 **agent harness** [6]。它向模型介绍可用的工具，检查调用参数和权限，在工作区执行操作，再把结果交给模型。对话太长时该保留什么，命令超时后是否重试，什么时候停下来跑测试，也都可以由它决定。

同样是那行 `oldText2`，harness 顺手把它滤掉，下一轮模型就能看到“文件已修改”，接着去跑测试。换成 Pi，模型收到的是一条报错，得先弄明白自己哪儿填错了。第一步输出一模一样，到了第二步，连要做的事都变了。

## 多过了一题，用量差了四十倍

Vats 和 Golev 让两个模型分别搭配 Goose、OpenCode 和 OpenHands-SDK，做同一批 50 道 Terminal-Bench Pro 任务。六种组合各跑一遍，共 300 次试验 [3]。

研究人员统一了任务指令、系统提示词、测试套件和沙箱，每次运行限时 900 秒。各套工具保留了自己的上下文加载和执行方式。Goose 和 OpenHands-SDK 还设了 40 轮上限，评测系统接入 OpenCode 时没有对应的轮数选项。

![每组各做 50 题。Qwen 3.6 Plus 搭配 Goose、OpenCode、OpenHands-SDK 分别通过 24、25、25 题，MiniMax M2.5 分别通过 19、23、23 题。](/post-images/2026-08-29-harness-overfit-llms/matrix.webp)

左边这列看着挺平淡。Qwen 3.6 Plus 用 Goose 做对了 24 题，换成 OpenCode，多做对了一题。真正让我停下来的是论文表 3 里的用量，**同样是 Qwen，每通过一题，Goose 用了不到 3 万个 token，OpenCode 用了 114 万多个。**

| 模型与工具 | 通过率 | 每通过一题的 token 消耗 |
| --- | ---: | ---: |
| Qwen 3.6 Plus · Goose | 48% | 28,142 |
| Qwen 3.6 Plus · OpenHands-SDK | 50% | 841,201 |
| Qwen 3.6 Plus · OpenCode | 50% | 1,147,740 |
| MiniMax M2.5 · Goose | 38% | 36,950 |
| MiniMax M2.5 · OpenHands-SDK | 46% | 843,286 |
| MiniMax M2.5 · OpenCode | 46% | 1,546,977 |

这里算的是平摊到每道通过题目上的用量。把一组 50 次试验消耗的 token 全加起来，连跑满 900 秒最后超时的也算上，再除以通过的题数。按这个算法，OpenCode 在 Qwen 上的用量是 Goose 的 40.8 倍 [3，表 2、表 3]。

我看到 40.8 倍的第一反应是，OpenCode 怕是比 Goose 多绕了几十轮。结果往旁边一看，论文正好把平均轮数也列出来了，OpenCode 21.71 轮，Goose 17.96 轮。

**差了不到四轮。** 光数轮次，解释不了这么大的差距。更值得翻的是每轮发给模型的上下文，尤其是工具一次返回了多少内容，下一轮又原样带回去多少。可惜各家对“一轮”的定义有出入，Goose 也只给了 token 总量，连输入和输出都没分开 [3]。

至于多做对的那一题，我倒没那么在意。按同一道题配对比较，用 Goose 的通过率减去 OpenCode 的，Qwen 差了 −2 个百分点，95% 置信区间为 [−12, 8]。MiniMax 差了 −8 个百分点，区间为 [−18, 0]。两个区间都包含零，拿这 50 道题给几套工具排个名，依据太弱了。

### 同样是卡住，算哪种失败？

Goose 栽在推理上的次数较多，OpenHands-SDK 经常没通过验证或用完了轮数，OpenCode 则更常超时或卡住 [3]。这里有个挺微妙的地方，同一个模型反复试着改一行代码，试到第 40 轮被叫停，统计表上就记成“耗尽轮数”。放着它一直试到 900 秒，就成了“超时”。

比起最后贴了哪个标签，我更关心操作的先后顺序。比如一句“测试已经通过”，只要看一眼时间戳，发现最后一次改代码是在跑完测试之后，这句话就没那么让人放心了。

Yao 等人在 Harness-Bench 中收集了 106 个任务的 5,194 条执行轨迹 [4]。他们把这类推理和实际执行状态脱节的现象称为**执行对齐失败**。要查清上面的例子，得把测试输出、文件修改和模型下结论的时间放在一起看。

## 聊到一半换模型

在 Cursor 团队的实践里，OpenAI 的模型更习惯用补丁描述文件修改，Anthropic 的模型更习惯直接给出替换前后的字符串。换成不熟悉的编辑方式，模型往往要花更多 token 推理，出错也更频繁 [5]。

Bustamante 把模型和运行环境的匹配程度称为 **Model-Harness Fit** [2]。Cursor 团队还碰到一个更棘手的问题，工具可以跟着模型一起换，旧对话可还在那儿。

比如前一个模型刚用补丁改了三个文件，换完模型，工具列表里只剩字符串替换，可往上翻几屏，明明白白摆着三个调用补丁工具的成功示例。等于一边告诉模型有哪些工具能用，一边又连着教了它三遍怎么用一个已经下线的工具。

所以 Cursor 切换模型时连工具和提示词一起换，还得专门提醒接手的模型，历史记录里的哪些工具已经不能用了 [5]。

### 一个被悄悄修好的错误

再看 Pi 多出来的那个 `oldText2`。Ronacher 观察到，Claude Code 的编辑工具会过滤掉意料之外的字段。他由此提出了一个有关强化学习的猜想 [1]。

训练时，模型多写了一个字段，工具顺手删掉，文件照改，测试照过。只要奖励看的是任务最终有没有完成，这次调用就和规规矩矩填参数拿一样的分。**多写那个字段，模型一点亏都没吃。**

换成严格校验，第一次请求就会被退回来，模型得照着报错删掉那个字段再试一次。哪怕最后还是满分，对话里也多了一条明确的纠错记录。要是重试还得扣分，两种写法的得分也就拉开了。

Ronacher 能从工具的实现里看到多余字段是怎么被删掉的。至于这类调用有没有进过模型的后训练数据、当时又是怎么给分的，公开的复盘里没有这部分记录。

## 怎样检验 Harness 过拟合？

这里我对“过拟合”的用法比较挑剔。光看那张差了四十倍的用量表，我愿意说换 harness 影响很大。要说模型练偏了，我还想看到它在熟悉的接口上越练越好，换个等价的写法，表现却比训练前还差。

| 要区分的现象 | 怎样比较 |
| --- | --- |
| Harness 对表现的影响 | 固定模型和任务，换一套运行环境，比较完成率、用量和失败原因。 |
| 模型与工具的匹配程度 | 让多个模型交叉使用同一组工具，观察各自偏好的接口。 |
| 对某种写法过拟合 | 比较训练前后，模型在熟悉接口和未见接口上的表现如何变化。 |

拿 Pi 和 Claude Code 直接做最后一项比较，有个现成的麻烦。Pi 能在一次调用里改好几处，光这一点就足以改变完成任务需要的轮数。下面这组对照实验可以把这个因素单独拿掉。

给同一个编辑函数写两个入口，一个直接接收新旧字符串，另一个接收只允许放一项的数组。这样两边每次都只能改一处，字段名、匹配规则和报错也可以做成一样。

每次从同一份文件快照开始，分别在新会话和带历史的会话里跑。这里最要紧的是在校验和自动修复之前，先存一份模型原样生成的参数。否则两边最后都改对了文件，谁多写了字段、谁多试了两次，全被一个“通过”盖过去了。

训练时从同一份权重出发，分成三组，分别只用扁平接口、只用嵌套接口、两种混着用。三组的任务、训练预算和奖励规则都相同，另外留一套训练时谁都没见过的写法，在训练前后各测一次。

如果只练一种接口的两组都在熟悉写法上进步、在新写法上退步，混着练的那组却保留了迁移能力，这才是支持过拟合猜想的有力证据。反过来，清掉聊天记录差距就消失，那旧对话里的示例更可疑。

## 不动模型，先改工具

Life-Harness 的作者从 Qwen3-4B-Instruct 的执行记录中找出反复出现的错误，把处理办法写进运行环境，再把同一套办法用到其他模型上。比如，在执行前检查操作是否符合环境规则，遇到可以唯一确定修法的参数错误就先修正。评测时模型权重保持不变 [7]。

下图根据论文第一版表 1 绘制，比较的是单次成功率（Pass@1），每一行都是 18 个模型的平均值。空心圆是原配置，蓝色方块是加入 Life-Harness 后的结果。

![Life-Harness 在七个环境中的平均单次成功率均有提高。ALFWorld 从 41.1% 升至 75.7%，Retail 从 56.2% 升至 61.8%。](/post-images/2026-08-29-harness-overfit-llms/life.webp)

把图里最长和最短的两条线放在一起看，ALFWorld 的成功率提高了 34.6 个百分点，Retail 只提高了 5.6 个百分点。做零售客服的团队，估计更想仔细看看那条短线。

### 把一次失败留成回归测试

再看 Pi，单独存下那条失败的编辑请求，拿来测参数校验绰绰有余，可要复现模型为什么会写出它，还得把出错前的对话、文件快照和工具定义一块儿留下来。这样一次故障就能拆成三种回归测试。

1. **新开会话。** 直接要求修改文件，检查替换位置和内容。
2. **从出错前继续。** 保留读文件、排查和讨论修改方案的历史，观察第一次调用有没有多余字段。
3. **中途切换模型。** 保留旧工具的调用记录，换上新工具列表，检查模型能否用当前接口完成剩余工作。

像这种五次才碰上一次的错误，跑一遍看到绿勾就收工，实在太容易漏了。每个场景都得重复跑，把首次调用错误率和最终通过率分开记，旁边再列上 token 用量、耗时和人工介入次数。模型版本、系统提示词、工具定义、重试和停止条件也跟着测试一起存下来。

### 把多余的字段拦下来

`oldText2` 可以在两个地方拦。

- **生成时约束。** 受约束解码会根据当前已经生成的内容，限制下一步可以输出的 token。对于有固定语法的命令，也可以用上下文无关文法描述允许的写法 [8]。
- **执行前校验。** 用 JSON Schema 检查参数，在编辑项上设置 `additionalProperties: false`，就能拒绝未声明的字段。把具体位置和允许的字段名返回给模型，例如“`edits[0].oldText2` 未定义，请只保留 `oldText` 和 `newText`”。

这里有个容易漏掉的细节。Harmony 格式中的 `<|constrain|>json` 标明了这段内容使用 JSON [9]。带着 `oldText2` 的对象照样可以是合法的 JSON。要在生成时排除这个键，推理服务还得应用这次调用对应的字段约束。

当然，最规矩的 JSON 照样能把代码改错。光是仓库里有两个同名函数，就值得再看一眼旧文本匹配了几处、改动落在哪个文件，以及最后一次测试跑在了哪次修改之后。

---

读完这几篇文章，我对那条 `oldText2` 的印象比对四十倍那个数字还深。它太容易从记录里消失了。工具替模型删掉它，文件改对了，测试也过了，翻遍最后的代码差异，连个痕迹都找不到。

所以，给编程助手留日志，**把工具接手前那份原始请求脱敏后也存下来。** 下次换个工具，同一个模型突然连文件都改不了了，那份看起来多余的记录可能正好能解释原因。

---

## 参考文献

[1] Ronacher, A. Better Models: Worse Tools — About an aggravating tool-calling regression in newer Claude models. 2026-07-04. https://lucumr.pocoo.org/2026/7/4/better-models-worse-tools/

[2] Bustamante, N. Model-Harness-Fit — Why mixing a frontier model with a foreign harness quietly tanks performance. 2026-05-03. https://nicolasbustamante.com/blog/model-harness-fit

[3] Vats, N. and Golev, O. The Scaffold Effect in Coding Agents: Harness Choice as a Hidden Variable in Coding-Agent Evaluation. arXiv:2607.22585, 2026. https://arxiv.org/abs/2607.22585

[4] Yao, Y., Tan, X., Liu, C.-H., Li, Y., Wang, Z., Yu, W., Tan, Z., Tian, Y., Zhao, G., Sun, L., Zhang, X., and Yang, T. Harness-Bench: Measuring Harness Effects across Models in Realistic Agent Workflows. arXiv:2605.27922, 2026. https://arxiv.org/abs/2605.27922

[5] Heule, S. and Katz, J. Continually Improving our Agent Harness. Cursor Blog, 2026-04-30. https://cursor.com/blog/continually-improving-agent-harness

[6] de Macedo, S. O. What makes a harness a harness: necessary and sufficient conditions for an agent harness. arXiv:2606.10106, 2026. https://arxiv.org/abs/2606.10106

[7] Xu, T., Wen, H., and Li, M. Adapting the Interface, Not the Model: Runtime Harness Adaptation for Deterministic LLM Agents. arXiv:2605.22166v1, 2026. https://arxiv.org/abs/2605.22166v1

[8] OpenAI. Model guidance: GPT-5.2 — Constraining outputs. https://developers.openai.com/api/docs/guides/latest-model?model=gpt-5.2 (accessed 2026-08-29).

[9] OpenAI. Harmony response format — Receiving tool calls and structured output. https://github.com/openai/harmony/blob/main/docs/format.md (accessed 2026-08-29).

# Morphogenesis · 让作品在自己的宽度内重排

在编辑器中选中一个容器或区块，打开 **Layout & style → Adaptive rows**。将五篇长短不同的观察笔记放在一起，选择 **Alternate**，将 **Min column** 设为 `220px`，**Gap** 设为 `16px`。拖动容器宽度时可以看到以下变化。宽度指容器内容区，左右内边距已经扣除。

| 可用宽度 | 一行中各块的相对权重，斜线分行 |
| --- | --- |
| 低于 456 px | 每条独占一行 |
| 456–691 px | 1 / 1+1 / 1+1 |
| 692–927 px | 2+1 / 1+2 / 1 |
| 至少 928 px | 2+1+1 / 1+2 |

**Balance** 让同一行中的块均分宽度。**Lead** 为首块预留重点位置。**Alternate** 让较宽位置在各行两端交替。三种规则按直接子块的顺序和数量计算，拖动顺序就能改变重点。缩到两栏时，若子块数为奇数，后两种规则让首块独占一行。改为固定 **Columns** 数字或 `auto-fit` 可退出规则，断点覆盖、撤销、复制样式与共享实例仍走原有命令。

## 记录一 · 局部宽度能否解决尾行空位

**ADOPTED**，按需启用。假设是在保持阅读顺序、最小栏宽和现有静态发布边界的前提下，可以用有限的行分配规则填满尾行。由 [CSS Grid](https://www.w3.org/TR/css-grid-2/) 负责摆放，[容器查询](https://www.w3.org/TR/css-contain-3/) 选择宽度分支。重复应用局部规则的思路参考 [Stiny 的形式构图研究](https://www.andrew.cmu.edu/user/ramesh/teaching/course/48-747/subFrames/readings/Stiny-1976-EPB3_187-210.TwoExerciseInFormalComposition.pdf)。

[行规划器](../lib/project/rhythm.ts) 对 1 到 4 栏分别求解。列数取满足 `W ≥ n × m + (n − 1) × g` 的最大值，空间不足时回落到一栏。最小栏宽 `m` 为 120 至 640 的整数像素，默认 220。横向间距 `g` 取当前 Gap 和内容宽度 8% 中的较小值，防止 12 条底层网格轨道之间的 11 道间隙撑破窄容器。默认 Gap 为 16px。按剩余行数分配子块，重点块有空间时按双份计算。每一行的跨度合计 12，[样式编译器](../lib/project/design.ts) 只给直接子块生成规则。预览与站点公用同一份编译逻辑，无需下载布局脚本。

机器接口与界面共用以下命令，替换示例中的目标 ID 即可。

```json
{"op":"design","ids":["journal"],"at":"base","patch":{"display":"grid","columns":"alternate","trackMin":"220px","gap":"16px"}}
```

### 对照方法和实测

[基准程序](../scripts/rhythm-benchmark.ts) 比较 v0.9.0 已有的 `auto-fit` 与三种规则。使用相同的 16px 根字号、16px 间距和 256px 最小栏宽，分别布置 5、47 篇合成短文。每组按 320、527、528、736、799、800、980、1071、1072、1180px 顺序连续调整宽度，重复 10 轮，轮换模式先后。每次计时从写入宽度到读取布局高度，包含强制同步布局。每组 100 个样本取最近秩。首轮记录每个宽度下行尾距右边界超过 1px 的行数并求和。此指标只衡量水平留白。

安装仓库依赖和 Playwright Chromium 后执行以下命令，输出路径须尚未存在。仓库默认 Playwright 配置还需要先运行 `npm run build:example` 并保持 4173 端口可用。

```sh
npx tsx scripts/rhythm-benchmark.ts rhythm-local.json
npx vitest run tests/unit/rhythm.test.ts
npx playwright test tests/e2e/rhythm.spec.ts
```

以下为 [最终样本](measurements/rhythm.json)，Windows 10.0.26300，Node 22.24.0，Chromium 158.0.8127.18，AMD Ryzen 7 H 255。时间单位为毫秒。CSS 是单个容器未压缩的规则字节数。

| 子块 | 模式 | 未铺满行数 | P50 | P95 | P99 | 最大值 | CSS 字节 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 5 | auto-fit | 8 | 0.1 | 0.2 | 0.2 | 0.2 | 128 |
| 5 | Balance | 0 | 0.1 | 0.2 | 0.2 | 0.2 | 672 |
| 5 | Lead | 0 | 0.1 | 0.2 | 0.2 | 0.3 | 860 |
| 5 | Alternate | 0 | 0.1 | 0.2 | 0.2 | 0.3 | 1074 |
| 47 | auto-fit | 8 | 0.3 | 0.6 | 0.7 | 0.9 | 128 |
| 47 | Balance | 0 | 0.4 | 0.7 | 0.8 | 5.3 | 903 |
| 47 | Lead | 0 | 0.4 | 0.7 | 0.9 | 1.3 | 855 |
| 47 | Alternate | 0 | 0.4 | 0.7 | 1.1 | 1.1 | 1606 |

这些宽度下未见水平溢出。额外样式和较大组的重排开销使该功能适合作为显式选择。测试只覆盖合成内容和同步布局，不代表完成绘制、交互延迟或整站 ROPB。保留较大样本的尾部波动。规则没有测量段落高度，主动指定子块宽度、边距或不可换行内容仍可能影响视觉结果。缺少容器查询的浏览器使用单列。旧版样式验证器不认识新增值，编辑前请留存单独的原始项目副本。

## 记录二 · 等价重写能否减小静态输出

**PARTIAL**。参考 [egg 的等价程序表示](https://egraphs-good.github.io/)，假设是给定最多 48 个兄弟节点，可以从等价的跨度描述中选取更短的一条。[初始原型数据](measurements/rhythm-direct.json) 来自逐项列举发生变化的子块。最终的 `spanRules` 还枚举先给所有块设定某个共同跨度再列举例外的方案，按字节数选取最短结果。用 `:where` 保持选择器优先级一致。47 子块的 Balance 从 2,804 降至 903 字节，Lead 从 2,835 降至 855，Alternate 从 2,929 降至 1,606。两个批次的对照组也有时间波动，因此只将体积差归因于改写。

[浏览器检查](../tests/e2e/rhythm.spec.ts) 覆盖 1–48 个子块、三种模式、四个宽度分支，逐项比较 CSS 实际跨度和规划器结果，另验嵌套布局及断点退出。此处只有少量候选表达式，直接枚举足够。**DEFERRED** 完整 E-Graph 运行时。

## 其他路线

**DEFERRED** [Cassowary 增量线性约束算法](https://constraints.cs.washington.edu/solvers/cassowary-tochi.pdf) 和 [Kiwi](https://kiwisolver.readthedocs.io/en/latest/)。这里每个容器的宽度边界可直接求解，离散分行仍需独立规则。若将来引入跨容器对齐和多级软约束，可重新比较。**DEFERRED** [Projective Dynamics](https://users.cs.utah.edu/~ladislav/bouaziz14projective/bouaziz14projective.html)，当前静态规则无需迭代时间积分。以上为文献评估，没有测量这些库的运行速度，也没有引入其代码或依赖。

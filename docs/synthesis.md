# Synthesis 研发与验收

## 基线与六个里程碑

复核起点为 [v0.9.0](https://github.com/styayur/rhizomaybor/releases/tag/v0.9.0) 和 main 的 a86fc23。发布、Desktop、Pages 和 CI 的运行均成功，线上 /editor/ 返回 200。核对了本机留存的 final90-pair-1、final90-pair-2 的 30 对 Windows 原始样本。首次选择基线 v0.7 与候选的中位数分别为 62.15/62.71 ms（失败）、67.33/65.49 ms（通过）。后者 P95 达 159.84/144.80 ms。不能据第二轮判断首选稳定。复查 Cargo 锁文件有两项维护警告与四项撤回警告，见下文。

|能力|0.9 实际路径和限制|研发方向与可验证目标|
|---|---|---|
|Expression 0.10|本地树、共享定义和覆盖，普通文本字段互相独立|同节字段连线，输入时联动，静态发布保留结果|
|Morphogenesis 0.11|flow、flex、grid 与设备断点|按容器宽度和子树数量重排重点和尾行|
|Continuum 0.12|结构树、可选择的 iframe 与设备尺寸预览|从章节概览聚焦到关联字段，复用未改动节的投影|
|Operability 0.13|可序列化 transact，另有属性更新函数和构建脚本|统一命令及可发现的无界面事务，把一次修改交给独立程序复现|
|Fluidity 0.14|命中缓存和事件委托，冷输入仍跨浏览器和 React 提交|分段实测、减少第一帧工作，保留 ROPB|
|Synthesis 0.15|Next 静态编辑器与 Windows WebView2 共用渲染和项目，桌面另有目录写入|用原创作品串联规则、层次、编辑、存储和公开发布|

以节为增量计算及发布边界，可以同时约束数据依赖、局部重算和导出。候选实验覆盖可组合文本变换、确定性网格求解、按需投影、可回放事务和输入时序。保持 Schema 0.5.0 与旧版 0.1.0 迁移、稳定 ID、原始未知字段、编辑历史、900 ms 恢复副本、桌面冲突保护和网站排除规则。保持 CI 的 verify、GLib、CodeQL、Windows 安装升级、原始 ROPB v1/v2 门槛及失败样本。中间里程碑在同一集成分支分段提交，避免 main 自动部署中间成果。

## 作品与操作

![末班渡船的封面与五则观察](assets/synthesis.png)

打开 [Last ferry](user-guide.md#connected-notebooks)，改掉 Slack water。标题通过大写变换和原文引用分别控制小标题与落款。五段文字在窄屏串行，在宽屏形成交错的观察记录。Page map 从章节缩略图展开到局部结构，再沿来源进入字段编辑。地图状态不写入作品。静态站点含已求值文字和自适应 CSS，读者端没有运行表达式或执行用户脚本的权限。第二件作品 [Mudflat hours](operations.md) 由独立 Node 程序创建。

## 实验和取舍

|问题及假设|原型、对照与观察|决定与代价|
|---|---|---|
|能否在不增加图编辑器的情况下维护文本依赖|参考 [Observable](https://observablehq.com/documentation/cells/observable-javascript)。[解析器](../lib/project/expression.ts) 在同节字段上求值。与独立文本对照，重命名一次改变两处题注。[测试](../tests/unit/expression.test.ts) 验证复制重映射、计数链、断开保值、拒绝回路和跨节引用。|ADOPTED。单入多出、32 跳上限。限制了跨节使用，也使发布状态天然一致。|
|局部约束能否补齐尾行而不改阅读顺序|[布局实验](morphogenesis.md)记录直接规则和压缩规则。47 子块、10 个宽度，auto-fit 8 次未填满，三种策略均为 0。最终 Alternate 的重排 P95 由 0.6 增到 0.7 ms。|ADOPTED。按需生成容器规则，保留固定布局。[Cassowary](https://constraints.cs.washington.edu/solvers/cassowary-tr.html) 面向同时线性约束，这里只有有限列宽与顺序，无须运行时求解器。|
|能否避免每次敲键都复制和重算整页|参考 [Adapton](https://plum-umd.github.io/adapton/) 和 [Differential Dataflow](https://timelydataflow.github.io/differential-dataflow/chapter_5/chapter_5.html)。[基准](../scripts/continuum-benchmark.ts) 比较完整克隆和逐节投影与不可变更新加缓存。112 节、1,008 块，120 对交错更新，逐次对比全部题注。[原始样本](measurements/continuum.json) 的 P50/P95/P99 从 39.17/57.63/65.74 降到 0.057/0.136/0.244 ms。|ADOPTED。只测 reducer、脏状态与题注投影，不含 DOM、恢复写盘与输入法。首轮填充缓存，单节内仍需遍历，普通可变更新保留隔离副本。堆样本来自同进程两个状态，不能单独归因。|
|是否需要无限画布和空间索引|借鉴 [Pad++](https://www.sciencedirect.com/science/article/pii/S1045926X96900026) 的尺度变化。[PageMap](../components/editor/PageMap.tsx) 对比原结构树，可从章节计数切换为嵌套内容、规则和来源。[实操](../tests/e2e/synthesis.spec.ts) 从题注追到潮名并保存重开。|PARTIAL。采用离散信息层级与原画布定位。地图仍按树遍历，未引入自由坐标或空间索引。|
|外部程序能否安全复现编辑|参考 [RFC 6902](https://www.rfc-editor.org/info/rfc6902/) 的失败中止语义与[事件溯源](https://www.martinfowler.com/articles/201701-event-driven.html)。[独立程序](../examples/automation/estuary.mjs) 预演并应用十步操作，诊断受保护的计算字段，修正来源，再验证 HTML。[回放对照](../tests/unit/operations.test.ts) 与直接事务一致。|ADOPTED。每步完整验证有成本。调用者保存基线与事件，恢复时核对修订。遵循[本地优先](https://www.inkandswitch.com/essay/local-first/)，保留既有离线恢复。在线 CRDT、持久历史分支、内容寻址仓库及 MCP 暂缓。|
|能否减少浏览器重复初始化|[交互实验](fluidity.md) 比较 24 对上下文与 240 次连续调整。[样本](measurements/)含弃用的异步方案。|样式复用 ADOPTED。异步选择 REJECTED，因快捷键会命中旧对象。GPU 重绘、Worker 与 WASM 后端 DEFERRED，未做替换性能声明。|

复现增量试验用 Node 22，先运行 `npm ci`，再运行 `node --expose-gc --import tsx scripts/continuum-benchmark.ts`。保存标准输出到新文件。布局、浏览器和 [ROPB](assurance.md) 分别按对应文档执行。参考资料用于设计，本轮未复制外部实现或添加运行时依赖。

## 兼容与发行边界

v0.9.0 已发布的项目 7z 经校验和独立解包，在候选浏览器中重新导入、保存，JSON 逐字段一致。旧版 0.1.0 仍走明确迁移。新作品降级有风险，见[项目契约](project-schema.md)。CI 保留已审计的根站点供 E2E 使用，避免重复生成。两个路径的构建都执行内链及公开产物审计。Windows 仍按变更路径和主线触发。正式验收以对应提交的 CI、Desktop、CodeQL、[发布记录](https://github.com/styayur/rhizomaybor/releases)和下载字节复核为准。

本机 RustSec 数据库 3efcfee5 检查 412 项锁定依赖，没有报告漏洞。chrono 0.4.45、proc-macro-error 1.0.4 有维护警告。pin-project-lite 0.2.17 和 serde、serde_core、serde_derive 1.0.229 被撤回。撤回影响新解析，锁定构建仍需实测。保留锁文件及来源校验，跟踪上游，替换时单独验证 Tauri、GLib、安装升级与恢复。Windows 安装器未签名，不把哈希或 GitHub 构建证明当作 Authenticode。

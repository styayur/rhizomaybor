# Fluidity · 画布响应实验

## 成本在哪里

v0.9.0 预览在脚本禁用的 iframe 内展示静态站点的 HTML。父窗口处理事件，按文档缓存命中结果。旧版每次样式变化都重新载入 iframe。历史 Windows 最后两轮配对中，v0.7.0 与 v0.9.0 候选的首次选择中位数分别为 62.15 / 62.71 ms、67.33 / 65.49 ms。第一轮失守，第二轮通过，两轮都保留。

本次隔离实验以 v0.9.0 标签为对照，在同一份源码中只替换 [PreviewFrame](../components/editor/PreviewFrame.tsx) 与 [Handles](../components/editor/Handles.tsx) 的交互和样式更新逻辑。未加载 Synthesis 的表达式同步等新增功能。Windows 10.0.26300、Chromium 158.0.8127.18、Node 22.24.0、1440 × 900，24 对新上下文交替先后顺序。每四对取一对执行八次键盘缩窄并记录 iframe 导航与回收后 JS 堆。独立长序列交替缩窄和放宽 240 次。

| 指标，单位 ms | v0.9.0 P50 / P95 / P99 | 同步选择与样式复用 P50 / P95 / P99 |
| --- | --- | --- |
| 页面导航到预览标题可见 | 273.79 / 348.94 / 370.28 | 261.95 / 303.26 / 318.51 |
| 点击调用到选中元素可见 | 62.36 / 74.00 / 76.01 | 59.64 / 68.60 / 68.80 |
| 父窗口开始观测到 pointerdown | 50.60 / 62.30 / 62.90 | 47.20 / 55.80 / 56.70 |
| click 捕获到轮廓类变更 | 1.10 / 1.80 / 2.70 | 1.40 / 2.10 / 2.20 |
| click 捕获到下一帧回调 | 1.40 / 2.40 / 8.90 | 1.80 / 10.30 / 11.40 |
| 宽度键操作到几何变化，48 次 | 37.62 / 52.23 / 61.98 | 15.81 / 45.28 / 53.35 |

诊断分位使用最近秩。24 对的 P99 只是样本最大值。[Playwright 的自动等待](https://playwright.dev/docs/actionability)受几何稳定性等因素影响，首次点击耗时的大部分发生在 pointerdown 前。轮廓与帧回调是在页面时钟上独立取样，不能与主机时钟相加。帧回调发生在绘制前，不能据此推算屏幕呈现时间或 [INP](https://web.dev/articles/optimize-inp)。同步方案的点击后回调尾延迟上升。总耗时下降有一部分来自事件送达前的波动，仍须按 [ROPB](assurance.md) 验证整合构建。

## 决策

- **ADOPTED**　HTML 与文档外壳都未变化时，仅更新既有样式表。利用 [ResizeObserver](https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver) 重新定位手柄，覆盖前置兄弟移动而选中框尺寸未变的情况。首次创建样式标记依然重载。八次调整从八次导航降到一次，宽度调整 P50 降约 58%。240 次连续调整中导航从 240 次降为一次。末次回收后 JS 堆由 14.17 MB 增至 15.12 MB。每 40 次采样，实验组文档数 4、DOM 节点 330、监听器 402 保持不变。保留上下文有内存代价，需继续观察长会话。
- **PARTIAL**　按 [requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame) 合并悬停几何读取，按选择集合的差异更新轮廓。回归测试验证扩选不会改写已选元素的类。首次选择的改善幅度仍不确定。
- **REJECTED**　尝试直接设置轮廓并取消点击时的 [React flushSync](https://react.dev/reference/react-dom/flushSync)。另一组 24 对中，click 到轮廓类变更 P50 从 1.30 降至 0.40 ms，总选择 P95 从 70.92 升至 85.69 ms。同一任务内点击标题并输入 `]` 打开了旧的页面属性，故恢复同步提交。该场景已加入[回归测试](../tests/e2e/fluidity.spec.ts)。
- **DEFERRED**　[WebGPU](https://www.w3.org/TR/webgpu/)、[Vello](https://github.com/linebender/vello) 和 [OffscreenCanvas](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas) 适合进一步研究独立绘图层。现有成本集中在点击前的等待和重复文档导航。另建绘图层还要对齐原生文本、输入法、命中与可访问语义，本轮没有复用代码或切换渲染后端。

## 复现

在 v0.9.0 与待测版本的独立检出目录分别运行 `npm ci` 和 `npm run build:example`，再在待测版本运行下列命令。需有 Playwright Chromium 和可写的 `.build` 目录。每次使用新文件名。整合构建还含其他改动，结果用于复核总体效果。

```sh
node scripts/fluidity.mjs .build/style-reuse.json ../baseline/out out 24
node scripts/fluidity.mjs .build/retention.json ../baseline/out out 1 240
npx playwright test tests/e2e/fluidity.spec.ts
```

[诊断脚本](../scripts/fluidity.mjs)按 build 0、1 区分对照与候选。原始记录为 `style-reuse.json`、`retention.json`，弃用原型保留 `async-selection.json` 与 `async-failure.log`。实验不修改既有 ROPB 的定义或门禁。

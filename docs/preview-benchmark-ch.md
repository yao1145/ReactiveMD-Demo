# Playground 连续编辑测量

2026-12-14 [发布版基线](p4-preview-baseline-ch.md)与[整合候选实测](p4-preview-results-ch.md)分别保留原始基准、相同源码换包和整合应用三种口径。

在独占的 Windows 机器上使用 Node 22.12+ 和 Edge。先在基线和候选目录分别执行 `npm ci --strict-peer-deps` 与 `npm run build`。核对两个 tarball 的锁文件 SRI 与 npm 对应版本的 SRI，不能只比较版本号。换包时改用内容摘要文件名，保留两份独立安装及相同 Demo 源码。在其他源码或配置有意变更时记录准确提交、改动和分组，不要归因为单一包。

## 帧呈现

```powershell
node --test scripts/preview-timing.test.mjs
node scripts/compare-preview.mjs ../baseline/dist ../candidate/dist artifacts/p4-pairs
node scripts/compare-preview.mjs --replay artifacts/p4-pairs
```

每组默认 4 次预热、40 次真实按键。脚本交替运行基线与候选三轮，分别测响应后再发键和 125 ms 固定节拍。报告包含每轮与合并后的原始样本分位数、设备、观察到的 rAF 间隔、字体、构建和文档摘要。rAF 频率只反映浏览器调度，不代表物理显示器实测。独立构建目录没有 Git 元数据时，设置 `PREVIEW_BASE_COMMIT`、`PREVIEW_CANDIDATE_COMMIT`；锁文件和包不在 dist 上一级时，分别指定 `PREVIEW_BASE_PACKAGE_ROOT` 和 `PREVIEW_CANDIDATE_PACKAGE_ROOT`。

单次复测用 `node scripts/benchmark-preview.mjs`。可设置 `PREVIEW_DIST`、`PREVIEW_ROUNDS`、`PREVIEW_REPORT`、`PREVIEW_CADENCE_MS` 和 `PREVIEW_CASES`。脚本校验编辑器源码、预览目标、计算值、可见位置和最后稳定结果。各场景的原始 Chromium trace 以 `.trace.json.gz` 保存在报告旁。事件按进程、主线程和动画帧 ID 连接。只有独立呈现的帧纳入 presented；合并修订和追踪缺失分别列出。缺少关键事件则该场景的验收为 null。

## 分段诊断和输入回归

诊断构建先设 `VITE_PREVIEW_PROBE=1` 再构建，采样时设 `PREVIEW_DIAGNOSTICS=1`。带引擎探针的本地包还会提供 Worker 线程内阶段和内存；主页面的采样时钟按 `performance.timeOrigin` 对齐。运行 `node scripts/preview-breakdown.mjs artifacts/preview-timing.json artifacts/stages.json` 读取一条真实 P95 修订的分段耗时。JSON 字节数只是结构化复制负载的代理。React 19 诊断钩子按提交统计有节点属性的组件工作量，不能解释为整棵树的绝对渲染数。关闭两项探针并清洁重建后再计分。

`node scripts/verify-preview-inputs.mjs` 在 Chromium、Firefox 和 WebKit 验证段首、段中、段尾、块边界、表格分隔符、选区替换、实际撤销和错误恢复。三者都跑 Worker 与禁用 Worker/Wasm 两种配置。中文组合通过 Chromium CDP 驱动，保留每个事件的可信标志；不代表原生输入法、手机或 Safari。输入回归只报告可观察的 DOM 数据，不用 rAF 冒充逐键 Paint 或帧呈现。

## 回包调度、绘制与真实帧

通过 `node scripts/preview-dispatch.mjs artifacts/preview-timing.json artifacts/dispatch.json` 离线分析计分 trace。脚本检查压缩文件摘要和事件总数，使用 Chromium 的两组 `SchedulePostMessage` / `HandlePostMessage` 标识分别连接请求和回复，再用主线程、Worker 线程、文档修订号和监听器时间核对。匹配不到或不唯一的样本不填值。时间容差为 0.25 ms；跨线程记录偶尔重叠，保留带符号的微小负值并在 `overlaps` 单列。

`workerToReply` 表示 Worker 开始处理消息至发出回复，包含解析、分析等步骤；`replyToDispatch` 包含跨线程投递和主线程任务调度，不直接等于 CPU 占用。按键后若有包含 Paint 的帧在回复处理前已经结束，则另存其帧 ID 和真实呈现时间。此处只描述已观测帧的先后关系，不能推出设备物理刷新极限。

运行 `node scripts/verify-preview-emulation.mjs`，在独立的 Chromium 上下文中启用 390 × 844 触控视口和 4 倍 CPU 降速。脚本切换横竖视口、缩小可见区域、核对选区、组合输入和后续按键，再拖动滑块并检查联动值。切换标签不代表页面真的挂起；`lifecycleObserved: false` 表示没有观察到完整的冻结、恢复事件。缩小视口不等于弹出系统软键盘，以上结果均不计入 Safari 或移动真机验收。

要单独确认浏览器冻结和恢复，可设置 `PLAYWRIGHT_CHANNEL=msedge`、`PREVIEW_BFCACHE=1`，以新报告路径再次运行该脚本。它暂时允许浏览器的前进后退缓存，在两个本地页面之间往返，核对同一页面实例按顺序收到持久化的 `pagehide`、`freeze`、`resume` 和持久化的 `pageshow`，再验证恢复后的实际按键、Worker 回包和联动数值。缓存未命中或页面重载不能算通过。这个实验仍不等同于手机操作系统切后台。

脚本会把触控目标收到的 `touchstart`、`touchend`、`click` 和可信标记逐次保存。若拖动后的首个触控没有生成 `click`，可复点一次以确认页面能否恢复，但首个触控依旧计为失败；若 `click` 已到达却没有切换视图，则不重试。

## 本机交互记录

仅手动启动：`node scripts/record-preview-session.mjs --interactive artifacts/session.json`。它打开一个临时浏览器，使用本地构建；只在新文件里记录按分钟汇总的输入、Worker、错误计数和堆采样，不保存按键内容、源码或文档名。关闭窗口可提前结束。时长达到两小时与实际活跃分钟分别记录，测试者仍需说明使用场景和实际设备。加 `--self-test` 代替 `--interactive` 可自动检查采集器，结果永远不计入人工使用。

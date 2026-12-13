# Compiler V3 · Playground P1 验收

> 状态：编译器 V3 已是当前默认并随 0.11.0 发布；当前默认见[默认编译器与浏览器验收](./compiler-v3-default.md)，发布状态见 [0.11.0 发布说明](https://github.com/yao1145/ReactiveMD/releases/tag/v0.11.0)。
>
> 本文记录 P1 实验阶段的数据。当前默认路径见[默认后端与浏览器验收](./compiler-v3-default.md)。
>
> Historical P1 measurements. See [current browser verification](./compiler-v3-default.md).

2026-12-13，本地 Windows x64、Node 22.19.0、Playwright 1.64.1、Chromium 156.0.8078.4。使用 [vendor 固定包](../vendor/README-ch.md)（引擎 `b1fb75a`，编辑器 `635ddeb`），Demo 基于 `933fe2a` 加本次 P1 改动。未发布 npm 包、未更新线上站点。

**本次 P1 测量时，默认后端为 V2。** 在开发者工具的“编译器”卡片选择 V3，或使用 `?compiler=v3`。运行时卡片显示实际后端、预编译命中和回退原因。切回 V2 保留当前草稿和有效绑定值。选了 V3 不代表每个节点都由 Rust 解析：复杂语法可进入共享的 TypeScript 解析和语义管线。

**English.** V2 was the default for the P1 measurements. Select V3 on the Compiler card or add `?compiler=v3`. Check the Runtime card for the actual backend, precompiled hits and fallback reasons. Switching back keeps the draft and compatible values. V3 uses the shared TypeScript pipeline where needed. These are local results for pinned tarballs, not a release or an online-site measurement.

## 真实 Playground / built Playground

`sci-fi-theme` 英文示例，LF、UTF-8、2,351 个 UTF-16 码元，SHA256 `5e946779e9fca00731240dd52c9f215137f1839eb30664b990138151acd731dd`。未命中组是追加本地草稿的 2,376 码元版本，SHA256 `0d8094d5e0acfa73d85fae5faab6345c4c2a526f431521292e81b22bbfe68b9a`。仅比较同一行、同一来源。静态生产构建通过本机 Vite preview 提供，每组 21 次，交替顺序，每次单独的浏览器上下文。表中为 P50 / P95，单位 ms。

| 指标 / metric | V2 源码 | V3 源码 | V2 预编译命中 | V3 预编译命中 |
| --- | ---: | ---: | ---: | ---: |
| Worker 资源 / request | 35.5 / 46.3 | 40.9 / 50.0 | 36.7 / 42.7 | 40.0 / 47.1 |
| 首次请求往返 / round trip | 82.6 / 91.2 | 47.4 / 68.5 | 43.4 / 48.0 | 43.6 / 55.7 |
| 编译 / compile | 58 / 66 | 24 / 29 | 跳过 | 跳过 |
| 预编译读取 / restore | — | — | 6 / 7 | 6 / 8 |
| 导航至结果 / result | 314.7 / 371.2 | 285.9 / 325.6 | 278.4 / 308.2 | 282.9 / 313.6 |
| 页面 FCP / shell | 296 / 348 | 300 / 348 | 300 / 324 | 300 / 332 |
| 导航至标题 DOM / heading | 345.2 / 414.6 | 315.6 / 360.7 | 306.0 / 351.6 | 313.7 / 356.1 |
| 标题后的首个帧回调 / frame | 373.1 / 434.0 | 325.2 / 364.2 | 313.3 / 352.1 | 315.9 / 356.6 |
| 首次确认滑块响应 / first interaction | 428.6 / 664.4 | 522.4 / 600.0 | 496.9 / 630.9 | 516.3 / 571.0 |

首个帧回调不是显示器实际绘制时间。页面 FCP 可能只有外壳。首次确认交互含 Playwright 定位和等待，不能当作纯运行时开销。资源、往返和编译有重叠，不能相加。源码编译中位数约快 2.42 倍，但标题出现只快约 30 ms，预编译命中的标题还稍慢。

The first frame is a requestAnimationFrame proxy. FCP can precede document content. First interaction includes Playwright waiting for and operating the slider. Worker resource, round trip and compile intervals overlap. The ~2.42× source-compile gain does not carry over to the entire page; a precompiled hit skips source compilation in both modes.

| 预编译命中后编辑标题 / edits after restore | V2 | V3 |
| --- | ---: | ---: |
| 首改至 DOM / first edit to DOM | 43.4 / 53.7 | 44.1 / 49.8 |
| 首改至帧回调 / first frame | 69.9 / 89.0 | 68.7 / 79.4 |
| 连续编辑至 DOM / steady edit to DOM | 15.9 / 23.8 | 12.9 / 18.3 |
| 连续编辑至帧回调 / steady frame | 18.5 / 26.3 | 18.2 / 21.2 |

从 CodeMirror 事务到预览标题变化，首改每组 21 次，连续编辑每组 420 次，每次等待预览和帧回调。该例不能代表所有结构编辑。核心仓库的长文与插件会话测试中，Demo 文本夹具的结构修改 P95 从 15.62 增至 19.21 ms，未达到默认切换要求的 5% 上限。

## 独立消费者 / installed package

在引擎仓库用 `npm run check` 创建独立安装目录，`npm run test:compiler-v3` 生成实验 Worker。将 `RMD_V3_CONSUMER` 设为 `test:boundary` 输出的目录，`RMD_V3_BROWSER_ROUNDS=21`，运行 `npm run test:compiler-v3:browser`（测试脚本 `4239e6f`，使用同一引擎包）。下表是 SDK 评分和状态组件样例，不能与上方 Playground 的绝对时间横向比较。

| 指标 / metric (P50 / P95 ms) | 内嵌 / embedded | 外置 / external |
| --- | ---: | ---: |
| Worker 请求含排队 / request | 46.93 / 60.67 | 50.08 / 57.17 |
| 独立脚本传输对照 / separate fetch | 10.9 / 13.6 | 12.1 / 13.1 |
| Wasm 下载 / binary | 已内嵌 | 1.4 / 2.0 |
| 模块编译 / module | 0.6 / 0.8 | 0.8 / 1.2 |
| 实例化 / instance | 0.1 / 0.2 | 0.1 / 0.3 |
| 消息发出至 Worker 收到 / queue | 58.1 / 71.4 | 88.9 / 102.0 |
| 结果回传 / return | 0.4 / 0.5 | 0.4 / 0.5 |
| 文档编译 / compile | 17 / 20 | 17 / 20 |
| 收到结果至提交 / commit | 18.0 / 20.4 | 18.1 / 20.0 |
| 导航至 DOM / document | 404.5 / 457.0 | 433.5 / 485.8 |
| 首次内容绘制 / FCP | 424 / 484 | 452 / 508 |
| 评分交互后帧回调 / interaction | 421.0 / 478.6 | 449.8 / 505.6 |

独立脚本传输在交互之后通过 `cache: no-store` 另测，含响应体读取。启动阶段请求与排队重叠。压缩体积分别为 431,768 字节和 402,457 + 21,755 字节（gzip 估算，不是本机 HTTP 实际传输量）。内嵌和外置 Worker 在 Chromium、Firefox 和 Playwright WebKit 验证了插件生命周期、错误恢复及故障回退；Chromium 还验证了缓存断网。未运行原生 Safari。

## 复测 / reproduction

```powershell
npm ci --legacy-peer-deps
npm test
npm run build
npm run test:browser:smoke
npm run test:editor-v3
$env:RMD_V3_BROWSER_ROUNDS = '21'
$env:RMD_V3_RAW = '1'
npm run test:compiler-v3
```

- `test:compiler-v3` 启动静态预览，验证两种后端、预编译命中和损坏、Wasm 被 CSP 拒绝、无 Worker 和脚本加载失败、切换回 V2 后继续编辑、默认和最小预设、换行、中文输入法、表情、撤销重做、游戏实例。默认不计时；设置轮数和 `RMD_V3_RAW` 后输出分位数及逐次样本。
- `test:editor-v3` 在 `artifacts/v3-plugins` 生成单独的测试站点。通过已安装编辑器验证私有分析 Worker、快速输入、光标、补全、错误恢复、切换和释放。真实 App 还加载仅用于测试的 `rating`、`note`，评分 3 → 5 时 Markdown 和图表同步，无新编译请求。改标签保留 5，缩小上限重置为 3。
- 生产构建另用 `npm run preview` 启动。设 `DEMO_URL` 为其地址并附上 `?compiler=v3`，分别运行 `npm run test:editor`、`test:interactions`、`test:toolbar`、`test:toolbar:compact`、`test:capabilities`、`test:runtime-extensions`、`test:bitcoin`、`test:export`。验证源码跳转、桌面和移动端、HTML 授权、流式终态、游戏与订阅。行情 WebSocket 由本机拦截模拟。断网打开导出的交互文档，人数从已保存的 6 改为 7 后，月费 700 USD、年费 8400 USD；禁用脚本的静态版本保留 6 人。宏状态恢复与重置、图片和单文件无网络请求也通过。

The normal build does not register the test SDK fixtures. Run the commands above without `DEMO_URL` for the self-hosted CI checks. For the additional browser suites point `DEMO_URL` at a local preview with `?compiler=v3`. The ticker uses a mocked WebSocket. Interactive and script-free HTML were checked offline, including restored values and reactive totals. No native Safari or hosted CI run is implied.

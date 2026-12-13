# Playground 默认编译器与浏览器验收

2026-12-13 · Windows x64 · Node 22.19.0 · Playwright 1.64.1 · Chromium · 本地生产构建。使用[锁定包](../vendor/README-ch.md)中的 `reactive-md@0.11.0` 和 `reactive-md-editor@0.4.0`。以下数据记录于预发布候选包；正式发布的包保持相同的默认与回退路径。记录时没有发布 npm 包或部署站点，该默认随后随 0.11.0 发布。

**默认优先使用 Rust/Wasm。** 在开发者工具中选择 V2，或添加 `?compiler=v2`，即可强制使用 JavaScript。选择 V3 后会移除 URL 中的覆盖参数。运行时面板区分后端与实际路径：`rust-blocks` 表示采用块记录，`rust-index` 表示共享解析器只取用了 Wasm 索引，`.rmdc`（Worker 的 `route: precompiled`）表示本次读取构建产物。不要把这些路径的时间合并为冷编译速度。

**English.** This local build prefers the Rust/Wasm front end. Choose V2 in the Compiler panel or open `?compiler=v2` to force JavaScript. Check the Runtime panel for the selected backend, actual work and failure reason. A successful artifact restore is not a fresh parse. The table records P50 / P95 in milliseconds for a production preview, not the live site.

## 从安装到实际入口

```powershell
npm ci --strict-peer-deps
npm test -- --maxWorkers=2
npm run build
npm run test:compiler-matrix
npm run test:editor-v3
$env:RMD_V3_BROWSER_ROUNDS = '21'
$env:RMD_V3_RAW = '1'
npm run test:compiler-v3
```

- 单元测试 32 个文件、233 项通过。使用实际安装的两个包，不把源码目录 alias 到打包器。
- [生产 Worker 矩阵](../scripts/verify-compiler-matrix.mjs)逐一对照 26 个双语示例的完整结果、诊断和作者分析。18 个采用块记录、8 个采用索引；24 个成功结果可从受信 `.rmdc` 恢复，2 个诊断示例按预期回到源码。原始工作目录重建后也通过了这组检查。
- [编辑器私有分析 Worker](../scripts/verify-editor-v3.mjs)验证快速输入、诊断、光标、补全、切换与清理；真实预览覆盖插件评分、嵌套正文、图表、约束和只更新运行时的交互。
- [浏览器验收](../scripts/verify-compiler-v3.mjs)覆盖默认状态、切换后保留草稿和滑块值、最小配置、损坏的预编译产物、Worker 脚本被阻止、没有 Worker、同时没有 Worker 和 Wasm、CSP 禁用 Wasm，以及中文输入时游戏实例与状态保留。
- 生产构建还通过 HTML 导出、图片、插件、能力开关、编辑交互、滚动、视图、源码跳转、Bitcoin 示例和两组工具栏检查。开发模式通过 1440 与 390 像素视口冒烟。下载后的交互 HTML 断网可用，插件和图片场景确认命中内嵌 IR；静态 HTML 不需要脚本。

## 实际耗时

使用 `sci-fi-theme` 英文示例。预编译命中组使用原文（2,351 个 UTF-16 码元，LF），源码组追加未保存的草稿（2,376 码元）。各组 21 次，每次一个新的浏览器上下文，交替顺序，共 84 页。只比较同一来源下的两个后端。单位为毫秒，单元格为 P50 / P95。

| 指标 | 源码 JS | 源码默认 | 预编译 JS | 预编译默认 |
| --- | ---: | ---: | ---: | ---: |
| Worker 资源加载 | 36.4 / 41.5 | 41.1 / 50.5 | 38.4 / 44.2 | 40.7 / 44.8 |
| Worker 往返 | 81.8 / 93.0 | 47.5 / 61.3 | 42.8 / 50.8 | 44.5 / 48.2 |
| 源码编译 | 56.0 / 66.0 | 22.0 / 26.0 | 不适用 | 不适用 |
| 读取预编译产物 | 不适用 | 不适用 | 5.0 / 8.0 | 6.0 / 8.0 |
| 导航至首个结果 | 337.8 / 360.6 | 299.9 / 331.3 | 294.9 / 333.5 | 298.3 / 324.7 |
| 导航至文档 DOM | 368.8 / 399.2 | 330.7 / 370.4 | 328.6 / 363.7 | 327.6 / 357.7 |
| 导航至文档下一帧 | 379.6 / 449.3 | 341.8 / 379.0 | 331.6 / 368.7 | 337.2 / 362.0 |
| 导航至首次按键生效 | 524.7 / 597.1 | 540.4 / 611.8 | 535.5 / 608.0 | 537.0 / 591.5 |
| 首改至 DOM | 不适用 | 不适用 | 42.3 / 52.1 | 44.0 / 53.7 |
| 首改至下一帧 | 不适用 | 不适用 | 70.3 / 86.9 | 74.2 / 86.4 |
| 持续编辑至 DOM | 不适用 | 不适用 | 15.9 / 23.3 | 13.1 / 17.9 |
| 持续编辑至下一帧 | 不适用 | 不适用 | 18.6 / 25.6 | 18.2 / 21.1 |

默认路径把草稿编译中位数从 56 降到 22 ms，而文档 DOM 出现只提前了 38.1 ms。预编译命中时，两条路径都不需要从头解析；首次修改才建立普通编辑会话。首改至 DOM 略慢，后续 20 次标题编辑的 P95 从 23.3 降至 17.9 ms。首次按键指标包含测试程序定位控件、发键和等候状态变化，不是浏览器的输入延迟。下一帧用 `requestAnimationFrame` 近似，不是物理显示时间。

输入 SHA-256（UTF-8，LF）：原文 `5e946779e9fca00731240dd52c9f215137f1839eb30664b990138151acd731dd`，草稿 `0d8094d5e0acfa73d85fae5faab6345c4c2a526f431521292e81b22bbfe68b9a`。旧版实验数据另见 [P1 记录](./compiler-v3-p1.md)。

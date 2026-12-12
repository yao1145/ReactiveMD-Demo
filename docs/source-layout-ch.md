# 源码结构

**中文** · [English](source-layout-en.md)

`src/` 按功能划分目录。这次整理只调整路径：应用行为、公开 API、依赖、版本和构建产物保持不变。入口文件仍位于 `src/` 根目录。

## 入口

| 文件 | 作用 |
| --- | --- |
| `src/main.tsx` | Playground 入口，由 `index.html` 加载。引入引擎与编辑器样式、应用样式和 `app/App`。 |
| `src/reactive-md-vite.d.ts` | Vite 客户端与虚拟模块的类型声明。 |

`src/main.tsx` 是稳定的浏览器入口。`index.html` 与 `vite.config.ts` 的构建输入都按路径引用它。

## 目录

| 目录 | 文件 | 职责 |
| --- | --- | --- |
| `app/` | `App.tsx`、`styles.css`、`author.css`、`preview-workbench.tsx`、`workbench-editor.ts`、`splash/` | Playground 外壳。组合编辑器、预览、文档库、大纲、对话框和开发者工具，保存应用状态并负责连接。样式表覆盖页面外壳、工作台布局和创作工具栏。`splash/` 负责开屏动画：它输入并驱动的文档、阶段时间线、源码着色，以及在 Playground 加载期间覆盖其上的浮层。 |
| `documents/` | `document-library.ts`、`document-library-codec.ts`、`document-tree.tsx`、`document-tree.css`、`document-outline.tsx`、`document-outline.css`、`document-outline-model.ts`、`use-draft-persistence.ts`、`workspace-storage.ts` | 个人文档库模型及其带版本号的存储编解码、文件夹与回收站处理、示例草稿持久化、侧栏文档树和标题大纲工作区。 |
| `compilation/` | `use-local-compilation.ts`、`local-compile-worker.ts`、`preview-state.ts`、`diagnostics.ts`、`diagnostic-scope.ts`、`diagnostic-list.tsx`、`component-state-storage.ts` | 基于 Worker 的本地编译 hook、编译 Worker 入口、临时预览会话、诊断辅助函数与列表、带作用域的诊断与链路历史，以及组件进度存储。 |
| `images/` | `image-assets.ts`、`image-assets-panel.tsx`、`image-copy.ts`、`use-document-images.ts`、`example-images.ts` | 图片校验与限额、IndexedDB 存储、内置示例图片、图片面板及其文案。 |
| `export/` | `export-dialog.tsx`、`export-html.ts`、`export-pdf.ts`、`export-attempt.ts` | 导出对话框、可分享 HTML 的生成、PDF 下载与浏览器打印辅助函数，以及负责开始与终态链路事件的导出尝试。 |
| `preview/` | `local-preview.tsx`、`preview-fullscreen.tsx`、`preview-fullscreen.css` | 由运行时驱动的预览界面，负责运行时会话生命周期、组件进度和诊断；以及预览全屏开关、原生 Fullscreen API 处理和视口回退覆盖层。 |
| `network/` | `survey-contract.ts`、`survey-network.ts`、`bitcoin-network.ts` | 比特币问卷的契约（端点路径、参与者请求头和载荷校验）与仅开发环境使用的 HTTP 提交、SSE 结果客户端，以及同一文章在正式环境使用的 Binance WebSocket 授权。 |
| `streaming/` | `fake-stream.ts`、`streaming-sample.tsx`、`streaming-sample.css` | 确定性的流式示例：按每秒 token 数播放、示例或宿主源码、过期结果统计，并提供实时流式预览面板。 |
| `content/` | `examples.ts`、`guide-examples.tsx`、`guide-sources.ts`、`guide-view.tsx`、`guide-code.css` | 从 `content/examples/<分组>/<id>/{meta.json,en.reactive.md,zh.reactive.md}` 自动发现的示例目录、指南页面与指南渲染、指南源加载，以及指南代码样式。Markdown 源文件仍位于顶层 `content/examples/` 和 `content/guides/`。 |
| `ui/` | `i18n.tsx`、`icons.tsx`、`use-editor-height.ts`、`use-scroll-container.ts` | 共享的中英文文案类型、图标集和布局 hook。 |
| `settings/` | `component-mode.ts`、`html-options.ts` | 组件模式的宿主选择与 HTML 能力模型。 |
| `developer/` | `developer-tools.tsx`、`developer-tools.css` | 用于运行时诊断和包信息查看的开发者工具面板。 |

## 新文件放在哪里

- 功能改动放在已拥有该行为的目录，辅助模块与其调用者放在一起。
- 被两个或更多目录使用的展示组件或 hook 放入 `ui/`。
- 文档持久化和文档库操作放入 `documents/`；编译调度、Worker 消息、诊断和组件进度存储放入 `compilation/`；图片校验与存储放入 `images/`；导出渲染与 PDF 打印放入 `export/`；示例与指南目录及指南页面放入 `content/`；能力开关与组件模式放入 `settings/`；问卷契约、问卷客户端与 Binance 通道授权放入 `network/`；流式示例与播放节奏放入 `streaming/`。
- 只有真正的功能区域才新建顶层目录。单个文件放入最接近的现有目录。
- Markdown 内容留在 `src/` 之外；`src/content/` 只存放编排和渲染这些内容的代码。

## 跨目录导入

- 导入使用直接的相对路径：同目录用 `./name`，跨目录用 `../group/name`。源码中没有 barrel 或再导出索引。
- `app/App.tsx` 是组合入口，导入它装配的各功能目录。功能目录从 `ui/` 和 `settings/` 导入共享模块以及自己用到的具体模块。功能目录不导入 `app/`。
- 文件在目录内移动时，同时更新它自身的相对导入和所有引用它的模块。
- 引擎和编辑器代码继续通过包名导入：`reactive-md`、`reactive-md/react`、`reactive-md/export`、`reactive-md/authoring`、`reactive-md/vite` 和 `reactive-md-editor`。Demo 使用固定的 vendor tarball，不通过相对路径连接兄弟源码树。

## 样式

- 组件样式与组件同目录，并由该组件导入：`document-tree.tsx` 导入 `./document-tree.css`，`developer-tools.tsx` 导入 `./developer-tools.css`。
- 页面级样式由入口加载，因为它们作用于整个外壳和渲染出的文档：`app/styles.css`、`app/author.css` 和 `content/guide-code.css`。
- 引擎和编辑器样式继续通过包名导入：`reactive-md/styles.css` 和 `reactive-md-editor/styles.css`。

## 构建锚点

应用为编译和导出提供稳定的 `LocalObserver`。开发者工具显示最近 50 条链路事件以及保留的作用域历史，并复制包含引擎、Editor、React 和 Vite 版本的 `reactive-md-diagnostic/v1` 报告。报告只组合当前文档源码下的诊断和事件；面板会标注其他文档或其他源码代次的条目。报告包含浏览器环境、源码摘要、诊断位置和选定资源字段。导出失败保留最近一次尝试的编译、bundle 和 SSR 结构化诊断。每次导出都会发出 `export-start` 和恰好一个终态事件，两者带相同的 trace id、阶段和耗时：文件下载完成时是 `export-end`（`ok`），浏览器打印交互结束时是 `export-end`（`printed`），失败时是 `export-error`（`failed` 与失败码），导出进行中关闭对话框时是 `export-cancel`（`cancelled`）。PDF 由浏览器打印窗口保存，所以打印路径确认的是交互结束，而不是文件已保存。取消会保留该次尝试此前的观察，并丢弃之后到达的结果。报告生成器脱敏源码相关的自由文本和资源 owner 路径。

`vite.config.ts` 注册 React 插件、`reactiveMd({ includeMinimal: true })`、`exportAssets()`、`pdfExport()` 和 `surveyApi()`，并以 `index.html` 作为构建输入。`reactiveMd()` 发现 `plugin/` 中的组件包与 `theme/` 中的主题。`vite.pdf-export.ts` 提供本地 `/__reactive-md/pdf` 端点，通过 `reactive-md/pdf` 渲染供打印的 HTML。`vite.survey.ts` 提供联网问卷示例使用、仅限本机回环的 HTTP 与 SSE 端点。`vitest.config.ts` 只注册 ReactiveMD 与导出资源插件；PDF 与问卷插件仅在开发服务器中生效。仓库根目录的 `extensions.ts` 提供 Games 示例元数据和供测试使用的 host 导出。

## 预编译示例与长文预览

生产构建时，`vite.precompiled.ts` 通过公开的 `loadLocalDirectoryHost` 获取与预览一致的注册表。每个能按默认选项编译成功的内置中英文示例生成一个内容寻址的 `.rmdc`，Worker 只下载当前示例对应的文件。脚本内的清单校验文件完整性，引擎再验证版本、源码、选项和组件契约。开发服务器、诊断示例、用户文档和改动过的草稿走常规编译。网络超时、文件损坏或校验不通过时，也从源码重建，不会把草稿上传到服务端。

`LocalPreview` 开启渐进挂载。大纲在测量位置前发送 `rmd:reveal`，离线导出使用完整文档。预编译命中的 `precompiledMs`、源码编译的 `compileMs` 及 Worker 回包到挂载的耗时是三个不同指标。

生产验证：先运行 `npm run build`，再运行 `node scripts/verify-progressive.mjs dist`。环境变量 `PLAYWRIGHT_CHANNEL=msedge` 选择 Edge，`ROUNDS=5` 每种屏宽测五次，`CHECK_EXPORT=1` 增测长文离线导出。若已单独保存改动前的产物，可传入对应的输出目录并追加 `--baseline`。记录里的 `first` 是首批 DOM 提交，`end` 是全文 DOM 挂载完毕，单位均为毫秒；`frame` 为下一次动画帧回调，并非像素绘制时间。

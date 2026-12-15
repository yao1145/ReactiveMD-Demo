# Vendor 包

**中文** · [English](README.md)

Demo 通过 tarball 安装的依赖都放在本目录。引擎和编辑器快照服务于所有构建；折扣选择器通过插件目录接入站点。游戏与主题包仅作为兼容性测试夹具。

| Tarball | 角色 | 加载方 |
| --- | --- | --- |
| `reactive-md-<版本>-<哈希>.tgz` | 锁定的引擎包 | `npm run dev`、`npm run build`、`npm test` |
| `reactive-md-editor-<版本>-<哈希>.tgz` | 锁定的编辑器包 | `npm run dev`、`npm run build`、`npm test` |
| `reactive-md-discount-selector-<版本>-<哈希>.tgz` | 折扣选择器预设 | `plugin/discount-selector/index.ts` |
| `reactive-md-tetris-package-<版本>-<哈希>.tgz` | 兼容性夹具 | `tests/installed-tetris.test.ts`、`tests/extension-host.test.tsx`、`tests/directory-discovery.test.ts` |
| `reactive-md-game-2048-package-<版本>-<哈希>.tgz` | 兼容性夹具 | `tests/directory-discovery.test.ts` |
| `reactive-md-sci-fi-theme-<版本>-<哈希>.tgz` | 兼容性夹具 | `tests/directory-discovery.test.ts` |

站点渲染的是 [plugin/](../plugin/README-ch.md) 与 [theme/](../theme/README-ch.md) 中的本地扩展源码，产品路径不导入这三个夹具 tarball。`tests/local-game-directories.test.ts` 和 `tests/local-theme-directory.test.ts` 验证本地目录无需它们即可提供组件和主题。

## 当前依赖清单

| 文件 | 包 | 版本 |
| --- | --- | --- |
| `reactive-md-0.11.1-25985fef7fbf.tgz` | `reactive-md` | `0.11.1` |
| `reactive-md-editor-0.4.0-d45d164eca51.tgz` | `reactive-md-editor` | `0.4.0` |
| `reactive-md-discount-selector-0.1.0-2e425e75cf56.tgz` | `reactive-md-discount-selector` | `0.1.0` |
| `reactive-md-sci-fi-theme-1.0.1-755cca125879.tgz` | `reactive-md-sci-fi-theme` | `1.0.1` |
| `reactive-md-tetris-package-0.1.1-ada27d69abad.tgz` | `reactive-md-tetris-package` | `0.1.1` |
| `reactive-md-game-2048-package-0.1.1-4862834eac89.tgz` | `reactive-md-game-2048-package` | `0.1.1` |

文件名包含 SHA256 前缀；`package-lock.json` 记录完整的 npm integrity 值。在 `package.json` 中使用确切的 vendor 文件名，包内容变化时同步更新 lockfile。旧构建归档在本地 `archive/`，该目录被 `.gitignore` 忽略，不会提交，也不会上传。

下列 SHA-256 对应当前工作区的候选包。即使版本相同，本地构建也可能与 npm 发布包不同。锁文件保存完整的 npm SHA-512。

- reactive-md@0.11.1: `25985fef7fbf6d270222b5b7a74cb87a85d449bae224119139f8fae9db5f893e`
- reactive-md-editor@0.4.0: `d45d164eca5199eb1f26e78991a847b44f56b7cbee595a9703f863f027814281`
- reactive-md-discount-selector@0.1.0: `2e425e75cf569e4649616454ee1ee841a13b97bd450322e40ac4d70687ae8304`
- reactive-md-game-2048-package@0.1.1: `4862834eac8906339a0e7634504f64d34ecb02cce8cc4e4e3844a613a41f4514`
- reactive-md-tetris-package@0.1.1: `ada27d69abadc37e93f05ec0897c58401f525e5d5c0a12c49ec33243b47f6787`
- reactive-md-sci-fi-theme@1.0.1: `755cca12587994c7f0a8e1548189d592223f0238dc1748d1529618f37a8afed2`

## 安装夹具的测试覆盖

- `tests/installed-tetris.test.ts` 从 `node_modules` 解析 `reactive-md-tetris-package/react`，检查已构建入口、类型声明、许可证、notices 与 CSS，同时检查 `0.11.1` peer 范围、不含 `src/`，以及 lockfile integrity 与 tarball 字节一致。
- `tests/extension-host.test.tsx` 将已安装的 Tetris 包组合进 React host，并渲染静态 SSR 标记。
- `tests/directory-discovery.test.ts` 从临时 `plugin/` 目录再导出已安装的 Tetris 与 2048 入口，用已安装主题 CSS 构建主题，然后检查虚拟 host、离线 bundle，以及消费者无需注册模块。

折扣选择器和三份私有夹具由引擎的 `examples/` 源码打包，精确声明 `reactive-md@0.11.1`。用 `npm ci --strict-peer-deps` 安装。`tests/installed-candidates.test.ts` 核对六个包的文件名、摘要、中英文清单、锁文件、安装树和 Editor 的引擎引用。

## 更新 tarball

在包所属仓库中构建，使用带版本号和内容哈希的文件名复制到这里，更新 `package.json` 中的 `file:` 路径并重新生成 lockfile。当前的引擎与编辑器更新流程见 [docs/candidate-package-updates-ch.md](../docs/candidate-package-updates-ch.md)。

当前编辑器 0.4.0 候选包移除了编辑器外框的焦点光环，由 `b3ea089` 构建，SHA256 为 `d45d164eca5199eb1f26e78991a847b44f56b7cbee595a9703f863f027814281`。

引擎 0.10.0 候选包基于 `ce5a9a0` 构建。SHA256 为 `b098c45b61e1d38310194a38ef361706176d8728429dcb3952e833c19641c806`。

0.10.0 候选包 `2ee52f0a65c4` 加入流式和宽松最终预览的原文回退。SHA256 为 `2ee52f0a65c41150b92c3577bda7dbb59865188a47fff2c29f753b86ea70c0cd`。

当前 0.10.0 候选包修复 authoring 高亮：标签结束与属性扫描会跳过 `{{ ... }}`，`value="{{["yaozi"]}}"` 中表达式的引号不再提前结束属性，整个插值作为表达式 token 高亮。候选包继续包含 `ad5728e` 的纯标签控件编辑、`e50fb09` 的同源编译快照与孤立散文快速路径、`ae1c066` 的独立块投影与惰性快照，以及源码导航标记刷新。候选包由 `9e4a4a8` 构建。SHA256 为 `082aae876146726c2d157ff8a2e7e0c0dd082981e5794e14038093b6d2587344`。

编辑器 0.3.0 候选包基于 `8269371` 构建。构建依赖和分析 Worker 使用同一个 `082aae876146` 引擎候选包。peer 范围为 `reactive-md@^0.10.0`，SHA256 为 `fda46652d207e2682ae2ca4aceb7a992590f0db0c5ff114a1dc35cf33667f49f`。

主题夹具由提交 `351b341` 构建，SHA256 为 `525cab7ab93fda6331e8fd5260c2c85aec5935559032bc951ad0ed827f7d4277`。

历史 0.10.1 候选包（非现行依赖）基于 `main` 的 `38449a3` 构建，加速了文档范围内的编译与 Markdown 渲染。候选包沿用 `3875545` 的检查点编译器：公共 Worker 固定使用检查点会话，`createCompilerV2CompileSession` 保留为默认会话的别名。SHA256 为 `5c21c0a8952adc481c889a313c95a9dee2b89517246fa552c44b94e0aed7b51d`。

引擎提交 `2f6b825` 的候选包包含首屏渐进渲染、预编译 IR 校验与 Worker 读取。SHA256 为 `4d40daf49be6071c48ee4c1294c7e33b189a09524ef2356df4e1d0f6f6011bac`。

V3 实验版配对使用引擎 `b1fb75a`（SHA256 `4f6ebdd94df428aae2cf3ced1b14fbad05619e1c62ebe63db7147ec2c74a8eb7`）和编辑器 `635ddeb`（SHA256 `16cbf7e4c1a58d4ab41516397eb3beb99a7718f4b2a9091e9ae64a9fcdf76a10`）。编辑器私有分析 Worker 和预览使用同一构建的引擎。详见[浏览器验收](../docs/compiler-v3-p1.md)。

[默认优先使用 Wasm 的构建](../docs/compiler-v3-default.md)锁定引擎 `21b9169`（SHA256 `e051f43cc5173ca1f3b1caf1116d08b7fc4ba98bbb30b7bbe15f92ebf3cb9481`）和编辑器 `4e6613f`（SHA256 `5262a856ba0bb12a2abec6d120ffb3f57ebd9d3fa13cd7c0d1b0228d8a6786f7`）。两个包均为本地构建，不是新发布的 npm 版本。

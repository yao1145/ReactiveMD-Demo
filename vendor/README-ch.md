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
| `reactive-md-0.11.3-368bbd1d5de4.tgz` | `reactive-md` | `0.11.3` |
| `reactive-md-editor-0.4.2-8f79f48cfd28.tgz` | `reactive-md-editor` | `0.4.2` |
| `reactive-md-discount-selector-0.1.0-63081e35d7d5.tgz` | `reactive-md-discount-selector` | `0.1.0` |
| `reactive-md-sci-fi-theme-1.0.1-df6ce234b46a.tgz` | `reactive-md-sci-fi-theme` | `1.0.1` |
| `reactive-md-tetris-package-0.1.1-8a93f5a88622.tgz` | `reactive-md-tetris-package` | `0.1.1` |
| `reactive-md-game-2048-package-0.1.1-a5d776bf4f72.tgz` | `reactive-md-game-2048-package` | `0.1.1` |

文件名包含 SHA256 前缀；`package-lock.json` 记录完整的 npm integrity 值。在 `package.json` 中使用确切的 vendor 文件名，包内容变化时同步更新 lockfile。旧构建归档在本地 `archive/`，该目录被 `.gitignore` 忽略，不会提交，也不会上传。

下列 SHA-256 对应当前工作区的候选包。即使版本相同，本地构建也可能与 npm 发布包不同。锁文件保存完整的 npm SHA-512。

- reactive-md@0.11.3: `368bbd1d5de4438d18577c2a32c080ddf64a74713f6d1c59657763a448a85297`
- reactive-md-editor@0.4.2: `8f79f48cfd285ee3a9483ee83c4331d7a13ecae02f730bac63d725bda3523601`
- reactive-md-discount-selector@0.1.0: `63081e35d7d5bd3deab8948a9c991673131492886ad75ce9a8e1c07aae8f58ae`
- reactive-md-game-2048-package@0.1.1: `a5d776bf4f72bcdf7ed75c40f270c65f9ee1df2d57899f91def6559b6a3cb673`
- reactive-md-tetris-package@0.1.1: `8a93f5a886222730b56e23e8b67a51f13d31aa8976be77a6db0fc46afb10cbd9`
- reactive-md-sci-fi-theme@1.0.1: `df6ce234b46a29961cf91b4d333136b302841540bf8d3c71a277b36d4e3faaf1`

## 安装夹具的测试覆盖

- `tests/installed-tetris.test.ts` 从 `node_modules` 解析 `reactive-md-tetris-package/react`，检查已构建入口、类型声明、许可证、notices 与 CSS，同时检查 `0.11.3` peer 范围、不含 `src/`，以及 lockfile integrity 与 tarball 字节一致。
- `tests/extension-host.test.tsx` 将已安装的 Tetris 包组合进 React host，并渲染静态 SSR 标记。
- `tests/directory-discovery.test.ts` 从临时 `plugin/` 目录再导出已安装的 Tetris 与 2048 入口，用已安装主题 CSS 构建主题，然后检查虚拟 host、离线 bundle，以及消费者无需注册模块。

折扣选择器和三份私有夹具由引擎的 `examples/` 源码打包，精确声明 `reactive-md@0.11.3`。用 `npm ci --strict-peer-deps` 安装。`tests/installed-candidates.test.ts` 核对六个包的文件名、摘要、中英文清单、锁文件、安装树和 Editor 的引擎引用。

## 更新 tarball

在包所属仓库中构建，使用带版本号和内容哈希的文件名复制到这里，更新 `package.json` 中的 `file:` 路径并重新生成 lockfile。当前的引擎与编辑器更新流程见 [docs/candidate-package-updates-ch.md](../docs/candidate-package-updates-ch.md)。

# 依赖包清单

**中文** · [English](README.md)

生产站点从 npm 安装精确版本的引擎和编辑器，lockfile 固定完整性校验值。编辑器分析 Worker 使用同一份引擎发布包构建。两项 npm 依赖不从 vendor/ 安装。

- reactive-md@0.11.3 SHA-256: `368bbd1d5de4438d18577c2a32c080ddf64a74713f6d1c59657763a448a85297`
- reactive-md@0.11.3 npm SRI: `sha512-9Vv4hv+hIZ3Vtc2p+uGD1n55kK84QivRC7yg1uJc7DeyGqG686DCLQeaJNXeoV+/mASyW7FrrQB7JS7XO1D/GA==`
- reactive-md-editor@0.4.2 SHA-256: `8f79f48cfd285ee3a9483ee83c4331d7a13ecae02f730bac63d725bda3523601`
- reactive-md-editor@0.4.2 npm SRI: `sha512-/TyQO9PuzBMBFfNFxo5gQ7HAZJ9j7cpZhfADwHkI1qP/nojlwCsBu4iRUR41WazqtaQyb/26h2B+W1Xwn8lpqA==`

## 私有夹具

这些按内容寻址的归档用于验证已安装的折扣选择器、示例主题与游戏。生产站点从 [plugin/](../plugin/README-ch.md) 与 [theme/](../theme/README-ch.md) 发现本地扩展源码。夹具归档用于检查，不发布为 npm 包。

- `reactive-md-discount-selector-0.1.0-63081e35d7d5.tgz` · reactive-md-discount-selector@0.1.0: `63081e35d7d5bd3deab8948a9c991673131492886ad75ce9a8e1c07aae8f58ae`
- `reactive-md-game-2048-package-0.1.1-a5d776bf4f72.tgz` · reactive-md-game-2048-package@0.1.1: `a5d776bf4f72bcdf7ed75c40f270c65f9ee1df2d57899f91def6559b6a3cb673`
- `reactive-md-tetris-package-0.1.1-8a93f5a88622.tgz` · reactive-md-tetris-package@0.1.1: `8a93f5a886222730b56e23e8b67a51f13d31aa8976be77a6db0fc46afb10cbd9`
- `reactive-md-sci-fi-theme-1.0.1-df6ce234b46a.tgz` · reactive-md-sci-fi-theme@1.0.1: `df6ce234b46a29961cf91b4d333136b302841540bf8d3c71a277b36d4e3faaf1`

另见[依赖更新指南](../docs/candidate-package-updates-ch.md)。

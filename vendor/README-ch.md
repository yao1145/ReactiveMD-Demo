# 依赖包清单

**中文** · [English](README.md)

生产站点从 npm 安装精确版本的引擎和编辑器，lockfile 固定完整性校验值。编辑器分析 Worker 使用同一份引擎发布包构建。两项 npm 依赖不从 vendor/ 安装。

- reactive-md@0.11.2 SHA-256: `a919902c785106a841b847313a6412e5421ff9fe5e36f78c7688ae1c645a914c`
- reactive-md@0.11.2 npm SRI: `sha512-KyCkTPUASPYP1DDnb3lawgGsTqgnyOLfbmytmvUrXLpciCl2rnzjCJoNL40V1wj9yUJRSAUmt3mC/br3tiNJ/w==`
- reactive-md-editor@0.4.1 SHA-256: `8e4e9c3c515d51605b87d9bf0e746341053cda182414d3580437e6090d0b3d44`
- reactive-md-editor@0.4.1 npm SRI: `sha512-JCBUsAJv/uB8X3n7uhkCxWnDL4BpJSOG7DL1scTjcvz6Hask+SsxdYKtVNXROabl6XuYZuwt42DvgyFBSDi1rw==`

## 私有夹具

这些按内容寻址的归档用于验证已安装的折扣选择器、示例主题与游戏。生产站点从 [plugin/](../plugin/README-ch.md) 与 [theme/](../theme/README-ch.md) 发现本地扩展源码。夹具归档用于检查，不发布为 npm 包。

- `reactive-md-discount-selector-0.1.0-ff6cf524edab.tgz` · reactive-md-discount-selector@0.1.0: `ff6cf524edabde97ea207ecf3004fe5020ad3c122fbf7596e568e032579a1b18`
- `reactive-md-game-2048-package-0.1.1-9e1cfa9ecbae.tgz` · reactive-md-game-2048-package@0.1.1: `9e1cfa9ecbaeddfee0204d491ae37cef4a670ca6535255ef46ec4eb33e58e96e`
- `reactive-md-tetris-package-0.1.1-ea6eb7368159.tgz` · reactive-md-tetris-package@0.1.1: `ea6eb73681592aeacd456a1ed43e6512797ff8c378108bba34d889511b39065a`
- `reactive-md-sci-fi-theme-1.0.1-9a7b0e81ff4d.tgz` · reactive-md-sci-fi-theme@1.0.1: `9a7b0e81ff4dbfceac58efe154e9598dcf037913f5ad48db4ab5f5123905f361`

另见[依赖更新指南](../docs/candidate-package-updates-ch.md)。

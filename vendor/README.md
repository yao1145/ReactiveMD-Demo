# Vendor packages

**English** · [中文](README-ch.md)

Every dependency the Demo installs from a tarball lives here. The engine and editor snapshots serve every build. The site loads the discount selector from the plugin directory. Only tests load the game and theme packages.

| Tarball | Role | Loaded by |
| --- | --- | --- |
| `reactive-md-<version>-<hash>.tgz` | pinned engine package | `npm run dev`, `npm run build`, `npm test` |
| `reactive-md-editor-<version>-<hash>.tgz` | pinned editor package | `npm run dev`, `npm run build`, `npm test` |
| `reactive-md-discount-selector-<version>-<hash>.tgz` | discount selector preset | `plugin/discount-selector/index.ts` |
| `reactive-md-tetris-package-<version>-<hash>.tgz` | compatibility fixture | `tests/installed-tetris.test.ts`, `tests/extension-host.test.tsx`, `tests/directory-discovery.test.ts` |
| `reactive-md-game-2048-package-<version>-<hash>.tgz` | compatibility fixture | `tests/directory-discovery.test.ts` |
| `reactive-md-sci-fi-theme-<version>-<hash>.tgz` | compatibility fixture | `tests/directory-discovery.test.ts` |

The site renders the local extension source in [plugin/](../plugin/README.md) and [theme/](../theme/README.md). No product path imports the three fixture tarballs. `tests/local-game-directories.test.ts` and `tests/local-theme-directory.test.ts` check that the local directories supply the components and the theme without them.

## Active dependencies

| File | Package | Version |
| --- | --- | --- |
| `reactive-md-0.11.3-368bbd1d5de4.tgz` | `reactive-md` | `0.11.3` |
| `reactive-md-editor-0.4.2-8f79f48cfd28.tgz` | `reactive-md-editor` | `0.4.2` |
| `reactive-md-discount-selector-0.1.0-63081e35d7d5.tgz` | `reactive-md-discount-selector` | `0.1.0` |
| `reactive-md-sci-fi-theme-1.0.1-df6ce234b46a.tgz` | `reactive-md-sci-fi-theme` | `1.0.1` |
| `reactive-md-tetris-package-0.1.1-8a93f5a88622.tgz` | `reactive-md-tetris-package` | `0.1.1` |
| `reactive-md-game-2048-package-0.1.1-a5d776bf4f72.tgz` | `reactive-md-game-2048-package` | `0.1.1` |

Filenames include a SHA256 prefix; `package-lock.json` records the full npm integrity value. Use the exact vendor filenames in `package.json` and update the lockfile whenever package contents change. Older builds are archived locally under `archive/`. That directory is git-ignored, so it is neither committed nor uploaded.

The following SHA-256 digests identify the active workspace candidates. Local builds can differ from npm releases with the same version number. The lockfile records npm SHA-512 integrity values.

- reactive-md@0.11.3: `368bbd1d5de4438d18577c2a32c080ddf64a74713f6d1c59657763a448a85297`
- reactive-md-editor@0.4.2: `8f79f48cfd285ee3a9483ee83c4331d7a13ecae02f730bac63d725bda3523601`
- reactive-md-discount-selector@0.1.0: `63081e35d7d5bd3deab8948a9c991673131492886ad75ce9a8e1c07aae8f58ae`
- reactive-md-game-2048-package@0.1.1: `a5d776bf4f72bcdf7ed75c40f270c65f9ee1df2d57899f91def6559b6a3cb673`
- reactive-md-tetris-package@0.1.1: `8a93f5a886222730b56e23e8b67a51f13d31aa8976be77a6db0fc46afb10cbd9`
- reactive-md-sci-fi-theme@1.0.1: `df6ce234b46a29961cf91b4d333136b302841540bf8d3c71a277b36d4e3faaf1`

## Installed fixture coverage

- `tests/installed-tetris.test.ts` resolves `reactive-md-tetris-package/react` from `node_modules` and checks the built entry, declarations, license, notices and CSS. It also checks the `0.11.3` peer range, the absence of `src/`, and the lockfile integrity against the tarball bytes.
- `tests/extension-host.test.tsx` composes the installed Tetris package into a React host and renders static SSR markup.
- `tests/directory-discovery.test.ts` re-exports the installed Tetris and 2048 entries from a temporary `plugin/` directory and builds a theme from the installed theme CSS. It then checks the virtual host, the offline bundle and the absence of a registration module.

The selector and the three private fixtures come from the engine's `examples/`. Their exact engine peer is `0.11.3`. Install with `npm ci --strict-peer-deps`. `tests/installed-candidates.test.ts` verifies all six archives, both inventory translations, the lock, the installed tree and the Editor’s engine pin.

## Update a tarball

Build the package in its own repository, copy the output here with the versioned, content-addressed filename, update the `file:` path in `package.json` and regenerate the lockfile. [docs/candidate-package-updates-en.md](../docs/candidate-package-updates-en.md) records the current engine and editor procedure.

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
| `reactive-md-0.11.1-40feeb7ab1c2.tgz` | `reactive-md` | `0.11.1` |
| `reactive-md-editor-0.4.0-c608b80985ec.tgz` | `reactive-md-editor` | `0.4.0` |
| `reactive-md-discount-selector-0.1.0-2e425e75cf56.tgz` | `reactive-md-discount-selector` | `0.1.0` |
| `reactive-md-sci-fi-theme-1.0.1-755cca125879.tgz` | `reactive-md-sci-fi-theme` | `1.0.1` |
| `reactive-md-tetris-package-0.1.1-ada27d69abad.tgz` | `reactive-md-tetris-package` | `0.1.1` |
| `reactive-md-game-2048-package-0.1.1-4862834eac89.tgz` | `reactive-md-game-2048-package` | `0.1.1` |

Filenames include a SHA256 prefix; `package-lock.json` records the full npm integrity value. Use the exact vendor filenames in `package.json` and update the lockfile whenever package contents change. Older builds are archived locally under `archive/`. That directory is git-ignored, so it is neither committed nor uploaded.

The following SHA-256 digests identify the active workspace candidates. Local builds can differ from npm releases with the same version number. The lockfile records npm SHA-512 integrity values.

- reactive-md@0.11.1: `40feeb7ab1c2237306b158de1642cf40ea81d4607797c674c217e74fae86ef45`
- reactive-md-editor@0.4.0: `c608b80985ec7c9883be13461c00b03c84fc80af512d851053873b8b15741b8c`
- reactive-md-discount-selector@0.1.0: `2e425e75cf569e4649616454ee1ee841a13b97bd450322e40ac4d70687ae8304`
- reactive-md-game-2048-package@0.1.1: `4862834eac8906339a0e7634504f64d34ecb02cce8cc4e4e3844a613a41f4514`
- reactive-md-tetris-package@0.1.1: `ada27d69abadc37e93f05ec0897c58401f525e5d5c0a12c49ec33243b47f6787`
- reactive-md-sci-fi-theme@1.0.1: `755cca12587994c7f0a8e1548189d592223f0238dc1748d1529618f37a8afed2`

## Installed fixture coverage

- `tests/installed-tetris.test.ts` resolves `reactive-md-tetris-package/react` from `node_modules` and checks the built entry, declarations, license, notices and CSS. It also checks the `0.11.1` peer range, the absence of `src/`, and the lockfile integrity against the tarball bytes.
- `tests/extension-host.test.tsx` composes the installed Tetris package into a React host and renders static SSR markup.
- `tests/directory-discovery.test.ts` re-exports the installed Tetris and 2048 entries from a temporary `plugin/` directory and builds a theme from the installed theme CSS. It then checks the virtual host, the offline bundle and the absence of a registration module.

The selector and the three private fixtures come from the engine's `examples/`. Their exact engine peer is `0.11.1`. Install with `npm ci --strict-peer-deps`. `tests/installed-candidates.test.ts` verifies all six archives, both inventory translations, the lock, the installed tree and the Editor’s engine pin.

## Update a tarball

Build the package in its own repository, copy the output here with the versioned, content-addressed filename, update the `file:` path in `package.json` and regenerate the lockfile. [docs/candidate-package-updates-en.md](../docs/candidate-package-updates-en.md) records the current engine and editor procedure.

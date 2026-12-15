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
| `reactive-md-0.11.1-25985fef7fbf.tgz` | `reactive-md` | `0.11.1` |
| `reactive-md-editor-0.4.0-d45d164eca51.tgz` | `reactive-md-editor` | `0.4.0` |
| `reactive-md-discount-selector-0.1.0-2e425e75cf56.tgz` | `reactive-md-discount-selector` | `0.1.0` |
| `reactive-md-sci-fi-theme-1.0.1-755cca125879.tgz` | `reactive-md-sci-fi-theme` | `1.0.1` |
| `reactive-md-tetris-package-0.1.1-ada27d69abad.tgz` | `reactive-md-tetris-package` | `0.1.1` |
| `reactive-md-game-2048-package-0.1.1-4862834eac89.tgz` | `reactive-md-game-2048-package` | `0.1.1` |

Filenames include a SHA256 prefix; `package-lock.json` records the full npm integrity value. Use the exact vendor filenames in `package.json` and update the lockfile whenever package contents change. Older builds are archived locally under `archive/`. That directory is git-ignored, so it is neither committed nor uploaded.

The following SHA-256 digests identify the active workspace candidates. Local builds can differ from npm releases with the same version number. The lockfile records npm SHA-512 integrity values.

- reactive-md@0.11.1: `25985fef7fbf6d270222b5b7a74cb87a85d449bae224119139f8fae9db5f893e`
- reactive-md-editor@0.4.0: `d45d164eca5199eb1f26e78991a847b44f56b7cbee595a9703f863f027814281`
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

The current editor 0.4.0 candidate removes the focus ring around the editor frame. It was built from `b3ea089`; its SHA256 is `d45d164eca5199eb1f26e78991a847b44f56b7cbee595a9703f863f027814281`.

The engine 0.10.0 candidate was built from `ce5a9a0`. Its SHA256 is `b098c45b61e1d38310194a38ef361706176d8728429dcb3952e833c19641c806`.

The 0.10.0 candidate `2ee52f0a65c4` adds literal source fallback for streaming and loose final previews. Its SHA256 is `2ee52f0a65c41150b92c3577bda7dbb59865188a47fff2c29f753b86ea70c0cd`.

The current 0.10.0 candidate fixes authoring highlighting: tag-end and attribute scans skip `{{ ... }}`, so expression quotes in `value="{{["yaozi"]}}"` no longer close the attribute early and the whole interpolation becomes an expression token. It keeps the `ad5728e` label-only control edits, the `e50fb09` same-source compile snapshot and isolated prose fast path, the `ae1c066` direct block projection and lazy snapshots, and source-navigation marker refresh. It was built from `9e4a4a8`. Its SHA256 is `082aae876146726c2d157ff8a2e7e0c0dd082981e5794e14038093b6d2587344`.

The editor 0.3.0 candidate was built from `8269371` with its engine dependency pinned to `082aae876146`. Its analysis Worker bundles that engine candidate. Its peer range is `reactive-md@^0.10.0` and its SHA256 is `fda46652d207e2682ae2ca4aceb7a992590f0db0c5ff114a1dc35cf33667f49f`.

The theme fixture was built from commit `351b341` and has SHA256 `525cab7ab93fda6331e8fd5260c2c85aec5935559032bc951ad0ed827f7d4277`.

A historical 0.10.1 candidate (not an active dependency) was built from `main` at `38449a3`, which speeds up document-scoped compilation and Markdown rendering. It keeps the checkpoint compiler from `3875545`, where the public worker always runs the checkpoint session and `createCompilerV2CompileSession` remains an alias of the default session. Its SHA256 is `5c21c0a8952adc481c889a313c95a9dee2b89517246fa552c44b94e0aed7b51d`.

The `2f6b825` candidate added progressive mounting, precompiled IR verification and Worker loading. SHA256: `4d40daf49be6071c48ee4c1294c7e33b189a09524ef2356df4e1d0f6f6011bac`.

The opt-in V3 candidate pairs `reactive-md` at `b1fb75a` (SHA256 `4f6ebdd94df428aae2cf3ced1b14fbad05619e1c62ebe63db7147ec2c74a8eb7`) with `reactive-md-editor` at `635ddeb` (SHA256 `16cbf7e4c1a58d4ab41516397eb3beb99a7718f4b2a9091e9ae64a9fcdf76a10`). The private analysis Worker and the preview use the same engine build. See [browser verification](../docs/compiler-v3-p1.md).

The [Wasm-first build](../docs/compiler-v3-default.md) uses engine `21b9169` (SHA256 `e051f43cc5173ca1f3b1caf1116d08b7fc4ba98bbb30b7bbe15f92ebf3cb9481`) and editor `4e6613f` (SHA256 `5262a856ba0bb12a2abec6d120ffb3f57ebd9d3fa13cd7c0d1b0228d8a6786f7`). These are local builds, not new npm releases.

# Measuring Playground edits

See the [December 14 baseline](p4-preview-baseline-en.md) and [delivery results](p4-preview-results-en.md) for the original benchmark, package-only control and combined application comparison.

Use an otherwise idle machine with Node 22.12+ and Edge. Run `npm ci --strict-peer-deps` and `npm run build` separately for each production build. Check both tarball SRIs against the published versions, not just version strings. Retain independent installs, content-addressed vendor files and the same Demo source for package comparisons. Identify any intentional source changes separately.

## Frame latency

```sh
node --test scripts/preview-timing.test.mjs
node scripts/compare-preview.mjs ../baseline/dist ../candidate/dist artifacts/p4-pairs
node scripts/compare-preview.mjs --replay artifacts/p4-pairs
```

The runner alternates three baseline/candidate pairs with four warm-ups and 40 trusted keys per case. It measures both response-paced keys and continuous 125 ms bursts. Each report includes per-run and pooled sample quantiles, browser and device details, observed rAF intervals, fonts, build and document hashes. The rAF estimate describes browser scheduling, not measured display hardware. For archives without Git metadata set `PREVIEW_BASE_COMMIT` and `PREVIEW_CANDIDATE_COMMIT`; use `PREVIEW_BASE_PACKAGE_ROOT` and `PREVIEW_CANDIDATE_PACKAGE_ROOT` if the installation and lock are not directly above each dist.

Use `node scripts/benchmark-preview.mjs` for isolated runs. Optional settings: `PREVIEW_DIST`, `PREVIEW_ROUNDS`, `PREVIEW_REPORT`, `PREVIEW_CADENCE_MS`, `PREVIEW_CASES`. The runner checks source, visible text, calculations and final settled state. Each report has adjacent raw Chromium `.trace.json.gz` files. The compositor join uses process, main thread and animation-frame ID. Only independently presented frames count. Superseded revisions remain distinct from missing events, which prevent an acceptance claim.

## Diagnostics and interactions

Build with `VITE_PREVIEW_PROBE=1` and run with `PREVIEW_DIAGNOSTICS=1` for the separate diagnostic pass. An instrumented local engine may also supply Worker stages and memory; page timestamps use `performance.timeOrigin`. Run `node scripts/preview-breakdown.mjs artifacts/preview-timing.json artifacts/stages.json` for segments of a single observed P95 revision. JSON byte counts are payload proxies, not structured-clone sizes. The optional React 19 hook counts work on node-bearing components per commit, not every render in the tree. Clear both switches and rebuild before scoring.

`node scripts/verify-preview-inputs.mjs` checks paragraph boundaries, table separators, selection replacement, keyboard undo, error recovery and the no-Worker/no-Wasm route in Chromium, Firefox and WebKit. Chromium CDP composition captures the trust flag of each event. It does not validate an OS input method, phone or native Safari. This correctness suite reports observable DOM timings, never rAF as Paint or presentation.

## Reply scheduling, paint and actual presentation

Run `node scripts/preview-dispatch.mjs artifacts/preview-timing.json artifacts/dispatch.json` on a scored trace. This offline pass checks the gzip digest and event count, joins Chromium’s own `SchedulePostMessage` / `HandlePostMessage` IDs in both directions, and checks the page and Worker threads against the recorded revision and listener time. Missing or ambiguous joins remain unscored. Cross-thread instrumentation can overlap: the 0.25 ms tolerance preserves small signed residuals and reports `overlaps`.

`workerToReply` runs from Worker dispatch to posting the result, including compilation and analysis. `replyToDispatch` includes delivery and event-loop scheduling; it is not CPU usage. A frame that closed after the input but before reply dispatch can have its own Paint and later presentation. The report preserves its ID and actual display time. Observed frame order is not a hardware limit.

`node scripts/verify-preview-emulation.mjs` runs the production app in an isolated Chromium context at 390 × 844 with touch and a 4× CPU slowdown. It resizes the viewport to exercise selection retention, sends CDP composition events followed by a trusted key, drags a slider and checks the dependent result. The report distinguishes a tab switch from observed freeze/resume events: `lifecycleObserved: false` leaves suspension unverified. A smaller viewport is not a native soft keyboard. No simulated result counts as Safari or device coverage.

To verify an actual browser freeze and resume, rerun with `PLAYWRIGHT_CHANNEL=msedge`, `PREVIEW_BFCACHE=1` and a separate report path. The isolated browser allows its back/forward cache for two local pages. The check requires the same document instance, ordered persisted `pagehide`, `freeze`, `resume` and persisted `pageshow`, then a fresh key, Worker response and updated dependent value. A reload does not count. This is not evidence of an OS-level phone suspension.

The script records per-target `touchstart`, `touchend`, `click` and trust flags. If the first post-drag tap produces no click, one diagnostic retry checks recovery without converting the first miss to a pass. A delivered click that fails to switch the view is not retried.

## Local interaction record

Manually run `node scripts/record-preview-session.mjs --interactive artifacts/session.json` for a temporary browser on the local build. The new file stores aggregate counts and minute heap samples only. It contains no input text, source or document names. Close the browser to end early. Duration and active minute intervals are separate: still describe the tester's actual use and device. Use `--self-test` in place of `--interactive` to exercise the recorder automatically. A self-test never counts as human-use evidence.

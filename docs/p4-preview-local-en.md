# P4 experiment: can a verified local edit reach the first frame?

**Do not enable this route by default.** It gets a small eligible document into the first Paint, but not reliably into a presentation within 32 ms. It also holds the input thread longer. The 51,045-code-unit fixture remains on the Worker. These observations do not supersede the [matched release comparison](p4-preview-results-en.md).

## Predeclared scope and verification

This experiment compared the pinned Demo `674caab` against the isolated branch `fbea436` with the same Engine and Editor archives (SHA-256 prefixes `ef39967c6246`, `d523d4b10bdf`). Both are production builds, application and Worker diagnostics off, identical harness `4ceb848cd39a`, 1440 × 920 headless Edge 135.0.3179.66 on Windows. Four warm-ups per case were excluded from the scored samples; the first edit of each run remains in the archive. Two alternating pairs, 21 keys per case and lane, then two alternating pairs at 125 ms cadence: 336 scored keys. This is a rejection screen, not the three-pair, all-scenario qualification required to change a default. It measures Chromium frame events, not a physical display or a headed browser.

Eligibility required an exact preceding V3 result, unchanged document scope, options and author-analysis mode, no open composition, a single ASCII letter inserted into the body or end of a simple single-text paragraph of at most 512 code units, at most 3,072 code units total and 64 roots. Non-default host component mode, document expressions, network, custom host registry/options, unsafe features, diagnostics and recovery were excluded. The real SDK session compiles the entire new source and computes the requested author analysis, not speculative text. There is no extra preview Worker dispatch for that revision. Other edits use the original scheduler. No local duration is reported as a Worker RTT.

Twenty-four successive edits matched a fresh SDK oracle for the full IR, diagnostics and author analysis. Chromium 156 covered 25 normal and 24 no-Worker/no-Wasm input cases with title, links, expression, error, table, structural edits, undo and Chinese CDP composition. Local insertions returned to the regular Worker on undo with matching source, preview and ranges. Navigation, delayed A–B–A replies, UTF-16 jumps, completion, repair and composition recovery were checked separately. This is not a physical IME test.

## Outcomes

P95 in ms. DOM and handler P95 cover all 42 keys in each row. The frame replay includes all input events (13.94 ms burst P95 vs 13.97 ms in the presentation-only subset); presentation uses independently matched visible frames only. Handler time is the CDP `input` event, not time to the next frame.

| Scenario | DOM | Input handler | Paint | Presentation | First Paint / independent / keys |
|---|---:|---:|---:|---:|---:|
| Ordinary, Worker | 36.30 | 4.58 | 45.14 | 58.85 | 0 / 42 / 42 |
| Ordinary, local | 8.90 | 7.22 | 15.20 | 46.83 | 42 / 42 / 42 |
| Ordinary 125 ms, Worker | 26.80 | 5.22 | 35.69 | 59.64 | 0 / 42 / 42 |
| Ordinary 125 ms, local | 16.60 | 13.94 | 23.60 | 42.13 | 38 / 38 / 42 |
| Long, Worker control | 65.30 | 7.23 | 81.82 | 97.76 | 0 / 42 / 42 |
| Long, Worker in experimental build | 59.90 | 6.91 | 70.67 | 88.21 | 0 / 42 / 42 |
| Long 125 ms, Worker control | 78.70 | 8.07 | 90.10 | 112.28 | 0 / 42 / 42 |
| Long 125 ms, Worker in experimental build | 67.70 | 7.24 | 82.79 | 105.71 | 0 / 42 / 42 |

The first post-key Paint and the next positive-sequence Chromium presentation are distinct. The correct local ordinary preview appeared at the first Paint in 42/42 steady and 38/42 burst events, but in the next reported presentation after the key only 20/42 and 37/42 times. The steady local Paint-to-presentation P95 was 32.01 ms. Only 21/42 and 22/42 keys met 32 ms. Steady local per-run P95 was 30.18 then 46.83 ms; a single favorable run would mislead. The first local edit in each of the four runs took 37.27–53.00 ms to presentation.

Both local burst runs had actual event-timestamp gaps of 357.4 and 347.2 ms, followed by arrivals only 0.4 and 0.2 ms apart. Revisions 8 and 9 in each run reached the exact DOM but were superseded before Paint. No captured >30 ms event identifies the cause in these gaps; driver send times were not instrumented. The final source and preview matched, with no stale, unexplained missing or duplicate preview dispatches. All 168 long-document keys used the Worker, so cross-run variation there is not evidence of an optimization.

## 51k update breakdown

A separate, **non-scored** 21-key run on an isolated archive of `674caab` enabled host, React, patch-application, runtime and DOM-marker probes. Other release checks were running concurrently. Production artifacts were not modified. Every revision matched the patch's request id and revision, had one patch apply, runtime update, marker refresh and notification, and passed the boundary ordering check. Values below are measured per revision and then summarized: do not add percentiles. This run does not provide acceptance measurements.

| Interval | P50 ms | P95 ms |
|---|---:|---:|
| Worker compile, excluding author analysis | 1.00 | 2.00 |
| Worker author analysis | 6.00 | 9.00 |
| Main-thread listener → accepted result | 6.50 | 15.10 |
| ↳ patch apply, including validation | 6.00 | 14.50 |
| Acceptance → preview layout-effect commit | 20.80 | 33.40 |
| ↳ scheduling and first React pass until runtime update | 7.80 | 12.50 |
| ↳ runtime update | 3.40 | 5.10 |
| ↳ after runtime update to marker begin | 6.50 | 9.80 |
| ↳ source-marker refresh | 4.80 | 5.70 |
| ↳ runtime notification | 0.00 | 0.10 |
| Commit → verified DOM | 1.00 | 1.20 |
| Listener → verified DOM | 33.40 | 41.60 |

The acceptance-to-commit window includes scheduling and runtime work, **not** React CPU time alone. Each update carried 323 patch records including 321 uniformly shifted subtrees. The marker pass inspected 470 elements and wrote 880 attribute values. The React observer recorded three commits, no mounts and 28 unchanged or translated node render observations per revision. Instrumentation cost is included; the React inspection within the acceptance-to-commit interval measured 0.20 ms P95.

**Next control:** isolate baseline indexing, validation, subtree translation and assembly inside patch application before changing behavior. The mixed document cannot use the flat-numeric-control specialization. If suffix materialization dominates, compare the current recursive clones with a revision-scoped immutable range overlay that validates every id and bound once, never trusts a shift alone, never chains through prior revisions, and preserves public IR, source navigation, history, serialization and stale-patch fallback. Keep the Worker, renderer and marker writes unchanged in that comparison. Separately measure subscriber scope and first-pass scheduling. The 4.80 ms median marker sweep alone cannot explain this latency.

## Replay

The local evidence archive `p4-local-preview-evidence.zip` includes the 336-key traces, first-frame audit, 21-key diagnostic report, isolated patch and measurement scripts. From its root run `node verify.mjs` (Node 22; no new browser run). SHA-256: paired summary `cdd14a85cad7802b507608a0cf0c88530afdc5a04adb73f4b057dcc06dba66e1`; diagnostic raw report `b62b157862d21b3ddf70dfde6399fa4de5d658e760c0fcc02031f1394f180b6d`. These hashes identify the original pinned build, not a later repack.

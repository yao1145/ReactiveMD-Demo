# P4 keyboard-to-preview presentation

**The delivered build did not clear the end-to-end performance gates.** In three alternating pairs against the published baseline, ordinary and long-document presentation P95 measured 61.63 and 112.14 ms, or 67.95 and 106.67 ms during 125 ms bursts. Semantic, cross-block and table edits missed their targets too. The earlier single integrated run cleared those three targets; the paired delivery runs did not. Steady P95s generally increased for both builds in this window, with insufficient evidence to attribute differences to any single change or machine condition.

A later [same-frame local compilation experiment and 51k update breakdown](p4-preview-local-en.md) is separate from these release scores. That route was rejected.

Integrated Worker RTT P95 missed ordinary steady typing (23.10 ms) and cross-block edits (56.20 ms). Long typing (27.30), semantic (44.80), table (21.80) and ordinary/long bursts (15.90/25.10 ms) passed. Each build had 840 inputs: two coalesced before a send and three before DOM, leaving 838 sends and 835 independent presentations. All 1,676 request–reply pairs matched in both directions.

Measured December 14, 2026 on Windows with headless Edge 135.0.3179.66 at 1440 × 920, en-US. All scored builds were production builds with application and Worker diagnostics disabled. CDP event replay matches the key timestamp, renderer process and thread, and actual animation-frame ID. Presentation means Chromium compositor feedback, not an external display measurement.

The new Demo imports `LOCAL_DOCUMENT_EXPRESSIONS_PROTOCOL_V2`, which is absent from the published SDK. To avoid comparing two different apps, the package experiment uses Demo `fa08ceb` for both sides. Each received a separate strict installation and build with the selected tarballs. A separate comparison covers both the application and package changes together. An additional independent smoke run is not pooled with either set. See the [baseline report](p4-preview-baseline-en.md) for the original measurement, matched stages and rejected experiments.

| Artifact | npm SHA-256 | Local candidate SHA-256 |
|---|---|---|
| Engine 0.11.0 | `338716b2661ade9f5bb1d2a84ca3ac9087112bf40ff566b8b105a83be6d70043` | `ef39967c6246c23787b7c81625fa66147450e2095518fc99726080b100663b6d` |
| Editor 0.4.0 | `6a25ef77fb6f6a93fdf1368e4088c9754f36bc1d1b67e7aa20e9c9e050372fd0` | `d523d4b10bdfb4812d46fe09e5eb856936c492d000a23cc1300f313ea940a257` |

Freeze: Engine `267167b`, Editor `935ee92`, Demo `674caab`. The archives came from `d4a59b2` and `c525196` before manifest and dev-dependency pinning, respectively. Same-version packages are checked by SHA-256 and lockfile SHA-512 integrity, not version strings. Presentation P95 limits are 32, 50, 100, 150 and 60 ms for ordinary typing, long-document typing, semantic edits, cross-block undo and table edits. Worker RTT limits are 20 ms for ordinary typing and 50 ms otherwise. Burst acceptance is separate. Trace loss is not coalescing; metrics with missing evidence cannot pass.

Host: Intel Core Ultra 5 125H, Windows 10.0.26200, Node 22.19.0. Sampling suggested a 16.7 ms browser frame interval (about 60 Hz). Only actual presentation events were scored.

## Published baseline versus delivered candidate

The baseline uses `fa08ceb` and published packages. The integrated build uses `674caab` and both pinned candidates. These differences include the application and package changes together. The package-only control below isolates the package change on identical application source.

Each of three alternating pairs used four warm-ups and 40 measured keys per case, for 120 keys per condition. Bursts targeted 125 ms. Both comparisons report milliseconds and pool individual observations rather than averaging percentiles.

Across 1680 keys, 1670 received an independent frame, 10 were superseded by a newer revision and 0 lacked an explanation. No stale writeback was observed; the final source and target visibility were checked separately.

| Case | Build | 1 P50 / P95 | 2 P50 / P95 | 3 P50 / P95 | Pooled P50 / P95 | DOM P95 | Paint P95 | RTT P95 | Shown / merged / missing | Display / RTT |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ordinary | npm | 46.76 / 61.09 | 46.00 / 60.50 | 46.12 / 52.35 | 46.24 / 60.50 | 36.60 | 45.58 | 24.30 | 120 / 0 / 0 | Miss / Miss |
| Ordinary | Integrated | 45.70 / 62.11 | 46.22 / 61.63 | 45.44 / 61.15 | 45.73 / 61.63 | 37.30 | 45.54 | 23.10 | 120 / 0 / 0 | Miss / Miss |
| Complex | npm | 78.55 / 103.58 | 72.41 / 100.26 | 95.07 / 117.53 | 81.74 / 113.06 | 77.20 | 91.73 | 27.70 | 120 / 0 / 0 | Miss / Pass |
| Complex | Integrated | 88.19 / 118.94 | 73.48 / 98.51 | 87.36 / 110.84 | 82.62 / 112.14 | 71.80 | 90.04 | 27.30 | 120 / 0 / 0 | Miss / Pass |
| Semantic | npm | 87.43 / 102.78 | 82.59 / 101.61 | 101.34 / 115.80 | 87.47 / 108.24 | 83.00 | 90.61 | 40.20 | 120 / 0 / 0 | Miss / Pass |
| Semantic | Integrated | 89.38 / 118.52 | 85.12 / 105.03 | 101.90 / 119.19 | 88.90 / 117.85 | 87.20 | 99.25 | 44.80 | 120 / 0 / 0 | Miss / Pass |
| Structure | npm | 155.68 / 198.84 | 157.39 / 172.78 | 181.28 / 201.70 | 166.05 / 199.05 | 117.10 | 171.06 | 54.60 | 120 / 0 / 0 | Miss / Miss |
| Structure | Integrated | 156.77 / 192.15 | 153.33 / 173.24 | 188.49 / 207.12 | 160.60 / 200.51 | 120.20 | 173.93 | 56.20 | 120 / 0 / 0 | Miss / Miss |
| Table | npm | 70.63 / 74.81 | 57.93 / 76.24 | 59.85 / 75.83 | 58.28 / 76.00 | 43.60 | 54.76 | 21.70 | 120 / 0 / 0 | Miss / Pass |
| Table | Integrated | 52.91 / 74.65 | 56.54 / 74.70 | 70.97 / 75.18 | 57.45 / 75.18 | 43.10 | 53.61 | 21.80 | 120 / 0 / 0 | Miss / Pass |
| Ordinary burst | npm | 48.99 / 67.37 | 45.29 / 56.88 | 51.02 / 69.35 | 47.04 / 68.57 | 31.20 | 39.18 | 16.30 | 115 / 5 / 0 | Miss / Pass |
| Ordinary burst | Integrated | 46.37 / 67.95 | 42.59 / 51.42 | 46.23 / 72.17 | 45.07 / 67.95 | 30.40 | 39.13 | 15.90 | 115 / 5 / 0 | Miss / Pass |
| Complex burst | npm | 87.50 / 108.35 | 93.94 / 117.43 | 103.42 / 117.09 | 93.71 / 116.69 | 78.90 | 94.98 | 28.90 | 120 / 0 / 0 | Miss / Pass |
| Complex burst | Integrated | 91.62 / 110.42 | 88.00 / 104.46 | 91.58 / 103.22 | 91.28 / 106.67 | 69.50 | 84.23 | 25.10 | 120 / 0 / 0 | Miss / Pass |

## Delivery comparison: burst cadence and last key

| Case | Build | Run | Interval P50 / P95 / max | Last key to DOM / Paint / display | Not independently shown |
| --- | --- | --- | --- | --- | --- |
| Ordinary burst | npm | 1 | 124.50 / 139.70 / 304.00 | 33.70 / 39.18 / 61.29 | merged-before-dom: 1 |
| Ordinary burst | npm | 2 | 124.90 / 140.00 / 357.10 | 23.70 / 32.86 / 46.75 | merged-before-dom: 1, merged-before-send: 1 |
| Ordinary burst | npm | 3 | 125.00 / 138.60 / 416.40 | 29.10 / 35.34 / 47.70 | merged-before-dom: 1, merged-before-send: 1 |
| Ordinary burst | Integrated | 1 | 124.50 / 140.70 / 401.40 | 27.00 / 33.17 / 46.99 | merged-before-dom: 1, merged-before-send: 1 |
| Ordinary burst | Integrated | 2 | 124.40 / 139.20 / 359.10 | 20.00 / 27.70 / 42.58 | merged-before-dom: 1 |
| Ordinary burst | Integrated | 3 | 125.10 / 140.80 / 387.60 | 22.20 / 28.86 / 42.47 | merged-before-dom: 1, merged-before-send: 1 |
| Complex burst | npm | 1 | 124.90 / 133.50 / 136.90 | 58.30 / 69.49 / 93.71 | 0 |
| Complex burst | npm | 2 | 124.60 / 127.00 / 139.50 | 47.90 / 59.31 / 73.09 | 0 |
| Complex burst | npm | 3 | 124.30 / 139.00 / 140.60 | 68.70 / 87.18 / 103.27 | 0 |
| Complex burst | Integrated | 1 | 124.50 / 137.80 / 139.80 | 62.10 / 77.27 / 91.62 | 0 |
| Complex burst | Integrated | 2 | 125.00 / 127.30 / 137.00 | 49.80 / 60.64 / 76.33 | 0 |
| Complex burst | Integrated | 3 | 124.90 / 132.70 / 139.10 | 62.00 / 77.82 / 89.44 | 0 |

## Delivered build: reply scheduling and paint

These rows cover the 840 delivery-side keys only. Chromium message IDs connect both thread directions to the original revision. Durations use endpoints from one key at a time. Do not add or subtract percentiles. Each column is P50 / P95 in ms.

| Case | Joined / keys | Key to post | Worker handling | Compile subset | Return to dispatch | Listener to DOM | DOM to paint | Paint to display |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ordinary | 120 / 120 | 5.96 / 8.31 | 1.19 / 1.71 | 0.00 / 0.00 | 10.75 / 21.16 | 5.41 / 8.24 | 8.06 / 11.76 | 14.85 / 22.76 |
| Complex | 120 / 120 | 8.57 / 13.08 | 10.16 / 14.78 | 1.00 / 2.00 | 5.74 / 15.41 | 20.71 / 36.22 | 11.65 / 21.91 | 17.62 / 26.26 |
| Semantic | 120 / 120 | 12.15 / 20.04 | 25.26 / 37.12 | 17.00 / 24.00 | 0.07 / 7.07 | 21.44 / 29.40 | 6.87 / 13.48 | 16.85 / 27.34 |
| Structure | 120 / 120 | 15.67 / 24.35 | 36.08 / 48.37 | 20.00 / 29.00 | 0.06 / 6.55 | 30.62 / 47.21 | 41.53 / 58.33 | 29.22 / 39.44 |
| Table | 120 / 120 | 6.69 / 11.83 | 3.14 / 4.85 | 1.00 / 2.00 | 10.08 / 17.72 | 9.55 / 16.04 | 9.21 / 14.13 | 15.01 / 26.39 |
| Ordinary burst | 118 / 120 | 6.44 / 9.32 | 1.29 / 1.81 | 0.00 / 1.00 | 8.68 / 14.52 | 5.74 / 9.14 | 6.61 / 11.50 | 14.56 / 31.39 |
| Complex burst | 120 / 120 | 9.02 / 11.83 | 11.33 / 16.13 | 1.00 / 2.00 | 2.74 / 7.68 | 27.02 / 36.99 | 13.51 / 20.94 | 19.16 / 26.41 |

For ordinary steady typing, 120 of 120 replies were posted before the first observed Paint following input. On 113 keys, every observed painted frame presented within 32 ms had already closed by main-thread dispatch. The 50 ms long-document figure was 109 of 120. These observations describe event order, not a hardware limit or continuous CPU occupation.

Compile telemetry is integer milliseconds; zero does not imply no work. The replay preserves signed cross-thread timestamp overlaps (4). Other Paint events between the correct DOM and the scored Paint: 0. Frame identity comes from compositor feedback, not an assumed rAF interval.

## Package changes on an unchanged Demo

Each run has four warm-ups and 40 measured keys. Three alternating pairs yield 120 keys per build and scenario. Percentiles use individual samples, not run averages. Burst cases target a 125 ms cadence. All times in ms.

| Case | Package | 1 P50 / P95 | 2 P50 / P95 | 3 P50 / P95 | Pooled P50 / P95 | RTT P95 | Frames / merged / missing | Display / RTT |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ordinary | npm | 46.65 / 47.40 | 47.11 / 47.52 | 47.12 / 47.64 | 46.91 / 47.63 | 15.50 | 120 / 0 / 0 | Miss / Pass |
| Ordinary | RC | 46.35 / 47.48 | 46.52 / 47.17 | 47.07 / 47.55 | 46.68 / 47.52 | 15.50 | 120 / 0 / 0 | Miss / Pass |
| Complex | npm | 64.18 / 93.65 | 61.00 / 78.76 | 71.27 / 88.24 | 63.18 / 88.24 | 25.90 | 120 / 0 / 0 | Miss / Pass |
| Complex | RC | 62.90 / 79.63 | 75.23 / 90.46 | 64.07 / 79.22 | 70.39 / 86.40 | 28.10 | 120 / 0 / 0 | Miss / Pass |
| Semantic | npm | 60.72 / 90.87 | 59.03 / 61.83 | 60.88 / 76.16 | 60.46 / 85.14 | 29.40 | 120 / 0 / 0 | Pass / Pass |
| Semantic | RC | 72.51 / 88.46 | 60.30 / 81.67 | 75.28 / 91.13 | 73.39 / 88.61 | 31.20 | 120 / 0 / 0 | Pass / Pass |
| Structure | npm | 120.75 / 143.55 | 108.87 / 123.95 | 114.94 / 150.78 | 111.16 / 142.86 | 42.80 | 120 / 0 / 0 | Pass / Pass |
| Structure | RC | 123.32 / 161.35 | 118.22 / 142.43 | 109.68 / 127.74 | 117.26 / 149.78 | 42.00 | 120 / 0 / 0 | Pass / Pass |
| Table | npm | 44.89 / 57.12 | 45.48 / 45.89 | 44.56 / 45.77 | 45.06 / 55.34 | 18.30 | 120 / 0 / 0 | Pass / Pass |
| Table | RC | 44.81 / 59.43 | 45.01 / 45.81 | 45.01 / 59.63 | 45.01 / 58.66 | 21.30 | 120 / 0 / 0 | Pass / Pass |
| Ordinary burst | npm | 40.35 / 48.33 | 41.80 / 49.09 | 41.07 / 54.43 | 41.14 / 49.09 | 14.60 | 118 / 2 / 0 | Miss / Pass |
| Ordinary burst | RC | 41.61 / 49.47 | 42.13 / 59.85 | 42.49 / 49.39 | 41.86 / 49.39 | 14.00 | 117 / 3 / 0 | Miss / Pass |
| Complex burst | npm | 60.46 / 71.96 | 64.90 / 78.17 | 63.93 / 73.80 | 63.08 / 75.45 | 18.10 | 120 / 0 / 0 | Miss / Pass |
| Complex burst | RC | 56.90 / 68.72 | 61.75 / 72.87 | 60.89 / 72.56 | 60.41 / 72.56 | 16.60 | 120 / 0 / 0 | Miss / Pass |

## Burst coverage and last frame

| Case | Package | Run | Intervals P50 / P95 / max | Last key to DOM / Paint / presentation |
| --- | --- | --- | --- | --- |
| Ordinary burst | npm | 1 | 124.50 / 140.10 / 255.40 | 24.50 / 33.10 / 48.65 |
| Ordinary burst | npm | 2 | 125.00 / 138.30 / 139.20 | 15.10 / 23.36 / 38.50 |
| Ordinary burst | npm | 3 | 124.60 / 140.80 / 333.40 | 16.80 / 22.18 / 37.39 |
| Ordinary burst | RC | 1 | 124.70 / 142.80 / 252.30 | 24.00 / 37.14 / 48.62 |
| Ordinary burst | RC | 2 | 124.50 / 139.70 / 333.60 | 21.70 / 32.52 / 47.32 |
| Ordinary burst | RC | 3 | 124.70 / 139.20 / 303.00 | 16.30 / 27.56 / 42.49 |
| Complex burst | npm | 1 | 124.60 / 140.10 / 140.50 | 36.40 / 42.62 / 66.44 |
| Complex burst | npm | 2 | 124.60 / 139.20 / 139.30 | 31.80 / 38.52 / 44.03 |
| Complex burst | npm | 3 | 124.70 / 137.60 / 138.90 | 35.90 / 42.42 / 49.64 |
| Complex burst | RC | 1 | 124.30 / 139.50 / 140.20 | 31.80 / 38.16 / 57.04 |
| Complex burst | RC | 2 | 124.50 / 139.60 / 140.10 | 38.20 / 54.17 / 69.83 |
| Complex burst | RC | 3 | 124.80 / 138.30 / 139.90 | 33.30 / 40.91 / 56.13 |

## Separate integrated Demo check

This run changes the application and both packages. Its difference is not attributable to any one change. The harness and inputs are unchanged.

| Case | DOM P95 | Paint P95 | Display P50 / P95 | RTT P95 | Frames / merged / missing | Display / RTT |
| --- | --- | --- | --- | --- | --- | --- |
| Ordinary | 23.00 | 33.66 | 46.97 / 47.59 | 15.10 | 40 / 0 / 0 | Miss / Pass |
| Complex | 46.90 | 58.18 | 62.62 / 74.64 | 24.50 | 40 / 0 / 0 | Miss / Pass |
| Semantic | 47.20 | 52.73 | 60.07 / 75.42 | 25.80 | 40 / 0 / 0 | Pass / Pass |
| Structure | 63.70 | 88.62 | 107.62 / 121.28 | 32.70 | 40 / 0 / 0 | Pass / Pass |
| Table | 23.20 | 31.12 | 45.33 / 45.88 | 10.90 | 40 / 0 / 0 | Pass / Pass |
| Ordinary burst | 22.40 | 33.28 | 40.43 / 48.39 | 14.20 | 39 / 1 / 0 | Miss / Pass |
| Complex burst | 40.10 | 53.64 | 59.41 / 68.39 | 16.70 | 40 / 0 / 0 | Miss / Pass |

## Off-score: matched stages in the earlier integrated run

The earlier 280-key production run had diagnostics disabled and is excluded from pooled pairs. All 280 messages matched in both directions. One ordinary burst revision was superseded and 279 keys had an independent presentation.

| Case | Layout count before dispatch | Layout ms | Layout count after dispatch | Layout ms | Display of prior closed frame | Correct frame |
| --- | --- | --- | --- | --- | --- | --- |
| Ordinary | 3.00 / 3.00 | 1.27 / 1.76 | 1.00 / 1.00 | 0.94 / 1.08 | 30.33 / 30.89 | 46.97 / 47.59 |
| Complex | 3.00 / 4.00 | 2.83 / 3.81 | 1.00 / 1.00 | 2.40 / 3.00 | 32.98 / 46.69 | 62.62 / 74.64 |
| Semantic | 3.00 / 4.00 | 3.01 / 3.74 | 2.00 / 3.00 | 3.34 / 4.47 | 28.09 / 44.12 | 60.07 / 75.42 |
| Structure | 4.00 / 10.00 | 4.95 / 7.44 | 1.00 / 2.00 | 12.32 / 16.89 | 57.53 / 83.51 | 107.62 / 121.28 |
| Table | 2.00 / 2.00 | 1.43 / 1.67 | 1.00 / 1.00 | 3.80 / 4.30 | 28.66 / 29.24 | 45.33 / 45.88 |
| Ordinary burst | 3.00 / 3.00 | 1.51 / 1.94 | 1.00 / 1.00 | 0.94 / 1.17 | 23.30 / 31.44 | 40.43 / 48.39 |
| Complex burst | 3.00 / 3.00 | 2.65 / 3.09 | 1.00 / 2.00 | 2.51 / 3.32 | 26.25 / 35.07 | 59.41 / 68.39 |

In ordinary typing, all 40 replies were posted before the initial Paint but dispatched on the main thread afterward. The closed frame appeared at 30.33 / 30.89 ms; the correct frame at 46.97 / 47.59 ms. On the long document, Worker handling took 6.65 / 9.02 ms, and the listener to correct DOM took 14.26 / 22.91 ms. Optimizing the compile substage alone does not remove the frame wait.

## Where the same candidate spent additional time

The integrated dist, host, browser, locale, viewport, fonts and fixtures match. The earlier rAF-derived estimate was about 60 Hz and the later estimate about 60 Hz. The score path did not sample CPU temperatures, live frequencies or GPU usage, so it does not establish throttling or background activity.

Each later round is aligned to the earlier independent run by case, key and ordinal. Only independent presentations with complete two-way attribution on both sides count. Values are means of later minus earlier durations for each matched key, in ms. The same earlier key is reused across rounds, not three independent machine-state controls. This describes where elapsed time increased, not why.

| Case | N | Input to post | Post to Worker | Worker | Reply to task | Task to listener | Listener to DOM | DOM to paint | Paint to display | Total |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ordinary | 120 | 2.18 | 0.01 | 0.24 | -0.36 | 0.07 | 1.65 | -2.05 | 0.12 | 1.86 |
| Complex | 120 | 3.05 | 0.01 | 3.23 | -1.37 | 1.26 | 7.45 | 3.80 | 1.59 | 19.01 |
| Semantic | 120 | 5.08 | 0.01 | 9.32 | -0.36 | 1.48 | 7.83 | 2.63 | 3.05 | 29.04 |
| Structure | 120 | 6.64 | 0.02 | 15.17 | 0.30 | 2.13 | 12.99 | 16.76 | -0.99 | 53.02 |
| Table | 120 | 2.76 | 0.01 | 1.10 | 2.85 | 0.07 | 3.28 | 0.76 | 2.32 | 13.15 |
| Ordinary burst | 112 | 1.20 | 0.06 | 0.23 | 2.73 | 0.11 | 2.52 | -1.95 | 1.30 | 6.20 |
| Complex burst | 120 | 1.96 | -0.02 | 4.43 | 0.38 | 1.92 | 11.79 | 5.97 | 3.70 | 30.14 |

The steady long-document mean rose by 19.01 ms, including 7.45 ms from the listener to correct DOM. Sustained long-document latency rose by 30.14 ms, including 11.79 ms in the same stage. The 53.02 ms cross-block increase was concentrated in DOM-to-Paint, Worker handling and listener-to-DOM. Ordinary typing showed a smaller mean change but still missed its tail target.

## Single-factor experiments

Of the initial scheduling experiments only `6896399` was retained: avoid mirroring the scheduler’s pending flag into a second React update. The integrated application also includes plugin, language-service and SDK changes. The isolated author-span translation trial `f19d07b` used the same older application and Editor for three 21-key pairs. Long-document analysis P50 / P95 fell from 3 / 6 to 0 / 1 ms, but Worker RTT P95 went from 25.00 to 25.20 ms and presentation P95 went from 72.92 to 77.13 ms. Ordinary presentation P95 went from 47.62 to 47.67 ms. It was not adopted.

Two experiments on top of the integrated app: `fa91699` synchronously publishes only active asynchronous Worker responses. `2e9a3c0` streamlines absolute source marker updates after a position shift while retaining ownership checks for nested documents. This screen is excluded from the scored pairs. Only the first, matched round is shown; the incomplete second round is retained separately and not pooled. It completed 8 of 12 browser runs, each with 21 keys per scenario. Triples below are P95 for the frozen build, synchronous publication and marker refresh, in that order.

| Case | Keys | Frames | Listener to DOM | Layouts | Paint | Presentation |
| --- | --- | --- | --- | --- | --- | --- |
| Ordinary | 21 / 21 / 21 | 21 / 21 / 21 | 7.40 / 6.40 / 7.10 | 5 / 5 / 5 | 44.23 / 37.04 / 45.47 | 59.21 / 52.58 / 60.44 |
| Complex | 21 / 21 / 21 | 21 / 21 / 21 | 39.70 / 29.70 / 40.60 | 5 / 4 / 5 | 97.15 / 78.89 / 93.81 | 113.51 / 101.32 / 107.79 |
| Semantic | 21 / 21 / 21 | 21 / 21 / 21 | 32.30 / 24.10 / 34.20 | 7 / 6 / 7 | 92.28 / 80.89 / 90.63 | 116.40 / 102.38 / 109.06 |
| Structure | 21 / 21 / 21 | 21 / 21 / 21 | 40.00 / 41.60 / 46.20 | 11 / 11 / 11 | 155.89 / 168.51 / 160.25 | 191.22 / 200.02 / 192.43 |
| Table | 21 / 21 / 21 | 21 / 21 / 21 | 11.00 / 12.90 / 14.90 | 4 / 4 / 4 | 49.97 / 44.04 / 53.07 | 75.34 / 67.21 / 73.38 |
| Ordinary burst | 21 / 21 / 21 | 19 / 19 / 19 | 8.50 / 8.40 / 9.10 | 4 / 4 / 4 | 37.14 / 34.46 / 37.17 | 68.61 / 55.77 / 68.46 |
| Complex burst | 21 / 21 / 21 | 21 / 21 / 21 | 41.40 / 38.20 / 39.10 | 5 / 4 / 5 | 86.33 / 84.59 / 93.98 | 106.86 / 107.07 / 111.54 |

Both variants separately passed Chromium V3 Worker and no-Worker/no-Wasm tests, delayed real replies during rapid A-B-A edits, IME composition and recovery. Edge covered linked controls, translated ranges, navigation and diagnostics. An additional 18 engine tests covered translation and React bridging.

Neither variant was selected. Synchronous publication reduced long-document steady P95 from 113.51 to 101.32 ms in this screen but increased cross-block P95 from 191.22 to 200.02 ms and sustained long-document P95 from 106.86 to 107.07 ms. The marker trial reached 107.79 ms steady and 111.54 ms sustained on the long document. Neither cleared the 32 / 50 ms gates or had enough independent pairs to support a stable improvement.

## Browser and device coverage

The frozen build ran in Chromium 156.0.8078.4, Firefox 157.0 and Playwright WebKit 27.2, with V3 Worker and with Worker/Wasm disabled. There were 126 edit-and-undo cases plus Chromium CDP Chinese composition and a following key, 253 DOM transitions in total. These correctness checks are not per-key frame timing.

An isolated touch context used 390 × 844, DPR 2 and 4× CPU slowdown. Checks covered UTF-16 selection across landscape and reduced-height views, typing after Chinese composition and a linked slider. The ordinary tab switch produced no observed freeze. An independent Edge back/forward cache run observed persisted `pagehide`, freeze, resume and persisted `pageshow`. The document instance and slider value survived, and a fresh key produced a new V3 reply and updated the target.

Touch comparisons were separate from timing, three runs per build. A second activation cannot turn a first-tap miss into a pass.

| Build | Run | Slider | First Edit tap after drag (trusted events) | First switch | Retry |
| --- | --- | --- | --- | --- | --- |
| npm | 1 | 2 → 5 | touchstart, touchend | No | Yes |
| Integrated | 1 | 2 → 5 | touchstart, touchend | No | Yes |
| Integrated | 2 | 2 → 4 | touchstart, touchend | No | Yes |
| npm | 2 | 2 → 5 | touchstart, touchend | No | Yes |
| npm | 3 | 2 → 5 | touchstart, touchend | No | Yes |
| Integrated | 3 | 2 → 4 | touchstart, touchend | No | Yes |

All three runs per build missed the first Edit activation after dragging. The target received trusted touchstart and touchend, but no click; the second tap switched back with the correct source in all six runs. Earlier independent runs also include first-tap successes. The behavior reproduces on the published baseline, so this is not evidence for a new candidate regression. It does not isolate a physical phone defect or a browser-emulation-only cause.

A shrunken viewport is not a native soft keyboard. Desktop WebKit is not Safari. Native Safari, actual phones, OS Chinese IME, keyboard occlusion, device rotation, OS backgrounding, resource loading on real hardware and low-end devices are still unverified. The opt-in two-hour session recorder ran only its automated smoke check: three heap samples and `durationComplete=false`. Engine soak evidence is separate.

## Replay and next experiment

Integrated production digest `217b6a9f83f189f7f32d7e10eccaeb6e2a11cebdfa7bad7b9e4cae0ba3f2ce09`, lock `273e0bb99416955cb4b4ae4b4502a7c2175ad755d249c7d105fab111e5522182`, harness `0ca97301425ff72e6f70f095058179fc3adf39553696e8c7d72a58c7793ebfbc`. UTC+8: package pairs about 14:06–14:11, independent integrated verification around 14:11, combined pairs about 14:35–14:41.

| Report under `artifacts/` | SHA-256 |
|---|---|
| `p4-frozen-pairs/comparison.json` | `d82a49b87ec575438f6f2d3c3d9aa67e52a606629ee35ee33577d2eaa54433a3` |
| `p4-release-pairs/comparison.json` | `18083d3beb3eecac52abec076401b367322e4e103898aa70df2eebe93881a901` |
| `p4-release-dispatch.json` | `6430d3559378aa60d3eaa8b80b1c6460a4d7e1b6a6262e77e959e910484b464a` |
| `p4-window-comparison.json` | `20a4faac42e840c5d5a31cc529463b61d9c0147a00ed0f4cf81dd9ed3da980d7` |
| `p4-layout-screen/screen.json` | `d76f94aec9bd1746d81c4f5085cc0119df864e730e9209642bb64d265a1954c6` |
| `p4-touch-pairs/summary.json` | `4d61b2d1edbc8a51b697e3f6ab8ee68eebe6de730fde0b613f3d6e610c40405e` |
| `p4-integrated-steady.json` | `86baef3f77f73a45a32f5e4762f6a16c6e35a37b3df6e15d34d69ffed08c64d5` |
| `p4-integrated-continuous.json` | `e950dfd1556c4b40c84bf1e462e6659d803c50cde1966ee4d834ff024336abd2` |

The local measurement workspace keeps the raw reports, per-case `.trace.json.gz`, diagnostic and trial records in `artifacts/`. `p4-frozen-pairs` changes packages only. `p4-release-pairs` changes the application and packages. `p4-integrated-*` is the earlier independent run. Replay recomputes attribution, quantiles and coverage separately. See [measurement instructions](preview-benchmark-en.md).

```sh
node --test scripts/preview-timing.test.mjs
node scripts/compare-preview.mjs --replay artifacts/p4-frozen-pairs
node scripts/compare-preview.mjs --replay artifacts/p4-release-pairs
node scripts/preview-dispatch.mjs artifacts/p4-integrated-steady.json artifacts/dispatch-replay.json
```

The next ordinary-document experiment should test whether a bounded local update can finish within the editor frame while retaining full output, location and diagnostic parity. Recompiling twice, delaying later keys or changing Worker coverage would not be a like-for-like win. For long documents, instrument patch application, source marker writes and React commits separately before batching unchanged-node reuse. Keep visibility, semantic and stale-write checks intact and do not move publication costs outside the clock.

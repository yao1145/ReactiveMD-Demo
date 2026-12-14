# P4 preview baseline

The [complete baseline tables](p4-preview-baseline-ch.md) retain P3 for historical context. The production Playground was built twice from Demo `1e353e9`: once with its original lock and once with the npm-published Editor. The lock's Editor 0.4.0 and the published Editor 0.4.0 have different CSS and documentation; only the latter is the public reference. Both published package tarballs were checked against npm SHA-512 integrity and pinned by SHA-256.

- reactive-md@0.11.0: `338716b2661ade9f5bb1d2a84ca3ac9087112bf40ff566b8b105a83be6d70043`
- reactive-md-editor@0.4.0: `6a25ef77fb6f6a93fdf1368e4088c9754f36bc1d1b67e7aa20e9c9e050372fd0`

The first Windows run used production bundles in headless Edge 135.0.3179.66 at 1440 × 920, en-US, approximately 60 Hz. Each case used four warm-up keys and 40 measured keys. All 200 response-paced keys presented independent frames. Presentation P95 was 70.70 ms for ordinary typing, 94.90 for a 51,045-code-unit document, 89.34 for changing an expression, 132.58 for replacing and undoing a cross-block selection, and 74.52 for editing an 800-row table. Continuous tests at a nominal 125 ms cadence showed 38/40 ordinary frames (P95 53.48 ms) and 40/40 long-document frames (113.31 ms). Both final documents matched the expected edits. These values describe Chromium compositor events, not a physical display.

A separate probe-enabled run associated all 279 Worker requests with their document, purpose, request, source revision and trace identifier. In a single 121.59 ms long-document frame, the Worker spent 10.3 ms, including 1 ms compiling and 8 ms on author analysis. Return queue, host decoding, React work and painting accounted for most of the time. The 20,141 B patch and 211,638 B analysis are JSON sizes, not structured-clone costs. This run is excluded from the production score.

Two screening passes ran seven setups in opposite order, with 21 ordinary and 21 long-document keys per setup. All 588 keys presented independently. Removing the redundant scheduler-pending render reduced long-document P95 from 117.87 to 103.41 ms and from 102.94 to 90.90 ms. Ordinary results were mixed. The change (`6896399`) passed 126 edit/undo cases across Chromium, Firefox and WebKit with and without Workers/Wasm, plus one Chromium composition test. The other performance experiments, including a separate analysis Worker, synchronous publication and reference-root reuse, did not demonstrate enough consistent frame benefit for adoption.

See the [measurement guide](preview-benchmark-en.md) for the independent paired comparison. The original script saved sample and frame records, not raw traces. The newer diagnostic, screening and paired runs retain compressed CDP traces beside the JSON reports.

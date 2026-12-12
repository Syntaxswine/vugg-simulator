# SIM 287 diffusion and performance review

Review branch `codex/vugg-science-review` starts at `da1d0b9e0f2845a2d16e503883e3e7144be84174`. This is a development build. The commissioned reference remains SIM 286. The unchanged browser verifier rejected the SIM 287 candidate. Integration and release are on hold.

## What changed

A Simulation advance that immediately leads to a checkpoint can avoid projecting and hashing the whole grid twice. Public advance calls still return a fingerprint. Checkpoints recompute it from live state so that edits within the same step remain detectable.

Creative diffusion now uses the smallest integer pass count `n > D × rate`, where D is the maximum stencil degree. A full-degree cell keeps weight `1 − D × rate / n > 0`. Simple nonnegativity would permit equality. At equality an alternating pattern on a regular grid can swap values every pass without damping. For that reason the count is `floor(D × rate) + 1`, including at integers. Rate 1 takes seven passes for six neighbors and five for four. Rate 1/6 on the voxel grid takes two. The 0.05 default still takes one pass. All passes share the same radial depth selection.

The new test observes the actual pass count and coefficients just below, at and above each boundary within the supported range. It also checks the center of a 100 ppm pulse at 1/6 against the two-pass solution. Other tests cover mass, nonnegativity, a uniform tracer, seam transport, depth cadence and checkpoint replay. The model identity changes because custom rates can alter geology. SIM 286 saves remain exportable but cannot be replayed directly under SIM 287.

## Measurements

[Timings and sample hashes](diffusion-review-measurements.json) were collected on Windows x64, Node 24.15.0. Each time is the median of three ten-step samples with seed 42, authored cavity seeds, strip capture and a persisted checkpoint after each step. The jsdom benchmark excludes rendering, browser scheduling and final strip storage. These are local measurements with a fixed checkpoint schedule.

| Scenario | SIM 286 (ms) | SIM 287 (ms) | Time saved |
|---|---:|---:|---:|
| First Crystal | 3106.7 | 1935.6 | 38% |
| MVT | 3371.7 | 2084.3 | 38% |
| Bisbee | 6922.1 | 5081.8 | 27% |

The [Node comparison](diffusion-node-compare.mjs) matched 26 samples across six scenarios on both compiled versions. It hashes the state projection excluding only `simVersion` and `modelDigest`, and separately hashes the two strip sample arrays. It does not cover final strip metadata, all seeds or browser interactions. Direct Node fingerprints differed from browser fingerprints on both versions. No Node values are used as browser expectations.

## Browser observations and open gate

The [complete field diff](diffusion-browser-diff.json) compares the archived SIM 286 browser payload with the owned workflow's runtime and candidate journeys. All 17 changed fields are shown. Eight fingerprints differ across four before/after pairs. Each pair still agrees internally. The remaining differences are the SIM version, two simulation run IDs, four strip fields and two Chrome runtime fields. Chrome moved from 156.0.8078.80 to 158.0.8127.37. The browser change requires separate review.

The owned workflow completed 19 checks. Cancellation was observed at step 3 after 300 ms including browser communication. On comparison copies, substituting the old version and model digest recovered all eight archived fingerprints and the raw and compressed strip hashes. The unchanged verifier then rejected Creative completion geology. The observations are for inspection only. No reference values were changed and no receipt was published.

In a separate in-app browser check, Shigar at 70 steps with seed 42 and shape seed 1985 produced matching visible text and 18 crystals on both builds. SIM 287 Creative mode also completed ten steps at rate 1.00. Settings overlapped the center of the 0.2 s speed control at 1,265 CSS pixels on both builds. Keyboard activation worked.

## Review checks and reproduction

Type checking and the generated build check passed. The guarded suites passed 137 tests across voxels (36), local state (28), mesh (15), Creative controls (37), command protocol (14) and cost ledger (7). The earlier 70-step Bisbee budget passed in 5.12 seconds with six accepted erosions. The six-commit memory check passed.

Run the following serially after installing dependencies. For the cross-version comparison, pass the path to a separately compiled checkout of the base commit as the optional argument to the Node comparison. The benchmark on this branch checks each step against the public command path and reports optimized timings.

```sh
npm run typecheck
npm run build:check
npm test -- --file tests-js/voxel-grid.test.ts --file tests-js/local-state-foundation.test.ts --file tests-js/mesh-cells.test.ts
npm test -- --file tests-js/creative-controls.test.ts --file tests-js/simulation-command-protocol.test.ts --file tests-js/test-quarry-ledger.test.ts
npm run test:bisbee-budget
npm run test:cavity-memory-budget
node --max-old-space-size=512 tools/player-path-benchmark.mjs
node --max-old-space-size=512 proposals/evidence/diffusion-node-compare.mjs
node tools/browser-workflow.mjs --diffusion-identity-proof
```

The last command performs the browser comparison without writing a guided receipt. Outstanding work includes fresh verifier reconciliation, diffusion identity confirmation, Schneeberg commissioning, science and multi-seed evidence, locality checks, release validation and the full serial suite. Reference replacement, receipt publication, release generation and integration require explicit approval.

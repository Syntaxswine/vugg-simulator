#!/usr/bin/env node
// Run after npm run build:check. Measures the Simulation loop in jsdom, excluding
// rendering, async yields and final strip persistence. Never updates baselines.
import assert from 'node:assert/strict';
import { loadSimBundle } from './_harness.mjs';

const runs = Number(process.argv[2] ?? 3);
if (!Number.isSafeInteger(runs) || runs < 1 || runs > 10) {
  throw new Error('Usage: node tools/player-path-benchmark.mjs [runs 1..10]');
}
const {
  SIM_VERSION, StripRecorder, makeSimulationStartCommand, startSimulationCommandRuntime,
  makeSimulationAdvanceCommand, applySimulationCommand, _advanceSimulationForCheckpoint,
  createSimulationCheckpoint,
  persistSimulationCheckpoint,
} = await loadSimBundle({
  toolName: 'player-path-benchmark',
  extraExports: [
    'StripRecorder', 'makeSimulationStartCommand', 'startSimulationCommandRuntime',
    'makeSimulationAdvanceCommand', 'applySimulationCommand', '_advanceSimulationForCheckpoint',
    'createSimulationCheckpoint',
    'persistSimulationCheckpoint',
  ],
});

const steps = 10;
const seed = 42;
function measure(id, execute) {
  const runtime = startSimulationCommandRuntime(makeSimulationStartCommand(id, seed));
  const sim = runtime.sim;
  const recorder = new StripRecorder(sim, { duration_steps: steps, notes: id });
  sim._stripRecorder = recorder;
  const timings = { engine: 0, strip: 0, command: 0, checkpoint: 0, storage: 0, total: 0, worstStep: 0 };
  const capture = recorder.captureStep;
  const advance = sim.run_step;
  recorder.captureStep = function (...args) {
    const start = performance.now();
    try { return capture.apply(this, args); }
    finally { timings.strip += performance.now() - start; }
  };
  sim.run_step = function (...args) {
    const start = performance.now();
    try { return advance.apply(this, args); }
    finally { timings.engine += performance.now() - start; }
  };
  // Hold the checkpoint schedule fixed across machines and implementations.
  // Each sampled advance exceeded the UI's 12 ms yield threshold in the review.
  const fingerprints = [];
  for (let i = 0; i < steps; i++) {
    const start = performance.now();
    const result = execute(runtime, makeSimulationAdvanceCommand(1));
    const afterCommand = performance.now();
    const checkpoint = createSimulationCheckpoint(runtime);
    const afterCheckpoint = performance.now();
    persistSimulationCheckpoint(checkpoint);
    const end = performance.now();
    timings.command += afterCommand - start;
    timings.checkpoint += afterCheckpoint - afterCommand;
    timings.storage += end - afterCheckpoint;
    timings.total += end - start;
    timings.worstStep = Math.max(timings.worstStep, end - start);
    assert.equal(result.step, i + 1);
    if (execute === applySimulationCommand) assert.equal(result.fingerprint, checkpoint.stateFingerprint);
    fingerprints.push(checkpoint.stateFingerprint);
  }
  assert.equal(recorder.capturedSteps, steps);
  timings.command -= timings.engine;
  timings.engine -= timings.strip;
  return { timings, fingerprints, shapeSeed: sim.conditions.wall.shape_seed };
}

for (const scenario of ['tutorial_first_crystal', 'mvt', 'bisbee']) {
  // Reference retains the old advance + checkpoint path, including both hashes.
  const reference = measure(scenario, applySimulationCommand);
  const samples = Array.from({ length: runs }, () => measure(scenario, _advanceSimulationForCheckpoint));
  const [first] = samples;
  const medianMs = {};
  for (const sample of samples) assert.deepEqual(sample.fingerprints, reference.fingerprints);
  for (const name of Object.keys(first.timings)) {
    const values = samples.map(s => s.timings[name]).sort((a, b) => a - b);
    const mid = Math.floor(runs / 2);
    medianMs[name] = +((values[mid] + values[runs - 1 - mid]) / 2).toFixed(1);
  }
  console.log(JSON.stringify({
    scenario, seed, shapeSeed: first.shapeSeed, simVersion: SIM_VERSION,
    node: process.version, runs, steps, medianMs,
    worstStepMs: +Math.max(...samples.map(s => s.timings.worstStep)).toFixed(1),
    finalFingerprint: first.fingerprints.at(-1),
  }));
}

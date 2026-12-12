// Run against a compiled checkout. This verifies the sampled Node states only.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const root = resolve(process.argv[2] ?? '.');
const {loadSimBundle} = await import(pathToFileURL(resolve(root, 'tools/_harness.mjs')).href);
const b = await loadSimBundle({extraExports: [
  'simulationStateProjection', 'startSimulationCommandRuntime', 'makeSimulationStartCommand',
  'createConservedCarbonateBoundaryConfig', 'StripRecorder',
]});
const evidence = JSON.parse(readFileSync(new URL('./diffusion-review-measurements.json', import.meta.url)));
assert.ok([286, 287].includes(b.SIM_VERSION));
const samples = [];
for (const [id, steps, creative] of [
  ['tutorial_mn_calcite', 0, true], ['tutorial_travertine', 50, true],
  ['shigar_pegmatite', 70, false], ['tutorial_first_crystal', 10, false],
  ['mvt', 10, false], ['bisbee', 10, false],
]) {
  const rt = b.startSimulationCommandRuntime(b.makeSimulationStartCommand(id, 42));
  if (creative) {
    b.setSeed(42);
    const {conditions: c, events} = b.SCENARIOS[id]();
    c._scenario ||= {};
    c._scenario.carbonate_boundary ??= b.createConservedCarbonateBoundaryConfig(c.fluid, c.temperature, {
      mode: c._scenario.open_to_atmosphere ? 'open' : 'closed',
      target_pCO2_bar: c._scenario.atmospheric_pCO2_bar ?? 4.2e-4,
      headspace_L_per_kg_water: 1,
      initialization: 'creative_scenario_initial_DIC_plus_pH_to_reduced_alkalinity',
    });
    rt.sim = new b.VugSimulator(c, events);
  }
  const sim = rt.sim;
  const strip = new b.StripRecorder(sim, {duration_steps: steps || 1, notes: 'comparison'});
  sim._stripRecorder = strip;
  for (let i = 0; i <= steps; i++) {
    if (i > 0) sim.run_step();
    if (i !== 1 && i !== steps && i % 10 !== 0) continue;
    const {simVersion, modelDigest, ...physical} = b.simulationStateProjection(sim);
    assert.equal(simVersion, b.SIM_VERSION);
    assert.ok(modelDigest);
    samples.push({
      id, i,
      physics: createHash('sha256').update(JSON.stringify(physical)).digest('hex'),
      strip: createHash('sha256').update(strip.chipData).update(strip.floorData).digest('hex'),
    });
  }
}
assert.deepEqual(samples, evidence.matching_node_samples);
console.log(`SIM ${b.SIM_VERSION} matched ${samples.length} Node samples`);

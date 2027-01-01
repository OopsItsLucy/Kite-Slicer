'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { parseMotion } = require('../core/motion.mjs')
const { stepProof, stepPlan, inspectSteps, measuredBands } = require('../core/color-steps.mjs')
const { printBadge } = require('../core/kite-sample.mjs')
test('A firmware display counter does not double native layers or include the initial priming move', () => {
  const code = [
    '; total layer number: 2',
    ';LAYER_COUNT:2',
    'M83',
    ';LAYER:0',
    'G1 X50 E7',
    ';LAYER_CHANGE',
    ';Z:0.2',
    ';HEIGHT:0.2',
    ';LAYER:1',
    'SET_PRINT_STATS_INFO CURRENT_LAYER=1',
    ';TYPE:Outer wall',
    'G1 Z0.2',
    'G1 X10 E1',
    ';LAYER_CHANGE',
    ';Z:0.4',
    ';HEIGHT:0.2',
    'M600',
    ';LAYER:2',
    'SET_PRINT_STATS_INFO CURRENT_LAYER=2',
    'G1 Z0.4',
    'G1 X20 E2',
    '; layer_change_gcode = M73 L{layer_num+1}',
  ].join('\n')
  const p = parseMotion(code, { geometry: true, layerFlow: true, objectTools: true })
  assert.deepEqual(
    p.layers.map((v) => v.z),
    [0.2, 0.4]
  )
  assert.equal(p.stats.events.find((x) => x.type === 'pause').layer, 2)
  assert.deepEqual([...p.layerFlow], [0, 0, 1, 0, 1, 0, 2, 0])
  assert.deepEqual(
    p.layers.map((v) => v.objectTools),
    [[0], [0]]
  )
  assert.equal(p.stats.extruded[0], 3)
})
test('Keep the numbered family when it alone matches the declared count', () => {
  const p = parseMotion(
    ';LAYER_COUNT:2\n;LAYER_CHANGE\nM83\n;LAYER:0\nG1 Z0.22\nG1 X6 E2\n;LAYER:1\nG1 Z0.42\nM600\nG1 X2 E1'
  )
  assert.deepEqual(
    p.layers.map((v) => v.z),
    [0.22, 0.42]
  )
  assert.equal(p.stats.events[0].layer, 2)
})
test('Layer markers still support numeric rafts, named, and markerless external jobs', () => {
  for (const marks of [
    [';LAYER:-1', ';LAYER:0'],
    [';CHANGE_LAYER', ';CHANGE_LAYER'],
    ['', ''],
  ]) {
    const p = parseMotion(
      ['M83', marks[0], 'G1 Z0.24', 'G1 X8 E4', marks[1], 'G1 Z0.44', 'G1 X0 E1'].join('\n')
    )
    assert.deepEqual(
      p.layers.map((v) => v.z),
      [0.24, 0.44]
    )
  }
})
test('Only a confirmed top-plane tie may add one last model layer', () => {
  const sources = printBadge({ slots: 4 })
  const layout = inspectSteps(sources, { layer: 0.2, first: 0.3, count: 4 })
  const plan = stepPlan(sources, layout, { mode: 'steps', cover: 1 })
  assert.equal(plan.end, 17)
  const stats = { total: 10, layerCount: 18, seconds: 1450, used: [0, 1, 2, 3], grams: [4, 2, 2, 2] }
  const result = {
    stats,
    paths: Array.from({ length: 18 }, (_, i) => [0.3 + i * 0.2, i < 14 ? 0 : i < 15 ? 1 : i < 16 ? 2 : 3]),
  }
  const proof = stepProof(plan, result)
  assert.equal(proof.warnings.length, 1)
  assert.equal(measuredBands(plan, proof).at(-1).to, 18)
  assert.equal(plan.bands.at(-1).to, 17)
  assert.throws(() => stepProof({ ...plan, top: 3.58 }, result), /Schichten/)
  result.paths[17][1] = 2
  assert.throws(() => stepProof(plan, result), /geplante Farbe/)
})

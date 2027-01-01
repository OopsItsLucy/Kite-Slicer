'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { fixedHead, fixedIssue, onlyHead } = require('../core/fixed-head.mjs')
const { headDefaults, headSettings, verifyHeads } = require('../core/heads.mjs')
const { reviewQueued } = require('../core/output-review.cjs')
const { parseMotion } = require('../core/motion.mjs')
const machine = 'Raise3D Pro3 0.4 nozzle (Right)'
const e = { machine, model: 'Raise3D Pro3', v: 'Raise3D', nozzles: [0.4, 0.4], cap: 1, fixedHead: 1 }
const code = [
  '; printer_settings_id = ' + machine,
  '; filament_map = 2',
  '; filament_map_mode = Manual',
  '; filament_self_index = 1',
  '; filament_colour = #145566',
  '; filament_flow_ratio = 1',
  '; filament_type = PLA',
  'M104 T1 S215',
  'M109 S215 T1',
  'T1',
  'M83',
  ';LAYER_CHANGE',
  ';Z:0.2',
  'G1 Z0.2',
  'G1 X1 Y2 F700',
  'G1 X2 Y3 E1',
  'T1',
  'G1 X5 E1',
  'M104 T0 S0',
  'M104 S0',
].join('\r\n')

test('a single material uses the configured physical side on a Pro3 only', () => {
  assert.equal(fixedHead(machine), 1)
  assert.equal(fixedHead('Raise3D Pro3 Plus 0.4 nozzle (Left)'), 0)
  for (const name of [
    'Raise3D Pro3 0.4 nozzle (Dual)',
    'Raise3D Pro3 0.6 nozzle (Right)',
    'My printer (Right)',
    'Custom ' + machine,
    undefined,
  ]) {
    assert.equal(fixedHead(name), null)
    assert.equal(fixedIssue('T0\nT1', name, 2), '')
  }
  assert.equal(onlyHead('; T1\nG1 X45 ;T1', 1), false)
  assert.equal(onlyHead('N13 T1 ;T0', 1), true)
  assert.equal(onlyHead('T1\n N6 T0', 1), false)
  assert.equal(headDefaults(e, { machine_start_gcode: 'T1' }).cap, 1)
  assert.ok(headDefaults(e, { machine_start_gcode: 'T0' }).block)
  assert.ok(headDefaults({ ...e, nozzles: [0.4] }, { machine_start_gcode: 'T1' }).block)
  assert.throws(() => headSettings(e, {}, 2), /Dual/)
})

test('verified right nozzle uses logical zero in all per-filament statistics', () => {
  assert.equal(fixedIssue(code, machine), '')
  assert.deepEqual(reviewQueued(code, e), { slots: 1 })
  verifyHeads(code, { e, a: {}, n: 1 })
  const { stats } = parseMotion(code, { geometry: true, layerFlow: true })
  assert.equal(stats.physicalTool, 1)
  assert.deepEqual(stats.used, [0])
  assert.deepEqual(stats.extruded, [2])
  assert.equal(stats.grams.length, 1)
  assert.equal(stats.materialMM.length, 1)
  assert.equal(stats.changes, 0)
  const left = code.replace('Right', 'Left').replace('map = 2', 'map = 1').replaceAll('T1', 'T0')
  assert.equal(parseMotion(left).stats.physicalTool, 0)
})

test('stale or contradictory tool evidence stops export and queued jobs', () => {
  for (const bad of [
    code.replace('map = 2', 'map = 1'),
    code.replace('map = 2', 'map = 2,1'),
    code.replace('Manual', 'Auto'),
    code.replace('index = 1', 'index = 2'),
    code.replaceAll('T1', 'T0'),
    code + '\nT2',
    code + '\n N53 T0',
    code + '\n; filament_map = 2',
    code + '\nM104T0S120',
    code + '\nM109 R201 T0',
    code + '\nM104 T0 S0 S210',
    code.replace('Right', 'Left'),
    code.replaceAll('\nT1', '\n;T1'),
  ]) {
    assert.ok(fixedIssue(bad, machine), bad)
    assert.throws(() => verifyHeads(bad, { e, a: {}, n: 1 }), /Einzelkopf/)
    assert.ok(reviewQueued(bad, e).issue)
  }
  assert.ok(fixedIssue(code, machine, 2))
  assert.ok(reviewQueued(code.replace('#145566', '#145566;#e0e0e0'), e).issue)
})

test('external files with an unrelated or ambiguous map keep tool numbers', () => {
  for (const input of [
    code.replace('map = 2', 'map = 1'),
    code.replace('Right', 'Dual'),
    code.replace(machine, 'Example (Right)'),
    code.replace('#145566', '#145566;#e0e0e0'),
  ]) {
    const { stats } = parseMotion(input, { geometry: false })
    assert.equal(stats.physicalTool, undefined)
    assert.deepEqual(stats.used, [1])
  }
})

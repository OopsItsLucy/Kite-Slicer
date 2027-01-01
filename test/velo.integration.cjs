'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { init } = require('../core/catalog.cjs')
const { cube } = require('../tools/matrix.cjs')
const { slice } = require('../core/native.cjs')
const { parseMotion } = require('../core/motion.mjs')
const { prepareVelo, veloIssue } = require('../core/velo.mjs')
const { reviewQueued } = require('../core/output-review.cjs')
const catalog = init({ base: path.join(__dirname, 'stock-only') })
const id = 'Goofoo/Goofoo Velo+ Tool 0.4'
const e = catalog.meta(id),
  machine = e.machine
const tools = [
  { color: '#FF4433', material: e.fil, overrides: { firstTemp: 251, temp: 252 } },
  { color: '#0078bf', material: e.fil, overrides: { firstTemp: 262, temp: 263 } },
]
test('unknown or revised start macros are never rewritten as stock Velo instructions', () => {
  const cfg = { machine_start_gcode: 'G28\nT0\nG1 Z20 F240', machine_end_gcode: 'M104 S0' }
  const before = structuredClone(cfg)
  prepareVelo('Goofoo Velo+ 0.4 nozzle', cfg, 1)
  assert.deepEqual(cfg, before)
  assert.throws(() => prepareVelo(machine, cfg, 1), /Startsequenz/)
  assert.deepEqual(cfg, before)
})
for (const [n, slots] of [
  [1, [1]],
  [2, [1, 2]],
  [2, [1, 1]],
  [2, [2, 2]],
]) {
  test(machine + ' · ' + n + ' spools · assigned to ' + slots.join(', '), async () => {
    const models = slots.map((slot, i) => cube(e, { slot, x: e.cx + (i ? 14 : -14), h: 1.6 }))
    const job = { id, models, tools: tools.slice(0, n), autoTower: true }
    const out = await slice(catalog, job, { geometry: true, background: true })
    const { code } = out
    assert.deepEqual(reviewQueued(code, e), { slots: n })
    const stats = (out.parsed || parseMotion(code, { geometry: false })).stats
    assert.deepEqual([...stats.used].sort(), [...new Set(slots.map((i) => i - 1))])
    assert.equal(veloIssue(code, machine, n), '')
    assert.match(code, /^M109 S251 T0\b/m)
    if (n === 1) {
      assert.doesNotMatch(code, /^T1\b|^M10[49] S[1-9]\d* +T1\b/m)
      assert.equal(stats.changes, 0)
      assert.equal(stats.grams.length, 1)
    } else {
      assert.match(code, /^M109 S262 +T1\b/m)
      assert.ok(stats.grams.every((x) => x > 0))
      assert.ok(veloIssue(code.replace(/M109 S262 +T1/, 'M109 S251 T1'), machine, n))
    }
    assert.doesNotMatch(code, /^[ \t]*；/m)
    for (const malformed of [
      code.replace(/^T0\b/m, 'T2'),
      code.replace('M109 S251 T0', 'M109 S249 T0'),
      code.replace('M104 S0 T1', ';'),
      code.replace('M104 S0 T0', 'M104 S130 T0'),
      code.replace(/^M140 S0\b/m, 'M140 S70'),
      code.replace(/^M84 /m, ';M84 '),
      code + '\n；M104 S215',
      code + '\nM104 S240 T1',
    ]) {
      assert.ok(veloIssue(malformed, machine, n))
      assert.ok(reviewQueued(malformed, e).issue)
    }
  })
}

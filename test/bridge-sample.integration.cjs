'use strict'
const test = require('node:test')
const A = require('node:assert/strict')
const path = require('node:path')
const { init } = require('../core/catalog.cjs')
const { check } = require('../tools/bridge-probe.cjs')
const { sampleDefaults, sampleSeries } = require('../core/bridge-sample.mjs')
const catalog = init({ base: path.join(__dirname, 'stock-only') })
for (const [id, target, angle] of [
  ['Creality/Creality K1 0.4 nozzle', 19.2, 46],
  ['Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle', 19.1, 46],
  ['Anker/Anker M5 0.4 nozzle', 20, 46],
  ['CoLiDo/CoLiDo 160 V2 0.4 nozzle', 20, 46],
  ['BenFab/BenFab 450 0.4 nozzle', 20, 180],
]) {
  test('calibration beams survive a fresh native slice and 3MF replay · ' + id, async () => {
    const plan = sampleDefaults(target, angle),
      spans = sampleSeries(plan)
    const result = await check(catalog, id, plan, { roundtrip: true })
    A.equal(result.readings.length, 5)
    A.ok(result.mass > 0 && result.seconds > 0 && result.layers > 0)
    A.ok(result.deviation <= 0.05)
    for (const [i, row] of result.readings.entries()) {
      A.equal(row.span, spans[i])
      A.ok(row.paths >= 4)
      A.ok(row.z >= 3.85 && row.z < 4.6)
      A.ok(Math.abs(row.peak - row.span) <= 0.65)
    }
  })
}

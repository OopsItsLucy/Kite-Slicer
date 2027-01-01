'use strict'
const test = require('node:test')
const A = require('node:assert/strict')
const path = require('node:path')
const { init } = require('../core/catalog.cjs')
const { compileProject } = require('../core/project.cjs')
const { read3MF } = require('../core/three-mf.mjs')
const { projectFor } = require('../core/printer-bench.mjs')
const { bridgeExample, sampleSettings } = require('../core/bridge-example.mjs')
const { bridgeIssue } = require('../core/bridge-axis.mjs')
const { checkBridge, measure } = require('../tools/bridge-check.cjs')
const stock = init({ base: path.join(__dirname, 'stock-only') })
const k1 = 'Creality/Creality K1 0.4 nozzle',
  k2 = 'Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle'
for (const [id, kind] of [
  [k1, 'corner'],
  [k1, 'cross'],
  ['Creality/Creality K1_CFS-C 0.4 nozzle', 'corner'],
  [k2, 'corner'],
]) {
  test('fresh slices across the same channel roof · ' + kind + ' · ' + id, async () => {
    const result = await checkBridge(stock, id, kind, { fine: id === k2 })
    A.equal(result.limit, undefined)
    A.ok(result.profiles.length >= 4)
    A.ok(result.choice > 0)
    const best = result.profiles.find((r) => r.angle === result.choice)
    A.ok(best.check.better)
    A.ok(best.confirmed > 0.95)
    A.ok(best.peak < result.base.peak - 0.45)
    if (id === k2) {
      // Speed-only subdivisions used to leave partial spans in both runs.
      A.equal(result.base.partial, 0)
      A.equal(result.base.loss, 0)
      A.equal(result.choice, 46)
      A.equal(best.loss, 0)
      A.ok(best.peak < 19.2 && best.peak > 19)
    } else {
      A.ok(best.partial < result.base.partial)
      A.ok(best.loss < result.base.loss)
    }
    A.equal(best.layerCount, result.base.layerCount)
    A.ok(best.free <= result.base.free + 0.16)
    if (id === k2) {
      A.ok(result.profiles.length > 5)
      A.ok(result.profiles.some((r) => r.check.warning))
      A.equal(best.partial, 0)
    } else if (!id.includes('CFS')) A.equal(best.partial, 0)
  })
}
for (const id of [k1, k2]) {
  test('different openings need different local directions · ' + id, async () => {
    const r = await checkBridge(stock, id, 'windows')
    A.equal(r.choice, 0)
    A.ok(r.base.count > 10 && r.base.peak < 13 && r.base.partial < 0.2)
  })
  test('a 3MF copy reproduces the forced direction and the original coordinates · ' + id, async () => {
    const e = stock.meta(id),
      source = await bridgeExample('corner')
    const points = source.map((v, i) => v + (i % 3 === 0 ? e.cx : i % 3 === 1 ? e.cy : 0))
    const job = {
      id,
      process: e.proc,
      bed: e.bed,
      models: [{ name: 'Probe', slot: 1, points }],
      tools: [{ color: '#58E5C4', material: e.fil, overrides: {} }],
      settings: { ...sampleSettings(), bridge_angle: '40' },
    }
    const p = await measure(stock, job, false)
    const file = read3MF(compileProject(stock, projectFor({ job }, 'Richtung')).data)
    A.deepEqual(file.warnings, [])
    A.equal(file.setup.id, id)
    A.equal(file.setup.settings.bridge_angle, '40')
    A.equal(file.parts.length, 1)
    A.equal(file.parts[0].points.length, points.length)
    A.ok(points.every((v, i) => Math.abs(v - file.parts[0].points[i]) < 0.00005))
    const q = await measure(
      stock,
      { ...file.setup, models: file.parts, events: file.events, tower: file.tower },
      false
    )
    A.equal(bridgeIssue(q, 40), null)
    A.equal(q.angle, 40)
    A.equal(q.peak, p.peak)
    A.equal(q.partial, p.partial)
    A.equal(q.layerCount, p.layerCount)
    A.deepEqual(q.wall, p.wall)
  })
}

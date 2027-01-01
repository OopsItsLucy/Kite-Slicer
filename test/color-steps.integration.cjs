'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os')
const { init } = require('../core/catalog.cjs')
const { slice } = require('../core/native.cjs')
const { parseMotion } = require('../core/motion.mjs')
const { printBadge } = require('../core/kite-sample.mjs')
const { inspectSteps, checkStepContacts, stepPlan, stepProof } = require('../core/color-steps.mjs')
const catalog = init({ base: path.join(__dirname, 'stock-only') })
const parent = process.env.TEST_HOME || os.tmpdir()
fs.mkdirSync(parent, { recursive: true })
const colors = ['#283247', '#53E4BA', '#9C81FA', '#FFAB54']
for (const [id, n] of [
  ['Creality/Creality K1_CFS-C 0.4 nozzle', 4],
  ['BBL/Bambu Lab A1 0.4 nozzle', 4],
  ['Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle', 1],
]) {
  test('Colour change plan · ' + id, { timeout: 160000 }, async (t) => {
    const e = catalog.meta(id),
      tools = colors.slice(0, n).map((color) => ({ material: e.fil, color, overrides: {} }))
    const proc = e.processes.find((p) => p.name === e.proc)
    const source = printBadge({ x: n === 1 ? 110 : 162, y: n === 1 ? 110 : 65, slots: n })
    const layout = inspectSteps(source, {
      count: n,
      first: +proc.initial_layer_print_height,
      layer: +proc.layer_height,
    })
    await checkStepContacts(source, layout)
    const result = {}
    for (const mode of n === 1 ? ['original', 'steps'] : ['original', 'skin', 'steps']) {
      const plan = stepPlan(source, layout, { mode })
      const { models, events } = plan
      const job = { id, process: e.proc, tools, bed: e.bed, models, settings: {}, events, autoTower: true }
      const out = await slice(catalog, job, { parent, background: true, objectTools: true })
      const parsed = out.parsed || parseMotion(out.code, { geometry: false, objectTools: true })
      const paths = parsed.layers.map((row) => [row.z, ...(row.objectTools || [])])
      const proof = stepProof(plan, {
        stats: { ...parsed.stats, layerCount: parsed.layers.length },
        pauses: parsed.stats.events.filter((x) => x.type === 'pause'),
        paths,
      })
      result[mode] = proof
      t.diagnostic(mode + ' ' + JSON.stringify(proof))
      if (n === 1) {
        const changes = mode === 'steps' ? 3 : 0
        assert.equal(proof.changed, changes)
        assert.equal((out.code.match(/^M600\b/gm) || []).length, changes)
      }
    }
    if (n > 1) {
      const { original, skin, steps } = result
      assert.equal(original.changed, 13)
      assert.equal(skin.changed, 5)
      assert.equal(steps.changed, 3)
      assert.ok(steps.total < skin.total && skin.total < original.total)
      assert.ok(steps.seconds < skin.seconds && skin.seconds < original.seconds)
    }
  })
}

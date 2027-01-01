'use strict'
// A reproducible, profile-free 3MF for the colour planning tutorial.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { init } = require('../core/catalog.cjs')
const { compileProject } = require('../core/project.cjs')
const { read3MF } = require('../core/three-mf.mjs')
const { printBadge } = require('../core/kite-sample.mjs')
const { inspectSteps, checkStepContacts, stepPlan, stepNames } = require('../core/color-steps.mjs')

async function badgeProject() {
  const catalog = init({ base: path.join(__dirname, 'stock-only') })
  const id = 'Creality/Creality K1_CFS-C 0.4 nozzle'
  const e = catalog.meta(id)
  assert(!e.personal)
  const tools = ['#283247', '#53E4BA', '#9C81FA', '#FFAB54'].map((color) => ({
    material: e.fil,
    color,
    overrides: {},
  }))
  const source = printBadge({ x: 110, y: 51, slots: tools.length })
  const layout = inspectSteps(source, { count: tools.length, layer: 0.2, first: 0.2 })
  await checkStepContacts(source, layout)
  const plates = ['original', 'skin', 'steps'].map((mode) => ({
    id,
    tools,
    plateName: stepNames[mode],
    models: stepPlan(source, layout, { mode, order: [2, 4, 3], cover: 2 }).models,
  }))
  const { data } = compileProject(catalog, { includeProfile: false, plates })
  const file = read3MF(data)
  assert.equal(file.setup, null)
  assert.deepEqual(
    file.plateNames,
    plates.map((p) => p.plateName)
  )
  assert.equal(
    file.parts.length,
    plates.reduce((total, p) => total + p.models.length, 0)
  )
  for (const [i, p] of plates.entries()) {
    const parts = file.parts.filter((m) => m.plate === i)
    assert.deepEqual(
      parts.map((m) => m.slot),
      p.models.map((m) => m.slot)
    )
    for (const [j, obj] of parts.entries()) {
      const original = p.models[j].points
      assert.equal(obj.points.length, original.length)
      assert(obj.points.every((v, k) => Math.abs(v - original[k]) < 0.0001))
    }
  }
  return data
}
if (require.main === module) {
  badgeProject()
    .then((bytes) => {
      const out = process.argv[2] || 'Kite-Farbvarianten.3mf'
      fs.writeFileSync(out, bytes, { flag: 'wx' })
      console.log(out, bytes.length, 'bytes, 3 plates')
    })
    .catch((error) => {
      console.error(error)
      process.exitCode = 1
    })
}
module.exports = { badgeProject }

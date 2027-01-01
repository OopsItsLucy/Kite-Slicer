'use strict'
// Three channel designs plus a plate with two rotated channels. Geometry only, no machine instructions.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { init } = require('../core/catalog.cjs')
const { compileProject } = require('../core/project.cjs')
const { read3MF } = require('../core/three-mf.mjs')
const { bridgeExample, bridgeExamples, bridgePair, pairName } = require('../core/bridge-example.mjs')
const { extent, topology } = require('../core/inspect.mjs')
async function examples() {
  const catalog = init({ base: path.join(__dirname, 'stock-only') })
  const id = 'Creality/Creality K1 0.4 nozzle',
    e = catalog.meta(id)
  assert(!e.personal)
  const tools = [{ material: e.fil, color: '#51E5C4', overrides: {} }]
  const plates = []
  for (const [kind, name] of Object.entries(bridgeExamples)) {
    const raw = await bridgeExample(kind)
    const b = extent(raw),
      offset = [e.cx - b.x, e.cy - b.y, -b.minZ]
    const points = raw.map((v, i) => v + offset[i % 3])
    plates.push({ id, tools, plateName: name, models: [{ points, name, slot: 1 }] })
  }
  plates.push({ id, tools, plateName: pairName, models: await bridgePair(e.cx, e.cy) })
  const { data } = compileProject(catalog, { includeProfile: false, plates })
  const copy = read3MF(data)
  assert.equal(copy.setup, null)
  assert.equal(copy.parts.length, 5)
  assert.deepEqual(
    copy.plateNames,
    plates.map((p) => p.plateName)
  )
  for (const [i, p] of plates.entries())
    for (const item of p.models) {
      const original = item.points
      const part = copy.parts.find((obj) => obj.plate === i && obj.name === item.name)
      assert.equal(part.slot, 1)
      assert.equal(part.points.length, original.length)
      assert(part.points.every((v, k) => Math.abs(v - original[k]) < 0.0001))
      assert.equal(topology(part.points).open, 0)
    }
  return data
}
if (require.main === module)
  examples()
    .then((data) => {
      const out = process.argv[2] || 'Kite-Bruecken.3mf'
      fs.writeFileSync(out, data, { flag: 'wx' })
      console.log(out, data.length, 'bytes, 4 plates')
    })
    .catch((e) => {
      console.error(e)
      process.exitCode = 1
    })
module.exports = { examples }

'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { init } = require('../core/catalog.cjs')
const { cube } = require('../tools/matrix.cjs')
const { slice } = require('../core/native.cjs')
const { reviewQueued } = require('../core/output-review.cjs')
const { parseMotion } = require('../core/motion.mjs')
const { feedCurves } = require('../core/reach.mjs')
const { prediction } = require('../core/transfers.mjs')
const { checkBench } = require('../tools/printer-check.cjs')
const { feedDiameter } = require('../core/feed-units.mjs')
const { readSource } = require('../core/ledger.mjs')
const { benchFamily } = require('../core/printer-bench.mjs')
const catalog = init({ base: path.join(__dirname, 'stock-only') })
const tiq = catalog.catalog.filter((p) => p.v === 'iQ')
test('all enabled stock families have a consistent cross-section and explicit material types', () => {
  const expected = { 1.75: 0, 2.85: 0, 1.12838: 0 }
  for (const p of catalog.catalog) {
    if (p.personal || p.block) continue
    const { flist, preset } = catalog.get(p.id)
    const sizes = new Set()
    for (const name of flist) {
      const f = preset('filament', name)
      assert.ok(f.filament_type?.[0], p.id + ' · ' + name)
      for (const size of [].concat(f.filament_diameter ?? 1.75)) sizes.add(+size)
    }
    assert.equal(sizes.size, 1, p.id)
    const [size] = sizes
    assert.ok(Object.hasOwn(expected, size), p.id + ' ' + size)
    if (p.pellet) assert.equal(size, 1.12838)
    else assert.ok(size >= 1.75)
    expected[size]++
  }
  assert.deepEqual(expected, { 1.75: 1183, 2.85: 46, 1.12838: 1 })
  assert.equal(tiq.length, 8)
})
for (const p of tiq)
  test(p.id + ' · global PLA inherits global feed, not the vendor base', async () => {
    const e = catalog.meta(p.id)
    assert.equal(feedDiameter(e.machine), 1.75)
    const pla = e.materials.find((t) => t.name === 'Generic PLA @System')
    assert.equal(pla.type, 'PLA')
    assert.equal(pla.diameter, 1.75)
    assert.equal(pla.density, 1.24)
    const { code } = await slice(catalog, { id: p.id, models: [cube(e)] }, { background: true })
    assert.match(code, /^; filament_diameter = 1\.75\r?$/m)
    const s = parseMotion(code, { geometry: false }).stats
    assert.deepEqual(s.diameter, [1.75])
    assert.deepEqual(s.types, ['PLA'])
    assert.ok(Math.abs((s.lengths[0] * Math.PI * (1.75 / 2) ** 2 * 1.24) / 1000 - s.grams[0]) < 0.009)
    assert.deepEqual(reviewQueued(code, e), { slots: 1 })
    for (const size of ['2.8', '1.75,1.75', 'NaN', '']) {
      assert.match(
        reviewQueued(code.replace('filament_diameter = 1.75', 'filament_diameter = ' + size), e).issue,
        /TiQ/
      )
    }
  })
test('Ginger G1 uses volume and only its pellet templates', async () => {
  const id = 'Ginger Additive/Ginger G1 1.2 nozzle',
    e = catalog.meta(id)
  assert.equal(e.pellet, true)
  assert.deepEqual(e.materials.map((m) => m.type).sort(), ['PETG', 'PLA'])
  assert.ok(e.materials.every((m) => m.diameter === 1.12838))
  const { code } = await slice(catalog, { id, models: [cube(e)] }, { background: true })
  const r = parseMotion(code, { geometry: false, layerFlow: true })
  assert.equal(r.stats.pellet, true)
  assert.ok(Math.abs((r.stats.lengths[0] * r.stats.density[0]) / 1000 - r.stats.grams[0]) < 0.009)
  assert.throws(() => feedCurves(r), /Granulat/)
  assert.deepEqual(prediction({}, {}, r).usage, [])
  assert.equal(readSource({}, { profile: id }, {}), null)
  assert.deepEqual(reviewQueued(code, e), { slots: 1 })
  assert.match(
    reviewQueued(code.replace('filament_diameter = 1.12838', 'filament_diameter = 1.75'), e).issue,
    /Granulat/
  )
})
for (const p of catalog.catalog.filter(
  (e) => e.v === 'Artillery' && e.nozzle === 0.4 && /Sidewinder X[34]|M1 Pro/.test(e.model)
)) {
  test(p.id + ' · PLA uses the basic grade', async () => {
    const meta = catalog.meta(p.id)
    const row = await checkBench(catalog, p.id, 'badge', { material: 'PLA' })
    assert.ok(!row.limit, row.limit)
    const m = meta.materials.find((m) => m.name === row.material)
    assert.equal(benchFamily(m), 'PLA')
    assert.ok(['PLA', 'PLA Basic'].includes(m.type))
  })
}

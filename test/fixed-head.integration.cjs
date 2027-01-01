'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { init } = require('../core/catalog.cjs')
const { checkBench } = require('../tools/printer-check.cjs')
const { cube } = require('../tools/matrix.cjs')
const { slice } = require('../core/native.cjs')
const { parseMotion } = require('../core/motion.mjs')
const { reviewQueued } = require('../core/output-review.cjs')
const catalog = init({ base: path.join(__dirname, 'stock-only') })
for (const series of ['Raise3D Pro3', 'Raise3D Pro3 Plus']) {
  const id = (side) => 'Raise3D/' + series + ' 0.4 nozzle (' + side + ')'
  test(series + ' · Dual remains a two-tool profile', () => {
    const entry = catalog.meta(id('Dual'))
    assert.equal(entry.cap, 2)
    assert.equal(entry.fixedHead, undefined)
    assert.ok(catalog.meta(id('Right')).W > entry.W)
  })
  for (const side of ['Left', 'Right']) {
    const name = id(side)
    const e = catalog.meta(name),
      head = Number(side === 'Right')
    test(name + ' · single extruder and temperatures are bound to physical side', async () => {
      assert.equal(e.cap, 1)
      assert.equal(e.fixedHead, head)
      const tool = { color: '#FF4433', material: e.fil, overrides: { firstTemp: 208, temp: 204 } }
      const plate = { id: name, models: [cube(e)], tools: [tool] }
      const out = await slice(catalog, plate, { geometry: false, background: true, timeout: 60000 })
      const parsed = parseMotion(out.code, { geometry: true, layerFlow: true })
      const s = parsed.stats
      assert.equal(s.physicalTool, head)
      assert.deepEqual(s.used, [0])
      assert.ok(s.total > 0.1)
      assert.equal(s.total, s.grams[0])
      assert.deepEqual(s.colors, ['#FF4433'])
      assert.equal(s.maxTemp, 208)
      for (const temp of [208, 204]) assert.ok(out.code.includes('M109 T' + head + ' S' + temp))
      assert.deepEqual(reviewQueued(out.code, e), { slots: 1 })
      assert.ok(
        reviewQueued(out.code.replace('; filament_map = ' + (head + 1), '; filament_map = ' + (2 - head)), e)
          .issue
      )
      await assert.rejects(slice(catalog, { ...plate, tools: [tool, tool] }), /Werkzeugzahl/)
    })
    for (const height of side === 'Right' ? [0.1, 0.2, 0.25] : [0.2]) {
      test(name + ' · 3MF comparison at ' + height + ' mm', async () => {
        const row = await checkBench(catalog, name, 'badge', { goal: 'equal', layer: height })
        assert.ok(!row.limit, row.limit)
        assert.equal(row.tools, 1)
        assert.equal(row.layer, height)
        assert.ok(row.grams > 0)
        assert.equal(row.changes, 0)
      })
    }
  }
}

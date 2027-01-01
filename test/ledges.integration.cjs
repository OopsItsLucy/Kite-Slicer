'use strict'
// End-to-end through both native backends with the actual printer defaults.
const assert = require('node:assert/strict')
const test = require('node:test')
const path = require('node:path')
const { init } = require('../core/catalog.cjs')
const { assess } = require('../tools/ledge-matrix.cjs')
const catalog = init({ base: path.join(__dirname, 'stock-only') })
for (const id of [
  'Creality/Creality K1 0.4 nozzle',
  'Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle',
  'BBL/Bambu Lab A1 0.4 nozzle',
]) {
  const e = catalog.meta(id)
  for (const example of ['shelf', 'flange', 'double']) {
    test('permanent ramps · ' + example + ' · ' + id, async () => {
      const r = await assess(catalog, id, e.proc, example, true)
      const { base, full, ribs, supports } = r.rows
      assert.equal(r.improved, true)
      assert.ok(base.loose > 24)
      assert.ok(base.impact.inside.longestLoose > 24)
      assert.ok(full.impact.inside.longestLoose < 0.5)
      assert.ok(full.loose < 0.5)
      assert.equal(full.layers, base.layers)
      assert.equal(full.supports, 0)
      assert.ok(supports.supports > 0)
      assert.ok(full.total > base.total)
      assert.ok(full.total < supports.total)
      if (example === 'flange') assert.equal(ribs, undefined)
      else {
        assert.ok(ribs.bridge > 1 && ribs.bridge < 8)
        assert.equal(ribs.supports, 0)
        assert.ok(ribs.loose < base.loose)
        assert.equal(ribs.layers, base.layers)
      }
    })
  }
}

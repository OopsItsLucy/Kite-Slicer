'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { init } = require('../core/catalog.cjs')
const { checkRelay } = require('../tools/relay-check.cjs')
const catalog = init({ base: path.join(__dirname, 'stock-only') })
for (const [id, command] of [
  ['Creality/Creality K1 0.4 nozzle', 'PAUSE'],
  ['Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle', 'M600'],
  ['BBL/Bambu Lab A1 0.4 nozzle', 'M400 U1'],
]) {
  const p = catalog.meta(id)
  const rows = id.includes('Kobra 2') ? p.processes.map((r) => r.name) : [p.proc]
  for (const name of rows) {
    test('three partial spools · ' + name, async () => {
      const trial = await checkRelay(catalog, id, name)
      assert.equal(trial.limit, undefined)
      assert.deepEqual(trial.verified, [command])
      assert.equal(trial.planned.length, 2)
      const [a, b] = trial.planned
      assert.ok(a > 1 && b > a && b <= trial.layers)
      if (id.includes('Kobra 2') && name === p.proc) {
        assert.equal(trial.layers, 49)
        assert.deepEqual(trial.planned, [20, 44])
      }
    })
  }
}

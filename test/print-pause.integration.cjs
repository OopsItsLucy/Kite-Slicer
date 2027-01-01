'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { init } = require('../core/catalog.cjs')
const { checkRelay } = require('../tools/relay-check.cjs')
const catalog = init({ base: path.join(__dirname, 'stock-only') })
for (const [id, command] of [
  ['Meltingplot/Meltingplot MBL 308 0.4 nozzle', 'M226'],
  ['Raise3D/Raise3D Pro3 0.4 nozzle (Left)', 'M2000'],
  ['Raise3D/Raise3D Pro3 0.4 nozzle (Right)', 'M2000'],
  ['Raise3D/Raise3D Pro3 Plus 0.4 nozzle (Right)', 'M2000'],
  ['Raise3D/Raise3D Pro3 Plus 0.4 nozzle (Dual)', 'M2000'],
]) {
  test('profile-specific pause proof · ' + id, async () => {
    const result = await checkRelay(catalog, id)
    assert.ok(!result.limit, result.limit)
    assert.deepEqual(result.verified, [command])
    assert.equal(result.planned.length, 2)
  })
}
for (const id of [
  'Elegoo/Elegoo Centauri Carbon 0.4 nozzle',
  'Elegoo/Elegoo Centauri 2 0.4 nozzle',
  'Elegoo/Elegoo Centauri Carbon 2 0.4 nozzle',
]) {
  test('CANVAS retains a planning-only result for stock M600 · ' + id, async () => {
    const row = await checkRelay(catalog, id)
    assert.match(row.limit, /CANVAS.*M600/)
    assert.ok(row.mass > 0 && row.layers > 0)
    assert.ok(!row.verified && !row.planned)
  })
}
test('mixed diameters remain disabled when selecting a uniform U1 profile', () => {
  const rows = catalog.catalog.filter((e) => e.series === 'Snapmaker U1')
  assert.deepEqual(
    rows
      .filter((e) => !e.block)
      .map((e) => e.nozzle)
      .sort(),
    [0.2, 0.4, 0.6, 0.8]
  )
  const blocked = rows.filter((e) => e.block)
  assert.equal(blocked.length, 1)
  assert.deepEqual(blocked[0].nozzles, [0.4, 0.4, 0.6, 0.6])
})

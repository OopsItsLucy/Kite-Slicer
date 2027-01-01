'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { init } = require('../core/catalog.cjs')
const { checkBench } = require('../tools/printer-check.cjs')
const catalog = init({ base: path.join(__dirname, 'stock-only') })
for (const [id, fixture, options] of [
  ['Creality/Creality K1 0.4 nozzle', 'badge', { goal: 'stock' }],
  ['Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle', 'badge', { goal: 'stock' }],
  ['Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle', 'badge', { goal: 'equal', layer: 0.2 }],
  ['LONGER/LONGER LK10 (0.2 nozzle)', 'badge', { material: '@stock' }],
  ['Kingroon/Kingroon KP3S V1 0.4 nozzle', 'badge', { material: '@stock' }],
  ['UltiMaker/UltiMaker 2+ 0.8 nozzle', 'badge', { material: '@stock' }],
  ['Custom/MyToolChanger 0.2 nozzle', 'colour', { material: '@stock' }],
  ['Prusa/Prusa CORE One MMU3 0.25 nozzle', 'colour', { material: '@stock' }],
  ['BBL/Bambu Lab A1 0.4 nozzle', 'colour', { goal: 'stock' }],
  ['Creality/Creality K1_CFS-C 0.4 nozzle', 'colour', { goal: 'stock' }],
  ['Creality/Creality K1_CFS-C 0.4 nozzle', 'colour', { goal: 'speed' }],
  ['Prusa/Prusa MK4 0.4 nozzle', 'cube', { goal: 'equal', layer: 0.18, support: 'auto' }],
  ['Anycubic/Anycubic Kossel Linear Plus 0.4 nozzle', 'cube', { goal: 'detail' }],
]) {
  test(
    'profile comparison survives a 3MF round trip · ' + id + ' · ' + (options.goal || 'stock'),
    async () => {
      const row = await checkBench(catalog, id, fixture, options)
      assert.ok(!row.limit, row.limit)
      assert.equal(row.tools, fixture === 'colour' ? 4 : 1)
      assert.ok(row.seconds > 0 && row.grams > 0.01 && row.layers > 5)
      if (id.startsWith('LONGER/')) assert.equal(row.first, 0.16)
      if (id.startsWith('UltiMaker/')) assert.equal(row.first, 0.2)
      if (id.startsWith('Kingroon/')) assert.equal(row.layer, 0.2)
      if (options.layer) assert.equal(row.layer, options.layer)
      if (fixture === 'colour') assert.ok(row.changes >= 3)
      if (id.includes('Kobra 2 Pro')) {
        assert.equal(row.first, 0.24)
        assert.equal(row.layer, options.layer || 0.16)
        assert.equal(row.layers, options.layer ? 18 : 22)
      }
    }
  )
}
test('incompatible colours and missing materials are reported without implicit replacements', async () => {
  const p = await checkBench(catalog, 'Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle', 'colour')
  assert.match(p.limit, /4 Filamentplätze/)
  const m = await checkBench(catalog, 'Anycubic/Anycubic Kossel Linear Plus 0.4 nozzle', 'cube', {
    material: 'PETG',
  })
  assert.match(m.limit, /PETG/)
})

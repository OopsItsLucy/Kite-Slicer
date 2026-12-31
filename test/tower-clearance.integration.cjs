'use strict'
// Explicit, offline test. The complete matrix is opt-in because it runs over
// a hundred fresh slices. No files are sent to a device or external service.
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { init } = require('../core/catalog.cjs')
const { towerUse } = require('../core/tower-clearance.mjs')
const { towerSize } = require('../core/bed.mjs')
const { cube } = require('../tools/matrix.cjs')
const { slice } = require('../core/native.cjs')

const catalog = init({ base: path.join(__dirname, 'stock-only') })
const standard = ['#6CBADA', '#F0AA63', '#42E301', '#8F90E4']
const contrast = ['#000000', '#FFFFFF', '#000000', '#FFFFFF']
const families = [
  'K1_CFS-C', 'K1', 'K1C_CFS-C', 'K1C 2025_CFS-C', 'K1 SE_CFS-C',
  'K1 Max_CFS-C', 'K1 Max 2025_CFS-C', 'K1 Max', 'K1 SE', 'K1C',
]
const full = process.env.SLICER_TOWER_MATRIX === '1'

function checkBounds(stats, tower, reserve) {
  const [x0, y0, , x1, y1] = stats.towerBounds
  const left = tower.x + reserve.dx, bottom = tower.y + reserve.dy
  assert.ok(x0 >= left - 0.001 && y0 >= bottom - 0.001)
  assert.ok(x1 <= left + reserve.w + 0.001 && y1 <= bottom + reserve.d + 0.001)
}
async function check({ family, used, n = 4, palette = standard, volume, h = 0.2, height = 1.6, material, options = {}, large = false }) {
  const id = 'Creality/Creality ' + family + ' 0.4 nozzle'
  const e = catalog.meta(id)
  assert.ok(!e.personal && !e.block)
  const colors = palette.slice(0, n)
  const filament = material ? e.filaments.find(s => s.startsWith(material + ' @')) : e.fil
  assert.ok(filament)
  const tools = colors.map(color => ({ material: filament, color }))
  const models = used.split('').map((slot, i) => ({
    ...cube(e, large ? { slot: +slot, w: 205, d: 205, h: 0.8 } : { slot: +slot, w: 10, d: 10, h: height, x: e.maxX - 12 - i * 14, y: e.maxY - 12 }),
    role: 'part',
  }))
  const settings = { brim_type: 'no_brim', skirt_loops: '0', layer_height: String(h), ...options }
  const matrix = volume == null ? undefined : Array.from({ length: n * n }, (_, i) => i % (n + 1) ? volume : 0)
  const activity = { ...towerUse(models, settings), colors, matrix }
  const reserve = towerSize(e, n, settings, activity)
  const tower = large ? undefined : { x: e.minX + 12 - reserve.dx, y: e.minY + 12 - reserve.dy }
  const result = await slice(catalog, { id, tools, settings, models, tower, autoTower: false, matrix }, { parent: process.env.TEST_HOME, timeout: 60000 })
  const { stats } = result.parsed
  assert.ok(stats.firstPrint && stats.total > 0)
  if (used.length === 1) {
    assert.equal(stats.towerBounds, null)
    assert.equal(stats.changes, 0)
    return
  }
  assert.ok(stats.towerBounds && stats.changes > 0)
  checkBounds(stats, tower, reserve)
}

function cases() {
  const rows = []
  for (const family of (full ? families : families.slice(0, 2))) {
    for (const used of ['14', '1234']) rows.push({ family, used })
  }
  for (const family of families.slice(0, 2)) {
    for (const used of ['1', '4']) rows.push({ family, used, large: true })
    if (!full) {
      rows.push({ family, used: '1234', h: 0.08 })
      rows.push({ family, used: '14', palette: contrast })
      rows.push({ family, used: '134', options: { wipe_tower_rotation_angle: '90' } })
      continue
    }
    for (const used of ['1', '4', '12', '13', '134']) rows.push({ family, used })
    for (const used of ['12', '123']) rows.push({ family, used, n: used.length })
    for (const used of ['12', '1234']) {
      for (const h of [0.08, 0.12, 0.16, 0.24]) rows.push({ family, used, h })
      for (const volume of [80, 250, 450, 700, 1100]) rows.push({ family, used, volume })
      for (const extra of [{ palette: contrast }, { material: 'Generic PETG' }, { height: 9 }, { options: { prime_tower_brim_width: '5' } }, { options: { wipe_tower_rotation_angle: '90' } }]) rows.push({ family, used, ...extra })
    }
    for (const used of ['14', '1234']) {
      const values = {
        prime_volume: [5, 100, 250], flush_multiplier: [0.3, 1.8], prime_tower_width: [12, 120],
        wipe_tower_cone_angle: [20], initial_layer_print_height: [0.12, 0.28],
      }
      for (const [k, list] of Object.entries(values)) for (const v of list) rows.push({ family, used, options: { [k]: String(v) } })
      for (const volume of [0, 5, 45]) rows.push({ family, used, volume })
    }
  }
  return rows
}
for (const [i, fixture] of cases().entries()) {
  const { family, used, ...options } = fixture
  const label = (i + 1) + ' · ' + family + ' · slots ' + used + ' · ' + JSON.stringify(options)
  test('tower native · ' + label, { timeout: 90000 }, () => check(fixture))
}

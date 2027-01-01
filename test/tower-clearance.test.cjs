'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { towerSize } = require('../core/bed.mjs')
const { towerUse, cfsTowerProfile } = require('../core/tower-clearance.mjs')
const { defaultMatrix } = require('../core/channels.mjs')
const { solidPaint } = require('../core/annotations.mjs')
const { cube } = require('../tools/matrix.cjs')
const { planNest } = require('../core/nest.mjs')

const colors = ['#6CBADA', '#F0AA63', '#42E301', '#8F90E4']
const base = {
  model: 'Creality K1', engine: 'cp', nozzle: 0.4, system: 'CFS', purgeToTower: false,
  W: 220, D: 220, H: 250, minX: 0, minY: 0, maxX: 220, maxY: 220, cx: 110, cy: 110, rectangle: true,
}
const cfs = { ...base, model: 'Creality K1_CFS-C', purgeToTower: true }
const four = [1, 2, 3, 4]

test('tower · corner ribs extend beyond the anchor on a SPARKX i8', () => {
  const profile = { ...base, model: 'SPARKX i8', purgeToTower: true }
  assert.ok(cfsTowerProfile(profile))
  const dim = towerSize(profile, 4, {
    layer_height: 0.2, prime_tower_enhance_type: 'corner_rib', prime_volume: 1, prime_tower_brim_width: 3,
  }, { slots: four, colors: ['#283247', '#53E4BA', '#9C81FA', '#FFAB54'] })
  assert.ok(dim.dx <= -8.2 && dim.dy <= -8.2)
  assert.ok(dim.w + dim.dx >= 113.2 && dim.d + dim.dy >= 97.2)
})
const usage = (slots, extra = {}) => ({ slots, colors, ...extra })
const size = (slots, settings = {}, extra = {}) => towerSize(cfs, 4, settings, usage(slots, extra))

test('tower · active slots include color facets, custom layers, modifier and support assignments', () => {
  const part = { slot: 1, paint: { color: { 0: 2 }, detail: { color: { 4: solidPaint(4) } } } }
  const override = { role: 'modifier', volumeSettings: { wall_filament: '5' } }
  const varying = { slot: 1, settings: { layer_height: '0.14' }, ranges: [{ settings: { solid_infill_filament: '6', layer_height: '0.1' } }], heights: [0, 0.08, 12, 0.12] }
  const unused = { slot: 12, printable: false, settings: { wall_filament: '10' } }
  const settings = { support_filament: '3', layer_height: '0.2' }
  const events = [{ type: 'tool', tool: 7 }, { type: 'pause', tool: 8 }]
  const use = towerUse([part, override, varying, unused], settings, events)
  assert.deepEqual(use.slots.sort(), [1, 2, 3, 4, 5, 6, 7])
  assert.equal(use.minHeight, 0.08)
  assert.equal(use.forced, true)
  const mono = towerUse([{ slot: 4 }], { layer_height: '0.2' })
  assert.deepEqual(mono.slots, [4])
  assert.equal(mono.forced, false)
})

test('tower · Creality K1 and K1 CFS-C use different purge volumes', () => {
  const classic = towerSize(base, 4, { prime_tower_width: '35' }, usage(four))
  const enhanced = size(four, { prime_tower_width: '180' })
  assert.ok(enhanced.w > classic.w * 2 && enhanced.d > classic.d * 2)
  assert.ok(enhanced.w < 150 && Math.abs(enhanced.w - enhanced.d) < 10)
  assert.deepEqual(enhanced, size(four, { prime_tower_width: '44' }))
  assert.ok(cfsTowerProfile({ ...cfs, model: 'Creality K1C 2025_CFS-C' }))
  assert.ok(!cfsTowerProfile({ ...cfs, model: 'Creality K2 Plus' }))
  assert.ok(!cfsTowerProfile({ ...base, nozzle: 0.6 }))
  assert.ok(!cfsTowerProfile({ ...base, engine: 'orca' }))
  for (const e of [{ ...base, engine: 'orca' }, { ...base, model: 'Creality K2' }, { ...base, v: 'Anycubic', model: 'Kobra 3' }]) {
    assert.deepEqual(towerSize(e, 4), towerSize(e, 4, {}, usage([1, 4])))
  }
})

test('tower · use both directions of the active matrix and the thinnest layer', () => {
  const matrix = defaultMatrix(colors)
  const normal = size([1, 4], {}, { matrix })
  assert.ok(normal.w < size(four).w)
  matrix[1] = 1700
  assert.deepEqual(size([1, 4], {}, { matrix }), normal)
  matrix[12] = 880
  assert.ok(size([1, 4], {}, { matrix }).w > normal.w)
  assert.ok(size([1, 4], { initial_layer_print_height: '0.12' }).d > normal.d)
  assert.ok(size([1, 4], {}, { minHeight: 0.08 }).d > normal.d)
  assert.ok(size([1, 4], { flush_multiplier: '1.8' }).w > normal.w)
  assert.ok(size([1, 4], { prime_volume: '800' }).w > normal.w)
  assert.ok(size([1, 4], { prime_tower_brim_width: '5' }).dx <= -5)
  const turned = size([1, 4], { wipe_tower_rotation_angle: '90' })
  assert.ok(Math.abs(turned.dx - (-normal.d - normal.dy)) < 0.0001)
  assert.ok(Math.abs(turned.w - normal.d) < 0.0001)
})

test('tower · measured K1 toolpaths stay inside the estimate at several heights and slot counts', () => {
  // Bounding rectangles relative to the anchor, measured during local
  // offline slices of the synthetic parts in tower-clearance.integration.
  const paths = [
    [cfs, [1, 4], 0.2, [0, 0, 55, 53]],
    [cfs, [1, 3, 4], 0.2, [0, 0, 77, 73.5]],
    [cfs, four, 0.2, [0, 0, 93.5, 89]],
    [cfs, four, 0.08, [0, 0, 143.5, 136.5]],
    [cfs, [1, 2], 0.12, [0, 0, 68, 65.5]],
    [base, [1, 4], 0.2, [-3.199, -3.199, 22.898, 22.898]],
    [base, four, 0.2, [-3.199, -3.199, 34.898, 33.898]],
    [base, four, 0.08, [-3.199, -3.199, 49.898, 48.898]],
  ]
  for (const [e, slots, h, [x, y, w, d]] of paths) {
    const b = towerSize(e, 4, { layer_height: String(h) }, usage(slots))
    assert.ok(x >= b.dx && y >= b.dy && x + w <= b.dx + b.w && y + d <= b.dy + b.d)
  }
})

test('tower · a large single-color model uses no tower with four loaded slots', async () => {
  const sizes = { '1,4': size([1, 4]), '1,2,4': size([1, 2, 4]) }
  const p = { id: 'p', family: 'base', name: 'K1', tower: { enabled: true, size: size(four), sizes } }
  const run = (items, options = {}) => planNest({ bed: cfs, toolCount: 4, pages: [p], items, options: { margin: 2, gap: 2, ...options } })
  const part = (id, slot, w) => ({
    id, page: 'p', slots: [slot], name: 'Teil ' + id,
    meshes: [new Float32Array(cube(cfs, { w, h: 2 }).points)],
  })
  const mono = await run([part(1, 4, 212)])
  assert.equal(mono.after.towers, 0)
  const pair = await run([part(1, 1, 28), part(2, 4, 32)])
  assert.equal(pair.after.pages[0].towerBox.w, sizes['1,4'].w)
  const trio = await run([part(1, 1, 28), part(2, 4, 32), part(3, 2, 36)])
  assert.equal(trio.after.pages[0].towerBox.w, sizes['1,2,4'].w)
  const split = await run([part(1, 1, 28), part(2, 4, 32)], { group: 'color' })
  assert.equal(split.after.towers, 0)
  assert.equal(split.after.count, 2)
})

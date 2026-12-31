'use strict'
// Synthetic mesh fixtures. No printer connection or native slicing process.
const test = require('node:test')
const assert = require('node:assert/strict')
const { planNest } = require('../core/nest.mjs')
const { geometry, area, workSurface, bounds, translate } = require('../core/nest-geometry.mjs')
const { allowances, checkArrangement, conflict } = require('../core/nest-clearance.mjs')
const { placementVerified, rememberPlacement } = require('../core/nest-proof.mjs')
const { cube } = require('../tools/matrix.cjs')

const bed = (W = 100, D = 100) => ({
  minX: 0, minY: 0, maxX: W, maxY: D, W, D, H: 200, cx: W / 2, cy: D / 2, rectangle: true, nozzle: 0.4,
})
const block = (x, y, w, d, h = 4) => new Float32Array(cube({}, { x, y, w, d, h }).points)
const box = (w, d = w, x = 50, y = 50, h = 4) => ({ meshes: [block(x, y, w, d, h)] })
const angle = () => ({ meshes: [block(6, 35, 12, 70), block(36, 6, 72, 12)] })
const ring = () => ({ meshes: [
  block(50, 10, 90, 10), block(50, 90, 90, 10), block(10, 50, 10, 70), block(90, 50, 10, 70),
] })
const plate = (id, family = 'Base') => ({ id, family, name: 'Platte ' + id })
function input(items, options = {}, surface = bed(), pages = [plate('p1')]) {
  return {
    items: items.map((item, i) => ({ id: i, page: 'p1', name: 'Teil ' + i, ...item })),
    options: { margin: 1, gap: 2, step: 90, passes: 1, ...options },
    bed: surface, toolCount: 4, pages,
  }
}
function turn(points, degrees) {
  const s = Math.sin(degrees * Math.PI / 180), c = Math.cos(degrees * Math.PI / 180)
  let result = new Float32Array(points)
  for (let i = 0; i < points.length; i += 3) {
    const x = points[i] - 50, y = points[i + 1] - 50
    result[i] = x * c - y * s + 50
    result[i + 1] = x * s + y * c + 50
  }
  return result
}
const close = (x, y, tolerance = 0.0002) => assert.ok(Math.abs(x - y) <= tolerance, x + ' != ' + y)

test('nest · two interlocking L shapes fit where two bounding rectangles cannot', async () => {
  const plan = await planNest(input([angle(), { ...angle(), page: 'p2' }], {}, bed(88, 74), [plate('p1'), plate('p2')]))
  assert.ok(plan.checked)
  assert.equal(plan.before.count, 2)
  assert.equal(plan.after.count, 1)
  assert.deepEqual(plan.after.pages[0].placed.map(p => p.angle), [0, 180])
  close(plan.after.percentage, 2 * plan.before.percentage)
  close(plan.parts[0].area, 12 * 70 + 12 * 72 - 12 * 12)
  const [a, b] = plan.after.pages[0].placed
  close(Math.abs(a.x - b.x), 14)
  assert.ok(Math.abs(a.y - b.y) < 70 && Math.abs(a.x - b.x) < 72)
})

test('nest · a hole in a fixed assembly is usable and stays at its original XY coordinate', async () => {
  const plan = await planNest(input([{ ...ring(), fixed: true }, box(48)]))
  assert.equal(plan.after.count, 1)
  assert.equal(plan.parts[0].paths.length, 2)
  const [frozen, center] = plan.after.pages[0].placed
  assert.deepEqual([frozen.x, frozen.y, frozen.angle], [50, 50, 0])
  assert.ok(center.x >= 40.999 && center.x <= 59.001 && center.y >= 40.999 && center.y <= 59.001)
  close(plan.after.used, (90 * 90 - 70 * 70) + 48 * 48)
})

test('nest · exact-fit series use the specified clearances and avoid double-counting initial overlap', async () => {
  const seed = [box(48), box(48), box(48), box(48)]
  const plan = await planNest(input(seed))
  close(plan.before.used, 48 * 48)
  assert.equal(plan.after.count, 1)
  close(plan.after.percentage, 92.16)
  const pos = plan.after.pages[0].placed
  assert.deepEqual(pos.map(p => [p.x, p.y]), [[25, 25], [75, 25], [25, 75], [75, 75]])
  const more = await planNest(input(seed, { gap: 2.1 }))
  assert.ok(more.after.count > 1)
})

test('nest · optional principal directions and custom increments align a slanted part', async () => {
  const slanted = { meshes: [turn(block(50, 50, 92, 16), 37)] }
  await assert.rejects(planNest(input([slanted], { step: 90 }, bed(95, 20))), /Kein Platz/)
  for (const options of [{ step: 90, align: true }, { step: 11 }]) {
    const plan = await planNest(input([slanted], options, bed(95, 20)))
    const p = plan.after.pages[0].placed[0]
    assert.ok(Math.abs(((p.angle + 37) % 180) - 0) < 1.5 || Math.abs(((p.angle + 37) % 180) - 180) < 1.5)
    close(p.x, 47.5)
    close(p.y, 10)
  }
})

test('nest · round beds with a centered origin and concave plate boundaries are respected', async () => {
  const round = { ...bed(120, 120), minX: -60, minY: -60, maxX: 60, maxY: 60, cx: 0, cy: 0, rectangle: false, circle: true }
  round.area = Array.from({ length: 96 }, (_, i) => [60 * Math.cos(i * Math.PI / 48), 60 * Math.sin(i * Math.PI / 48)])
  const plan = await planNest(input([box(18)], { copies: 12, step: 15 }, round))
  for (const p of plan.after.pages.flatMap(r => r.placed)) assert.ok(Math.hypot(p.x, p.y) < 50.1)
  const elbow = { ...bed(), rectangle: false, area: [[0, 0], [100, 0], [100, 34], [34, 34], [34, 100], [0, 100]] }
  const fitted = await planNest(input([angle()], {}, elbow))
  assert.equal(fitted.after.count, 1)
  const p = fitted.after.pages[0].placed[0]
  assert.equal(p.angle, 0)
  assert.ok(p.x < 57.1 && p.y < 56.1)
})

test('nest · hardware, multicolor and custom no-print zones stay clear', async () => {
  const left = [[0, 0], [25, 0], [25, 100], [0, 100]]
  const right = [[75, 0], [100, 0], [100, 100], [75, 100]]
  const center = [[25, 40], [75, 40], [75, 60], [25, 60]]
  const plate = { ...bed(), exclusion: left, multiExclusion: right, keepOut: center }
  const plan = await planNest(input([box(46, 36)], { copies: 2 }, plate))
  assert.equal(plan.after.count, 1)
  close(plan.after.available, 4000)
  for (const p of plan.after.pages[0].placed) {
    assert.ok(p.x >= 48.999 && p.x <= 51.001)
    assert.ok(p.y <= 21.001 || p.y >= 78.999)
  }
  await assert.rejects(planNest(input([{ ...box(20), fixed: true }, box(10)], {}, plate)), /Sperrfläche/)
})

test('nest · grouping is optional and never fragments a painted, multi-tool assembly', async () => {
  const series = [
    { ...box(10), slots: [1], materials: [1] },
    { ...box(10), slots: [2], materials: [1] },
    { ...box(10), slots: [3], materials: [2] },
    { ...box(10), slots: [1, 2], materials: [1, 1] },
  ]
  const all = await planNest(input(series))
  assert.equal(all.after.count, 1)
  const byMaterial = await planNest(input(series, { group: 'material' }))
  assert.equal(byMaterial.after.count, 2)
  const byColor = await planNest(input(series, { group: 'color' }))
  assert.equal(byColor.after.count, 4)
  assert.equal(byColor.after.mixed, 1)
  assert.deepEqual(byColor.after.pages.find(p => p.slots.length > 1).slots, [1, 2])
})

test('nest · independent process families, locked groups and event pages cannot be merged or silently split', async () => {
  const pages = [plate('p1', 'standard'), plate('p2', 'fine')]
  const separate = await planNest(input([box(20), { ...box(20), page: 'p2' }], {}, bed(), pages))
  assert.equal(separate.after.count, 2)
  assert.deepEqual(separate.after.pages.map(p => p.placed[0].id), [0, 1])
  const fixed = [{ ...box(10, 10, 20), fixed: true, slots: [1] }, { ...box(10, 10, 80), fixed: true, slots: [2] }, box(10)]
  await assert.rejects(planNest(input(fixed, { group: 'color' })), /Gesperrte Teile/)
  const protectedPage = [{ ...plate('p1'), noSplit: true }]
  await assert.rejects(planNest(input([box(75), box(75)], {}, bed(), protectedPage)), /zusammenbleiben/)
  await assert.rejects(planNest(input([box(10)], { copies: 2 }, bed(), protectedPage)), /Schichtaktionen/)
})

test('nest · a manual purge tower is reserved only on a plate that needs it', async () => {
  const tower = { enabled: true, manual: { x: 54, y: 54 }, size: { w: 40, d: 40, dx: -4, dy: -4 } }
  const fixture = [plate('p1')]
  fixture[0].tower = tower
  const parts = [{ ...box(22), slots: [1] }, { ...box(22), slots: [2] }]
  const mixed = await planNest(input(parts, {}, bed(), fixture))
  const row = mixed.after.pages[0]
  assert.deepEqual(row.tower, { x: 54, y: 54 })
  assert.equal(row.towerBox.minX, 50)
  assert.equal(row.available, 8400)
  assert.ok(row.placed.every(p => p.x <= 37.001 || p.y <= 37.001))
  const split = await planNest(input(parts, { group: 'color' }, bed(), fixture))
  assert.ok(split.after.pages.every(p => !p.towerBox))
})

test('nest · separate brim, skirt and raft distances affect both the edge and the inter-object gap', async () => {
  const profile = {
    brim_type: 'outer_only', brim_width: '3', brim_object_gap: '0.2',
    skirt_distance: '2', skirt_loops: '2', initial_layer_line_width: '125%',
    raft_layers: '2', raft_expansion: '1', raft_first_layer_expansion: '2',
  }
  const combined = allowances(profile)
  close(combined.brim, 3.2)
  close(combined.skirt, 3)
  close(combined.pad, 3.2)
  close(combined.rim, 3)
  const each = allowances({ ...profile, skirt_type: 'perobject' })
  close(each.pad, 6.2)
  close(each.rim, 0)
  const plain = { ...box(38), guard: combined }
  const full = { ...box(38), guard: each }
  assert.equal((await planNest(input([plain, plain]))).after.count, 1)
  assert.equal((await planNest(input([full, full]))).after.count, 2)
  close(allowances({ brim_type: 'auto_brim' }, 0.4, {}, 7).brim, 7)
})

test('nest · sequential printing reserves head radius and separates tall or unspecified hardware', async () => {
  const seq = { print_sequence: 'by object' }
  const guard = allowances(seq, 0.4, { clearanceRadius: 40, clearanceRod: 25, clearanceLid: 55 })
  const low = { ...box(20), guard }
  const plan = await planNest(input([low, low]))
  assert.equal(plan.after.count, 1)
  const [left, right] = plan.after.pages[0].placed
  assert.ok(Math.hypot(right.x - left.x, right.y - left.y) >= 59.999)
  assert.equal((await planNest(input([low, { ...box(20, 20, 50, 50, 28), guard }]))).after.count, 2)
  const absent = allowances(seq)
  assert.equal((await planNest(input([low, { ...box(20), guard: absent }]))).after.count, 2)
})

test('nest · 750 repeated parts reuse search regions and never duplicate a fixed fixture', { timeout: 60000 }, async () => {
  const source = [{ ...box(18, 18, 110, 110), fixed: true }, box(15, 12)]
  const progress = []
  const result = await planNest(input(source, { copies: 750, passes: 2 }, bed(220, 220)), p => progress.push(p.fraction))
  assert.equal(result.after.groups, 751)
  const all = result.after.pages.flatMap(p => p.placed)
  assert.equal(all.filter(p => p.fixed).length, 1)
  assert.equal(new Set(all.filter(p => !p.fixed).map(p => p.copy)).size, 750)
  assert.ok(result.after.count <= 5)
  assert.ok(progress.every((x, i) => x >= (progress[i - 1] || 0) && x <= 1))
})

test('nest · independent contour checks catch containment, crossings, insufficient gap and moved locks', async () => {
  const kernel = await geometry()
  const surface = workSurface(kernel, bed(), 1)
  const source = kernel.project(box(20).meshes)
  const exact = (x, y) => {
    const paths = translate(source.paths, x, y)
    return { paths, b: bounds(paths) }
  }
  assert.equal(conflict(kernel, exact(20, 20), exact(41, 20), 2), true)
  assert.equal(conflict(kernel, exact(20, 20), exact(42, 20), 2), false)
  const cut = kernel.project(ring().meshes)
  assert.equal(area(cut.paths), 3200)
  const item = { source, token: 0, id: 0, name: 'Teil', page: 'p1', pad: 0, rim: 0, fixed: true }
  const placed = [{ item, x: 49, y: 50, angle: 0 }]
  assert.match(checkArrangement(kernel, surface, [{ id: 'p1', placed }], { margin: 0, gap: 2 }), /Gesperrtes Teil/)
})

test('nest · the broad-phase exception expires after edits, undo, new references or direct point mutation', () => {
  const part = { id: 'a', points: block(10, 10, 5, 5), printable: true, role: 'part', position: [1, 2, 3], rotation: [0, 0, 0], scale: [1, 1, 1] }
  const p = { models: [part] }
  assert.ok(rememberPlacement(p, 14))
  assert.ok(placementVerified(p, 14))
  assert.equal(placementVerified(p, 15), false)
  assert.equal(placementVerified({ ...p }, 14), false)
  part.position[0]++
  assert.equal(placementVerified(p, 14), false)
  rememberPlacement(p, 16)
  part.points = part.points.slice()
  assert.equal(placementVerified(p, 16), false)
  rememberPlacement(p, 17)
  part.points[0] += 0.01
  assert.equal(placementVerified(p, 17), false)
})

test('nest · reject bad geometry, out-of-range options, unsupported height and insufficient plate count', async () => {
  const broken = box(10)
  broken.meshes[0][0] = NaN
  await assert.rejects(planNest(input([broken])), /Koordinaten/)
  await assert.rejects(planNest(input([{ ...box(10), fixed: true }])), /gesperrt/)
  await assert.rejects(planNest(input([box(10)], { step: 0.1 })), /Winkelschritt/)
  await assert.rejects(planNest(input([box(10)], { copies: 2000 })), /Sätze/)
  await assert.rejects(planNest(input([{ ...box(10), slots: [5] }])), /Filamentplatz/)
  await assert.rejects(planNest(input([box(10, 10, 50, 50, 230)])), /Bauhöhe/)
  await assert.rejects(planNest(input([box(75), box(75)], { limit: 1 })), /Platten erforderlich/)
})

test('nest · plate capacities include modifiers and reserved, disabled objects', async () => {
  const part = { ...box(10), volumes: 1200, faces: 50000 }
  const split = await planNest(input([part, part]))
  assert.equal(split.after.count, 2)
  const dense = { ...box(10), volumes: 2, faces: 1200000 }
  assert.equal((await planNest(input([dense, dense]))).after.count, 2)
  const pages = [{ ...plate('p1'), reserved: 1999 }]
  const displaced = await planNest(input([dense], {}, bed(), pages))
  assert.equal(displaced.after.pages[0].template, 'p1')
  assert.notEqual(displaced.after.pages[0].id, 'p1')
  await assert.rejects(planNest(input([dense], { limit: 1 }, bed(), pages)), /Platten erforderlich/)
  await assert.rejects(planNest(input([{ ...box(10), faces: 2500000 }])), /Dreiecke/)
  await assert.rejects(planNest(input([{ ...part, fixed: true }, box(10)], {}, bed(), pages)), /gesperrte Teile/)
})

test('nest · exact contour verification is retained only for overlapping approximations', async () => {
  const solid = await planNest(input([box(20)], { copies: 6 }))
  assert.ok(solid.after.pages.every(p => !p.needsProof))
  const cut = await planNest(input([{ ...ring(), fixed: true }, box(28)]))
  assert.equal(cut.after.pages[0].needsProof, true)
})

test('nest · curved bores in dense gears remain open and a 4-up vase grid fits on one plate', async () => {
  const { gear, waveVase } = require('../core/shapes.mjs')
  for (const teeth of [24, 150]) {
    const points = gear({ teeth, bore: 22 })
    for (let i = 0; i < points.length; i += 3) { points[i] += 27; points[i + 1] += 27 }
    const result = await planNest(input([{ meshes: [points], fixed: true }, box(11)], {}, bed(54, 54)))
    assert.equal(result.after.count, 1)
    const second = result.after.pages[0].placed[1]
    assert.ok(Math.hypot(second.x - 27, second.y - 27) < 3)
    assert.ok(result.parts[0].paths.length >= 2)
  }
  const vases = await planNest(input([{ meshes: [waveVase()] }], { copies: 4, step: 45, passes: 2 }, bed(220, 220)))
  assert.equal(vases.after.count, 1)
  assert.ok(vases.after.percentage > 56)
})

test('nest · anticipate a multicolor tower before the first single-tool part occupies its position', async () => {
  const tower = { enabled: true, manual: { x: 8, y: 8 }, size: { w: 42, d: 42, dx: -4, dy: -4 } }
  const pages = [{ ...plate('p1'), tower }]
  const parts = [{ ...box(44), slots: [1] }, { ...box(39), slots: [2] }]
  const plan = await planNest(input(parts, {}, bed(), pages))
  assert.equal(plan.after.count, 1)
  assert.equal(plan.after.towers, 1)
  assert.equal(plan.after.available, 10000 - 42 * 42)
  close(plan.after.percentage, (44 * 44 + 39 * 39) / 100)
  assert.deepEqual(plan.after.pages[0].tower, tower.manual)
  const sorted = await planNest(input(parts, { group: 'color' }, bed(), pages))
  assert.equal(sorted.after.towers, 0)
  assert.equal(sorted.after.count, 2)
  tower.manual = { x: 75, y: 75 }
  await assert.rejects(planNest(input([{ ...box(20), slots: [1, 2] }], {}, bed(), pages)), /Kein Platz/)
})

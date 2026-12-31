'use strict'
// Explicit offline integration suite. No network or printer access.
// Requires local profile pack and slicing binaries, just like the desktop app.
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { init } = require('../core/catalog.cjs')
const { cube } = require('../tools/matrix.cjs')
const { planNest } = require('../core/nest.mjs')
const { towerSize } = require('../core/bed.mjs')
const { gear } = require('../core/shapes.mjs')
const { slice } = require('../core/native.cjs')
const { parseMotion } = require('../core/motion.mjs')

const catalog = init({ base: path.join(__dirname, 'stock-only') })
const k1 = 'Creality/Creality K1_CFS-C 0.4 nozzle'
const mk4 = 'Prusa/Prusa MK4 0.4 nozzle'
const block = (x, y, w, d, h = 2) => new Float32Array(cube({}, { x, y, w, d, h }).points)
const translate = (points, x, y) => Float32Array.from(points, (v, i) => v + [x, y, 0][i % 3])
const page = id => ({ id, name: id, family: 'base' })
const one = { id: 0, page: 'A', name: 'Links', slots: [1] }
const two = { id: 1, page: 'B', name: 'Rechts', slots: [1] }
const settings = { brim_type: 'no_brim', skirt_loops: '0', layer_height: '0.2' }

// Convert each proposed rigid group back to independent world coordinates.
function materialize(plan, items, row) {
  return row.placed.flatMap(p => {
    const source = items.find(m => m.id === p.id)
    const center = plan.parts.find(m => m.id === p.id)
    const c = Math.cos(p.angle * Math.PI / 180), s = Math.sin(p.angle * Math.PI / 180)
    return source.meshes.map(points => {
      const out = new Float32Array(points.length)
      for (let k = 0; k < points.length; k += 3) {
        const x = points[k] - center.x, y = points[k + 1] - center.y
        out[k] = p.x + c * x - s * y
        out[k + 1] = p.y + s * x + c * y
        out[k + 2] = points[k + 2] - center.z
      }
      return { name: source.name, slot: source.slots[0], role: 'part', group: p.id + '-' + p.copy, points: out }
    })
  })
}
async function run(id, items, toolCount = 1) {
  const bed = catalog.meta(id)
  assert.ok(!bed.personal && !bed.block)
  const tools = ['#73CAD7', '#FF9988'].slice(0, toolCount).map(color => ({ color, material: bed.fil }))
  const pages = Array.from(new Set(items.map(item => item.page)), page)
  if (toolCount > 1) for (const p of pages) p.tower = { enabled: true, size: towerSize(bed, toolCount, settings) }
  const plan = await planNest({ bed, toolCount, items, pages, options: { margin: 2, gap: 2, passes: 2, step: 45 } })
  assert.ok(plan.checked)
  assert.equal(plan.after.count, 1)
  const row = plan.after.pages[0]
  const models = materialize(plan, items, row)
  const out = await slice(catalog, { id, tools, settings, models, tower: row.tower, autoTower: false }, { parent: process.env.TEST_HOME, timeout: 60000 })
  const { stats, layers } = out.parsed || parseMotion(out.code, { geometry: false })
  assert.ok(stats.firstPrint && stats.total > 0 && layers.length > 0)
  assert.ok(out.info.every(i => !i.invalid))
  const [minX, minY, , maxX, maxY, maxZ] = stats.objectBounds
  assert.ok(minX >= bed.minX && maxX <= bed.maxX && minY >= bed.minY && maxY <= bed.maxY)
  assert.ok(maxZ > 0 && maxZ <= bed.H)
  return { plan, row, models, stats, out }
}

test('nest native · K1 CFS · rigid L assemblies, one plate and intersecting bounding boxes', { timeout: 90000 }, async () => {
  const meshes = [block(110, 25, 180, 22), block(31, 120, 22, 168)]
  const { plan, row, out } = await run(k1, [{ ...one, meshes }, { ...two, meshes }])
  assert.equal(plan.before.count, 2)
  assert.equal(row.needsProof, true)
  assert.equal(out.stats.layers, 10)
})

test('nest native · MK4 · place a second printable object inside a locked gear', { timeout: 90000 }, async () => {
  const bed = catalog.meta(mk4)
  const cog = gear({ diameter: 202, bore: 115, teeth: 38, height: 2 })
  const fixed = { ...one, fixed: true, meshes: [translate(cog, bed.cx, bed.cy)] }
  const plug = { ...two, page: 'A', meshes: [block(bed.cx, bed.cy, 58, 58)] }
  const { row } = await run(mk4, [fixed, plug])
  const placed = row.placed.find(p => p.id === 1)
  assert.ok(Math.hypot(placed.x - bed.cx, placed.y - bed.cy) < 24)
  assert.equal(row.needsProof, true)
})

test('nest native · K1 CFS · two tools and a reserved tower', { timeout: 90000 }, async () => {
  const left = { ...one, meshes: [block(83, 91, 24, 18)] }
  const right = { ...two, page: 'A', slots: [2], meshes: [block(87, 94, 12, 16)] }
  const { row, stats, out } = await run(k1, [left, right], 2)
  assert.ok(row.towerBox && row.tower && stats.towerBounds)
  assert.ok(stats.changes > 0)
  assert.deepEqual(out.stats.tools.slice().sort(), [0, 1])
})

'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { parseMotion } = require('../core/motion.mjs')
const { footprint, project, nearestPath, inferWidth, scaleTick } = require('../core/imprint.mjs')
const near = (x, y, t = 0.00001) => assert.ok(Math.abs(x - y) < t, x + ' ≈ ' + y)
const file =
  '; filament_diameter = 1.75\nM83\nG90\n;LAYER_CHANGE\n;Z:0.2\n;HEIGHT:0.2\nG0 X8 Y7 Z.2 F3000\n;TYPE:Outer wall\n;WIDTH:0.44\nG1 X18 E.36 F1800\n;TYPE:Prime tower\nG0 X24 Y10\nG1 X34 E.32 F1800\n;LAYER_CHANGE\n;Z:0.4\nG0 X8 Y7 Z.4\nG1 X18 E.33 F1800'
test('Layer microscope filters moves and towers, and resolves a picked segment to its exact G-code step', () => {
  const p = parseMotion(file)
  const m = footprint(p, 0)
  assert.equal(m.count, 1)
  near(m.total, 10)
  near(m.bounds.w, 10.44)
  near(m.bounds.h, 0.44)
  assert.equal(footprint(p, 0, { includeAuxiliary: true }).count, 2)
  assert.equal(
    footprint(p, 0, { includeAuxiliary: true, crop: { minX: 6, maxX: 20, minY: 6, maxY: 8 } }).count,
    1
  )
  assert.equal(footprint(p, 1), null)
  const pick = nearestPath(m, 13, 7.2)
  assert.equal(pick.step, 2)
  assert.equal(pick.role, 1)
  near(pick.width, 0.44)
  near(pick.speed, 30)
  assert.equal(nearestPath(m, 13, 7.3), null)
  assert.equal(nearestPath(m, 18.3, 7, 0.1).step, 2)
})
test('Top and bottom projections preserve measured millimetres at any zoom', () => {
  const m = footprint(parseMotion(file), 0)
  for (const bottom of [true, false])
    for (const zoom of [0.4, 1, 7, 50]) {
      const projection = project(m.bounds, { w: 1200, h: 850, zoom, bottom, x: 13, y: 7 })
      const [a, b] = projection.screen(13.2, 7.1)
      assert.ok(a > 600 && b > 425 === bottom)
      const [x, y] = projection.world(a, b)
      near(x, 13.2)
      near(y, 7.1)
      assert.ok(projection.range.minY < projection.range.maxY)
    }
  near(scaleTick(0.16), 0.2)
  near(scaleTick(1.2), 2)
  near(scaleTick(28), 50)
})
test('Volume estimate uses round ends or a circular bridge and falls back on invalid flow', () => {
  const cap = 1 - Math.PI / 4
  for (const height of [0.1, 0.24, 0.3]) {
    const rate = 75 * height * (0.45 - height * cap)
    near(inferWidth(0.4, 75, rate, height, 2), 0.45)
  }
  near(inferWidth(0.4, 40, 40 * Math.PI * 0.2 ** 2, 0.2, 8), 0.4)
  near(inferWidth(0.5, 0, 12, 0.2, 6), 0.5)
  near(inferWidth(0.5, 1, 100, 0.2, 6), 0.5)
  near(inferWidth(0.5, 12, 1, 0.2, 14), 0.5)
  const m = footprint(parseMotion(file), 0, { byFlow: true })
  near(m.minWidth, (0.036 * Math.PI * 0.875 ** 2) / 0.2 + 0.2 * cap)
})

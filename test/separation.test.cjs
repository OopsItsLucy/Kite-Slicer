'use strict'
const test = require('node:test')
const A = require('node:assert/strict')
const { separationCheck } = require('../core/separation.mjs')
const { partLayout } = require('../core/bridge-parts.mjs')

function bar(x, y, w, d, theta = 46) {
  const r = (theta * Math.PI) / 180,
    c = Math.cos(r),
    s = Math.sin(r)
  const points = []
  for (const [u, v, z] of [
    [0, 0, 0],
    [w, 0, 1],
    [0, d, 1],
    [w, 0, 1],
    [0, d, 1],
    [w, d, 0],
  ]) {
    points.push((x + u) * c - (y + v) * s, (x + u) * s + (y + v) * c, z)
  }
  return Float32Array.from(points)
}
test('rotated objects can be disjoint even when their XY rectangles overlap', () => {
  for (let angle of [1, 17, 31, 45, 46, 73, 91, 129, 161, 179]) {
    const check = separationCheck()
    const a = bar(0, 0, 80, 10, angle),
      b = bar(0, 13, 80, 10, angle)
    const line = check.between(check.footprint([a]), check.footprint([b]))
    A.ok(line)
    const project = (m, i) => line.x * m[i] + line.y * m[i + 1] - line.end
    for (let i = 0; i < a.length; i += 3) {
      A.ok(project(a, i) < -0.75)
      A.ok(project(b, i) > 0.75)
    }
    const boxes = partLayout({ models: [{ points: a }, { points: b }] })
    A.equal(boxes.length, 2)
  }
})
test('overlap, tiny clearances, non-finite fields, missing data and exhausted checks do not certify separation', () => {
  const a = bar(0, 0, 80, 10),
    b = bar(0, 13, 80, 10),
    c = bar(0, 8, 80, 10),
    tight = bar(0, 11.4, 80, 10)
  const check = separationCheck()
  const input = check.footprint([a])
  const bad = b.slice()
  bad[0] = NaN
  for (const shapes of [[], [a], [c], [b, c], [tight], [bad], [b, bad], [b.subarray(0, 5)]])
    A.equal(check.between(input, check.footprint(shapes)), null)
  const tiny = separationCheck(1)
  A.equal(tiny.between(tiny.footprint([a]), tiny.footprint([b])), null)
  A.throws(() => partLayout({ models: [{ points: a }, { points: c }] }))
})

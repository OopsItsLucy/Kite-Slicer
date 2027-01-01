'use strict'
const test = require('node:test')
const A = require('node:assert/strict')
const { STRIDE } = require('../core/motion.mjs')
const { supportMap } = require('../core/support.mjs')
const {
  bridgeProbe,
  bridgeOutput,
  bridgeIssue,
  suggestions,
  compareBridge,
  bestBridge,
  axisDistance,
  commandAngle,
} = require('../core/bridge-axis.mjs')
const { bridgeExample, bridgeExamples } = require('../core/bridge-example.mjs')
const { extent, topology } = require('../core/inspect.mjs')

function paths({ role = 8, third = true, current = false, enable = 0, angle = 180, scan = true } = {}) {
  const lines = []
  const put = (x, y, X, Y, z, kind, width) => lines.push([x, y, z, X, Y, z, kind, 0, 20, 1, width, 0.2, 0, 0])
  for (const x of third ? [0, 10, 20] : [0, 10]) put(x, -4, x, 4, 0.2, 1, 1.5)
  const n = lines.length
  if (current) put(20, -4, 20, 4, 0.4, 1, 1.5)
  put(0, 0, 20, 0, 0.4, role, 0.4)
  const stats = {
    pathBounds: [-1, -5, 0.2, 21, 5, 0.4],
    wallBounds: [0, -4, 0.2, 20, 4, 0.4],
    nozzle: 0.4,
    total: 0.7,
    seconds: 240,
  }
  const data = {
    layers: [
      { start: 0, end: n, z: 0.2, height: 0.2 },
      { start: n, end: lines.length, z: 0.4, height: 0.2 },
    ],
    stats,
    chunks: [Float32Array.from(lines.flat())],
    segments: lines.length,
  }
  A.equal(data.chunks[0].length, STRIDE * data.segments)
  const p = bridgeProbe({ scan, draw: true }),
    old = supportMap(data),
    { report, levels } = supportMap(data, undefined, p)
  A.deepEqual(report, old.report)
  A.deepEqual(levels, old.levels)
  return bridgeOutput(
    p,
    report,
    data,
    '; bridge_angle = ' + angle + '\r\n; enable_support = ' + enable + '\r\n'
  )
}
test('one continuous external bridge can cross multiple independent gaps', () => {
  const b = paths()
  A.equal(b.angle, 180)
  A.equal(b.confirmed, 1)
  A.equal(b.count, 2)
  A.equal(b.spans, 2)
  A.equal(b.partial, 0)
  A.equal(b.loss, 0)
  A.equal(b.planes, 1)
  A.ok(b.peak > 8 && b.peak < 9)
  A.equal(b.important[0].samples.length, 2)
  A.equal(b.important[0].layer, 1)
  A.ok(b.important[0].image.pixels.includes(1))
  A.ok(b.important[0].image.pixels.includes(0))
  A.equal(bridgeIssue(b, 180), null)
  A.deepEqual(suggestions(b, { base: 180 }).slice(0, 1), [0])
})
test('material on the current layer cannot become a bank during the same sweep', () => {
  const x = paths({ third: false }),
    y = paths({ third: false, current: true })
  A.equal(x.spans, 1)
  A.equal(y.spans, 1)
  A.equal(x.partial, y.partial)
  A.ok(y.partial > 8)
  A.ok(y.loss > 8)
  A.notEqual(y.important[0].samples.at(-1)[4], 3)
})
test('the external angle does not claim an internal bridge, a bottom face or a support path', () => {
  for (const role of [19, 7, 10]) {
    const p = paths({ role })
    A.equal(p.count, 0)
    A.match(bridgeIssue(p), /Außenbrücke/)
    A.deepEqual(suggestions(p), [])
  }
})
test('zero remains reserved for automatic routing and direction proof is required for a forced angle', () => {
  A.equal(commandAngle(0), 180)
  A.equal(commandAngle(-24), 156)
  A.equal(axisDistance(-179, 179), 2)
  A.equal(axisDistance(181, 1), 0)
  A.throws(() => commandAngle(NaN))
  const wrong = paths({ angle: 72 })
  A.equal(wrong.confirmed, 0)
  A.match(bridgeIssue(wrong, 72), /teilweise/)
  A.match(bridgeIssue(wrong, 107), /Winkel/)
  const auto = paths({ angle: 0 })
  A.equal(bridgeIssue(auto, 0), null)
  A.equal(auto.confirmed, null)
  A.ok(suggestions(auto).every((a) => a > 0 && a < 180))
})
test('candidates need matching geometry, measured settings and comparable bridge coverage', () => {
  const a = paths(),
    b = paths({ angle: 0 })
  for (const patch of [
    { support: '1' },
    { supportLength: 5 },
    { layerCount: 12 },
    { wall: [0, 0, 0, 10, 1, 1] },
    { area: 90 },
    { skipped: 1 },
    { coarse: true },
    { truncated: true },
    { passes: 2 },
  ]) {
    A.ok(compareBridge(a, { ...b, ...patch }, 0).issue)
  }
  A.equal(bestBridge(a, [{ proof: b, angle: 0 }]), null)
})
test('a shorter span with lost contacts or a worse layer never wins', () => {
  const a = paths(),
    best = { ...a, peak: a.peak - 2, mean: a.mean - 2, angle: 0 }
  A.ok(compareBridge(a, best, 0).better)
  for (const patch of [
    { free: 1 },
    { wholeLoose: 10 },
    { loss: 9 },
    { mean: a.mean * 1.25 },
    { partial: 4 },
    { heights: [[1, 0.4, 11, 0]] },
  ]) {
    const c = { angle: 0, proof: { ...best, ...patch } }
    A.ok(compareBridge(a, c.proof, c.angle).warning)
    A.equal(bestBridge(a, [c]), null)
    A.equal(bestBridge(a, [c, { angle: 0, proof: best }]).proof, best)
  }
})
test('a different region with longer spans cannot hide behind an improved overall result', () => {
  const b = paths()
  const a = {
    ...b,
    planes: 2,
    heights: [
      [1, 0.4, b.peak, 0],
      [4, 1, 2.1, 0],
    ],
  }
  const c = {
    ...a,
    peak: b.peak - 2,
    angle: 0,
    heights: [
      [1, 0.4, b.peak - 2, 0],
      [4, 1, 4, 0],
    ],
  }
  A.match(compareBridge(a, c, 0).warning, /Schichten/)
})
test('all sample channel roofs are closed solids of the same size', async () => {
  for (const k of Object.keys(bridgeExamples)) {
    const p = await bridgeExample(k)
    const b = extent(p)
    A.equal(b.w, 55)
    A.equal(b.d, 42)
    A.ok(Math.abs(b.h - 5.4) < 0.001)
    const t = topology(p)
    A.equal(t.open, 0)
    A.equal(t.nonmanifold, 0)
    A.equal(t.reverse, 0)
  }
  await A.rejects(bridgeExample('__proto__'))
})

'use strict'
const test = require('node:test')
const A = require('node:assert/strict')
const { STRIDE } = require('../core/motion.mjs')
const { supportMap } = require('../core/support.mjs')
const { bridgeProbe } = require('../core/bridge-axis.mjs')
const { partProbe } = require('../core/bridge-parts.mjs')

const strand = (
  x,
  X,
  { y = 0, Y = 0, z = 0.4, kind = 8, tool = 0, width = 0.4, height = 0.2, speed = 40 } = {}
) => [x, y, z, X, Y, z, kind, tool, speed, 1, width, height, 100, 200]
function run(lines, { chunkSize = 65536, angle = 0, probe, opts = {} } = {}) {
  const wall = (x) => strand(x, x, { y: -4, Y: 4, z: 0.2, kind: 1, width: 1.5 })
  const rows = [wall(0), wall(20), ...lines],
    chunks = []
  const c = Math.cos(angle),
    s = Math.sin(angle)
  for (const line of rows) {
    A.equal(line.length, STRIDE)
    if (angle)
      for (const i of [0, 3]) {
        const x = line[i],
          y = line[i + 1]
        line[i] = Math.round(1000 * (c * x - s * y)) / 1000
        line[i + 1] = Math.round(1000 * (s * x + c * y)) / 1000
      }
  }
  for (let i = 0; i < rows.length; i += chunkSize)
    chunks.push(Float32Array.from(rows.slice(i, i + chunkSize).flat()))
  const data = {
    layers: [
      { start: 0, end: 2, z: 0.2, height: 0.2 },
      { start: 2, end: rows.length, z: 0.4, height: 0.2 },
    ],
    stats: {
      pathBounds: [-5, -5, 0.2, 25, 25, 0.4],
      wallBounds: [0, 0, 0.2, 20, 20, 0.4],
      nozzle: 0.4,
      total: 0.7,
      seconds: 238,
    },
    chunks,
    chunkSize,
    segments: rows.length,
    opts,
  }
  const check = probe || bridgeProbe({ draw: true })
  const { report, levels } = supportMap(data, undefined, check)
  const other = supportMap(data)
  A.deepEqual(report, other.report)
  A.deepEqual(levels, other.levels)
  return {
    data,
    report,
    levels: Array.from(levels).slice(2),
    proof: probe
      ? probe.output(report, data, '; bridge_angle = 180\n; enable_support = 0\n')
      : check.result(),
  }
}
const split = () => [
  strand(0, 1.204),
  strand(1.204, 2.4, { speed: 14 }),
  strand(2.4, 17.6),
  strand(17.6, 18.798, { speed: 16 }),
  strand(18.798, 20),
]
test('speed changes do not break a straight bridge, even across storage chunks', () => {
  for (const angle of [0, (46 * Math.PI) / 180, Math.PI / 2]) {
    const original = run([strand(0, 20)], { angle })
    for (const size of [1, 2, 3, 4, 8192]) {
      const { report, levels, proof } = run(split(), { chunkSize: size, angle })
      A.equal(proof.peak, original.proof.peak)
      A.equal(report.longest, original.report.longest)
      A.equal(proof.count, 1)
      A.equal(proof.spans, 1)
      A.equal(proof.loss, 0)
      A.deepEqual(levels, [3, 3, 3, 3, 3])
      A.equal(report.rows[1].point.index, 4)
    }
  }
  const over = run(split(), { opts: { maxSpan: 12 } })
  A.deepEqual(over.levels, [7, 7, 7, 7, 7])
  A.ok(over.report.looseArea > 0)
})
test('changes in geometry, layer, extrusion or tool keep separate gaps', () => {
  for (const middle of [
    strand(5, 15, { kind: 0 }),
    strand(5, 15, { kind: 19 }),
    strand(5, 15, { tool: 1 }),
    strand(5, 15, { width: 0.5 }),
    strand(5, 15, { height: 0.1 }),
    strand(5, 15, { z: 0.41 }),
    strand(5, 15, { Y: 0.02 }),
    strand(5.1, 15),
    strand(15, 5),
  ]) {
    const { proof } = run([strand(0, 5), middle, strand(15, 20)])
    A.ok(proof.count >= 2)
    A.ok(proof.peak < 16)
    A.ok(proof.partial > 0)
  }
  const elbow = run([strand(0, 9), strand(9, 9, { Y: 1 }), strand(9, 20, { y: 1, Y: 1 })])
  A.ok(elbow.proof.partial > 0)
  A.ok(elbow.proof.peak < 12)
})
test('part attribution uses the declared carriage offset only for a single nozzle', () => {
  const box = (y) => ({ points: [0, y, 0, 20, y, 0.4, 20, y + 1, 0.4] })
  const job = { models: [box(5), box(16)], settings: {} }
  const measure = (machine) => run(split(), { probe: partProbe(job, { machine }) }).proof
  const correct = measure({ nozzles: [0.4], offsets: [[0, 5]] })
  A.equal(correct.unknown, 0)
  A.equal(correct.parts[0].spans, 1)
  A.equal(correct.parts[1].count, 0)
  A.equal(measure().unknown, 1)
  A.equal(
    measure({
      nozzles: [0.4, 0.4],
      offsets: [
        [0, 5],
        [0, 0],
      ],
    }).unknown,
    1
  )
})

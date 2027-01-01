'use strict'
const test = require('node:test')
const A = require('node:assert/strict')
const {
  partLayout,
  partProbe,
  withPartAngles,
  verifyCombination,
  planPartAngles,
} = require('../core/bridge-parts.mjs')

const model = (x, a) => ({
  name: 'Body ' + x,
  settings: { wall_loops: '3', ...(a === undefined ? {} : { bridge_angle: String(a) }) },
  points: new Float32Array([x, 0, 0, x + 10, 1, 1, x, 10, 5]),
})
const board = () => ({ models: [model(0), model(20, 25)], settings: { bridge_angle: '73' } })
function measured(peak = 9, angle = 0) {
  return {
    count: 5,
    spans: 4,
    angle,
    confirmed: angle ? 1 : null,
    axes: [{ axis: angle || 97, length: 35 }],
    length: 35,
    heights: [[12, 2.4, peak, 2]],
    planes: 1,
    wholeSpan: peak,
    wholeLoose: 2,
    wholeLoss: 4,
    grid: 0.1,
    passes: 1,
    support: '0',
    supportLength: 0,
    wall: [0, 0, 0, 30, 30, 5],
    layerCount: 23,
    mass: 6.4,
    peak,
    mean: 5,
    partial: 2,
    loss: 4,
    free: 0,
    area: 14,
    ranked: [{ angle: 40, peak: 5, score: 1 }],
    searched: 1,
  }
}
const frame = (change = false) => ({
  parts: [change ? measured(6, 40) : measured(), measured(7, 25)],
  whole: { ...measured(change ? 7 : 9), count: 10 },
  unknown: 0,
})

test('apply keeps inherited and explicit values distinct without changing source', () => {
  const data = board(),
    snapshot = structuredClone(data)
  const first = withPartAngles(data, [null, 0])
  A.equal(first.models[0].settings.bridge_angle, undefined)
  A.equal(first.models[1].settings.bridge_angle, '0')
  A.equal(first.settings.bridge_angle, '73')
  const both = withPartAngles(data, [180, 105])
  A.equal(both.models[0].settings.wall_loops, '3')
  A.equal(both.models[0].settings.bridge_angle, '180')
  A.deepEqual(data, snapshot)
  for (const x of [[null], [], [-2, 5], [181, null], [undefined, null], [1.5, 2], ['29', null]])
    A.throws(() => withPartAngles(data, x))
})
test('unambiguous envelopes only, no conflicting ranges, grouped or auxiliary bodies', () => {
  A.equal(partLayout(board()).length, 2)
  for (const models of [
    [],
    [model(0)],
    [model(0), model(11.25)],
    Array.from({ length: 13 }, (_, i) => model(i * 20)),
  ])
    A.throws(() => partLayout({ models }))
  for (const diff of [
    { group: 2 },
    { role: 'block' },
    { role: 'negative' },
    { volumeSettings: { bridge_angle: '0' } },
    { ranges: [{ settings: { bridge_angle: '50' } }] },
    { points: [] },
    { settings: { bridge_angle: 'unknown' } },
  ]) {
    const src = board()
    Object.assign(src.models[1], diff)
    A.throws(() => partLayout(src))
  }
  for (const settings of [{ print_sequence: 'by object' }, { spiral_mode: '1' }])
    A.throws(() => partLayout({ ...board(), settings }))
})
test('a gap straddling envelopes is never silently assigned to an object', () => {
  const probe = partProbe(board())
  const gap = (x, X) => probe.gap({ x, y: 2, X, Y: 2, width: 0.4, span: X - x, left: true, right: true })
  gap(1, 8)
  gap(21, 27)
  gap(8, 21)
  probe.finishLayer({ layer: 1, z: 0.4 })
  const p = probe.output(
    { passes: 1 },
    { stats: {}, layers: [0, 1] },
    '; bridge_angle = 73\n; enable_support = 0'
  )
  A.equal(p.whole.count, 3)
  A.deepEqual(
    p.parts.map((n) => n.count),
    [1, 1]
  )
  A.deepEqual(
    p.parts.map((n) => n.angle),
    [73, 25]
  )
  A.equal(p.unknown, 1)
  A.match(verifyCombination(p, p, [null, 40]), /eindeutig/)
})
test('combination checks final and untouched paths, including global settings and non-bridge roles', () => {
  const src = frame(),
    dst = frame(true),
    angles = [40, null]
  A.equal(verifyCombination(src, dst, angles), null)
  for (const mutate of [
    (p) => (p.whole.wholeLoss += 10),
    (p) => (p.whole.angle = 90),
    (p) => (p.parts[0].confirmed = 0.39),
    (p) => (p.parts[1].loss += 1),
    (p) => p.parts[1].spans--,
    (p) => (p.parts[1].axes[0].axis = 35),
    (p) => p.parts[1].heights[0][0]++,
    (p) => p.parts.pop(),
    (p) => (p.parts[1].truncated = true),
    (p) => (p.whole.supportLength = 45),
    (p) => (p.parts[1].count = 3),
    (p) => (p.parts[0].angle = 1),
  ]) {
    const f = structuredClone(dst)
    mutate(f)
    A.ok(verifyCombination(src, f, angles))
  }
  A.ok(verifyCombination(src, dst, [null, null]))
})
test('the assembled result is independently re-sliced, unselected objects restore their own settings', async () => {
  const src = board(),
    calls = []
  src.settings.bridge_angle = '0'
  const run = async (j, opts) => {
    calls.push([j.models.map((m) => m.settings.bridge_angle), opts])
    const p = frame(calls.length > 1)
    if (calls.length > 1 && !opts.draw) {
      p.parts[1].angle = Number(j.models[1].settings.bridge_angle)
      p.whole.wholeLoss = 80 // only a trial, final plate must clear global checks
    }
    return p
  }
  const out = await planPartAngles(src, run)
  A.equal(out.verified, true, out.reason)
  A.deepEqual(out.angles, [40, null])
  A.deepEqual(calls.at(-1), [['40', '25'], { scan: false, draw: true }])
  A.equal(calls.length, out.calls)
  A.ok(calls.length >= 3 && calls.length <= 6)
})
test('failed final measurements and aborted searches cannot yield an approved plate', async () => {
  const run = async (j, opts) => {
    if (!opts.scan && opts.draw) throw Error('final did not complete')
    return frame(!opts.scan)
  }
  const out = await planPartAngles(board(), run)
  A.equal(out.verified, false)
  A.match(out.reason, /did not complete/)
  let active = true,
    n = 0
  await A.rejects(
    planPartAngles(
      board(),
      async () => {
        n++
        active = false
        return frame()
      },
      { alive: () => active }
    ),
    /abgebrochen/
  )
  A.equal(n, 1)
})

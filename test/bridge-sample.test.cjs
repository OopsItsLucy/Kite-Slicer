'use strict'
const test = require('node:test')
const A = require('node:assert/strict')
const { topology, extent } = require('../core/inspect.mjs')
const { partLayout, partProbe } = require('../core/bridge-parts.mjs')
const {
  sampleDefaults,
  sampleSeries,
  sampleFrame,
  sampleProfile,
  sampleModels,
  verifySample,
  sampleResult,
  sampleContext,
  sampleStatus,
} = require('../core/bridge-sample.mjs')

const plan = sampleDefaults(19.2, 46)
const numbers = sampleSeries(plan)
const readings = numbers.map((span) => ({ span, peak: span + 0.1, paths: 24, z: 4.2 }))
const context = {
  printer: 'K1',
  nozzle: 0.4,
  process: '0.20',
  slot: 1,
  bed: 'textured',
  tool: { material: 'Basic PLA', color: '#FFFFFF', overrides: { temp: 210 } },
  settings: { layer_height: '.20', bridge_speed: '36', bridge_angle: '0', enable_support: '0' },
}
const marks = ['clean', 'clean', 'clean', 'sag', 'failed']

test('five ordered spans always include the target, even on a boundary', () => {
  for (let t = 40; t <= 1000; t += 5)
    for (let step of [0.5, 1.3, 3, 7, 9, 13, 16]) {
      const spans = sampleSeries({ target: t / 10, step })
      A.equal(spans.length, 5)
      A.ok(spans[0] >= 4 && spans[4] <= 100 && spans.includes(t / 10))
      for (let i = 1; i < 5; i++) A.ok(Math.abs(spans[i] - spans[i - 1] - step) < 1e-8)
    }
  A.deepEqual(numbers, [13.2, 16.2, 19.2, 22.2, 25.2])
  A.deepEqual(sampleDefaults(0, 0), { angle: 180, target: 20, step: 3 })
  A.equal(sampleDefaults(300, 215).target, 100)
  for (const target of [-1, 0, 3.9, 100.1, 14.01, NaN, Infinity, '10', null])
    A.throws(() => sampleSeries({ target, step: 2 }))
  for (const step of [null, NaN, 0, 0.4, 16.1, 1.21]) A.throws(() => sampleSeries({ target: 8, step }))
  for (const angle of [null, 0, NaN, 181, 1.5, '1']) A.throws(() => sampleProfile({}, angle))
})

test('rotated, individually numbered beams remain closed solids with separate footprints', async () => {
  const parts = await sampleModels(plan, { cx: 110, cy: 110 }, 3)
  const { c, s } = sampleFrame(plan.angle)
  for (const [i, p] of parts.entries()) {
    A.equal(p.slot, 3)
    A.equal(topology(p.points).open, 0)
    const v = p.points.slice()
    for (let n = 0; n < v.length; n += 3) {
      const x = v[n] - 110,
        y = v[n + 1] - 110
      v[n] = c * x + s * y
      v[n + 1] = c * y - s * x
    }
    const b = extent(v)
    A.ok(Math.abs(b.w - (numbers[i] + 19.2)) < 0.001)
    A.ok(Math.abs(b.d - 10) < 0.001 && Math.abs(b.y - (i - 2) * 15) < 0.001)
    A.ok(Math.abs(b.minZ) < 0.00001 && Math.abs(b.maxZ - 6.4) < 0.00001)
    if (i) A.ok(p.points.length > parts[i - 1].points.length)
  }
  const job = { models: parts, settings: sampleProfile({}, plan.angle) }
  A.ok(partLayout(job).some((b) => b.sides.length > 0))
  A.doesNotThrow(() => partProbe(job))
  A.throws(() => partProbe({ ...job, models: [parts[1], ...parts.slice(1)] }))
})

function data() {
  const common = {
    count: 24,
    spans: 24,
    angle: 46,
    confirmed: 1,
    support: '0',
    supportLength: 0,
    loss: 0,
    partial: 0,
    wall: [1, 2, 3, 4, 5, 6],
    layerCount: 31,
    passes: 1,
    planes: 1,
    heights: [[20, 4.2]],
    mass: 5.7,
    seconds: 622,
    axes: [{ axis: 46 }],
  }
  const parts = readings.map((v) => ({ ...common, peak: v.peak, mean: v.peak - 0.1 }))
  return {
    stats: { used: [0] },
    bridgeParts: { whole: { ...common, count: 120, spans: 120, peak: parts[4].peak }, unknown: 0, parts },
  }
}
test('incomplete data, misattribution, support, unintended material and malformed gaps cannot pass', () => {
  const checked = verifySample(plan, data())
  A.deepEqual(checked.readings, readings)
  for (const fail of [
    (d) => d.stats.used.push(1),
    (d) => (d.stats.used[0] = 1),
    (d) => (d.stats.badArcs = true),
    (_, p) => p.unknown++,
    (_, p) => (p.whole.support = '1'),
    (_, p) => p.whole.count--,
    (_, p) => (p.whole.loss = 0.001),
    (_, p) => p.parts.pop(),
    (_, p) => p.parts.reverse(),
    (_, p, x) => (x.peak -= 0.8),
    (_, p, x) => (x.mean = Infinity),
    (_, p, x) => (x.planes = 2),
    (_, p, x) => (x.count = 0),
    (_, p, x) => (x.partial = 0.01),
    (_, p, x) => x.spans--,
    (_, p, x) => (x.coarse = true),
    (_, p, x) => (x.confirmed = 0.92),
    (_, p, x) => (x.axes = [{ axis: 50 }]),
    (_, p, x) => (x.heights = [[21, 4.4]]),
  ]) {
    const d = data()
    fail(d, d.bridgeParts, d.bridgeParts.parts[2])
    A.throws(() => verifySample(plan, d))
  }
})
test('only an unbroken run of clean observations contributes to the reference length', () => {
  A.deepEqual(sampleResult(readings, marks), {
    best: 3,
    graded: 5,
    nominal: 19.2,
    limit: 19.2,
    irregular: false,
    firstIssue: 4,
  })
  const limited = sampleResult(readings, ['clean', 'unrated', 'clean', 'sag', 'clean'])
  A.equal(limited.limit, 13.2)
  A.equal(limited.irregular, true)
  A.equal(sampleResult(readings, ['failed', ...marks.slice(1)]).limit, 0)
  A.equal(sampleResult(readings, Array(5).fill('unrated')).graded, 0)
  A.equal(
    sampleResult(
      readings.map((v) => ({ ...v, peak: v.span - 0.096 })),
      marks
    ).limit,
    19.1
  )
  A.throws(() => sampleResult(readings, ['safe', ...marks.slice(1)]))
  A.throws(() => sampleResult(readings, marks.slice(1)))
  A.throws(() => sampleResult(readings.slice().reverse(), marks))
})
test('profile, tool, nozzle, bed and process changes isolate observations, display labels do not', () => {
  const key = (o) => sampleContext({ ...context, ...o }).key
  const original = key({})
  A.equal(key({ name: 'Other', ip: 'local', machine: { name: 'Label', ip: 'local' } }), original)
  A.doesNotMatch(original, /local|Label/)
  A.equal(key({ settings: { ...context.settings, bridge_angle: '46' } }), original)
  A.equal(key({ tool: { ...context.tool, color: '#ffffff' } }), original)
  for (const changes of [
    { printer: 'K2' },
    { nozzle: 0.6 },
    { process: 'custom' },
    { slot: 2 },
    { bed: 'smooth' },
    { machine: { operation: { printSpeed: 50 } } },
    { tool: { ...context.tool, overrides: { temp: 211 } } },
    { tool: { ...context.tool, spool: 'a' } },
    { tool: { ...context.tool, color: '#123456' } },
    { settings: { ...context.settings, bridge_speed: '40' } },
    { settings: { ...context.settings, layer_height: '.15' } },
  ])
    A.notEqual(key(changes), original)
})
test('a visual check is contextual, conservative and never inferred from a digital test', () => {
  const ctx = sampleContext(context)
  const sample = { version: 1, context: ctx, observed: true, plan, readings, ratings: marks }
  const latest = { test: 'bridge', uid: 'a', bridgeSample: sample }
  const check = (updates = {}, p = {}) =>
    sampleStatus([{ ...latest, bridgeSample: { ...sample, ...updates } }], ctx, {
      count: 40,
      spans: 40,
      peak: 19,
      loss: 0,
      axes: [{ axis: 46 }],
      ...p,
    })
  A.equal(check().status, 'within')
  A.equal(check({}, { peak: 19.21 }).status, 'near')
  A.equal(check({}, { peak: 19.43 }).status, 'near')
  A.equal(check({}, { peak: 19.48 }).status, 'longer')
  A.equal(check({}, { peak: 19.2, spans: 39 }).status, 'contact')
  A.equal(check({}, { axes: [null] }), null)
  A.equal(check({}, { axes: 42 }), null)
  A.equal(check({}, { peak: 0 }), null)
  A.equal(check().reference, readings[2].peak)
  A.equal(
    check({ readings: readings.map((r) => ({ ...r, peak: r.span - 0.28 })) }, { peak: 19.2 }).status,
    'near'
  )
  A.equal(check({}, { spans: 39 }).status, 'contact')
  A.equal(check({ ratings: Array(5).fill('sag') }).status, 'none')
  A.equal(check({ observed: false }), null)
  A.equal(check({ ratings: [] }), null)
  A.equal(check({ context: { key: 'other' } }), null)
  A.equal(check({}, { axes: [{ axis: 49 }] }), null)
  A.equal(check({}, { axes: [{ axis: 46 }, { axis: 90 }] }), null)
  A.equal(check({}, { axes: [{ axis: 47 }] }).status, 'within')
  A.equal(check({ plan: { ...plan, target: 20 } }), null)
})

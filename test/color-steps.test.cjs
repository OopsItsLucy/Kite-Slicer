'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const {
  inspectSteps,
  checkStepContacts,
  stepPlan,
  orderByFlush,
  stepProof,
} = require('../core/color-steps.mjs')
const { printBadge } = require('../core/kite-sample.mjs')
const { extent, facets } = require('../core/inspect.mjs')
const badge = (slots = 4) => printBadge({ slots, x: 105, y: 112 })
const setup = { layer: 0.2, first: 0.2, count: 4 }
const close = (a, b) => assert.ok(Math.abs(a - b) < 0.0001, a + ' ≠ ' + b)
const vol = (ms) => ms.reduce((v, m) => v + Math.abs(facets(m.points).volume), 0)
test('Skin preserves the full outline and original volume without mutating its source', async () => {
  const parts = badge(),
    copy = structuredClone(parts),
    layout = inspectSteps(parts, setup)
  assert.equal(await checkStepContacts(parts, layout), true)
  const out = stepPlan(parts, layout, { mode: 'skin', cover: 2 })
  assert.equal(out.models.length, 7)
  assert.deepEqual(parts, copy)
  close(vol(parts), vol(out.models))
  for (const m of out.models.slice(1)) {
    const b = extent(m.points)
    if (m.slot === 1) close(b.maxZ, 3.2)
    else {
      close(b.minZ, 3.2)
      close(b.maxZ, 3.6)
    }
  }
  assert.deepEqual(out.events, [])
  assert.ok(out.tops.every((a) => a.lowerBy === 0))
})
test('Stepped colour on a single extruder creates three pauses at exact layer tops', () => {
  const parts = badge(1),
    layout = inspectSteps(parts, { layer: 0.16, first: 0.24, count: 1 })
  const p = stepPlan(parts, layout, { cover: 2 })
  assert.deepEqual(
    p.bands.map((b) => b.from),
    [17, 19, 21]
  )
  assert.deepEqual(
    p.bands.map((b) => b.to),
    [18, 20, 22]
  )
  assert.deepEqual(p.events, [
    { type: 'pause', z: 2.8 },
    { type: 'pause', z: 3.12 },
    { type: 'pause', z: 3.44 },
  ])
  assert.ok(p.models.every((m) => m.slot === 1))
  assert.ok(vol(p.models) < vol(parts))
  assert.throws(() => stepPlan(parts, layout, { mode: 'skin' }), /Handwechsel/)
})
test('Parts with a shared colour stop at the same elevation. The last colour retains its original height.', () => {
  const source = badge(3),
    layout = inspectSteps(source, { ...setup, count: 3 })
  const result = stepPlan(source, layout, { order: [3, 2], cover: 3 })
  assert.equal(result.bands.length, 2)
  const heights = result.tops.map((o) => o.z)
  close(heights[0], 3.6)
  close(heights[2], 3.6)
  close(heights[1], 3)
  assert.deepEqual(result.events, [])
})
test('Exclude the upper midpoint at both Kobra high-resolution layer pitches', () => {
  for (const [layer, first, end, pauses] of [
    [0.08, 0.12, 44, [39, 41, 43]],
    [0.12, 0.18, 29, [24, 26, 28]],
  ]) {
    const m = badge(1),
      layout = inspectSteps(m, { count: 1, layer, first }),
      plan = stepPlan(m, layout)
    assert.equal(plan.end, end)
    assert.deepEqual(
      plan.bands.map((v) => v.from),
      pauses
    )
    assert.equal(plan.bands.at(-1).to, end)
  }
})
test('Reject mixed and unstable input instead of flattening annotations and settings', () => {
  const invalid = [
    (p) => (p[1].points[2] += 0.19),
    (p) => (p[2].settings = { top_shell_layers: 5 }),
    (p) => (p[3].role = 'negative'),
    (p) => (p[2].paint = { detail: { color: { 1: 2 } } }),
    (p) => (p[3].slot = 1),
    (p) => (p[1].points[0] = NaN),
    (p) => (p[0].hidden = true),
    (p) => (p[2].printable = false),
    (p) => (p[3].points[0] += 0.4),
  ]
  for (const change of invalid) {
    const p = badge()
    change(p)
    assert.throws(() => inspectSteps(p, setup))
  }
  assert.throws(() => inspectSteps(badge(), { ...setup, layer: 0 }))
  const p = badge(),
    l = inspectSteps(p, setup)
  for (const opts of [
    { mode: 'bad' },
    { cover: 3 },
    { cover: 0 },
    { cover: 1.5 },
    { order: [2, 2, 4] },
    { order: [2, 3] },
  ])
    assert.throws(() => stepPlan(p, l, opts))
})
test('Reject both an unsupported volume and overlapping letters in the same footprint', async () => {
  for (const def of ['float', 'overlap']) {
    const p = badge()
    if (def === 'float') for (let i = 0; i < p[1].points.length; i += 3) p[1].points[i] += 24
    else p[3].points = p[2].points.slice()
    const layout = inspectSteps(p, setup)
    await assert.rejects(checkStepContacts(p, layout), def === 'float' ? /Grundplatte/ : /überschneiden/)
  }
})
test('Optimisation starts at the base slot and respects asymmetric purge volumes', () => {
  const s = inspectSteps(badge(), setup)
  const matrix = [0, 50, 5, 50, 50, 0, 50, 50, 50, 50, 0, 5, 50, 5, 50, 0]
  const opt = orderByFlush(s, [2, 3, 4], matrix, 4)
  assert.deepEqual(opt, { order: [3, 4, 2], before: 105, after: 15 })
  assert.equal(orderByFlush(s, s.keys, [], 4), null)
  assert.deepEqual(orderByFlush(s, [4, 3, 2], Array(16).fill(10), 4).order, [4, 3, 2])
})
test('A step with missing colour, unexpected material or an unconfirmed manual pause fails validation', () => {
  const m = badge(),
    p = stepPlan(m, inspectSteps(m, setup))
  const result = {
    stats: { total: 9, seconds: 620, used: [0, 1, 2, 3], grams: [4, 2, 2, 1], layerCount: 18, changes: 3 },
    paths: Array.from({ length: 18 }, (_, i) => [
      +(i * 0.2 + 0.2).toFixed(2),
      i < 12 ? 0 : i < 14 ? 1 : i < 16 ? 2 : 3,
    ]),
  }
  assert.equal(stepProof(p, result).changed, 3)
  result.paths[16].push(2)
  assert.throws(() => stepProof(p, result), /mehrere/)
  result.paths[16].splice(1)
  assert.throws(() => stepProof(p, result), /geplante Farbe/)
  const one = badge(1),
    manual = stepPlan(one, inspectSteps(one, { ...setup, count: 1 }))
  assert.throws(() => stepProof(manual, result), /Pausen/)
})

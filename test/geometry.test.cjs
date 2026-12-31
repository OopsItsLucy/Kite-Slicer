'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { cube } = require('../tools/matrix.cjs')
const { profileBounds } = require('../core/catalog.cjs')
const { scan, extent, adaptive, orient } = require('../core/inspect.mjs')
const { slopePlan, lineWidth, adaptJob } = require('../core/overhang.mjs')
const {
  within,
  bedCheck,
  rect,
  planBed,
  towerPosition,
  towerSize,
  towerFits,
  touches,
} = require('../core/bed.mjs')
const { generateTrial, trials, flowResult } = require('../core/calibration.mjs')
const { thermalLimits, thermalSteps, verifyTemperatures } = require('../core/temperature.mjs')
const p = new Float32Array(cube({ cx: 0, cy: 0 }, { w: 20 }).points)
const bounds = {
  ...profileBounds([
    [0, 0],
    [120, 0],
    [120, 120],
    [0, 120],
  ]),
  H: 180,
  exclusion: [],
  multiExclusion: [
    [0, 110],
    [120, 110],
    [120, 120],
    [0, 120],
  ],
}
test('mesh · cube dimensions, normals, volume and open surfaces', () => {
  const s = scan(p, 50, true)
  assert.ok(Math.abs(s.volume - 8000) < 1e-6)
  assert.equal(s.surface, 2400)
  assert.equal(s.open, 0)
  assert.equal(s.vertices, 8)
  assert.equal(s.reverse, 0)
  assert.equal(s.critical, 0)
  const broken = scan(p.slice(9), 50, true)
  assert.equal(broken.open, 3)
})
test('solids · split with aligned pin and clearance yields three closed bodies', async () => {
  const { booleanOp } = await import('../core/solid.mjs')
  const pin = { depth: 3, diameter: 4, fit: 0.2, center: [0, 0, 10] }
  const result = await booleanOp('cut', [p], { axis: 2, value: 10, pin })
  assert.equal(result.length, 3)
  const scans = result.map((a) => scan(a, 45, true))
  assert.ok(scans.every((a) => !a.open && !a.broken && !a.inverted))
  assert.ok(scans[2].volume > 75 && scans[2].volume < 76)
  assert.ok(scans[0].volume + scans[1].volume + scans[2].volume < 8000)
  await assert.rejects(booleanOp('cut', [p], { axis: 2, value: 10, pin: { ...pin, center: [10, 10, 10] } }))
})
test('solids · union, intersection, subtraction and independent shells', async () => {
  const { booleanOp } = await import('../core/solid.mjs')
  const other = new Float32Array(cube({ cx: 10, cy: 0 }, { w: 20 }).points)
  for (let [op, volume] of [
    ['add', 12000],
    ['subtract', 4000],
    ['intersect', 4000],
  ]) {
    const [v] = await booleanOp(op, [p, other])
    const s = scan(v, 45, true)
    assert.ok(Math.abs(s.volume - volume) < 1e-6)
    assert.equal(s.open, 0)
  }
  const pairs = new Float32Array([...p, ...cube({ cx: 30, cy: 0 }, { w: 12 }).points])
  assert.equal((await booleanOp('separate', [pairs])).length, 2)
})
test('bed · points on boundary and a triangle spanning an exclusion are checked', () => {
  assert.ok(within(30, 0, bounds.area))
  assert.equal(bedCheck(bounds, 1).point(55, 116, 10), '')
  assert.ok(bedCheck(bounds, 2).point(55, 116, 10))
  assert.ok(bedCheck(bounds, 1).point(55, 85, -0.002))
  const check = bedCheck({
    ...bounds,
    exclusion: [
      [53, 35],
      [62, 35],
      [62, 47],
      [53, 47],
    ],
  })
  const t = [15, 15, 0, 105, 15, 0, 60, 99, 0]
  for (let j = 0; j < t.length; j += 3) assert.equal(check.point(...t.slice(j, j + 3)), '')
  assert.ok(check.triangle(t, 0))
})
test('bed · rectangular and round packing preserve clearance and tower space', () => {
  for (let e of [
    bounds,
    {
      ...profileBounds(
        Array.from({ length: 64 }, (_, i) => [
          66 * Math.cos((i * Math.PI) / 32),
          66 * Math.sin((i * Math.PI) / 32),
        ])
      ),
      H: 180,
    },
  ]) {
    const reserved = [rect(e.cx - 11, e.cy - 18, 22, 36)]
    const items = Array.from({ length: 16 }, (_, i) => ({ id: i, w: 10 + i, d: 14 }))
    const { arranged, remaining } = planBed(e, items, { n: 3, gap: 3, reserved })
    assert.equal(arranged.length + remaining.length, items.length)
    assert.ok(arranged.length >= 8)
    for (let [i, b] of arranged.entries()) {
      assert.ok(bedCheck(e, 3).bounds(b))
      assert.ok(!reserved.concat(arranged.slice(0, i)).some((other) => touches(other, b, 2.999)))
    }
  }
})
test('tower · automatic fallback respects the rear strip and an occupied corner', () => {
  const object = rect(2, 30, 44, 55)
  const pos = towerPosition(bounds, 4, { w: 36, d: 46 }, [object])
  const tower = rect(pos.x - 4, pos.y - 4, 36, 46)
  assert.ok(bedCheck(bounds, 4).bounds(tower))
  assert.ok(!touches(tower, object))
})
test('tower · the actual brim matters even when the nominal width fits', () => {
  const e = {
    ...profileBounds([
      [0, 0],
      [250, 0],
      [250, 210],
      [0, 210],
    ]),
    H: 220,
    nozzle: 0.4,
    system: 'MMU',
  }
  const sizes = towerSize(e, 4, { prime_tower_width: '60' })
  const objects = [rect(81, 97, 88, 16)]
  const t = [8.798, 110.798, 0.2, 82.268, 183.669, 6.2]
  assert.equal(towerFits(e, 4, t, objects), false)
  const first = towerPosition(e, 4, sizes, objects)
  assert.notDeepEqual(first, { x: 12, y: 114 })
  assert.ok(
    towerFits(e, 4, [first.x - 3.2, first.y - 3.2, 0.2, first.x + 70.3, first.y + 69.7, 6.2], objects)
  )
  const next = towerPosition(e, 4, sizes, objects, [first])
  assert.ok(next)
  assert.notDeepEqual(next, first)
  assert.equal(towerFits(bounds, 4, [10, 88, 0.2, 42, 115, 3], []), false)
  assert.equal(towerFits(bounds, 1, [10, 88, 0.2, 42, 115, 3], []), true)
})
test('overhangs · thin layers only where outward displacement warrants them', () => {
  const q = { low: 0.08, max: 0.3, first: 0.2, normal: 0.24, width: 0.42, overlap: 0.45 }
  assert.equal(slopePlan(p, q).modified, 0)
  assert.ok(Math.abs(lineWidth({ outer_wall_line_width: '105%' }, 0.4) - 0.42) < 1e-9)
  const slope = p.slice()
  for (let j = 0; j < slope.length; j += 3) if (slope[j] > 0) slope[j] += slope[j + 2] * 2
  const before = slope.slice()
  const plan = slopePlan(slope, q)
  assert.ok(plan.min >= q.low && plan.min <= 0.116)
  assert.equal(plan.heights.at(-2), 20)
  assert.equal(plan.heights[0], 0)
  assert.ok(
    plan.heights.every((v, i, h) =>
      i % 2 === 0 ? v >= 0 && (i < 2 || v >= h[i - 2]) : v >= q.low && v <= q.max
    )
  )
  assert.deepEqual(slope, before)
  assert.throws(() =>
    adaptJob([{ points: slope, role: 'part', ranges: [{ settings: { layer_height: '.24' } }] }], q)
  )
})
test('calibration · a temperature event is a bounded typed action on a single hotend', () => {
  const e = { maxTemp: 250, nozzles: [0.4], firmware: 'klipper' }
  const a = {
    initial_layer_print_height: '.2',
    nozzle_temperature_range_low: ['190'],
    nozzle_temperature_range_high: ['235'],
  }
  const ctx = { e, a },
    job = {
      models: [{ slot: 1 }],
      events: [
        { type: 'temp', z: 1, temp: 225 },
        { type: 'temp', z: 5, temp: 210 },
      ],
    }
  const steps = thermalSteps(job, ctx)
  assert.deepEqual(
    steps.map((t) => t.temp),
    [225, 210]
  )
  const code = steps.map((s) => s.line).join('\n')
  verifyTemperatures(code, steps)
  assert.throws(() => verifyTemperatures(steps[0].line, steps))
  for (let patch of [{ z: 0.2 }, { temp: 240 }, { temp: 198.5 }, { z: 8 }]) {
    assert.throws(() =>
      thermalSteps({ ...job, events: [{ ...job.events[0], ...patch }, job.events[1]] }, ctx)
    )
  }
  assert.throws(() => thermalSteps({ ...job, models: [{ slot: 1, paint: { color: { 1: 2 } } }] }, ctx))
  assert.equal(thermalLimits({ ...e, nozzles: [0.4, 0.4] }, { low: 190, high: 220 }).ok, false)
})
test('calibration · inconsistent wall thickness samples do not yield an applicable correction', () => {
  const r = flowResult(0.42, 0.98, [0.43, 0.44, 0.435, 0.435])
  assert.equal(r.usable, true)
  assert.ok(Math.abs(r.suggested - 0.946) < 0.001)
  assert.equal(flowResult(0.42, 0.98, [0.28, 0.45, 0.5, 0.5]).usable, false)
  assert.throws(() => flowResult(0.42, 0.98, []))
})

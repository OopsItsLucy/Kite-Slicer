'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { backend, create, asPoints } = require('../core/solid.mjs')
const { facets, extent, topology } = require('../core/inspect.mjs')
const { findLedges, ledgeRibs } = require('../core/ledge-detection.mjs')
const { ledgeAngle, suggestedRamp, ledgePlan, makeLedges, ledgeExample } = require('../core/ledges.mjs')
const near = (a, b, tol = 0.001) => assert.ok(Math.abs(a - b) < tol, a + ' ≠ ' + b)
const ids = (info) => info.items.map((i) => i.id)
const run = (p, settings, info = findLedges(p)) => makeLedges(p, settings, ids(info), info)
const shape = async (func) => {
  const m = await backend()
  const list = [],
    keep = (v) => {
      list.push(v)
      return v
    }
  const box = (x, y, z, w, d, h) => keep(keep(m.Manifold.cube([w, d, h])).translate([x, y, z]))
  try {
    return asPoints(func(box, keep, m))
  } finally {
    for (const r of list.reverse()) r.delete()
  }
}
test('a straight ledge yields a bounded outward increment at every full layer', async () => {
  const p = await ledgeExample(),
    info = findLedges(p),
    a = info.items[0]
  assert.equal(info.items.length, 1)
  assert.equal(a.kind, 'ledge')
  assert.equal(a.ribs, true)
  near(a.area, 16 * 38)
  near(a.reach, 16)
  near(a.width, 38)
  near(a.z, 24)
  const plan = ledgePlan(a, { angle: 45, layer: 0.2, line: 0.4 })
  near(plan.height, 16)
  near(plan.bottom, 8)
  near(plan.contact, 0.5)
  near(plan.offset, 0.2)
  const r = await run(p, { angle: 45 })
  assert.deepEqual(extent(r.points), extent(p))
  near(r.volume, (38 * 16 * 16) / 2)
  near(facets(r.points).volume - info.volume, r.volume)
  assert.equal(topology(r.points).open, 0)
  const m = await backend(),
    s = create(m, r.points)
  try {
    for (const z of [1, 8.5, 12, 16, 19, 23.5, 25]) {
      const section = s.slice(z)
      try {
        near(section.area(), 38 * (8 + Math.max(0, Math.min(16, z - 8))))
      } finally {
        section.delete()
      }
    }
  } finally {
    s.delete()
  }
})
test('rib spacing is an upper bound and both ends land on full-width ribs', async () => {
  const p = await ledgeExample(),
    a = findLedges(p).items[0]
  const rib = ledgeRibs(a, 1.6, 7)
  assert.equal(rib.count, 6)
  near(rib.space, 5.68)
  assert.deepEqual(rib.strips[0].support[0], a.support[0])
  rib.strips.at(-1).support[1].forEach((v, i) => near(v, a.support[1][i]))
  const r = await run(p, { mode: 'ribs', thickness: 1.6, gap: 7, angle: 45 })
  near(r.volume, 6 * 1.6 * 16 * 8)
  assert.equal(r.plans[0].ribCount, 6)
  await assert.rejects(run(p, { mode: 'ribs', thickness: 0.5, line: 0.42 }), /zwei Außenbahnen/)
  assert.throws(() => ledgeRibs(a, 10, 2), /Kein Platz/)
})
test('all sections of a hollow collar retain the hole and the original bottom contact', async () => {
  const p = await ledgeExample('flange'),
    d = findLedges(p)
  assert.equal(d.items[0].kind, 'collar')
  const r = await run(p, { angle: 45 }),
    m = await backend(),
    body = create(m, r.points)
  const cylinder = m.Manifold.cylinder(30, 3.8, 3.8, 64)
  try {
    const result = body.intersect(cylinder)
    try {
      assert.ok(result.isEmpty())
    } finally {
      result.delete()
    }
    for (const z of [0.2, 10, 18, 23]) {
      const section = body.slice(z)
      try {
        assert.equal(section.numContour(), 2)
        const radius = 10 + Math.max(0, Math.min(12, z - 8))
        near(section.area(), 32 * Math.sin(Math.PI / 32) * (radius ** 2 - 16), 0.01)
      } finally {
        section.delete()
      }
    }
  } finally {
    cylinder.delete()
    body.delete()
  }
  await assert.rejects(run(p, { mode: 'ribs' }), /rechteckige/)
})
test('rotated and translated parts keep their outline, topology and volume gain', async () => {
  for (const kind of ['shelf', 'flange', 'double']) {
    const p = await ledgeExample(kind)
    for (const mode of kind === 'flange' ? ['full'] : ['full', 'ribs']) {
      const nominal = await run(p, { mode })
      for (const a of [0.23, 0.783, 1.71]) {
        const s = Math.sin(a),
          c = Math.cos(a)
        const q = p.map((v, i) =>
          i % 3 === 0 ? v * c - p[i + 1] * s + 116 : i % 3 === 1 ? v * c + p[i - 1] * s + 92 : v + 2
        )
        const r = await run(q, { mode })
        assert.equal(r.plans.length, kind === 'double' ? 2 : 1)
        near(r.volume, nominal.volume, 0.04)
        assert.equal(facets(r.points).broken, 0)
      }
    }
  }
})
test('unselected shelf stays unchanged and cannot be selected twice', async () => {
  const p = await ledgeExample('double'),
    d = findLedges(p)
  assert.equal(d.items.length, 2)
  const key = d.items[0].id
  const r = await makeLedges(p, { angle: 45 }, [key], d)
  near(r.volume, 38 * 16 * 8)
  const more = findLedges(r.points)
  assert.equal(more.items.length, 1)
  near(more.items[0].reach, 12)
  await assert.rejects(makeLedges(p, {}, [key, key]), /verschiedene/)
  await assert.rejects(makeLedges(p, {}, [9999]), /Schräge auswählen/)
})
test('a two-ended bridge, downward bore and open recess must not be filled', async () => {
  const bridge = await shape((b, k) =>
    k(k(b(-12, -19, 0, 8, 38, 25).add(b(10, -19, 0, 2, 38, 25))).add(b(-12, -19, 24, 24, 38, 4)))
  )
  assert.equal(findLedges(bridge).items.length, 0)
  for (const cutter of [false, true]) {
    const block = await shape((b, k, m) =>
      k(
        b(-10, -10, 0, 20, 20, 18).subtract(
          cutter ? k(m.Manifold.cylinder(12, 6, 6, 48)) : b(-16, -4, -1, 22, 8, 12)
        )
      )
    )
    const d = findLedges(block)
    assert.equal(d.items.length, 0)
    assert.ok(d.skipped > 0)
  }
})
test('shaft with a square flange is supported, including the corners', async () => {
  const p = await shape((b, k) => k(b(-6, -6, 0, 12, 12, 25).add(b(-15, -12, 24, 30, 24, 4))))
  const d = findLedges(p)
  assert.equal(d.items[0].kind, 'collar')
  near(d.items[0].reach, Math.hypot(9, 6))
  const r = await run(p, { angle: 45 })
  near(r.plans[0].height, Math.hypot(9, 6))
})
test('a hole through the attaching wall or a shelf below blocks unsafe geometry', async () => {
  const p = await shape((b, k) =>
    k(k(b(-12, -19, 0, 8, 38, 25).add(b(-12, -19, 24, 24, 38, 4))).subtract(b(-14, -3, 10, 14, 6, 7)))
  )
  const d = findLedges(p)
  await assert.rejects(makeLedges(p, { angle: 45 }, [d.items[0].id], d), /Wand trägt/)
  const q = await shape((b, k) =>
    k(k(b(-12, -19, 0, 8, 38, 25).add(b(-12, -19, 24, 24, 38, 4))).add(b(-12, -19, 0, 18, 38, 12)))
  )
  await assert.rejects(run(q, { angle: 45 }), /zu wenig Luft/)
})
test('do not join detached bodies or close a damaged mesh', async () => {
  const p = await ledgeExample(),
    q = await ledgeExample('shelf')
  const separated = Float32Array.from([...p, ...q.map((v, i) => (i % 3 === 0 ? v + 40 : v))])
  await assert.rejects(run(separated, {}), /zusammenhängenden Körper/)
  assert.throws(() => findLedges(p.slice(9)), /geschlossenes Netz/)
  assert.throws(() => findLedges(new Float32Array([NaN, 0, 0])), /geschlossenen Körper/)
})
test('a convex taper can follow a partial straight edge, ribs require a rectangle', async () => {
  const p = await shape((b, k, m) =>
    k(
      b(-6, -10, 0, 6, 20, 25).add(
        k(
          m.Manifold.hull(
            [24, 28].flatMap((z) => [
              [-6, -10, z],
              [-6, 10, z],
              [0, -10, z],
              [0, 10, z],
              [14, 2, z],
              [14, -2, z],
            ])
          )
        )
      )
    )
  )
  const d = findLedges(p)
  assert.equal(d.items.length, 1)
  assert.equal(d.items[0].ribs, false)
  near(d.items[0].reach, 14)
  assert.ok((await run(p, {})).volume > 0)
})
test('angle, layer, wall contact and bed constraints reject bad input', async () => {
  const a = findLedges(await ledgeExample()).items[0]
  assert.equal(ledgeAngle(0.2, 0.42), 43)
  assert.equal(suggestedRamp([a], 0.28, 0.42), 35)
  assert.ok(ledgePlan(a, { layer: 0.28, line: 0.42, angle: suggestedRamp([a], 0.28, 0.42) }).contact > 0.52)
  assert.equal(suggestedRamp([a], 0.2, 0.42), 42)
  assert.equal(suggestedRamp([a], 0.2, 0.42, 22), 42)
  assert.throws(() => ledgePlan(a, { angle: 18 }), /Winkel/)
  assert.throws(() => ledgePlan(a, { angle: 25 }), /mindestens/)
  assert.throws(() => ledgePlan(a, { angle: 65, line: 0.4, layer: 0.28 }), /keine Auflage/)
  assert.throws(() => ledgePlan(a, { angle: NaN }), /Winkel/)
  assert.throws(() => ledgePlan(a, { angle: 45 }, 23), /zu tief/)
})

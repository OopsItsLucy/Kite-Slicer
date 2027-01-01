'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {
  planRelay,
  relayLimit,
  relayProfile,
  relayCandidates,
  relayReport,
  proveRelay,
} = require('../core/spool-relay.mjs')
const { parseMotion } = require('../core/motion.mjs')
const { feedCurves } = require('../core/reach.mjs')

function curve(...layers) {
  let amount = 0
  const points = layers
    .map((n, i) => (n ? { i, cumulative: (amount += n), z: (i + 1) * 0.25, start: i * 3 } : null))
    .filter(Boolean)
  return { mass: amount, points, slots: [{ index: 0 }] }
}
const rolls = (...weights) =>
  weights.map((stock, i) => ({ id: String(i), stock, name: 'Roll ' + i, color: '#965432' }))
test('whole layers, counted once with fractional reserve and a per-refill allowance', () => {
  const g = curve(1, 1, 1, 0, 1, 1, 1)
  const r = rolls(2.2, 2.4, 2.4)
  const p = planRelay(g, r, { reserve: 10, prime: 0.2, keepFirst: true })
  assert.ok(p.complete)
  assert.deepEqual(
    p.steps.map((s) => [s.from, s.to, s.index, s.material, s.prime]),
    [
      [1, 2, 0, 2, 0],
      [3, 5, 1, 2, 0.2],
      [6, 7, 2, 2, 0.2],
    ]
  )
  assert.ok(Math.abs(p.required - 7) < 1e-8)
  assert.deepEqual(p.events, [
    { type: 'pause', z: 0.75 },
    { type: 'pause', z: 1.5 },
  ])
  assert.equal(p.additional, 0)
})
test('when total stock covers the sum but not a heavy layer, never export partial pauses', () => {
  const p = planRelay(curve(1, 1, 5, 1), rolls(2, 3, 3, 4), { prime: 0.45 })
  assert.equal(p.complete, false)
  assert.equal(p.missing.i, 2)
  assert.equal(p.covered, 2)
  assert.equal(p.additional, 6.45)
  assert.deepEqual(p.events, [])
})
test('the first roll can be locked and order can be fixed', () => {
  const g = curve(2, 3, 2, 4),
    r = rolls(1, 5, 6)
  const fixed = planRelay(g, r, { keepFirst: true })
  assert.equal(fixed.firstBlocked, true)
  assert.equal(fixed.additional, 11)
  assert.equal(planRelay(g, r, { optimize: false }).complete, true)
  const better = planRelay(g, rolls(6, 5))
  assert.deepEqual(
    better.steps.map((s) => s.index),
    [1, 0]
  )
  assert.equal(planRelay(g, rolls(6, 5), { optimize: false }).complete, false)
})
test('prefer fewer pauses, then smaller spools meeting the target', () => {
  const g = curve(2, 3, 2, 4)
  assert.deepEqual(
    planRelay(g, rolls(4, 110, 12, 8, 15)).steps.map((s) => s.index),
    [2]
  )
  assert.deepEqual(
    planRelay(g, rolls(2, 3, 6, 7, 5)).steps.map((s) => s.index),
    [4, 2]
  )
})
test('a roll is not consumed twice and unknown or negative inputs never create a pause', () => {
  const g = curve(1, 2),
    r = rolls(1)
  for (const x of [NaN, Infinity, -1, null, undefined, '1.2', 200001])
    assert.throws(() => planRelay(g, rolls(x)))
  for (const opt of [{ reserve: null }, { reserve: 2000 }, { prime: Infinity }, { prime: -0.1 }])
    assert.throws(() => planRelay(g, r, opt))
  assert.throws(() => planRelay(g, [...r, ...r]), /einmal/)
  assert.throws(() => planRelay(g, []))
  assert.throws(() => planRelay(g, rolls(...Array(9).fill(1))))
  assert.throws(() => planRelay({ ...g, mass: 6 }, r))
  assert.throws(() => planRelay({ ...g, untracked: 1 }, r))
  assert.throws(() => planRelay({ ...g, slots: [{}, {}] }, r))
  assert.throws(() => planRelay({ ...g, points: [g.points[0], g.points[0]] }, r))
})
test('compare optimized output against exhaustive assignments of variable-sized layers', () => {
  let seed = 314159
  const next = (k) => (seed = (seed * 16807) % 2147483647) % k
  for (let run = 0; run < 260; run++) {
    const layers = Array.from({ length: 3 + next(6) }, () => 1 + next(6))
    const r = rolls(...Array.from({ length: 1 + next(5) }, () => 1 + next(15)))
    const keepFirst = !!next(2),
      prime = next(4) * 0.5,
      reserve = next(3) * 10
    const p = planRelay(curve(...layers), r, { keepFirst, prime, reserve })
    let best = [0, 0, 0]
    function all(start, ids, loaded) {
      if (
        start > best[0] ||
        (start === best[0] && (ids.length < best[1] || (ids.length === best[1] && loaded < best[2])))
      )
        best = [start, ids.length, loaded]
      if (start === layers.length) return
      for (const [i, v] of r.entries()) {
        if (ids.includes(i) || (!start && keepFirst && i !== 0)) continue
        let left = v.stock - (start ? prime : 0)
        for (let j = start; j < layers.length; j++) {
          left -= layers[j] * (1 + reserve / 100)
          if (left < -1e-8) break
          all(j + 1, [...ids, i], loaded + v.stock)
        }
      }
    }
    all(0, [], 0)
    assert.deepEqual(
      [p.steps.at(-1)?.to || 0, p.steps.length, p.steps.reduce((s, v) => s + r[v.index].stock, 0)],
      best,
      'case ' + run
    )
  }
})
test('match freely available inventory by diameter, type, density and known profile only', () => {
  const base = {
    name: 'Spool',
    color: '#AB83CE',
    type: 'PLA',
    diameter: 1.75,
    density: 1.24,
    remaining: 50,
    profile: 'Standard',
  }
  const spools = [
    {},
    { type: 'PLA+' },
    { diameter: 2.85 },
    { density: 1.25 },
    { archived: true },
    { remaining: 0 },
    { profile: 'Other' },
    {},
    {},
    { remaining: 3, profile: '', type: 'pla' },
  ].map((x, i) => ({ ...base, ...x, id: String(i) }))
  const inv = {
    spools,
    assignments: { a: { device: 'A', spool: '7' }, b: { device: 'B', spool: '8' } },
    jobs: [{ device: 'A', state: 'printing' }],
  }
  const before = JSON.stringify(inv)
  const get = (spool) => relayCandidates(inv, { ...base, material: 'Standard', spool }).map((s) => s.id)
  assert.deepEqual(get('7'), ['9', '0'])
  assert.deepEqual(get('8'), ['8', '9', '0'])
  assert.equal(JSON.stringify(inv), before)
})
test('CSV literal names and no local stock identifiers', () => {
  const g = curve(1, 2, 3),
    r = rolls(3, 3, 1)
  r[0].name = ' =2+5'
  r[2].id = 'This-Is-Private'
  const text = relayReport(g, r, planRelay(g, r))
  assert.match(text, /"' =2\+5"/)
  assert.match(text, /Nicht eingeplant/)
  assert.doesNotMatch(text, /This-Is-Private/)
})
const motion = (pause = '', later = false) =>
  [
    '; filament used [g] = 3',
    '; filament_density = 1.24',
    '; filament_diameter = 1.75',
    'M83',
    ';LAYER_CHANGE',
    ';Z:0.2',
    ';TYPE:Outer wall',
    'G1 X12 E1 F600',
    ';LAYER_CHANGE',
    ';Z:0.4',
    later ? '' : pause,
    'G1 X24 E1 F600',
    later ? pause : '',
    ';LAYER_CHANGE',
    ';Z:0.6',
    'G1 X36 E1 F600',
  ].join('\n')
function preview() {
  return {
    ...parseMotion(motion(), { layerFlow: true }),
    plate: 'plate',
    tools: [{ type: 'PLA', material: 'Generic PLA', color: '#FF7654' }],
  }
}
function estimate(command = 'M600', late = false) {
  const m = parseMotion(motion(command, late), { geometry: false, verifyRelay: true })
  return {
    stats: { ...m.stats, layerCount: m.layers.length },
    relay: {
      z: m.layers.map((l) => l.z),
      flow: m.layerFlow,
      pauses: m.stats.events.map(({ command, layer, line, z }) => ({
        layer,
        z,
        command,
        before: line < m.layers[layer - 1].feedLine,
      })),
    },
  }
}
test('relay copy is limited to the active simple plate; no external edits', () => {
  const p = preview(),
    g = feedCurves(p)[0],
    plate = { id: 'plate' }
  assert.equal(relayProfile(p, g).diameter, 1.75)
  assert.equal(relayLimit(p, plate), '')
  for (const modified of [{ plate: 'other' }, { external: true }, { layers: [{ z: 1 }, { z: 1 }] }])
    assert.ok(relayLimit({ ...p, ...modified }, plate))
  for (const settings of [{ spiral_mode: '1' }, { print_sequence: 'by object' }])
    assert.ok(relayLimit(p, plate, settings))
  for (const extra of [{ calibration: true }, { braces: {} }, { events: [{}] }])
    assert.ok(relayLimit(p, { ...plate, ...extra }))
  assert.throws(() => relayProfile({ ...p, stats: { ...p.stats, tandem: 'copy' } }, g))
  assert.throws(() => relayProfile({ ...p, stats: { ...p.stats, used: [0, 1] } }, g))
})
test('native proof requires actual pauses before extrusion with the same per-layer profile', () => {
  const p = preview(),
    g = feedCurves(p)[0]
  const plan = planRelay(g, rolls(1, 2), { keepFirst: true })
  assert.equal(plan.steps[1].from, 2)
  for (const cmd of ['M600', 'PAUSE', 'M601', 'M0', 'M25', 'M400 U1']) {
    assert.deepEqual(proveRelay(p, plan, estimate(cmd)), [cmd])
  }
  for (const changed of [estimate(''), estimate('M600', true), estimate('M600\nM600')])
    assert.throws(() => proveRelay(p, plan, changed))
  for (const alter of [
    (a) => (a.relay.z[1] += 0.01),
    (a) => (a.relay.flow[2] += 0.01),
    (a) => (a.relay.pauses[0].command = 'UNKNOWN'),
    (a) => (a.relay.pauses[0].layer = 3),
    (a) => (a.stats.tandem = 'copy'),
  ]) {
    const a = estimate()
    alter(a)
    assert.throws(() => proveRelay(p, plan, a))
  }
})

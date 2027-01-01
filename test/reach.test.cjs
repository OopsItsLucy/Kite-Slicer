'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { parseMotion } = require('../core/motion.mjs')
const { massFromLength } = require('../core/cost.mjs')
const { feedCurves, reachAt, reachPlan, reachCSV, pauseLimit } = require('../core/reach.mjs')
const source = [
  '; filament used [g] = 4, 8',
  '; filament_diameter = 1.75,1.75',
  'M83',
  'G1 X12 E7 F600',
  ';LAYER_CHANGE',
  ';Z:0.2',
  ';TYPE:Outer wall',
  'G1 X13 E1 F600',
  'G1 E-2',
  'G1 E2',
  'T1',
  ';FLUSH_START',
  'G1 E3',
  ';FLUSH_END',
  'G1 X14 E1',
  ';LAYER_CHANGE',
  ';Z:0.4',
  'G1 X17 E2 F600',
  'T0',
  'G1 X21 E2',
  'T1',
  'G1 X27 E2',
  ';LAYER_CHANGE',
  ';Z:0.6',
  'T0',
  'G1 X28 E1 F600',
].join('\n')
function example(code = source) {
  const p = parseMotion(code, { geometry: true, layerFlow: true })
  p.layers.forEach((v, i) => {
    v.elapsed = (i + 1) * 20
  })
  return {
    ...p,
    tools: [
      { material: 'PLA', spool: 'a' },
      { material: 'PLA', spool: 'b' },
    ],
  }
}
test('sparse feed counts flush, skips prime before the first layer, merges repeated visits and excludes retracts', () => {
  assert.equal(parseMotion(source).layerFlow, undefined)
  const p = example()
  assert.deepEqual([...p.layerFlow], [0, 0, 1, 0, 0, 1, 1, 3, 1, 1, 4, 0, 1, 0, 2, 0, 2, 0, 1, 0])
  const [a, b] = feedCurves(p)
  assert.equal(a.mass, 4)
  assert.equal(b.mass, 8)
  assert.equal(a.stock, null)
  assert.equal(a.flush, false)
  assert.equal(b.flush, true)
  assert.equal(reachAt(a, -1), 0)
  assert.equal(reachAt(a, 1), 3)
  assert.equal(reachAt(b, 0), 4)
  assert.equal(reachAt(b, 2), 8)
})
test('actual shortage, optional reserve and first-layer boundary are distinguished', () => {
  const p = example(),
    [a] = feedCurves(p)
  const sufficient = reachPlan(a, 4)
  assert.equal(sufficient.situation, 'enough')
  assert.equal(sufficient.risk, null)
  assert.equal(reachPlan(a, 4, 20).situation, 'reserve')
  const r = reachPlan(a, 3, 10)
  assert.equal(r.situation, 'short')
  assert.equal(r.risk.i, 1)
  assert.equal(r.empty.i, 2)
  assert.equal(r.risk.start, 20)
  assert.equal(r.balance, -1)
  assert.match(pauseLimit(p, reachPlan(a, 0)), /Schicht 1/)
  assert.equal(pauseLimit(p, r), '')
  assert.match(pauseLimit(p, r, [{ z: 0.399 }]), /Aktion/)
  assert.match(pauseLimit(p, r, [], true), /Spiralmodus/)
  assert.match(pauseLimit({ ...p, external: true }, r), /unverändert/)
  p.layers[2].z = 0.2
  assert.match(pauseLimit(p, r), /Mehrdeutige/)
  for (const n of [NaN, -0.1, Infinity]) assert.throws(() => reachPlan(a, n))
  assert.throws(() => reachPlan(a, 2, -1))
})
test('one shared roll is counted once across two filament places and the ledger stays intact', () => {
  const p = example()
  p.tools[1].spool = 'a'
  const inventory = [{ id: 'a', remaining: 6, name: 'Private label' }],
    before = structuredClone(inventory)
  const all = feedCurves(p, inventory)
  assert.equal(all.length, 1)
  const g = all[0]
  assert.equal(g.slots.length, 2)
  assert.equal(g.mass, 12)
  assert.equal(reachAt(g, 0), 5)
  assert.equal(reachAt(g, 1), 11)
  const plan = reachPlan(g)
  assert.equal(plan.short, 6)
  const csv = reachCSV(g, plan)
  assert.equal(csv.trim().split('\r\n').length, 4)
  assert.ok(!csv.includes('Private label'))
  assert.deepEqual(before, inventory)
  assert.equal(feedCurves(p, [{ ...inventory[0], archived: true }]).length, 2)
})
test('an estimated mass includes known purges even when no summary is present', () => {
  const p = example(source.split('\n').slice(1).join('\n'))
  const [a, b] = feedCurves(p)
  assert.equal(a.estimated, true)
  assert.equal(b.estimated, true)
  assert.equal(b.mass, massFromLength(8, 1.75, 1.24))
  assert.equal(reachPlan(b).situation, 'unknown')
  assert.equal(reachPlan(b).risk, null)
})
test('a summary without attributable E moves cannot generate a precise runout warning', () => {
  const p = example()
  p.layerFlow = new Float64Array()
  const [a] = feedCurves(p)
  assert.equal(a.untracked, 4)
  assert.equal(reachAt(a, 0), null)
  const plan = reachPlan(a, 1)
  assert.equal(plan.risk, null)
  assert.equal(plan.short, 3)
  assert.throws(() => reachCSV(a, plan))
  for (const bad of [null, [0], new Float64Array([0, 5, -2, 0]), new Float64Array([0, 0, 1])]) {
    assert.throws(() => feedCurves({ ...p, layerFlow: bad }))
  }
})
test('IDEX mirror copies one path into two separately stocked spools', () => {
  const p = example()
  p.stats.tandem = 'mirror'
  p.stats.grams = [4, 4]
  p.layerFlow = Float64Array.of(0, 0, 1, 0, 1, 0, 2, 0, 2, 0, 1, 0)
  p.tools = [{ material: 'PLA', spool: 'a', twinSpool: 'b' }]
  const [a, b] = feedCurves(p, [
    { id: 'a', remaining: 10 },
    { id: 'b', remaining: 2 },
  ])
  assert.equal(reachPlan(a).situation, 'enough')
  assert.equal(reachPlan(b).risk.i, 1)
  assert.match(pauseLimit(p, reachPlan(b)), /Köpfen/)
  assert.equal(a.mass + b.mass, 8)
})

'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { ledgeBands, ledgeImpact, scopedComparison } = require('../core/ledge-impact.mjs')
const { ledgeCSV } = require('../core/ledge-log.mjs')
const report = {
  rows: [
    { layer: 0, z: 0.32, longest: 0, loose: 0 },
    { layer: 1, z: 0.52, longest: 0, loose: 37.58 },
    { layer: 2, z: 0.72, longest: 3, loose: 0 },
    { layer: 39, z: 8.12, longest: 2, loose: 0.7 },
    { layer: 120, z: 24.12, longest: 5.82, loose: 0 },
    { layer: 125, z: 25.12, longest: 0, loose: 0 },
  ],
}
test('layer heights separate unrelated risks without changing the model-wide maximum', () => {
  const ranges = ledgeBands(
    [
      { bottom: 6, height: 18 },
      { bottom: 8, height: 16 },
    ],
    0.2
  )
  const impact = ledgeImpact(report, ranges)
  assert.equal(impact.inside.count, 2)
  assert.equal(impact.all.count, 6)
  assert.equal(impact.inside.longestLoose, 0.7)
  assert.deepEqual(impact.all.critical, { layer: 2, z: 0.52 })
  assert.deepEqual(impact.inside.critical, { layer: 40, z: 8.12 })
  assert.deepEqual(impact.inside.bridge, { layer: 121, z: 24.12 })
  const rows = {
    base: { summary: { longest: 3, longestLoose: 37.58 }, grams: 8.4, impact },
    ribs: { error: 'unavailable' },
  }
  const selected = scopedComparison(rows, true)
  assert.equal(selected.base.grams, rows.base.grams)
  assert.equal(selected.ribs, rows.ribs)
  assert.equal(selected.base.summary.longestLoose, 0.7)
  assert.equal(rows.base.summary.longestLoose, 37.58)
  assert.equal(scopedComparison(rows, false), rows)
})
test('include first roof extrusion when the first layer shifts the sampling plane', () => {
  for (const [h, top] of [
    [0.16, 24.24],
    [0.2, 24.3],
    [0.22, 24.3],
    [0.25, 24.375],
  ]) {
    const bands = ledgeBands([{ bottom: 6, height: 18 }], h)
    const impact = ledgeImpact(
      {
        rows: [
          { layer: 99, z: top, loose: 37.58, longest: 0 },
          { layer: 100, z: top + h, loose: 8, longest: 2 },
        ],
      },
      bands
    )
    assert.equal(impact.inside.longestLoose, 37.58)
    assert.equal(impact.outside.longestLoose, 8)
  }
})
test('unusable layer ranges never replace a whole-part measurement', () => {
  for (const bad of [[], [[80, 120]], undefined, {}, [[0, NaN]], [[1, 0]], [[1]], Array(13).fill([0, 5])])
    assert.equal(ledgeImpact(report, bad), null)
})
test('export always includes the global value and leaves support measurements blank', () => {
  const impact = ledgeImpact(report, [[6, 24.3]])
  const row = { summary: impact.all, impact, support: 0, grams: 8.7, seconds: 1260 }
  const text = ledgeCSV(
    { full: { plans: [{ ribCount: 0 }], points: true, volume: 54 } },
    { base: row, supports: { ...row, support: 67 }, full: row, ribs: { error: 'unavailable' } },
    { layer: 0.2, first: 0.32, line: 0.42, angle: 42 }
  )
  const lines = text.trim().split('\r\n')
  assert.equal(lines.length, 4)
  assert.ok(lines.every((l) => l.split(';').length === 19))
  assert.match(lines[1], /37,58;2;0,52;5,82;0,7;5,82;37,58;3/)
  assert.doesNotMatch(lines[2], /37,58/)
  assert.match(lines[3], /0,054/)
  assert.throws(() => ledgeCSV({}, {}, {}), /Noch keine/)
})

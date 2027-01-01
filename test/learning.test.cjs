'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { tours, tourBy, normalizeLearning, startIndex, fitTip } = require('../core/learning.mjs')
test('Only known steps can be resumed from local data', () => {
  const fake = JSON.parse(
    '{"unknown":{"step":"open"},"constructor":{"done":true},"paint":{"step":"invalid"},"first":{"step":"quality","done":1,"action":"upload"},"support":{"step":"analysis","done":true}}'
  )
  const b = normalizeLearning(fake)
  assert.deepEqual(b, { first: { step: 'quality', done: false }, support: { step: 'analysis', done: true } })
  assert.equal(startIndex(tourBy('first'), fake), 3)
  assert.equal(startIndex(tourBy('support'), fake), 0)
  assert.equal(startIndex(tourBy('paint'), null), 0)
  for (const t of tours) {
    assert.equal(new Set(t.steps.map((v) => v.id)).size, t.steps.length)
    for (const s of t.steps)
      assert.ok(
        !['upload', 'action', 'deviceAction', 'transfer', 'unlink', 'delete', 'new', 'print'].includes(
          s.action
        )
      )
  }
})
test('Completed lessons restart at the beginning, each other saved step keeps its place', () => {
  for (const t of tours)
    for (const [i, s] of t.steps.entries()) {
      assert.equal(startIndex(t, { [t.id]: { step: s.id, done: true } }), 0)
      assert.equal(startIndex(t, { [t.id]: { step: s.id } }), i)
    }
})
test('Tour tips stay on screen with the panel on either side', () => {
  for (const [W, H] of [
    [1008, 655],
    [1366, 768],
    [1600, 930],
    [2560, 1440],
  ]) {
    for (const x of [18, W / 2 - 120, W - 320]) {
      for (const y of [5, 105, H * 0.52, H - 51]) {
        const box = { left: x, top: y, right: x + 300, bottom: y + 46 }
        const { left, top, side } = fitTip(box, 338, 303, W, H)
        assert.ok(left >= 0 && top >= 0 && left + 338 <= W && top + 303 <= H)
        if (side !== 'corner')
          assert.ok(left > box.right || top > box.bottom || left + 338 < box.left || top + 303 < box.top)
      }
    }
  }
})

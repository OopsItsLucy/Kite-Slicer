'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { studyHeight } = require('../core/study-height.mjs')
const meta = { nozzle: 0.4, minLayer: 0.16, maxLayer: 0.24 }
test('inherit the stock first layer when it meets editor bounds', () => {
  assert.deepEqual(studyHeight(meta, { layer_height: '0.18', initial_layer_print_height: '0.30' }), {
    layer: 0.18,
    first: 0.3,
    adjusted: false,
    before: 0.3,
  })
})
test('on an independent study plate use the nominal layer for an out-of-range first layer', () => {
  const profile = Object.freeze({ layer_height: '0.18', initial_layer_print_height: '0.4' })
  assert.deepEqual(studyHeight(meta, profile), { layer: 0.18, first: 0.18, adjusted: true, before: 0.4 })
  assert.equal(profile.initial_layer_print_height, '0.4')
  assert.throws(
    () => studyHeight(meta, { layer_height: 0.5, initial_layer_print_height: 0.5 }),
    /passende Höhe/
  )
})

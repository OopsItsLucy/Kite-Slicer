'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {
  pictureKey,
  suggestedMonogram,
  normalizePicture,
  getPicture,
  setPicture,
  cropArea,
} = require('../core/printer-picture.mjs')
const badge = { kind: 'badge', text: 'K1', tint: '#835FB2' }
test('two actual devices, a local variant and the generic profile have independent images', () => {
  const keys = [
    pictureKey('a'),
    pictureKey('a', 'line'),
    pictureKey('a', 'line', 'north'),
    pictureKey('a', 'line', 'south'),
  ]
  assert.equal(new Set(keys).size, 4)
  let store = {}
  keys.forEach((key, i) => {
    store = setPicture(store, key, { ...badge, text: 'V' + i })
  })
  const next = setPicture(store, keys[2], null)
  assert.equal(getPicture(next, keys[2]), null)
  assert.equal(getPicture(next, keys[3]).text, 'V3')
  assert.equal(getPicture(store, keys[2]).text, 'V2')
  assert.throws(() => setPicture(store, '__proto__', badge))
  assert.equal(getPicture(Object.create(store), keys[2]), null)
})
test('badge has a readable bounded Unicode label and no extra data', () => {
  assert.equal(suggestedMonogram('Creality K1'), 'K1')
  assert.equal(suggestedMonogram('K1 · Studio'), 'K1')
  assert.equal(suggestedMonogram('Büro Süd'), 'BS')
  assert.equal(suggestedMonogram('werkstatt'), 'WER')
  assert.deepEqual(normalizePicture({ ...badge, text: ' k1 ', tint: '#835fb2', note: 'secret' }), badge)
  assert.equal(normalizePicture({ ...badge, text: 'u\u0308b' }).text, 'ÜB')
  for (const text of ['<', '🚦', '\u202e', 'AB-CD', '', '      ', 'ABCDE', 'AB\nDE'])
    assert.throws(() => normalizePicture({ ...badge, text }))
  assert.throws(() => normalizePicture({ ...badge, tint: 'url(file:)' }))
})
test('reject paths, links, oversize photos, unknown image types and non-encoded content', () => {
  for (const url of [
    'file:///private',
    'https://invalid',
    'blob:blob',
    'data:image/png;base64,Uk',
    'data:image/svg+xml,<svg/>',
    'data:image/webp;base64,' + 'A'.repeat(65540),
    'data:image/webp;base64,' + 'A'.repeat(118),
  ]) {
    assert.throws(() => normalizePicture({ kind: 'photo', url }))
    assert.equal(getPicture({ 'machine/m': { kind: 'photo', url } }, 'machine/m'), null)
  }
  assert.throws(() => normalizePicture({ kind: 'external' }))
})
test('square crop always stays within the decoded source and zoom is centred', () => {
  assert.deepEqual(cropArea(800, 600, 1, 0.5, 0.5), { x: 100, y: 0, edge: 600 })
  assert.deepEqual(cropArea(600, 800, 2, 1, 1), { x: 300, y: 500, edge: 300 })
  assert.deepEqual(cropArea(600, 800, 2, 0.5, 0.5), { x: 150, y: 250, edge: 300 })
  assert.deepEqual(cropArea(1, 10, 4, -1, 2), { x: 0, y: 9, edge: 1 })
  for (const bad of [
    [0, 60, 1, 0.5, 0.5],
    [1, 1, 0.1, 0.5, 0.5],
    [1, 1, 1, null, NaN],
    [4096, 800, 4, 0, 0],
  ])
    assert.throws(() => cropArea(...bad))
})

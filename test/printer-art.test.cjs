'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { printerArt } = require('../ui/printer-art.mjs')
const { getPicture } = require('../core/printer-picture.mjs')

test('each family lacking a catalogue photo has self-contained printer artwork', () => {
  const models = [
    '4Max',
    'i3 Mega',
    'Kobra Go',
    'Kobra 4',
    'Kossel Linear Plus',
    'Kossel Pulley (Linear)',
    'Mega Pro',
    'Mega SE',
    'Mega X',
    'Mega Zero',
    'Mega Zero 2.0',
  ].map((name) => 'Anycubic ' + name)
  models.push('Goofoo Velo+ Tool')
  for (const size of [300, 400, 500])
    for (const edition of ['MK1', 'MK1 BLTouch kit', 'MK2', 'MK3'])
      models.push('Wanhao D9-' + size + ' ' + edition)
  assert.equal(models.length, 24)
  const types = new Set()
  for (const model of models) {
    const svg = printerArt({ model })
    assert.match(svg, /^<svg .*<\/svg>$/)
    assert.ok(svg.includes('Schematische Darstellung'))
    assert.doesNotMatch(svg, /NaN|undefined|<script|<image|href=|url\(/i)
    types.add(svg)
  }
  assert.ok(types.size >= 10)
  assert.equal(printerArt({ model: '<script>' }), '')
  assert.equal(printerArt({ model: '__proto__' }), '')
})
test('thumbnail check requires a bounded square even when a URL has a WebP prefix', () => {
  const key = 'device/one',
    v = Buffer.alloc(64)
  const url = () => 'data:image/webp;base64,' + v.toString('base64')
  const read = () => getPicture({ [key]: { kind: 'photo', url: url() } }, key)
  v.write('RIFF')
  v.writeUInt32LE(56, 4)
  v.write('WEBPVP8X', 8)
  v.writeUInt32LE(10, 16)
  v.writeUIntLE(255, 24, 3)
  v.writeUIntLE(255, 27, 3)
  assert.equal(read().url, url())
  v[20] = 2
  assert.equal(read(), null)
  v[20] = 0
  v[25] = 3
  assert.equal(read(), null)
  v[25] = 0
  v[7] = 3
  assert.equal(read(), null)
})

'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { recipe } = require('../core/recipe.mjs')
const { packProject, unpackProject } = require('../core/archive.mjs')
const geometries = [
  { v: 1, name: 'cylinder', values: { diam: 54, h: 72, sides: 96 } },
  {
    v: 1,
    name: 'label',
    part: 0,
    pair: true,
    kind: 'text',
    message: 'Düsen\nÖl',
    values: { font: 'inter_semibold', method: 'inlay', holes: 'none', mirror: false, depth: 0.8, track: 2.4 },
  },
  {
    v: 1,
    name: 'label',
    part: 1,
    pair: true,
    kind: 'qr',
    message: 'Rückseite 01',
    caption: 'PETG · B8',
    values: { level: 'M', mirror: false, depth: 0.8, fit: true },
  },
]
test('An editable shape survives a project round-trip with orientation and Unicode fields', () => {
  const points = new Float32Array([0, 0, 0, 1, 1, 1, 2, 2, 2])
  const models = geometries.map((recipe) => ({
    points,
    recipe,
    position: [1, 2, 3],
    rotation: [0, 0, 90],
    scale: [1, 1, -1],
  }))
  const doc = { setup: { id: 'unit' }, plates: [{ models }] }
  const restored = unpackProject(packProject(doc)).plates[0].models
  assert.deepEqual(
    restored.map((m) => m.recipe),
    geometries
  )
  assert.deepEqual(
    restored.map((m) => m.rotation),
    models.map((m) => m.rotation)
  )
  assert.equal(restored[0].points, restored[1].points)
})
test('Recipes contain bounded parameters and ignore files, embedded scripts and unknown generators', () => {
  assert.equal(recipe({ v: 1, name: 'external', values: {} }), null)
  assert.equal(recipe({ ...geometries[1], values: { font: 'custom' } }), null)
  assert.equal(recipe({ ...geometries[1], message: 'x'.repeat(181) }), null)
  assert.equal(recipe({ ...geometries[1], part: 2 }), null)
  const pass = {
    ...geometries[0],
    source: '/tmp/model.stl',
    values: {
      ...geometries[0].values,
      rotation: Infinity,
      body: 'unsafe',
      font: 'bad',
      holes: 'bad',
      serial: {},
      start_gcode: 'foo',
      id: 10,
    },
  }
  assert.deepEqual(recipe(pass), geometries[0])
})

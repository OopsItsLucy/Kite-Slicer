'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { init } = require('../core/catalog.cjs')
const { slice } = require('../core/native.cjs')
const { parseMotion } = require('../core/motion.mjs')
const { testCube, checkCube } = require('../core/machine.mjs')
const { readPrintProfiles } = require('../core/preset-files.mjs')
const { presetReview, presetChanges } = require('../core/preset-transfer.mjs')
const cat = init()
const fixtures = [
  [
    'example.ini',
    '[print:*base*]\nfill_pattern = gyroid\nperimeters = 3\n[print:example]\ninherits = *base*\nexternal_perimeter_speed = 61\nfirst_layer_height = 0.2\nlayer_height = 0.2\npost_process = ONLY_IN_SOURCE\n[printer:other]\nperimeters = 9',
  ],
  [
    'example.curaprofile',
    '[general]\nname = example\n[metadata]\ntype = quality_changes\n[values]\nwall_line_count = 3\ninfill_pattern = gyroid\nspeed_wall_0 = 61\nlayer_height_0 = 0.2\nlayer_height = 0.2\nmachine_start_gcode = ONLY_IN_SOURCE',
  ],
  [
    'example.json',
    JSON.stringify({
      name: 'example',
      type: 'process',
      outer_wall_speed: '61',
      wall_loops: '3',
      sparse_infill_pattern: 'gyroid',
      layer_height: '0.2',
      initial_layer_print_height: '0.2',
      machine_end_gcode: 'ONLY_IN_SOURCE',
    }),
  ],
]
for (const id of ['Creality/Creality K1 0.4 nozzle', 'Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle']) {
  const e = cat.meta(id)
  const current = {
    process: e.proc,
    settings: {
      layer_height: '0.12',
      initial_layer_print_height: '0.2',
      outer_wall_speed: '74',
      wall_loops: '2',
      sparse_infill_pattern: 'grid',
    },
  }
  const cube = testCube(e)
  for (const [name, text] of fixtures)
    test(
      id + ' · ' + name + ' transfers the same wall, pattern and thickness without a speed or script change',
      async () => {
        const [record] = readPrintProfiles({ name, data: new TextEncoder().encode(text) })
        const review = presetReview(record, e, 1, current)
        const { process, settings } = presetChanges(
          review,
          e,
          1,
          review.choices.filter((r) => !r.risk).map((r) => r.key)
        )
        assert.deepEqual(settings, {
          ...current.settings,
          layer_height: '0.2',
          wall_loops: '3',
          sparse_infill_pattern: 'gyroid',
        })
        const result = await slice(
          cat,
          {
            id,
            process,
            settings,
            bed: e.bed,
            machine: {},
            tools: [{ color: '#31D5CA', material: e.fil, overrides: {} }],
            models: [cube.model],
          },
          { background: true }
        )
        const parsed = parseMotion(result.code)
        const stats = checkCube(e, cube, { ...parsed.stats, layerCount: parsed.layers.length })
        assert.equal(stats.layers, 30)
        assert.ok(stats.error < 0.03)
        assert.doesNotMatch(result.code, /ONLY_IN_SOURCE/)
      }
    )
}

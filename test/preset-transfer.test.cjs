'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { zipSync, strToU8 } = require('../lib/fflate.js')
const { readPrintProfiles } = require('../core/preset-files.mjs')
const { presetReview, presetChanges } = require('../core/preset-transfer.mjs')
const { options } = require('../core/options.mjs')
const read = (text, name = 'source.ini') => readPrintProfiles({ name, data: new TextEncoder().encode(text) })
const cube = {
  id: 'a',
  machine: 'Printer',
  engine: 'orca',
  minLayer: 0.08,
  maxLayer: 0.28,
  nozzle: 0.4,
  processes: [
    { name: 'Standard', layer_height: '.2', wall_loops: '2', outer_wall_speed: '135', enable_support: '0' },
    { name: 'Detail', layer_height: '0.12', wall_loops: '3', outer_wall_speed: '90' },
  ],
}
const old = { process: 'Standard', settings: { skirt_loops: '4' } }
const review = (p, m = cube, n = 1) => presetReview(p, m, n, old)
const first = (p) => review(read(p)[0])
const preset = (fields, extra = {}) =>
  read(
    JSON.stringify({
      format: 'Slicer preset',
      version: 2,
      settings: fields,
      id: 'a',
      process: 'Detail',
      ...extra,
    }),
    'test.json'
  )[0]
const chosen = (r) => r.choices.filter((x) => !x.risk).map((x) => x.key)
const overloaded = { format: 'Slicer backup', version: 2, settings: { wall_loops: '8' } }

test('Prusa print groups resolve local inheritance left to right and omit printer, hidden and filament records', () => {
  const profiles = read(
    '[vendor]\nname = fixture\n[print:*base*]\nperimeters = 4\nfill_density = 18%\n[print:*later*]\nperimeters = 5\n[print:First]\ninherits = *base*; *later*\n[print:Second]\ninherits = First\nperimeters = 6\n[printer:Private]\nperimeters = 8\n[filament:Blue]\nfill_density = 100%'
  )
  assert.deepEqual(
    profiles.map((x) => x.name),
    ['First', 'Second']
  )
  assert.deepEqual(review(profiles[0]).delta, { wall_loops: '5', sparse_infill_density: '18%' })
  assert.equal(review(profiles[1]).delta.wall_loops, '6')
  const loop = read(
    '[print:First]\ninherits = Second\nperimeters = 3\n[print:Second]\ninherits = First\nperimeters = 7'
  )[0]
  assert.equal(review(loop).delta.wall_loops, '3')
  assert.ok(loop.notes.length)
  assert.ok(read('[print:File]\ninherits = external.ini\nperimeters = 2')[0].notes.length)
})
test('unrelated INI sections, hidden records, scripts, commented settings and ambiguous bundles never become process values', () => {
  assert.throws(() => read('[printer:machine]\nperimeters = 7'))
  assert.throws(() => read('[print:*internal*]\nperimeters = 8'))
  assert.throws(() => read('perimeters = 3\nperimeters = 4'))
  assert.throws(() => read('[print:case]\nperimeters = 1\n[print:case]\nperimeters = 2'))
  const r = first(
    '; perimeters = 5\n#fill_density = 90%\nstart_gcode = EXAMPLE\n  perimeters = 9\npost_process = sample\nperimeter_generator = arachne\nwall_loops = 4\nperimeters = 7'
  )
  assert.equal(r.delta.wall_loops, undefined)
  assert.deepEqual(
    r.ignored.filter((i) => i.reason === 'conflict').map((i) => i.source),
    ['wall_loops', 'perimeters']
  )
  assert.ok(!r.choices.some((x) => x.key === 'sparse_infill_density'))
  assert.ok(!JSON.stringify(r.ignored).includes('EXAMPLE'))
})
test('foreign JSON uses target limits and omits machine-only fields, functions and conflicting arrays', () => {
  const [p] = read(
    '{"type":"process","inherits":"base","name":"detail","layer_height":"0.32","outer_wall_speed":["90","98"],"wall_loops":"4","enable_support":true,"machine_start_gcode":"EXAMPLE","line_width":"110%","post_process":"sample","__proto__":{"bad":1}}',
    'Slicer.json'
  )
  const r = review(p)
  assert.equal(r.notes.length, 1)
  assert.equal({}.bad, undefined)
  assert.deepEqual(r.delta, { wall_loops: '4', enable_support: '1' })
  assert.equal(r.ignored.length, 5)
  assert.throws(() => read(JSON.stringify(overloaded), 'bad.json'))
  assert.throws(() => read('{"type":"machine","wall_loops":"7"}', 'bad.json'))
})
test('a process merge preserves unrelated changes. Opt-in groups are never silently selected', () => {
  const r = first(
    'perimeters = 3\nexternal_perimeter_speed = 88\nsupport_material_extruder = 1\nexternal_perimeter_extrusion_width = 0.44\nfirst_layer_height = 125%\nperimeter_speed = 120%\n'
  )
  assert.deepEqual(chosen(r), ['wall_loops'])
  const proposal = presetChanges(r, cube, 1, chosen(r))
  assert.deepEqual(proposal.settings, { skirt_loops: '4', wall_loops: '3' })
  assert.equal(proposal.process, 'Standard')
  assert.equal(old.settings.wall_loops, undefined)
  assert.equal(presetChanges(r, cube, 1, ['outer_wall_speed']).settings.outer_wall_speed, '88')
  assert.throws(() => presetChanges(r, cube, 2, chosen(r)))
  assert.throws(() => presetChanges(r, cube, 1, ['unknown']))
  assert.throws(() => presetChanges(r, cube, 1, []))
  assert.throws(() => presetChanges(r, cube, 1, [], true))
})
test('complete Kite preset replacement requires a matching machine, base and valid values', () => {
  const r = review(preset({ sparse_infill_density: '15%' }))
  assert.ok(r.exact)
  assert.ok(
    r.replace.some((item) => item.key === 'outer_wall_speed' && item.full === '90' && item.risk === 'speed')
  )
  const proposal = presetChanges(r, cube, 1, [], true)
  assert.deepEqual(proposal.settings, { sparse_infill_density: '15%' })
  assert.equal(proposal.process, 'Detail')
  for (const p of [
    preset({ layer_height: 3 }),
    preset({ wall_loops: 4 }, { id: 'other' }),
    preset({ wall_loops: 4 }, { process: 'Other' }),
    preset({ machine_end_gcode: 'example' }),
  ]) {
    assert.throws(() => presetChanges(review(p), cube, 1, [], true))
  }
})
function cura(containers) {
  const data = zipSync(Object.fromEntries(Object.entries(containers).map(([k, v]) => [k, strToU8(v)])))
  return readPrintProfiles({ name: 'Quality.curaprofile', data })
}
test('Cura archives combine the shared context with each individual extruder, never execute formulas', () => {
  const list = cura({
    primary:
      '[general]\nname = Shells\n[metadata]\ntype = quality_changes\n[values]\nlayer_height = 0.16\nwall_line_count = 3\nsupport_type = buildplate\nspeed_travel = =speed_print * 1.5\n',
    x: '[metadata]\nposition = 1\n[values]\ninfill_sparse_density = 28\nwall_line_count = 4\nironing_enabled = False',
    y: '[metadata]\nposition = 0\n[values]\ninfill_sparse_density = 13\ninfill_pattern = trihexagon\nsupport_enable = True',
  })
  assert.equal(list.length, 2)
  const one = review(list[0]),
    two = review(list[1])
  assert.equal(one.delta.sparse_infill_density, '13%')
  assert.equal(one.delta.wall_loops, '3')
  assert.equal(one.delta.enable_support, '1')
  assert.equal(one.delta.sparse_infill_pattern, 'tri-hexagon')
  assert.equal(two.delta.wall_loops, '4')
  assert.equal(two.delta.layer_height, '0.16')
  assert.equal(two.delta.support_on_build_plate_only, '1')
  assert.equal(two.delta.ironing_type, 'no ironing')
  assert.ok(one.ignored.some((i) => i.reason === 'formula'))
  assert.equal(one.delta.travel_speed, undefined)
  assert.ok(!JSON.stringify(two.delta).includes('speed_print'))
  assert.equal(review(read('[values]\nwall_line_count = 3', 'simple.curaprofile')[0]).delta.wall_loops, '3')
})
test('Cura inputs, archives and UTF-8 data are bounded and ambiguous setups are rejected', () => {
  const a = '[metadata]\nposition = 0\n[values]\nwall_line_count = 3'
  for (const obj of [
    { '../test': a },
    { a, b: a },
    { a: '[values]\n' + 'x'.repeat(520 * 1024) },
    { a: '[metadata]\ntype=machine\n[values]\nwall_line_count=3' },
  ])
    assert.throws(() => cura(obj))
  assert.throws(() => readPrintProfiles({ name: 'bad.ini', data: Uint8Array.of(255) }))
  assert.throws(() => readPrintProfiles({ name: 'huge.ini', data: new Uint8Array(4 * 1024 * 1024 + 1) }))
  assert.throws(() => readPrintProfiles({ name: 'bad.curaprofile', data: Uint8Array.of(80, 75, 0) }))
})
test('all selected changes must be process settings supported by the active engine', () => {
  for (const engine of ['cp', 'orca']) {
    const meta = { ...cube, engine }
    const r = review(
      read(
        '[values]\nlayer_height = 0.16\ninfill_pattern = zigzag\nwall_line_count = 3\nmachine_max_feedrate_x = 9999',
        'test.curaprofile'
      )[0],
      meta
    )
    const next = presetChanges(r, meta, 1, chosen(r))
    assert.equal(next.settings.sparse_infill_pattern, engine === 'cp' ? 'zig-zag' : 'zigzag')
    for (const key of Object.keys(next.settings)) assert.ok(Object.hasOwn(options(engine).byKey, key))
  }
})

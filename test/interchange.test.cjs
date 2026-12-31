'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { zipSync, strToU8, strFromU8 } = require('../lib/fflate.js')
const { read3MF, packetIndex, readProgram } = require('../core/three-mf.mjs')
const { readMask, writeMask, annotate, flipPaint, leaves } = require('../core/annotations.mjs')
const { readSetup, packProject, unpackProject, unpack } = require('../core/archive.mjs')
const { assignment, matchPalette, difference, mappingSummary, remapPlate } = require('../core/palette.mjs')
const { processInput, filterObject, readIni } = require('../core/interchange.mjs')
const { cube } = require('../tools/matrix.cjs')
const meta = { engine: 'orca', minLayer: 0.08, maxLayer: 0.32, H: 200, nozzle: 0.4, cx: 50, cy: 50 }
const archive = (items) => zipSync(Object.fromEntries(Object.entries(items).map(([k, v]) => [k, strToU8(v)])))
const vertices =
  '<vertex x="0" y="0" z="0"/><vertex x="10" y="0" z="0"/><vertex x="5" y="9" z="0"/><vertex x="5" y="4" z="8"/>'
const makeMesh = (attr = '') =>
  '<mesh><vertices>' +
  vertices +
  '</vertices><triangles><triangle v1="0" v2="1" v3="2" ' +
  attr +
  '/><triangle v1="1" v2="3" v3="2"/></triangles></mesh>'
const model = (object, items = '<item objectid="1"/>') =>
  '<model unit="millimeter"><resources>' + object + '</resources><build>' + items + '</build></model>'
test('archive · project references stay shared and typed tools, events and custom plate values survive', () => {
  const points = new Float32Array(cube(meta).points)
  const part = {
    points,
    position: [50, 50, 4],
    rotation: [0, 0, 30],
    scale: [1, 1, -1],
    group: 'pair',
    name: 'A',
    paint: { color: { 1: 2 } },
    ranges: [{ from: 0, to: 4, settings: { wall_loops: '4' } }],
  }
  const original = {
    name: 'Spirale',
    current: 0,
    setup: {
      id: 'machine',
      tools: [
        { color: '#A23456', material: 'PLA' },
        { color: '#00ff00', material: 'PLA' },
      ],
    },
    plates: [
      {
        name: 'Platte 1',
        note: '40°',
        calibration: 'slope',
        processProfile: { process: 'Standard', settings: { wall_loops: '3' } },
        events: [
          { type: 'tool', z: 1, tool: 2 },
          { type: 'temp', z: 3, temp: 205 },
          { type: 'script', z: 1 },
        ],
        models: [part, { ...part, name: 'B', position: [10, 10, 4] }],
      },
    ],
  }
  const data = packProject(original)
  assert.equal(Object.keys(unpack(data)).length, 2)
  const fresh = unpackProject(data)
  assert.equal(fresh.plates[0].models[0].points, fresh.plates[0].models[1].points)
  assert.deepEqual(fresh.plates[0].models[1].points, points)
  assert.equal(fresh.plates[0].models[0].paint.color[1], 2)
  assert.equal(fresh.plates[0].processProfile.settings.wall_loops, '3')
  assert.equal(fresh.plates[0].events.length, 2)
  assert.equal(fresh.plates[0].note, '40°')
  assert.equal(fresh.plates[0].models[0].ranges[0].settings.wall_loops, '4')
})
test('archive · reject traversals, non-finite triangles and malformed masks', () => {
  assert.throws(() => unpack(archive({ '../model': 'x' })))
  assert.throws(() => unpack(archive({ '__proto__/mesh': 'x' })))
  const invalid = archive({
    'project.json': JSON.stringify({
      format: 'Slicer',
      version: 2,
      setup: { id: 'test' },
      plates: [{ models: [{ mesh: 'mesh/1.f32' }] }],
    }),
    'mesh/1.f32': '123',
  })
  assert.throws(() => unpackProject(invalid))
  assert.throws(() => readMask('ffff'))
  assert.throws(() => readMask('4G'))
  assert.throws(() => readMask('8', 1))
  const s = readSetup({
    id: 'printer',
    settings: {
      wall_loops: '3',
      machine_start_gcode: 'BAD',
      post_process: 'BAD',
      key: 'BAD',
      temperature: [333],
    },
  })
  assert.deepEqual(s.settings, { wall_loops: '3' })
})
test('3MF · a multi-plate package can be browsed without parsing its mesh', () => {
  const bytes = archive({
    '3D/3dmodel.model': 'broken geometry',
    'Metadata/plate_2.gcode': ';two\nG1 X20',
    'Metadata/plate_1.gcode': ';one\nG1 X10',
    'Metadata/model_settings.config':
      '<config><plate><metadata key="plate_name" value="Boden &amp; Fuß"/></plate><plate/></config>',
  })
  const index = packetIndex(bytes)
  assert.equal(index.model, true)
  assert.deepEqual(
    index.pages.map((p) => p.plate),
    [1, 2]
  )
  assert.equal(index.pages[0].label, 'Boden & Fuß')
  assert.equal(readProgram(bytes, index.pages[1].name), ';two\nG1 X20')
  assert.throws(() => readProgram(bytes, '3D/3dmodel.model'))
  assert.throws(() => read3MF(bytes))
})
test('3MF · component references, instances, plate ids and reflected paint stay aligned', () => {
  const mask = '48483',
    xml = model(
      '<object id="1"><components><component p:path="/3D/Objects/b.model" objectid="7"/></components></object>',
      '<item objectid="1" transform="1 0 0 0 1 0 0 0 1 20 5 0"/><item objectid="1" transform="-1 0 0 0 1 0 0 0 1 50 5 0"/>'
    )
  const plate = (i) =>
    '<plate><metadata key="plate_name" value="Test ' +
    i +
    '"/><model_instance><metadata key="object_id" value="1"/><metadata key="instance_id" value="' +
    i +
    '"/></model_instance></plate>'
  const data = archive({
    '3D/3dmodel.model': xml,
    '3D/Objects/b.model': model('<object id="7">' + makeMesh('paint_color="' + mask + '"') + '</object>'),
    'Metadata/model_settings.config':
      '<config><object id="1"><metadata key="extruder" value="2"/><part id="7" subtype="normal_part"><metadata key="name" value="Flügel"/></part></object>' +
      plate(1) +
      plate(0) +
      '</config>',
    'Metadata/project_settings.config': JSON.stringify({
      filament_colour: ['#FF0000', '#00ff00'],
      filament_type: ['PLA', 'PLA'],
      machine_start_gcode: 'BAD',
      layer_height: '.20',
    }),
  })
  const { parts, colors, scheme } = read3MF(data)
  assert.deepEqual(colors, ['#FF0000', '#00FF00'])
  assert.deepEqual({ ...scheme.settings }, { layer_height: '.20' })
  assert.deepEqual(
    parts.map((m) => m.plate),
    [1, 0]
  )
  assert.equal(parts[0].name, 'Flügel')
  assert.equal(parts[1].slot, 2)
  assert.deepEqual(Array.from(parts[1].points.slice(0, 9)), [50, 5, 0, 45, 14, 0, 40, 5, 0])
  assert.notEqual(parts[0].group, parts[1].group)
  const paint = structuredClone(parts[0].paint)
  assert.equal(paint.detail.color[0], mask)
  flipPaint(paint)
  assert.deepEqual(parts[1].paint, paint)
})
test('3MF · per-volume Prusa metadata and annotated triangles split into separate volumes', () => {
  const vol = (idx, slot, kind) =>
    '<volume firstid="' +
    idx +
    '" lastid="' +
    idx +
    '"><metadata type="volume" key="name" value="Vol ' +
    idx +
    '"/><metadata key="extruder" value="' +
    slot +
    '"/><metadata key="volume_type" value="' +
    kind +
    '"/></volume>'
  const data = archive({
    '3D/3dmodel.model': model(
      '<object id="1">' + makeMesh('slic3rpe:mmu_segmentation="8" slic3rpe:custom_seam="4"') + '</object>'
    ),
    'Metadata/Slic3r_PE_model.config':
      '<config><object id="1"><metadata key="perimeters" value="4"/>' +
      vol(0, 1, 'model_part') +
      vol(1, 2, 'negative_volume') +
      '</object></config>',
    'Metadata/Slic3r_PE.config':
      '; fill_density = 35%\n; filament_colour = #FEFFE2;#CE0010\n; post_process = BAD',
    'Metadata/Prusa_Slicer_layer_config_ranges.xml':
      '<objects><object id="1"><range min_z="3" max_z="5"><option opt_key="perimeters">2</option></range></object></objects>',
    'Metadata/Slic3r_PE_layer_heights_profile.txt': 'object_id=1|0;0.2;8;0.16',
  })
  const { parts, scheme, colors } = read3MF(data)
  assert.deepEqual(
    parts.map((m) => m.role),
    ['part', 'negative']
  )
  assert.equal(parts[1].points.length, 9)
  assert.equal(parts[0].paint.color[0], 2)
  assert.equal(parts[0].paint.seam[0], 1)
  assert.equal(parts[1].slot, 2)
  assert.deepEqual(parts[1].paint.color, {})
  assert.equal(colors[1], '#CE0010')
  assert.equal(scheme.settings.fill_density, '35%')
  assert.equal(scheme.settings.post_process, undefined)
  assert.equal(filterObject(parts[0], meta, 2), 0)
  assert.equal(parts[0].settings.wall_loops, '4')
  assert.deepEqual(parts[0].heights, [0, 0.2, 8, 0.16])
  assert.equal(parts[0].ranges[0].settings.wall_loops, '2')
})
test('3MF · a cyclic assembly or invalid triangle is rejected', () => {
  assert.throws(() =>
    read3MF(
      archive({
        '3D/3dmodel.model': model(
          '<object id="1"><components><component objectid="1"/></components></object>'
        ),
      })
    )
  )
  assert.throws(() =>
    read3MF(
      archive({
        '3D/3dmodel.model': model('<object id="1">' + makeMesh().replace('v1="0"', 'v1="-1"') + '</object>'),
      })
    )
  )
})
test('presets · numeric ranges and supported scopes are enforced during conversion', () => {
  const raw = readIni(
    '; perimeters = 4\nfill_pattern=gyroid\ntop_solid_layers = 6\npost_process=BAD\nlayer_height=3'
  )
  const { settings, ignored } = processInput(raw, meta, 2)
  assert.deepEqual(settings, { wall_loops: '4', sparse_infill_pattern: 'gyroid', top_shell_layers: '6' })
  assert.deepEqual(ignored, ['post_process', 'layer_height'])
  assert.deepEqual(processInput(raw, meta, 2, 'part', true).settings, settings)
})
test('palette · global minimum is better than greedy when two swatches compete', () => {
  assert.deepEqual(
    assignment([
      [1, 2, 11],
      [1, 8, 7],
      [12, 3, 1],
    ]),
    [1, 0, 2]
  )
  assert.throws(() => assignment([[2], [1]]))
  assert.ok(Math.abs(difference('#000000', '#FFFFFF') - 1) < 0.00001)
  assert.equal(difference('unknown', '#abcdff'), null)
  const rows = (colors) => colors.map((color, i) => ({ color, slot: i + 1, type: 'PLA' }))
  const a = rows(['#050607', '#FCF30A', '#B15F47', '#38CC63'])
  const b = rows(['#35D864', '#AD5F30', '#000000', '#FEEE0C'])
  assert.deepEqual(matchPalette(a, b), [3, 4, 2, 1])
  b[0].type = 'PETG'
  const plan = matchPalette(a, b)
  assert.ok(!plan.includes(1))
  assert.equal(mappingSummary(a, b, plan).merged, 1)
  assert.equal(mappingSummary(a, b, [3, 4, 2, 1]).unlike, 1)
})
test('palette · remap reaches subfacets, tool events and per-plate overrides', () => {
  const paint = { color: {} }
  annotate(paint, 'color', 0, { splits: 3, side: 0, parts: [0, 1, 1, 2] })
  const p = {
    models: [{ paint, slot: 1 }],
    events: [
      { type: 'tool', tool: 2 },
      { type: 'pause', tool: 1 },
    ],
    processProfile: { settings: { wall_filament: '2', support_filament: '0' } },
  }
  remapPlate(p, (n) => 3 - n)
  assert.equal(p.models[0].slot, 2)
  assert.equal(p.models[0].paint.color[0], 2)
  assert.equal(p.models[0].paint.detail.color[0], '08843')
  assert.equal(p.events[0].tool, 1)
  assert.equal(p.events[1].tool, 1)
  assert.deepEqual(p.processProfile.settings, { wall_filament: '1', support_filament: '0' })
})
test('paint · reflected subfacets have equal surface and centroid per color for all split types', () => {
  const vertices = [
    [0, 0, 0],
    [4, 0, 0],
    [0, 2, 0],
  ]
  let seed = 127
  const rnd = (n) => {
    seed = (seed * 16807) % 2147483647
    return seed % n
  }
  function randomTree(depth) {
    if (!depth || rnd(5) < 2) return rnd(23)
    const splits = rnd(3) + 1
    return {
      splits,
      side: splits === 3 ? 0 : rnd(3),
      parts: Array.from({ length: splits + 1 }, () => randomTree(depth - 1)),
    }
  }
  function colors(v, tree) {
    const area = Array.from({ length: 23 }, () => [0, 0, 0])
    leaves(v, tree, ([a, b, c], t) => {
      const size = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
      area[t][0] += size
      for (let i = 0; i < 2; i++) area[t][i + 1] += size * (a[i] + b[i] + c[i])
    })
    return area
  }
  for (let i = 0; i < 200; i++) {
    const tree = randomTree(4),
      text = writeMask(tree)
    assert.deepEqual(readMask(text, 32).root, tree)
    if (typeof tree === 'number') continue
    let paint = { color: {}, detail: { color: { 0: text } } }
    flipPaint(paint)
    assert.deepEqual(
      colors([vertices[0], vertices[2], vertices[1]], readMask(paint.detail.color[0], 32).root),
      colors(vertices, tree)
    )
  }
})

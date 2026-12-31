'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { parseMotion, STRIDE, attr, summarize, identify, parseDuration } = require('../core/motion.mjs')
const { breakdown, nearestPair, transitions, totalFor, splitBatches } = require('../core/production.mjs')
const { massFromLength } = require('../core/cost.mjs')
const { supportMap } = require('../core/support.mjs')
const { imageSpecs, encodeQOI, addImages, validPreview } = require('../core/thumbnail.mjs')
const { packet } = require('../core/print-packet.cjs')
const { zipSync, unzipSync, strToU8, strFromU8 } = require('../lib/fflate.js')
const near = (x, y, tol = 1e-6) =>
  assert.ok(Math.abs(x - y) < tol, x + ' should be within ' + tol + ' of ' + y)
const source =
  'G90\nM83\nT0\n;LAYER:0\n;TYPE:WALL-OUTER\nG1 X10 Y10 Z0.2 F1200\nG1 X12 E0.1\nG1 X26\nG1 X28 E0.1\n;LAYER:1\nG1 X28 Z0.4\nT1\nG1 X10 E1\n'
test('motion · a Cura layer marker precedes its Z move and its first tool change', () => {
  const m = parseMotion(source)
  assert.deepEqual(
    m.layers.map((l) => l.z),
    [0.2, 0.4]
  )
  assert.equal(m.stats.changes, 1)
  assert.equal(m.stats.materialMM[0][1], 0.2)
  assert.equal(m.stats.materialMM[1][1], 1)
  assert.deepEqual(m.stats.used, [0, 1])
  assert.equal(m.stats.events[0].at, 5)
  assert.equal(m.stats.events[0].z, 0.4)
  const offset = m.sourceChunks[0][m.stats.events[0].at]
  assert.equal(source.slice(offset).trim(), 'G1 X10 E1')
  const fast = parseMotion(source, { geometry: false })
  assert.deepEqual(m.stats, fast.stats)
  assert.equal(fast.chunks.length, 0)
  assert.throws(() => parseMotion(source, { limit: 4 }))
})
test('bearing · anchored bridge and unsupported cantilever remain distinct', () => {
  const m = parseMotion(source)
  const { report } = supportMap({ ...m, opts: {} })
  near(report.longest, 13.4, 0.15)
  assert.equal(report.longestLoose, 0)
  const open = parseMotion(source.replace('G1 X12 E0.1', 'G1 X12'))
  const r = supportMap({ ...open, opts: {} }).report
  assert.ok(r.longestLoose > 15)
  assert.equal(r.worst, 1)
})
test('motion · an explicit layer height, pause, fan, temperatures and material summaries survive', () => {
  const code = [
    '; total layer number: 1',
    '; filament used [g] = 2.4, 1.6',
    '; total filament used [g] = 4',
    '; filament_colour = #FEFEFE;#AA9922',
    '; filament_settings_id = "Green TPU";"Silk"',
    '; estimated printing time (normal mode) = 2h 4m 30s',
    'M104 S210',
    'M190 R60',
    'M106 S153',
    'M83',
    'G0 X20 Y20 Z0.15',
    '; CHANGE_LAYER',
    '; Z_HEIGHT: 0.15',
    '; LAYER_HEIGHT: 0.15',
    '; FEATURE: Outer wall',
    'G1 X80 E3 F2400',
    'M600',
  ].join('\r\n')
  const { stats: s, layers, chunks } = parseMotion(code)
  assert.equal(s.maxSpeed, 40)
  assert.equal(s.maxTemp, 210)
  assert.equal(s.maxBed, 60)
  assert.equal(s.events[0].type, 'pause')
  assert.equal(s.events[0].layer, 1)
  assert.equal(layers[0].seconds, 7470)
  assert.equal(s.seconds, 7470)
  assert.deepEqual(s.grams, [2.4, 1.6])
  assert.deepEqual(s.slots, ['Green TPU', 'Silk'])
  assert.deepEqual(s.colors, ['#FEFEFE', '#AA9922'])
  assert.equal(chunks[0][attr.fan], 60)
  near(chunks[0][attr.height], 0.15)
  assert.equal(parseDuration('1d 2h 4m 30s'), 93870)
  assert.equal(summarize(';TIME:365').seconds, 365)
  assert.equal(identify('Support material interface'), 11)
  assert.equal(identify('Inner wall'), 2)
  assert.equal(identify('Bridge infill'), 8)
})
test('motion · full circle, negative radius, relative feed, absolute extrusion reset and retraction', () => {
  const pattern =
    'G90\nM82\nG92 E0\nG0 X10 Y0 Z0.2\n;LAYER_CHANGE\n;TYPE:External perimeter\nG2 X10 Y0 I-10 J0 F1200 E5\nG92 E0\nG3 X0 Y10 R-10 E4\nG91\nM83\nG1 X-3 Y1 E-1\n'
  const m = parseMotion(pattern)
  assert.equal(m.stats.arcCount, 2)
  assert.equal(m.stats.badArcs, 0)
  assert.equal(m.stats.retracts, 1)
  near(m.stats.extruded[0], 9)
  near(m.stats.printed, Math.PI * 35)
  assert.ok(m.segments > 50)
  assert.equal(m.chunks[0].length, STRIDE * m.segments)
  let k = (m.segments - 1) * STRIDE
  assert.equal(m.chunks[0][k + attr.X], -3)
  assert.equal(m.chunks[0][k + attr.Y], 11)
  assert.equal(m.chunks[0][k + attr.role], 16)
  const invalid = parseMotion(pattern.replace('R-10', 'R2'))
  assert.equal(invalid.stats.badArcs, 1)
})
test('motion · chunk boundaries preserve both coordinates and source offsets', () => {
  const code = 'G91\nM83\n;LAYER:0\n;TYPE:WALL-INNER\n' + 'G1 X.1 E.005 F600\n'.repeat(65537)
  const m = parseMotion(code)
  assert.equal(m.chunks.length, 2)
  assert.equal(m.sourceChunks[1].length, 1)
  assert.equal(m.sourceChunks[1][0], code.lastIndexOf('G1'))
  near(m.chunks[1][attr.X], 6553.7, 0.001)
  assert.equal(m.layers[0].end, 65537)
})
test('production · no-retract auxiliary structures, model, tower and the remainder', () => {
  const m = parseMotion(
    source +
      ';TYPE:Prime tower\nG1 X18 E2\n;TYPE:Support interface\nG1 X22 E0.5\n;filament used [g] = 1, 2\n; total filament used [g] = 3\n'
  )
  const b = breakdown(m.stats)
  near(b.model, massFromLength(1.2))
  near(b.tower, massFromLength(2))
  near(b.auxiliary, massFromLength(0.5))
  near(b.other + b.auxiliary + b.model + b.tower, 3)
  assert.equal(b.uncertain, false)
  assert.equal(transitions(m.stats).pairs[0].id, '0-1')
  const many = transitions(parseMotion(source + 'T0\nT1\nT1\nT255\n').stats)
  assert.equal(many.changes, 3)
  assert.equal(many.pairs[0].events.length, 2)
  assert.deepEqual(many.busiest, [2, 3])
})
test('production · costs are per plate and shortfalls include the spool reserve', () => {
  const tools = [{ spool: 'a', price: 25 }],
    spools = [{ id: 'a', name: 'A', price: 20, remaining: 50 }]
  const stats = { grams: [25], total: 25, seconds: 3600, changes: 3 }
  const p = totalFor(
    [stats, stats],
    4,
    tools,
    { reserve: 10, labor: 60, minutes: 1, watts: 100, electricity: 0.5, other: 2 },
    spools
  )
  near(p.needs[0].short, 5)
  near(p.cost, 7.2)
  near(p.unit.cost, 1.8)
  assert.equal(p.unit.changes, 1.5)
  assert.equal(p.unit.total, 12.5)
})
test('production · never merge different materials or split a multi-color group', () => {
  const tools = [
    { material: 'PLA', color: '#003040' },
    { material: 'PLA', color: '#503040' },
    { material: 'PETG', color: '#003040' },
  ]
  assert.equal(nearestPair([1, 2, 3], tools).from, 2)
  assert.equal(nearestPair([1, 3], tools), null)
  const groups = [[2, 1], [3], [1, 2], []]
  assert.deepEqual(
    splitBatches(groups, (x) => x),
    [
      { slots: [1, 2], items: [2, 1, 1, 2] },
      { slots: [3], items: [3] },
    ]
  )
})
test('thumbnail · one opaque black pixel is a one-element QOI run', () => {
  const bytes = encodeQOI(new Uint8Array([0, 0, 0, 255]), 1, 1)
  assert.equal(Buffer.from(bytes).toString('hex'), '716f696600000001000000010400c00000000000000001')
  assert.equal(validPreview(bytes, 1, 1, 'QOI'), true)
  assert.equal(validPreview(bytes, 1, 2, 'QOI'), false)
  assert.throws(() => encodeQOI(new Uint8Array(4), 4, 4))
})
test('thumbnail · attachment is idempotent and only adds comment lines', () => {
  const printer = { thumbnails: '4x4/QOI,4x4/qoi,32x32/JPEG,4096x8,5x3,40x40/CR-PNG' }
  const specs = imageSpecs(printer)
  assert.deepEqual(
    specs.map((x) => x.type),
    ['QOI', 'JPG', 'CR_PNG']
  )
  const images = [{ ...specs[0], bytes: encodeQOI(new Uint8Array(64), 4, 4) }]
  const code = addImages(source, images, printer, 2)
  const moves = (s) => s.split('\n').filter((l) => l.trim() && !l.startsWith(';'))
  assert.match(code, /thumbnail_QOI begin 4x4/)
  assert.deepEqual(moves(code), moves(source))
  assert.equal(addImages(code, images, printer, 2), code)
})
test('packet · preserve native plate data, compare original bytes and recompute manifest checksum', () => {
  const key = 'Metadata/plate_1.gcode',
    info = 'Metadata/slice_info.config'
  const native = zipSync({
    [key]: strToU8('old'),
    [info]: strToU8('<meta key="printer_model_id" value=""/>'),
    'Metadata/model_settings.config': strToU8('same'),
  })
  const files = unzipSync(packet(native, 'old', 'abc', null, { model_id: 'A1' }))
  assert.equal(strFromU8(files[key]), 'abc')
  assert.equal(strFromU8(files[key + '.md5']), '900150983CD24FB0D6963F7D28E17F72')
  assert.equal(strFromU8(files['Metadata/model_settings.config']), 'same')
  assert.match(strFromU8(files[info]), /value="A1"/)
  assert.throws(() => packet(native, 'wrong', 'abc'))
})

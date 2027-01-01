'use strict'
// No printer, profile pack, app preferences or engine binaries required.
const test = require('node:test')
const assert = require('node:assert/strict')
const zlib = require('node:zlib')
const { zipSync, unzipSync, strFromU8: text, strToU8: encode } = require('../lib/fflate.js')
const { compile, compileProject } = require('../core/project.cjs')
const { read3MF, packetIndex, readProgram } = require('../core/three-mf.mjs')
const { gridOrigin, projectBed, plateEvents } = require('../core/plate-exchange.mjs')
const { cube } = require('../tools/matrix.cjs')

const model = '3D/3dmodel.model'
const config = 'Metadata/model_settings.config'
const settings = 'Metadata/project_settings.config'
const manifest = 'Metadata/studio.json'
const commands = 'Metadata/custom_gcode_per_layer.xml'
const json = (files, key) => JSON.parse(text(files[key]))
const setJSON = (files, key, value) => (files[key] = encode(JSON.stringify(value)))
const archive = entries => zipSync(Object.fromEntries(Object.entries(entries).map(([k, v]) => [k, encode(v)])))
const tools = ['#3366CE', '#ED8337', '#3366CE', '#D7397A'].map(color => ({
  color, material: 'Test PLA', overrides: { temp: 210, price: 368.72 }, profile: 'private-profile', spool: 'private-spool',
}))

function catalog({ relative = true, custom = false } = {}) {
  const e = {
    id: 'Test/Printer', v: custom ? 'Custom' : 'Test', machine: 'Test Printer', engine: 'orca',
    W: 220, D: 180, H: 200, cx: 110, cy: 90, minX: 0, minY: 0, maxX: 220, maxY: 180,
    rectangle: true, nozzle: 0.4, nozzles: [0.4], minLayer: 0.08, maxLayer: 0.3,
    firmware: 'klipper', maxTemp: 260, proc: 'Basic', fil: 'Test PLA', colors: ['#3366CE'],
    bed: 'High Temp Plate', cap: 4, multi: false,
  }
  const m = {
    printer_model: 'Test Printer', printable_area: ['0x0', '220x0', '220x180', '0x180'], printable_height: '200',
    nozzle_diameter: ['0.4'], use_relative_e_distances: relative ? '1' : '0',
    machine_start_gcode: 'private-start', machine_end_gcode: 'private-end', machine_pause_gcode: 'private-pause',
    before_layer_change_gcode: 'private-layer', printer_notes: 'private-remark', filename_format: 'private-path',
    post_process: ['private-filter'], printer_host: 'private-host', api_token: 'private-token',
  }
  const filament = {
    filament_type: ['PLA'], filament_diameter: ['1.75'], nozzle_temperature_range_low: ['190'],
    nozzle_temperature_range_high: ['240'], nozzle_temperature: ['205'], hot_plate_temp: ['55'],
  }
  const preset = (type, name) => type === 'filament' ? filament : {
    layer_height: name === 'Fine' ? '0.12' : '0.2', initial_layer_print_height: '0.2',
    wall_loops: '2', sparse_infill_density: '15%', enable_support: '0',
  }
  return { get: () => ({ e, m, preset, saved: {}, plist: ['Basic', 'Fine'], flist: ['Test PLA'] }) }
}

function png(n, red) {
  function block(type, bytes) {
    const data = Buffer.alloc(12 + bytes.length)
    data.writeUInt32BE(bytes.length)
    data.write(type, 4)
    bytes.copy(data, 8)
    data.writeUInt32BE(zlib.crc32(data.subarray(4, -4)), 8 + bytes.length)
    return data
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(n)
  header.writeUInt32BE(n, 4)
  header[8] = 8
  header[9] = 2
  const pixels = Buffer.alloc((n * 3 + 1) * n)
  pixels[1] = red
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), block('IHDR', header),
    block('IDAT', zlib.deflateSync(pixels)), block('IEND', Buffer.alloc(0)),
  ])
}

function body(i, role = 'part') {
  return {
    ...cube({}, { x: 45 + i * 19, y: 62 + i * 7, w: 12, h: 8, slot: i % 4 + 1 }),
    name: 'Körper & ' + (i + 1), role, source: 'private-mesh-path',
  }
}
function page(i) {
  return {
    id: 'Test/Printer', plateName: 'Platte <' + (i + 1) + '>', tools: structuredClone(tools),
    settings: { layer_height: '0.2', wall_loops: '3' }, process: 'Basic',
    models: [body(i)], events: [], tower: { x: 140 + i, y: 110 + i }, autoTower: i === 0,
    machine: { zOffset: -0.02, privateField: 'private-machine' }, note: 'private-note', price: 368.72,
  }
}
function complex() {
  const plates = Array.from({ length: 5 }, (_, i) => page(i))
  const first = plates[0].models[0]
  first.group = 'private-assembly'
  first.paint = {
    color: { 0: 3, 1: 2 }, support: { 2: 1 }, seam: { 3: 2 },
    detail: { color: { 1: '48483' } },
  }
  first.ranges = [{ from: 0.4, to: 1.8, settings: { wall_loops: '4' } }]
  for (const role of ['negative', 'modifier', 'block', 'enforce']) {
    const extra = body(0, role)
    extra.group = first.group
    extra.name = role
    if (role === 'modifier') extra.volumeSettings = { sparse_infill_density: '47%' }
    plates[0].models.push(extra)
  }
  plates[1].independent = true
  plates[1].settings = { wall_loops: '5', layer_height: '0.16', outer_wall_speed: '36' }
  plates[1].models[0].group = first.group
  plates[1].models[0].settings = { sparse_infill_density: '37%' }
  plates[1].models[0].heights = [0, 0.16, 8, 0.16]
  plates[1].events = [{ type: 'pause', z: 2.4, tool: 1 }]
  plates[2].events = [{ type: 'tool', z: 3, tool: 4 }]
  plates[3].events = [{ type: 'temp', z: 1.6, temp: 220 }]
  plates[4].models[0].ranges = [{ from: 1, to: 3, settings: { wall_loops: '6' } }]
  for (let [i, p] of plates.entries()) p.pictures = { small: png(128, i), cover: png(512, i) }
  return { current: 2, plates, base: { process: 'Basic', settings: { wall_loops: '3', layer_height: '0.2' } } }
}

test('3MF project · explicit local stock uses per-plate resources, without local machine data', () => {
  const local = { ...page(0), ownMaterials: true }
  local.tools[0].color = '#07546B'
  local.tools[0].overrides.temp = 217
  const other = page(1)
  const { data } = compileProject(catalog(), { plates:[local,other] })
  const file = read3MF(data), files = unzipSync(data)
  assert.equal(file.setup.tools[0].color, tools[0].color)
  assert.equal(file.sheets[0].materialProfile.tools[0].color, '#07546B')
  assert.equal(file.sheets[0].materialProfile.tools[0].overrides.temp, 217)
  assert.equal(file.sheets[1].materialProfile, undefined)
  assert.equal(json(files, manifest).version, 4)
  assert.doesNotMatch(text(files[manifest]), /private-|368\.72|spool/)
  assert.equal((text(files[model]).match(/<basematerials /g)||[]).length,2)
  assert.match(text(files[model]), /#07546B/)
  assert.throws(()=>compileProject(catalog(),{plates:[{...local,ownMaterials:false},other]}),/gemeinsames/)
  assert.throws(()=>compileProject(catalog(),{plates:[{...other,tools:[tools[0]],ownMaterials:true},local]}),/gemeinsames/)
  const bad=json(files,manifest)
  bad.plates[0].materialProfile.tools=[]
  setJSON(files,manifest,bad)
  const fallback=read3MF(zipSync(files))
  assert.equal(fallback.setup,null)
  assert.ok(fallback.warnings.length)
})

test('3MF project · five beds preserve offsets, grouped volumes, masks and independent layer plans', () => {
  const input = complex()
  const { data } = compileProject(catalog(), input)
  const files = unzipSync(data)
  const out = read3MF(data)
  assert.deepEqual(out.warnings, [])
  assert.equal(out.current, 2)
  assert.deepEqual(out.plateNames, input.plates.map(p => p.plateName))
  assert.deepEqual(out.sheets.map(p => p.origin), [[0, 0], [264, 0], [528, 0], [0, -216], [264, -216]])
  assert.deepEqual(out.sheets.map(p => p.events), input.plates.map(p => p.events))
  assert.deepEqual(out.sheets[1].processProfile.settings, input.plates[1].settings)
  assert.equal(out.sheets[2].processProfile, null)
  assert.deepEqual(out.sheets.map(p => p.tower), input.plates.map(p => p.autoTower ? null : p.tower))
  assert.deepEqual(out.setup.settings, input.base.settings)
  assert.deepEqual(out.setup.machine, { zOffset: -0.02 })
  assert.deepEqual(out.setup.tools[0].overrides, { temp: 210 })
  assert.deepEqual(out.colors, tools.map(t => t.color))
  assert.deepEqual(out.parts.map(p => p.role), input.plates.flatMap(p => p.models.map(m => m.role)))
  assert.deepEqual(out.parts.map(p => [...p.points]), input.plates.flatMap(p => p.models.map(m => m.points)))
  assert.equal(out.parts[0].paint.color[0], 3)
  assert.equal(out.parts[0].paint.support[2], 1)
  assert.equal(out.parts[0].paint.seam[3], 2)
  assert.equal(out.parts[0].paint.detail.color[1], '48483')
  assert.deepEqual(out.parts[0].ranges, input.plates[0].models[0].ranges)
  assert.equal(out.parts[2].volumeSettings.sparse_infill_density, '47%')
  assert.deepEqual(out.parts[5].heights, input.plates[1].models[0].heights)
  assert.equal(out.parts[5].settings.sparse_infill_density, '37%')
  assert.equal(out.parts[5].settings.wall_loops, undefined)
  assert.equal(out.parts.at(-1).ranges[0].settings.wall_loops, '6')
  assert.ok(out.parts[0].group)
  assert.ok(out.parts.slice(0, 5).every(m => m.group === out.parts[0].group))
  assert.notEqual(out.parts[0].group, out.parts[5].group)
  assert.equal(out.parts[6].group, null)
  assert.match(text(files[model]), /<basematerials id="\d+">/)
  assert.match(text(files[model]), /pid="\d+" p1="2" paint_color=/)
  assert.equal(text(files[model]).match(/<item /g).length, 5)
  assert.equal(text(files[config]).match(/<plate>/g).length, 5)
  assert.equal(text(files[config]).match(/key="thumbnail_file"/g).length, 5)
  assert.match(text(files['_rels/.rels']), /Metadata\/plate_3\.png/)
  assert.equal(text(files['3D/_rels/3dmodel.model.rels']).match(/<Relationship /g).length, 10)
  for (const [i, sheet] of out.sheets.entries()) assert.deepEqual(Buffer.from(sheet.image), input.plates[i].pictures.small)
  assert.deepEqual(json(files, settings).wipe_tower_x, ['140', '141', '142', '143', '144'])
  assert.equal(json(files, settings).before_layer_change_gcode, 'G92 E0\n')
  assert.match(text(files[commands]), /plate_info id="2"/)
  assert.match(text(files[commands]), /plate_info id="3"/)
  for (const [key, file] of Object.entries(files)) {
    if (!key.endsWith('.png')) assert.doesNotMatch(text(file), /private-|368\.72|M104|machine_start_gcode|post_process/)
  }
})

test('3MF project · stripping the editable manifest leaves standard colors and per-bed vendor data', () => {
  const source = complex()
  const files = unzipSync(compileProject(catalog(), source).data)
  delete files[manifest]
  const out = read3MF(zipSync(files))
  assert.equal(out.setup, null)
  assert.deepEqual(out.plateNames, source.plates.map(p => p.plateName))
  assert.deepEqual(out.parts.map(p => [...p.points]), source.plates.flatMap(p => p.models.map(m => m.points)))
  assert.equal(out.parts[0].paint.color[0], 3)
  assert.equal(out.parts[0].paint.detail.color[1], '48483')
  assert.equal(out.parts[5].settings.wall_loops, '5')
  assert.equal(out.plateSettings[1].wall_loops, '5')
  assert.equal(out.plateSettings[1].layer_height, '0.16')
  assert.equal(out.parts[0].ranges[0].settings.layer_height, '0.2')
  assert.deepEqual(out.sheets.map(p => p.events.length), [0, 1, 1, 0, 0])
  assert.equal(out.sheets[2].events[0].tool, 4)
  assert.deepEqual(out.sheets[4].tower, { x: 144, y: 114 })
  assert.deepEqual(out.parts[5].heights, [0, 0.16, 8, 0.16])
})

test('3MF sharing · geometry keeps names, positions, paint and modifier shapes without private settings', () => {
  const input = complex()
  input.plates[2].settings.invalid = 'private-option'
  assert.throws(() => compileProject(catalog(), input), /Platte <3>/)
  const files = unzipSync(compileProject(catalog(), { ...input, includeProfile: false }).data)
  const out = read3MF(zipSync(files))
  assert.equal(out.current, 2)
  assert.equal(out.setup, null)
  assert.equal(out.parts[1].role, 'negative')
  assert.equal(out.parts[0].paint.color[0], 3)
  assert.equal(out.parts[0].paint.detail.color[1], '48483')
  assert.ok(out.sheets.every(p => !p.processProfile && !p.events.length && !p.tower))
  assert.ok(out.parts.every(m => !m.heights.length && !m.ranges.length && !Object.keys(m.settings).length))
  assert.deepEqual(out.parts.map(p => [...p.points]), input.plates.flatMap(p => p.models.map(m => m.points)))
  for (const [key, bytes] of Object.entries(files)) {
    if (!key.endsWith('.png')) assert.doesNotMatch(text(bytes), /private-|Test Printer|Test PLA|Basic|G92|M104|wall_loops|layer_height|outer_wall_speed|368\.72/)
  }
})

test('3MF profile binding · differently configured linked plates, selected subsets and forced independent values', () => {
  const base = { process: 'Basic', settings: { wall_loops: '3', layer_height: '0.2' } }
  const plates = [page(0), page(1), page(2), page(3)]
  for (let p of plates) p.independent = false
  plates[1].process = 'Fine'
  plates[1].settings = { wall_loops: '4' }
  plates[3].independent = true
  const round = list => read3MF(compileProject(catalog(), { plates: list, base }).data)
  let out = round(plates)
  assert.deepEqual(out.sheets.map(p => p.processProfile?.process), [undefined, 'Fine', undefined, 'Basic'])
  assert.equal(out.sheets[1].processProfile.settings.wall_loops, '4')
  assert.equal(out.plateSettings[1].layer_height, '0.12')
  out = round([plates[1]])
  assert.equal(out.setup.process, 'Basic')
  assert.equal(out.sheets[0].processProfile.process, 'Fine')
  assert.equal(out.plateNames[0], 'Platte <2>')
  assert.deepEqual(out.sheets[0].origin, [0, 0])
})

test('3MF project · single-plate direct export and embedded slicing keep separate metadata', () => {
  const one = page(0)
  one.events = [{ type: 'pause', z: 1.6, tool: 1 }]
  const native = unzipSync(compile(catalog(), one).data)
  assert.equal(native[manifest], undefined)
  assert.match(text(native[commands]), /private-pause/)
  assert.equal(json(native, settings).machine_start_gcode, 'private-start')
  const shared = unzipSync(compile(catalog({ relative: false }), one, { exporting: true }).data)
  assert.equal(json(shared, settings).use_relative_e_distances, '0')
  assert.equal(json(shared, settings).before_layer_change_gcode, undefined)
  const out = read3MF(zipSync(shared))
  assert.deepEqual(out.parts.map(p => [...p.points]), one.models.map(m => m.points))
  assert.deepEqual(out.events, one.events)
  assert.equal(out.tower, null)
  assert.equal(out.sheets[0].name, one.plateName)
})

test('3MF project · legacy version 2 ignores local spool bindings, scripts and account data', () => {
  const job = page(0)
  const files = unzipSync(compile(catalog(), job).data)
  setJSON(files, manifest, {
    ...job, version: 2, tools, matrix: null, tower: { x: 140, y: 120, host: 'private-host' },
    settings: { machine_start_gcode: 'private-code', wall_loops: '4', arbitrary: 'private-string' },
    events: [{ type: 'pause', z: 1, tool: 1 }, { type: 'custom', code: 'private-code' }],
    models: [{ name: 'Alt', slot: 1, paint: { color: { 1: 2 } } }],
  })
  const out = read3MF(zipSync(files))
  assert.equal(out.parts[0].name, 'Alt')
  assert.equal(out.parts[0].paint.color[1], 2)
  assert.deepEqual(out.tower, { x: 140, y: 120 })
  assert.deepEqual(out.events, [{ type: 'pause', z: 1, tool: 1 }])
  assert.deepEqual(out.setup.settings, { wall_loops: '4' })
  assert.doesNotMatch(JSON.stringify(out), /private-/)
})

test('3MF project · paint stays on emitted faces when a degenerate source face is discarded', () => {
  const p = page(0)
  const m = p.models[0]
  m.points.unshift(...Array(9).fill(45))
  m.paint = { color: { 1: 4 }, seam: { 2: 2 }, detail: { support: { 4: '48483' } } }
  const { data, info } = compileProject(catalog(), { plates: [p] })
  assert.equal(info[0].invalid, 1)
  const fresh = read3MF(data).parts[0]
  assert.equal(fresh.paint.color[0], 4)
  assert.equal(fresh.paint.seam[1], 2)
  assert.equal(fresh.paint.detail.support[3], '48483')
})

test('3MF project · custom round, centered print surfaces do not get normalized twice', () => {
  const p = page(0)
  p.machine = { size: { width: 180, depth: 180, height: 190, origin: 'center', kind: 'circle' } }
  p.models = [cube({}, { x: 0, y: 0 })]
  p.tools = p.tools.slice(0, 1)
  p.tower = null
  const out = read3MF(compileProject(catalog({ custom: true }), { plates: [p, structuredClone(p)] }).data)
  assert.deepEqual(out.setup.machine, p.machine)
  assert.deepEqual(out.sheets[1].origin, [216, 0])
  assert.deepEqual([...out.parts[1].points], p.models[0].points)
})

test('3MF project · unsafe mixed hardware, malformed slots and invalid actions are rejected before writing', () => {
  const write = plates => compileProject(catalog(), { plates })
  assert.throws(() => write([]), /Platten/)
  assert.throws(() => write(Array(201).fill(page(0))), /Platten/)
  assert.throws(() => write([page(0), { ...page(1), models: [] }]), /Platte <2>/)
  assert.throws(() => write([page(0), { ...page(1), tools: [tools[0]] }]), /gemeinsames/)
  assert.throws(() => write([{ ...page(0), models: [body(0, 'modifier')] }]), /Modifikator/)
  assert.throws(() => write([{ ...page(0), events: [{ z: 1, type: 'custom' }] }]), /Aktion/)
  assert.throws(() => write([{ ...page(0), events: [{ z: 1, type: 'tool', tool: 5 }] }]), /Farbwechsel/)
  assert.throws(() => write([{ ...page(0), events: [{ z: 1, type: 'temp', temp: 300 }] }]), /Temperaturstufe/)
  assert.deepEqual(plateEvents([{ z: 1, type: 'tool', tool: 33 }, { z: 1, type: 'temp', temp: 900 }]), [])
})

const markup = (key, value) => '<metadata key="' + key + '" value="' + value + '"/>'
const xmlPlate = (id, instance) => '<plate>' + markup('plater_id', id) + markup('plater_name', 'Teil ' + id) +
  '<model_instance>' + markup('object_id', 4) + markup('instance_id', instance) + '</model_instance></plate>'
const tri = '<mesh><vertices><vertex x="0" y="0" z="0"/><vertex x="1" y="0" z="0"/><vertex x="0" y="2" z="0"/></vertices>' +
  '<triangles><triangle v1="0" v2="1" v3="2"/></triangles></mesh>'
const mini = (extra = '', body = tri) => '<model ' + extra + '><resources><object id="1">' + body +
  '</object></resources><build><item objectid="1"/></build></model>'
function foreign({ local = false, dimensions = true } = {}) {
  const ref = (x, y) => '<item objectid="4" transform="1 0 0 0 1 0 0 0 1 ' + x + ' ' + y + ' 0"/>'
  const inner = '<component p:path="/3D/Objects/part.model" objectid="1"/>'
  const head = 'xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06" requiredextensions="p"'
  const sheet = (id, type, tool, z) => '<plate><plate_info id="' + id + '"/><layer type="' + type +
    '" extruder="' + tool + '" top_z="' + z + '" extra="unsafe-action" gcode="unsafe-action"/></plate>'
  return {
    [model]: '<model ' + head + '><resources><object id="4"><components>' + inner +
      '</components></object></resources><build>' + ref(26, local ? 30 : -186) +
      ref(22, 42) + ref(local ? 61 : 325, 50) + '</build></model>',
    '3D/Objects/part.model': mini(),
    [config]: '<config>' + xmlPlate(3, 0) + xmlPlate(1, 1) + xmlPlate(2, 2) + '</config>',
    [settings]: JSON.stringify({
      printable_area: dimensions ? ['0x0', '220x0', '220x180', '0x180'] : null,
      printer_model: 'Test', machine_pause_gcode: 'unsafe-action',
    }),
    [commands]: '<custom_gcodes_per_layer>' + sheet(2, 2, 4, 1.8) + sheet(3, 1, 0, 3.2) + sheet(1, 4, 1, 1) + '</custom_gcodes_per_layer>',
  }
}

test('3MF exchange · repeated external components follow plate ids and zero-based instance numbers', () => {
  for (const local of [false, true]) {
    const out = read3MF(archive(foreign({ local })))
    assert.deepEqual(out.plateNames, ['Teil 1', 'Teil 2', 'Teil 3'])
    assert.deepEqual(out.parts.map(m => m.plate), [2, 0, 1])
    assert.deepEqual(out.parts.map(m => [...m.points.slice(0, 3)]), [[26, 30, 0], [22, 42, 0], [61, 50, 0]])
    assert.deepEqual(out.sheets.map(s => s.events), [[], [{ type: 'tool', z: 1.8, tool: 4 }], [{ type: 'pause', z: 3.2, tool: 1 }]])
    assert.ok(out.warnings.some(w => w.includes('Befehle')))
    assert.doesNotMatch(JSON.stringify(out), /unsafe-action/)
  }
  const unknown = read3MF(archive(foreign({ dimensions: false })))
  assert.equal(unknown.parts[0].points[1], -186)
  assert.ok(unknown.warnings.some(w => w.includes('Bettmaße')))
  const bed = projectBed('-120x-85;120x-85;120x85;-120x85')
  assert.deepEqual(gridOrigin(5, 6, bed), [576, -204])
  assert.equal(projectBed(['0x0', '90x0', 'NaN']), null)
})

test('3MF exchange · invalid mappings, external targets, missing references and XML declarations fail safely', () => {
  const source = foreign()
  const check = (key, value, pattern) => assert.throws(() => read3MF(archive({ ...source, [key]: value })), pattern)
  check(config, '<config>' + xmlPlate(1, 1) + xmlPlate(2, 1) + '</config>', /mehreren Platten/)
  check(config, '<config>' + xmlPlate(1, 1) + xmlPlate(1, 2) + '</config>', /Plattennummer/)
  check(model, source[model].replace('/3D/Objects/part.model', 'https://example.invalid/part.model'), /Externe/)
  check(model, source[model].replace('/3D/Objects/part.model', '../../part.model'), /Pfad/)
  check(model, source[model].replace('part.model', 'missing.model'), /Komponente fehlt/)
  check(model, '<!DOCTYPE model SYSTEM "file:///unused">' + source[model], /XML/)
  check(model, mini().replace('<object id="1">', '<object id="1"></object><object id="1">'), /Objektnummer/)
  check(model, mini('unit="unsupported"'), /Maßeinheit/)
  check(model, mini().replace('x="1"', 'x="1e300"'), /Koordinaten/)
  check('3d/3dmodel.MODEL', mini(), /Mehrdeutige/)
})

test('3MF integrity · detect parseable byte damage, malformed offsets, truncation and stale manifests', () => {
  const data = zipSync({ [model]: encode(mini()) }, { level: 0 })
  const broken = Buffer.from(data)
  const point = broken.indexOf('x="1"')
  assert.ok(point > 0)
  broken[point + 3] = 50
  assert.throws(() => read3MF(broken), /beschädigt/)
  assert.throws(() => read3MF(data.subarray(0, data.length - 4)), /unvollständig/)
  const invalid = Buffer.from(data)
  invalid.writeUInt32LE(0x7fffffff, invalid.length - 6)
  assert.throws(() => read3MF(invalid), /beschädigt/)
  const files = unzipSync(compileProject(catalog(), { plates: [page(0), page(1)] }).data)
  const stale = json(files, manifest)
  stale.plates[0].parts[0].assembly = 987654
  setJSON(files, manifest, stale)
  let result = read3MF(zipSync(files))
  assert.equal(result.setup, null)
  assert.equal(result.parts.length, 2)
  assert.ok(result.warnings.some(w => w.includes('Geometrie')))
  files[manifest] = encode('{invalid')
  result = read3MF(zipSync(files))
  assert.equal(result.setup, null)
  assert.equal(result.parts.length, 2)
  assert.ok(result.warnings.some(w => w.includes('unvollständig')))
})

test('3MF integrity · a corrupt, unused part does not prevent browsing a toolpath or editing geometry', () => {
  const key = 'Metadata/plate_1.gcode'
  const valid = zipSync({ [model]: encode(mini()), [key]: encode(';toolpath for preview') }, { level: 0 })
  const brokenModel = Buffer.from(valid)
  brokenModel[brokenModel.indexOf('x="1"') + 3] = 50
  assert.equal(packetIndex(brokenModel).pages[0].plate, 1)
  assert.equal(readProgram(brokenModel, key), ';toolpath for preview')
  assert.throws(() => read3MF(brokenModel), /beschädigt/)
  const brokenCode = Buffer.from(valid)
  brokenCode[brokenCode.indexOf('toolpath')] = 88
  assert.throws(() => readProgram(brokenCode, key), /beschädigt/)
  assert.equal(read3MF(brokenCode).parts.length, 1)
})

test('3MF extensions · unknown optional data is ignored, recommended features reported, required ones rejected', () => {
  const ext = 'xmlns:x="https://example.invalid/invented"'
  const read = value => read3MF(archive({ [model]: value }))
  const optional = read(mini(ext, '<x:object id="19"><x:vertex x="NaN"/></x:object>' + tri))
  assert.equal(optional.parts.length, 1)
  assert.deepEqual(optional.recommended, [])
  const recommended = read(mini(ext + ' recommendedextensions="x"'))
  assert.deepEqual(recommended.recommended, ['x'])
  assert.throws(() => read(mini(ext + ' requiredextensions="x"')), /Erforderliche 3MF-Erweiterung/)
  const adapted = mini('xmlns:c="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"').replace(/<(\/?)([a-z]+)(?=\s|>)/g, '<$1c:$2')
  assert.equal(read(adapted).parts.length, 1)
})

test('3MF extensions · required material colors and unsupported gradients do not get silently confused', () => {
  const head = 'xmlns:m="http://schemas.microsoft.com/3dmanufacturing/material/2015/02" requiredextensions="m"'
  const colors = '<m:colorgroup id="9"><m:color color="#f0a000"/><m:color color="#0033DD"/></m:colorgroup>'
  const doc = mini(head).replace('<object id="1">', colors + '<object id="1" pid="9" pindex="0">')
    .replace('v1="0"', 'v1="0" p1="1"')
  const read = value => read3MF(archive({ [model]: value }))
  const result = read(doc)
  assert.deepEqual(result.colors, ['#F0A000', '#0033DD'])
  assert.equal(result.parts[0].paint.color[0], 2)
  assert.throws(() => read(doc.replace('p1="1"', 'p1="1" p2="0" p3="1"')), /Farbverläufe/)
  assert.throws(() => read(doc.replace('<resources>', '<resources><m:texture2d id="12"/>')), /Erforderliche 3MF-Erweiterung/)
})

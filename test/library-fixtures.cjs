'use strict'
// Entirely synthetic, self-contained profiles. No printer or local inventory.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { cube } = require('../tools/matrix.cjs')
const { packProject } = require('../core/archive.mjs')

const source = { personal: false, nozzle: 0.4, materials: ['PLA', 'PETG'] }
function model(name = 'Bauteil', x = 60, y = 55, w = 42, d = 24, h = 8, slot = 1) {
 return {
  name, slot, points: new Float32Array(cube({}, { x: 0, y: 0, w, d, h }).points),
  position: [x,y,0], rotation: [0,0,0], scale: [1,1,1], role: 'part', printable: true,
  paint: { color: {}, support: {}, seam: {} }, settings: {}, volumeSettings: {}, ranges: [], heights: [],
 }
}
function profile() {
 return {
  id: 'Printer/Test 0.4', nozzle: 0.4, engine: 'cp', proc: 'Standard', cap: 4, fil: 'Test PLA',
  materials: [{ name: 'Test PLA', type: 'PLA' }, { name: 'Test PETG', type: 'PETG' }],
  filaments: ['Test PLA','Test PETG'], processes: [{name:'Standard'}, {name:'Detail'}], machineData: {},
  minLayer: 0.08, maxLayer: 0.32, W: 180, D: 155, H: 190, cx: 90, cy: 77.5,
  minX: 0, minY: 0, maxX: 180, maxY: 155, rectangle: true,
 }
}
function document() {
 const main = model('Halter'), other = model('Lasche', 105, 80, 14, 62, 6, 2)
 const hole = model('Kanal', 59, 49, 8, 8, 15)
 hole.role = 'negative'
 main.group = hole.group = 'LOCAL_GROUP'
 main.paint.color[3] = 2
 main.paint.support[4] = 1
 main.paint.seam[2] = 2
 main.settings = { wall_loops: '4', start_gcode: 'LOCAL_START', setting: 'LOCAL_SETTING' }
 main.ranges = [{ from: 1, to: 5, settings: { wall_loops: '3' } }]
 main.heights = [0,.16, 5,.24]
 return {
  name: 'Gehäuse für Lüfter', current: 0,
  setup: {
   id: profile().id, process: 'Standard', bed: 'Textured PEI Plate', intent: 'standard',
   preset: 'LOCAL_PRESET', processUid: 'LOCAL_UID',
   settings: { layer_height: '0.2', wall_loops: '3', post_process: 'LOCAL_CMD', host: 'LOCAL_HOST' },
   machine: { feed: 120, size: { width: 999 }, keepOut: [{ x: 23, y: 20 }], operation: { maxTemp: 275 }, sequence: 'LOCAL_SEQUENCE' },
   tools: ['#1483D9', '#D98C14'].map((color, i) => ({
    color, material: profile().filaments[i], overrides: { temp: 203, price: 339.27, password: 'LOCAL_PASS' },
    spool: 'LOCAL_SPOOL', profile: 'LOCAL_SPOOL_PROFILE',
   })),
   matrix: [0, 130, 117, 0],
  },
  plates: [{
   name: 'Halter und Lasche', note: 'PLATE_NOTE', models: [main,hole,other],
   events: [{ type: 'tool', z: 2, tool: 2 }, { type: 'pause', z: 4 }, { type: 'temp', z: 6, temp: 215 }],
   tower: { x: 123, y: 96 },
   processProfile: { process: 'Detail', settings: { wall_loops: '5' }, processUid: 'LOCAL_UID', intent: 'detail' },
  }],
 }
}
function request(doc = document(), values = {}) {
 return {
  op: 'capture', title: 'Ersatzhalter', kind: 'selection', tags: ['Werkstatt','M4'], star: true,
  notes: 'ITEM_NOTE', label: 'VERSION_NOTE', source, data: packProject(doc, 1), ...values,
 }
}
function folder(t) {
 const base = path.resolve(process.env.TEST_HOME || os.tmpdir())
 fs.mkdirSync(base, {recursive:true})
 const home = fs.mkdtempSync(path.join(base, 'library-test-'))
 t.after(() => {
  assert.equal(path.dirname(home), base)
  assert.ok(path.basename(home).startsWith('library-test-'))
  fs.rmSync(home, {recursive:true, force:true})
 })
 return home
}
module.exports = { source, model, profile, document, request, folder }

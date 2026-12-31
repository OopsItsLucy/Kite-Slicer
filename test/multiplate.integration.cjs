'use strict'
// Explicit offline integration suite. Uses only synthetic solids and stock
// presets. Run with node --test test/multiplate.integration.cjs once the
// local profile pack and both platform-specific engines are available.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { init } = require('../core/catalog.cjs')
const { cube } = require('../tools/matrix.cjs')
const { compileProject } = require('../core/project.cjs')
const { runCLI, slice } = require('../core/native.cjs')
const { packetIndex, read3MF } = require('../core/three-mf.mjs')

const catalog = init({ base: path.join(__dirname, 'stock-only') })
const colors = ['#3366CE', '#ED8337', '#72C16A', '#D7397A']
const names = ['Links', 'Rechts', 'Unten']
const fixtures = [
  ['Prusa/Prusa MK4 0.4 nozzle', 1],
  ['Creality/Creality K1_CFS-C 0.4 nozzle', 1],
  ['Creality/Creality K1_CFS-C 0.4 nozzle', 4],
]
function checkGeometry(doc, input) {
  assert.deepEqual(doc.plateNames, names)
  assert.deepEqual(doc.sheets.map(p => p.events.length), [0, 0, 1])
  assert.deepEqual(doc.parts.map(p => p.plate), [0, 1, 2])
  doc.parts.forEach((m, i) => {
    const source = input[i].models[0]
    assert.equal(m.slot, source.slot)
    for (let k = 0; k < m.points.length; k += 3) {
      // A native engine is free to reorder faces and vertices.
      const point = m.points.slice(k, k + 3)
      assert.ok(source.points.some((_, j) => j % 3 === 0 && point.every((x, d) => Math.abs(x - source.points[j + d]) < 0.001)))
    }
  })
}
for (const [id, count] of fixtures) {
  test('3MF native · ' + id + ' · ' + count + ' material(s)', { timeout: 180000 }, async () => {
    const e = catalog.meta(id)
    assert.ok(!e.personal && !e.block)
    const tools = colors.slice(0, count).map(color => ({ color, material: e.fil }))
    const plates = names.map((plateName, i) => ({
      id, plateName, tools,
      models: [{ ...cube(e, { x: e.cx + 6 * i, y: e.cy - 3 * i, h: 3, slot: i % count + 1 }), role: 'part' }],
      settings: i === 1 ? { wall_loops: '4', layer_height: '0.16' } : { layer_height: '0.2' },
      events: i === 2 ? [{ z: 1.6, type: 'pause', tool: 1 }] : [],
    }))
    const archive = compileProject(catalog, { current: 1, plates }).data
    const doc = read3MF(archive)
    assert.equal(doc.current, 1)
    checkGeometry(doc, plates)
    const parent = process.env.TEST_HOME || os.tmpdir()
    fs.mkdirSync(parent, { recursive: true })
    const dir = fs.mkdtempSync(path.join(parent, 'plate-exchange-'))
    try {
      fs.writeFileSync(path.join(dir, 'input.3mf'), archive)
      // Direct compatibility check. These paths are inspected locally only.
      await runCLI(e.engine, dir, { packet: true, timeout: 60000 })
      const outputs = names.map((_, i) => fs.readFileSync(path.join(dir, 'plate_' + (i + 1) + '.gcode'), 'utf8'))
      const heights = outputs.map(code => +code.match(/; total layer number: *(\d+)/)?.[1])
      assert.ok(heights[0] > 0 && heights[1] > heights[0] && heights[0] === heights[2])
      assert.deepEqual(outputs.map(code => code.includes(';PAUSE_PRINT')), [false, false, true])
      if (count > 1) outputs.forEach((code, i) => assert.match(code, new RegExp('^T' + i + '\\b', 'm')))
      if (e.engine === 'orca') {
        const returned = fs.readFileSync(path.join(dir, 'job.gcode.3mf'))
        assert.deepEqual(packetIndex(returned).pages.map(p => p.label), names)
        checkGeometry(read3MF(returned), plates)
      }
      // The app always slices again with its own local printer template.
      const last = doc.sheets[2]
      const fresh = await slice(catalog, {
        ...doc.setup, ...last.processProfile,
        models: doc.parts.filter(p => p.plate === 2), events: last.events, tower: last.tower,
      }, { parent: dir, timeout: 60000 })
      assert.ok(fresh.stats.layers > 0)
      assert.match(fresh.code, /^;PAUSE_PRINT/m)
      const pause = fresh.ctx.a.machine_pause_gcode
      assert.ok(pause && fresh.code.split(/^;PAUSE_PRINT/m)[1].includes(pause.trim()))
    } finally {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
    }
  })
}

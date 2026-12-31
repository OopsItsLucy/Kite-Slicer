'use strict'
// End-to-end test. Actual extruded volume per mm, temperature and peak
// volume rate are measured inside each part, well away from the purge tower.
const test = require('node:test')
const assert = require('node:assert/strict')
const { init } = require('../core/catalog.cjs')
const { slice } = require('../core/native.cjs')
const { BoxGeometry } = require('../lib/three.js')
const { STRIDE, attr } = require('../core/motion.mjs')
const source = init()
const profiles = [
  'BBL/Bambu Lab A1 0.4 nozzle',
  'Prusa/Prusa MK4 MMU3 0.4 nozzle',
  'Anycubic/Anycubic Kobra 3 0.4 nozzle',
  'Creality/Creality K1_CFS-C 0.4 nozzle',
]
const values = [0.93, 0.98, 1.02, 1.05]
const colors = ['#323331', '#EEEEEE', '#3344CC', '#E84510']
function measurement(parsed, m, n, y) {
  const a = Array.from({ length: n }, () => ({
    flow: [],
    temps: new Set(),
    tools: new Set(),
    vol: [],
    layers: new Set(),
  }))
  for (const chunk of parsed.chunks)
    for (let k = 0; k < chunk.length; k += STRIDE) {
      const role = chunk[k + attr.role]
      if (role !== 1 || chunk[k + 2] < 0.3) continue
      const dx = chunk[k] - chunk[k + attr.X],
        dy = chunk[k + 1] - chunk[k + attr.Y],
        len = Math.hypot(dx, dy)
      if (len < 5 || Math.abs(chunk[k + 1] - y) > 9) continue
      const x = (chunk[k] + chunk[k + attr.X]) * 0.5,
        i = Math.round((x - m.cx) / 26 + (n - 1) / 2)
      if (!a[i]) continue
      const row = a[i]
      row.flow.push(chunk[k + attr.flow] / chunk[k + attr.speed])
      row.temps.add(chunk[k + attr.temp])
      row.tools.add(chunk[k + attr.tool])
      row.vol.push(chunk[k + attr.flow])
      row.layers.add(chunk[k + 2])
    }
  return a.map((row) => ({
    median: row.flow.sort((x, y) => x - y)[row.flow.length >> 1],
    count: row.flow.length,
    temps: [...row.temps],
    tools: [...row.tools],
    max: Math.max(...row.vol),
  }))
}
async function probe(m, mode) {
  const y = m.purgeToTower ? Math.round(m.cy * 0.43) : m.cy
  const tools = colors.map((color, i) => {
    const temp = 212 + 3 * i
    const overrides = {
      flow: mode === 'flow' ? values[i] : 1,
      ...(mode === 'heat' ? { temp, firstTemp: temp, volumetric: 3 + i } : {}),
    }
    return { material: m.fil, color, overrides }
  })
  const models = tools.map((t, i) => {
    const g = new BoxGeometry(16, 14, 1.6).toNonIndexed().translate(m.cx + (i - 1.5) * 26, y, 0.8)
    return { name: 'Teil ' + (i + 1), points: g.attributes.position.array, slot: i + 1 }
  })
  const settings = {
    enable_prime_tower: 1,
    brim_type: 'no_brim',
    skirt_loops: 0,
    wall_loops: 2,
    print_sequence: 'by layer',
    top_shell_layers: 3,
    bottom_shell_layers: 2,
  }
  const job = { id: m.id, process: m.proc, tools, bed: m.bed, models, settings, autoTower: true }
  const out = await slice(source, job, { geometry: true, background: true })
  assert.deepEqual(out.parsed.stats.used.slice().sort(), [0, 1, 2, 3])
  assert.ok(out.parsed.stats.changes >= 3)
  if (m.engine === 'orca') {
    assert.deepEqual(out.ctx.a.filament_self_index, ['1', '2', '3', '4'])
    assert.equal(out.ctx.a.filament_extruder_variant.length, 4)
  }
  return measurement(out.parsed, m, 4, y)
}
for (const id of profiles)
  test('tool settings in generated paths · ' + id, async () => {
    const m = source.meta(id)
    const control = await probe(m, 'base')
    const flow = await probe(m, 'flow')
    const heat = await probe(m, 'heat')
    for (let i = 0; i < 4; i++) {
      for (const sample of [control, flow, heat]) {
        assert.deepEqual(sample[i].tools, [i])
        assert.ok(sample[i].count > 8)
        assert.ok(sample[i].median > 0)
      }
      assert.ok(
        Math.abs(flow[i].median / control[i].median / values[i] - 1) < 0.001,
        'flow at slot ' + (i + 1)
      )
      assert.deepEqual(heat[i].temps, [212 + 3 * i])
      assert.ok(Math.abs(heat[i].max - (3 + i)) < 0.08, 'rate at slot ' + (i + 1))
    }
  })

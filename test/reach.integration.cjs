'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os')
const { init } = require('../core/catalog.cjs')
const { slice } = require('../core/native.cjs')
const { parseMotion } = require('../core/motion.mjs')
const { printBadge } = require('../core/kite-sample.mjs')
const { feedCurves, reachPlan, reachAt, reachCSV } = require('../core/reach.mjs')
const catalog = init({ base: path.join(__dirname, 'stock-only') })
const parent = process.env.TEST_HOME || os.tmpdir()
fs.mkdirSync(parent, { recursive: true })
const colors = ['#283247', '#53E4BA', '#9C81FA', '#FFAB54']
for (const [id, n] of [
  ['Creality/Creality K1_CFS-C 0.4 nozzle', 4],
  ['BBL/Bambu Lab A1 0.4 nozzle', 4],
  ['Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle', 1],
]) {
  test('Badge and spool projection · ' + id, { timeout: 110000 }, async () => {
    const e = catalog.meta(id),
      tools = colors.slice(0, n).map((color) => ({ material: e.fil, color, overrides: {} }))
    const models = printBadge({ x: n > 1 ? e.cx + 53 : e.cx, y: n > 1 ? e.cy - 50 : e.cy, slots: n })
    const settings = {
      ...(n > 1 ? { enable_prime_tower: 1 } : {}),
      brim_type: 'no_brim',
      skirt_loops: 0,
      wall_loops: 2,
      print_sequence: 'by layer',
      top_shell_layers: 3,
      bottom_shell_layers: 2,
    }
    const out = await slice(
      catalog,
      { id, process: e.proc, tools, bed: e.bed, models, settings, autoTower: true },
      { parent, background: true }
    )
    const p = { ...parseMotion(out.code, { layerFlow: true }), tools }
    const g = feedCurves(p)
    assert.equal(g.length, n)
    assert.equal(p.stats.grams.length, n)
    assert.ok(p.layers.length >= 17)
    for (const [i, group] of g.entries()) {
      assert.equal(group.mass, p.stats.grams[i])
      assert.ok(group.mass > 0)
      assert.ok(group.points.length > 1)
      assert.equal(group.untracked, 0)
      assert.equal(reachAt(group, p.layers.length - 1), group.mass)
      const q = reachPlan(group, group.mass * 0.6, 10)
      assert.equal(q.situation, 'short')
      assert.ok(q.risk.i <= q.empty.i)
      assert.ok(reachAt(group, q.risk.i - 1) <= q.available)
      assert.ok(reachAt(group, q.risk.i) > q.available)
      assert.equal(reachCSV(group, q).trim().split('\r\n').length, 1 + group.points.length)
      assert.equal(reachPlan(group, group.mass * 1.1, 10).situation, 'enough')
    }
  })
}

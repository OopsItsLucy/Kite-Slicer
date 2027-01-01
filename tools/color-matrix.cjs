'use strict'
// End-to-end local test. No network, printer commands or exported G-code.
const fs = require('node:fs'),
  path = require('node:path')
const { init } = require('../core/catalog.cjs')
const { slice } = require('../core/native.cjs')
const { parseMotion } = require('../core/motion.mjs')
const { inspectSteps, checkStepContacts, stepPlan, stepProof } = require('../core/color-steps.mjs')
const { printBadge } = require('../core/kite-sample.mjs')
const { towerPosition, towerSize, planBed, rect, box, corners } = require('../core/bed.mjs')
const { extent } = require('../core/inspect.mjs')
const { effective } = require('../core/options.mjs')
const catalog = init({ base: path.join(__dirname, 'stock-only') })
const colors = ['#283247', '#53E4BA', '#9C81FA', '#FFAB54']
const manualId = 'Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle'
const flag = (name) => process.argv.find((s) => s.startsWith(name + '='))?.slice(name.length + 1)
const target = flag('--report')
if (target && fs.existsSync(target)) throw Error('Use a new report path.')
const filter = (flag('--match') || '').toLowerCase()
const keys = []
for (const row of catalog.catalog) {
  if (row.personal || row.block || !row.id.toLowerCase().includes(filter)) continue
  if (row.id === manualId) {
    for (const proc of catalog.meta(row.id).processes) keys.push({ id: row.id, process: proc.name, count: 1 })
  } else if (row.cap >= 4 && row.nozzle === 0.4)
    keys.push({ id: row.id, process: catalog.meta(row.id).proc, count: 4 })
}
function sample(e, count, profile) {
  const models = printBadge({ x: e.cx, y: e.cy, slots: count })
  if (count === 1) return models
  const bounds = models.map((m) => extent(m.points))
  const all = box(bounds.flatMap(corners))
  let reserved = []
  if (String(profile.enable_prime_tower) !== '0') {
    const dim = towerSize(e, 4, profile, { colors, slots: [1, 2, 3, 4] })
    const pt = towerPosition(e, 4, dim, bounds)
    reserved = [rect(pt.x + dim.dx, pt.y + dim.dy, dim.w, dim.d)]
  }
  const spot = planBed(e, [{ id: 'sample', w: all.w, d: all.d }], {
    n: count,
    reserved,
    gap: 6,
    rotate: false,
  }).arranged[0]
  if (!spot) throw Error('No safe tower placement for the test fixture.')
  for (const m of models)
    for (let k = 0; k < m.points.length; k += 3) {
      m.points[k] += spot.minX - all.minX
      m.points[k + 1] += spot.minY - all.minY
    }
  return models
}
async function runCase(row) {
  const { id, process, count } = row
  const e = catalog.meta(id),
    profile = effective(e, process)
  const tools = colors.slice(0, count).map((color) => ({ material: e.fil, color, overrides: {} }))
  const source = sample(e, count, profile)
  const layout = inspectSteps(source, {
    count,
    first: +profile.initial_layer_print_height,
    layer: +profile.layer_height,
  })
  await checkStepContacts(source, layout)
  const results = {}
  for (let mode of count === 1 ? ['original', 'steps'] : ['original', 'skin', 'steps']) {
    try {
      const plan = stepPlan(source, layout, { mode, cover: Math.min(2, layout.maxLayers) })
      const job = {
        id,
        process,
        tools,
        bed: e.bed,
        models: plan.models,
        settings: {},
        events: plan.events,
        autoTower: true,
      }
      const out = await slice(catalog, job, { background: true, objectTools: true, timeout: 99000 })
      const parsed = out.parsed || parseMotion(out.code, { geometry: false, objectTools: true })
      const paths = parsed.layers.map((row) => [row.z, ...(row.objectTools || [])])
      const proof = stepProof(plan, {
        stats: { ...parsed.stats, layerCount: parsed.layers.length },
        pauses: parsed.stats.events.filter((x) => x.type === 'pause'),
        paths,
      })
      results[mode] = { ...proof, tower: proof.tower == null ? null : +proof.tower.toFixed(3) }
    } catch (e) {
      results[mode] = { error: e.message.slice(0, 240) }
    }
  }
  return results
}
;(async () => {
  if (!keys.length) throw Error('No cases matched.')
  let failed = 0,
    slices = 0,
    passed = 0
  for (const [index, row] of keys.entries()) {
    let r
    try {
      r = await runCase(row)
    } catch (e) {
      r = { setup: { error: e.message } }
    }
    const bad = Object.values(r).filter((v) => v.error)
    if (bad.length) failed++
    slices += Object.keys(r).length
    passed += Object.keys(r).length - bad.length
    console.log(index + 1 + '/' + keys.length, row.id, bad.length ? 'FAILED ' + bad[0].error : 'OK')
    if (target) fs.appendFileSync(target, JSON.stringify({ ...row, results: r }) + '\n')
  }
  console.log(
    'Passed ' +
      passed +
      '/' +
      slices +
      ' checks on ' +
      (keys.length - failed) +
      '/' +
      keys.length +
      ' profile cases.'
  )
  if (failed) process.exitCode = 1
})().catch((err) => {
  console.error(err.message)
  process.exitCode = 1
})

'use strict'
// A comparison job goes through the same native worker as a normal plate.
// The second calculation is reconstructed only from the exported 3MF.
const fs = require('node:fs')
const path = require('node:path')
const A = require('node:assert/strict')
const { init } = require('../core/catalog.cjs')
const { slice } = require('../core/native.cjs')
const { parseMotion } = require('../core/motion.mjs')
const {
  sourceExample,
  prepareBench,
  benchResult,
  projectFor,
  benchFamily,
} = require('../core/printer-bench.mjs')
const { compileProject } = require('../core/project.cjs')
const { read3MF } = require('../core/three-mf.mjs')
const { reviewQueued } = require('../core/output-review.cjs')
const round = (x) => Math.round(x * 1e5) / 1e5

async function inspect(catalog, job, plan) {
  const out = await slice(catalog, job, { geometry: false, background: true, timeout: 65000 })
  const parsed = out.parsed || parseMotion(out.code, { geometry: false })
  const s = parsed.stats
  A.ok(s.firstPrint)
  A.ok(!reviewQueued(out.code, catalog.get(job.id).e).issue)
  const result = benchResult(plan, { stats: { ...s, layerCount: parsed.layers.length } })
  const used = s.used.slice().sort((a, b) => a - b)
  const expected = Array.from({ length: job.tools.length }, (_, i) => i)
  A.deepEqual(used, expected)
  const { fixedHead } = catalog.get(job.id).e
  if (fixedHead != null) {
    A.equal(s.physicalTool, fixedHead)
    A.equal(job.tools.length, 1)
    A.ok(s.extruded[0] > 0 && s.extruded.length === 1)
    A.ok(s.grams[0] > 0 && s.grams.length === 1)
    A.equal(s.changes, 0)
    A.deepEqual([...new Set(Array.from(out.code.matchAll(/^T(\d+)\b/gm), (m) => Number(m[1])))], [fixedHead])
    A.deepEqual(out.ctx.a.filament_map, [String(fixedHead + 1)])
  }
  if (!s.wallBounds) throw Error('Missing walls.')
  return {
    first: result.first,
    layer: result.layer,
    layers: result.layers,
    seconds: result.seconds,
    grams: result.grams,
    towerGrams: result.towerGrams,
    changes: result.changes,
    box: s.wallBounds,
    tools: used.length,
  }
}
async function checkBench(catalog, id, source = 'badge', options = {}) {
  const meta = catalog.meta(id),
    sample = sourceExample(source)
  let plan
  try {
    plan = prepareBench(sample, meta, options)
  } catch (error) {
    return { id, source, options, limit: error.message }
  }
  const { job } = plan
  const first = await inspect(catalog, job, plan)
  const saved = compileProject(catalog, projectFor(plan, 'Kite')).data
  const file = read3MF(saved)
  A.deepEqual(file.warnings, [])
  A.equal(file.parts.length, job.models.length)
  A.equal(file.sheets.length, 1)
  A.equal(file.setup.id, id)
  A.equal(file.setup.process, job.process)
  A.equal(file.setup.bed, job.bed)
  A.deepEqual(file.setup.settings, job.settings)
  A.deepEqual(
    file.setup.tools.map((t) => [t.material, t.color.toUpperCase()]),
    job.tools.map((t) => [t.material, t.color.toUpperCase()])
  )
  if (job.tower) A.deepEqual(file.tower, job.tower)
  let delta = 0
  for (const m of job.models) {
    const copy = file.parts.find((p) => p.name === m.name)
    A.ok(copy)
    A.equal(copy.slot, m.slot)
    A.equal(copy.points.length, m.points.length)
    for (let i = 0; i < copy.points.length; i++)
      delta = Math.max(delta, Math.abs(m.points[i] - copy.points[i]))
  }
  A.ok(delta <= 0.0001, '3MF drift ' + delta + ' mm')
  const next = {
    ...file.setup,
    models: file.parts,
    tower: file.tower,
    events: file.events,
    autoTower: !file.tower,
  }
  const second = await inspect(catalog, next, plan)
  for (const field of ['layers', 'tools', 'changes', 'layer', 'first']) A.equal(first[field], second[field])
  const difference = Math.abs(second.grams - first.grams)
  A.ok(difference <= Math.max(0.03, first.grams * 0.01), 'Mass difference ' + difference)
  const shift = Math.max(...first.box.map((v, i) => Math.abs(second.box[i] - v)))
  A.ok(shift <= 0.05, '3MF wall bounds changed by ' + shift)
  return {
    id,
    source,
    options,
    process: plan.job.process,
    turned: plan.turned,
    material: plan.material,
    ...first,
    drift: round(delta),
    shift: round(shift),
    massDifference: round(difference),
    timeDifference: first.seconds && second.seconds ? Math.abs(first.seconds - second.seconds) : null,
  }
}
async function main() {
  const catalog = init({ base: path.join(__dirname, '..', 'test', 'stock-only') })
  const flag = (name) =>
    process.argv
      .find((s) => s.startsWith('--' + name + '='))
      ?.split('=')
      .slice(1)
      .join('=')
  const needle = String(flag('match') || '').toLowerCase()
  const source = flag('source') || 'badge'
  if (!['cube', 'badge', 'colour'].includes(source)) throw Error('Use cube, badge or colour.')
  const material = flag('material') || 'PLA'
  const diameter = flag('nozzle') || '0.4'
  if (diameter !== 'all' && !(Number(diameter) > 0)) throw Error('Use all or a positive nozzle diameter.')
  const without = (flag('missing') || '').trim().toUpperCase()
  const jobs = catalog.catalog.filter(
    (e) =>
      !e.personal &&
      !e.block &&
      (diameter === 'all' || e.nozzle === Number(diameter)) &&
      e.cap >= (source === 'colour' ? 4 : 1) &&
      e.id.toLowerCase().includes(needle) &&
      (!without || !catalog.meta(e.id).materials.some((m) => benchFamily(m) === without))
  )
  if (!jobs.length) throw Error('No matching profiles.')
  const report = flag('report')
  if (report) fs.writeFileSync(report, '', { flag: 'wx' })
  let n = 0,
    passed = 0,
    blocked = 0,
    failed = 0
  const start = Date.now()
  for (const { id } of jobs) {
    let row
    try {
      row = await checkBench(catalog, id, source, { material })
      if (row.limit) blocked++
      else passed++
    } catch (e) {
      row = { id, source, error: e.message.slice(0, 320) }
      failed++
    }
    n++
    if (report) fs.appendFileSync(report, JSON.stringify(row) + '\n')
    if (!report || row.error) console.log(JSON.stringify(row))
    else if (n % 20 === 0)
      console.log(n, jobs.length, Math.round((Date.now() - start) / 1000) + 's', passed, blocked, failed, id)
  }
  console.log(JSON.stringify({ jobs: n, passed, blocked, failed }))
  if (failed) process.exitCode = 1
}
if (require.main === module)
  main().catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
module.exports = { checkBench }

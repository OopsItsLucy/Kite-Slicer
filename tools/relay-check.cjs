'use strict'
// A local, isolated test with a 52 mm sample. No production files or devices.
// Test the actual pause command from each printer's bundled profile.
const fs = require('node:fs'),
  path = require('node:path')
const { init } = require('../core/catalog.cjs')
const { slice } = require('../core/native.cjs')
const { parseMotion } = require('../core/motion.mjs')
const { gear } = require('../core/shapes.mjs')
const { feedCurves } = require('../core/reach.mjs')
const { planRelay, relayProfile, relayLimit, proveRelay, relayEvidence } = require('../core/spool-relay.mjs')

async function checkRelay(catalog, id, name) {
  const e = catalog.meta(id),
    process = name || e.proc
  const points = gear().map((x, i) => x + [e.cx, e.cy, 0][i % 3])
  const data = {
    id,
    process,
    bed: e.bed,
    settings: {},
    models: [{ slot: 1, name: 'Gear', points }],
    tools: [{ material: e.fil, color: '#DA9369', overrides: {} }],
  }
  const options = { background: true, timeout: 99000, verifyRelay: true }
  async function compute(events) {
    const job = await slice(catalog, { ...data, events }, options)
    const m = job.parsed || parseMotion(job.code, { geometry: false, pause:e.pause, verifyRelay: true })
    return { ...m, pause:e.pause, tools: job.ctx.tools, plate: 'a', stats: { ...m.stats, layerCount: m.layers.length } }
  }
  const preview = await compute([])
  const g = feedCurves(preview)[0]
  const limited = relayLimit(preview, { id: 'a', events: [] })
  const base = { id, process, mass: g.mass, layers: preview.layers.length }
  if (limited) return { ...base, limit: limited }
  try {
    relayProfile(preview, g)
  } catch (error) {
    return { ...base, limit: error.message }
  }
  const plan = planRelay(
    g,
    [0, 1, 2].map(() => ({ stock: g.mass * 0.43 })),
    { reserve: 10, prime: g.mass * 0.02 }
  )
  if (!plan.complete || plan.events.length !== 2) throw Error('Three test spools did not cover the sample')
  const draft = { ...base, planned: plan.steps.slice(1).map((s) => s.from) }
  let tested
  try {
    tested = await compute(plan.events)
  } catch (e) {
    if (/Pausenbefehl|Schichtaktion/.test(e.message)) return { ...draft, limit: e.message }
    throw e
  }
  const result = { stats: tested.stats, relay: relayEvidence(tested) }
  try {
    return { ...draft, verified: proveRelay(preview, plan, result) }
  } catch (e) {
    return { ...draft, limit: e.message, found: result.relay.pauses.slice(0, 8) }
  }
}
async function main() {
  const catalog = init({ base: path.join(__dirname, 'stock-only') })
  const flag = (key) =>
    process.argv
      .find((s) => s.startsWith('--' + key + '='))
      ?.split('=')
      .slice(1)
      .join('=')
  const match = String(flag('match') || '').toLowerCase(),
    report = flag('report')
  const jobs = []
  for (const item of catalog.catalog) {
    if (
      item.personal ||
      !item.passed ||
      item.block ||
      item.nozzle !== 0.4 ||
      !item.id.toLowerCase().includes(match)
    )
      continue
    const p = catalog.meta(item.id)
    for (const name of process.argv.includes('--presets') ? p.processes.map((p) => p.name) : [p.proc])
      jobs.push([item.id, name])
  }
  if (!jobs.length) throw Error('No matches')
  if (report) fs.writeFileSync(report, '', { flag: 'wx' })
  let count = 0,
    proven = 0,
    failed = 0
  const start = Date.now()
  for (const [id, name] of jobs) {
    let row
    try {
      row = await checkRelay(catalog, id, name)
    } catch (e) {
      row = { id, process: name, error: e.message.slice(0, 245) }
      failed++
    }
    if (row.verified) proven++
    if (report) fs.appendFileSync(report, JSON.stringify(row) + '\n')
    count++
    if (!report || row.error) console.log(JSON.stringify(row))
    else if (count % 20 === 0 || count === jobs.length)
      console.log(count, jobs.length, Math.round((Date.now() - start) / 1000) + 's', proven, failed, id)
  }
  console.log(JSON.stringify({ jobs: count, verified: proven, failed, blocked: count - proven - failed }))
  if (failed) process.exitCode = 1
}
if (require.main === module)
  main().catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
module.exports = { checkRelay }

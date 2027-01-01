'use strict'
// Standalone, offline check. This tool cannot connect to a printer and does
// not produce measurement records. Only a person can judge the printed beam.
const fs = require('node:fs')
const path = require('node:path')
const A = require('node:assert/strict')
const { init } = require('../core/catalog.cjs')
const { slice } = require('../core/native.cjs')
const { parseMotion } = require('../core/motion.mjs')
const { supportMap } = require('../core/support.mjs')
const { partProbe } = require('../core/bridge-parts.mjs')
const { sampleSeries, probeJob, sampleProfile, verifySample } = require('../core/bridge-sample.mjs')
const { projectFor } = require('../core/printer-bench.mjs')
const { compileProject } = require('../core/project.cjs')
const { read3MF } = require('../core/three-mf.mjs')

async function proof(catalog, job, plan) {
  const out = await slice(catalog, job, { geometry: true, background: true, timeout: 85000 })
  const parsed = out.parsed || parseMotion(out.code)
  const probe = partProbe(job, { machine: catalog.get(job.id).e })
  const { report } = supportMap(parsed, undefined, probe)
  const data = { stats: parsed.stats, bridgeParts: probe.output(report, parsed, out.code) }
  return verifySample(plan, data, job.models[0].slot)
}
async function check(catalog, id, plan, { process, roundtrip = false, file } = {}) {
  const m = catalog.meta(id)
  A.ok(!m.personal && !m.block)
  const job = await probeJob(m, plan, process || m.proc)
  const result = await proof(catalog, job, plan)
  const row = { id, process: job.process, material: m.fil, angle: plan.angle, ...result }
  if (roundtrip || file) {
    const bytes = compileProject(
      catalog,
      projectFor({ job }, 'Kite · ' + plan.angle + '° · ' + plan.target + ' mm')
    ).data
    const copy = read3MF(bytes)
    A.deepEqual(copy.warnings, [])
    A.equal(copy.setup.settings.bridge_angle, String(plan.angle))
    A.equal(copy.parts.length, 5)
    for (const [i, part] of copy.parts.entries()) {
      A.equal(part.slot, 1)
      A.equal(part.points.length, job.models[i].points.length)
      A.ok(part.points.every((v, k) => Math.abs(job.models[i].points[k] - v) < 0.0001))
    }
    const replay = await proof(
      catalog,
      { ...copy.setup, models: copy.parts, events: copy.events, tower: copy.tower },
      plan
    )
    A.equal(replay.layers, result.layers)
    A.equal(replay.mass, result.mass)
    row.deviation = +Math.max(
      ...result.readings.map((v, i) => Math.abs(v.peak - replay.readings[i].peak))
    ).toFixed(4)
    A.ok(row.deviation <= 0.05)
    if (file) fs.writeFileSync(file, bytes, { flag: 'wx' })
  }
  return row
}
async function run() {
  const catalog = init({ base: path.join(__dirname, '..', 'test', 'stock-only') })
  const flag = (k) =>
    process.argv
      .find((s) => s.startsWith('--' + k + '='))
      ?.split('=')
      .slice(1)
      .join('=')
  const needle = String(flag('match') || '').toLowerCase(),
    report = flag('report'),
    file = flag('file')
  const plan = { target: +(flag('target') ?? 20), step: +(flag('step') ?? 3), angle: +(flag('angle') ?? 46) }
  sampleSeries(plan)
  sampleProfile({}, plan.angle)
  const jobs = catalog.catalog.filter(
    (e) => !e.personal && !e.block && e.nozzle === 0.4 && e.id.toLowerCase().includes(needle)
  )
  A.ok(jobs.length)
  if (file)
    A.ok(jobs.length === 1 && !process.argv.includes('--presets') && file.toLowerCase().endsWith('.3mf'))
  if (report) fs.writeFileSync(report, '', { flag: 'wx' })
  let seen = 0,
    passed = 0
  for (const item of jobs) {
    const meta = catalog.meta(item.id)
    const list = process.argv.includes('--presets') ? meta.processes.map((p) => p.name) : [meta.proc]
    for (const name of list) {
      let row
      try {
        row = await check(catalog, item.id, plan, {
          process: name,
          roundtrip: process.argv.includes('--roundtrip'),
          file,
        })
        passed++
      } catch (err) {
        row = { id: item.id, process: name, error: err.message.slice(0, 200) }
      }
      if (report) fs.appendFileSync(report, JSON.stringify(row) + '\n')
      if (!report || row.error) console.log(JSON.stringify(row))
      if (++seen % 20 === 0) console.log(seen, 'checked', passed, 'passed')
    }
  }
  console.log(JSON.stringify({ seen, passed, limited: seen - passed }))
  if (passed !== seen) process.exitCode = 1
}
if (require.main === module)
  run().catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
module.exports = { proof, check }

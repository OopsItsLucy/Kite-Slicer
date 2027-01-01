'use strict'
// A comparison with no device connection. A neutral outcome is expected for
// profiles where the original bridge is as good as the proposed directions.
const fs = require('node:fs')
const path = require('node:path')
const A = require('node:assert/strict')
const { init } = require('../core/catalog.cjs')
const { slice } = require('../core/native.cjs')
const { parseMotion } = require('../core/motion.mjs')
const { supportMap } = require('../core/support.mjs')
const {
  bridgeProbe,
  bridgeOutput,
  bridgeIssue,
  suggestions,
  refineAngles,
  compareBridge,
  bestBridge,
} = require('../core/bridge-axis.mjs')
const { bridgeExample, bridgeExamples, sampleSettings } = require('../core/bridge-example.mjs')
async function measure(catalog, job, scan) {
  const result = await slice(catalog, job, { geometry: true, background: true, timeout: 85000 })
  const parsed = result.parsed || parseMotion(result.code)
  const probe = bridgeProbe({ scan })
  const { report } = supportMap(parsed, undefined, probe)
  const proof = bridgeOutput(probe, report, parsed, result.code)
  A.equal(proof.support, '0')
  A.equal(proof.supportLength, 0)
  A.equal(proof.angle, +job.settings.bridge_angle)
  A.ok(proof.mass > 0 && proof.layerCount > 0)
  return proof
}
function compact(b) {
  const {
    peak,
    partial,
    loss,
    free,
    mass,
    seconds,
    area,
    angle,
    confirmed,
    mean,
    count,
    planes,
    layerCount,
    wholeSpan,
    wholeLoose,
  } = b
  return {
    angle,
    peak,
    partial,
    loss,
    free,
    area,
    mass,
    seconds,
    confirmed,
    mean,
    count,
    planes,
    layerCount,
    wholeSpan,
    wholeLoose,
  }
}
async function checkBridge(catalog, id, pattern = 'corner', opts = {}) {
  const meta = catalog.meta(id),
    source = await bridgeExample(pattern)
  const p = source.map((v, i) => v + (i % 3 === 0 ? meta.cx : i % 3 === 1 ? meta.cy : 0))
  const models = [{ slot: 1, name: bridgeExamples[pattern], points: p }]
  const job = {
    id,
    process: opts.process || meta.proc,
    models,
    bed: meta.bed,
    tools: [{ material: meta.fil, color: '#58E5C4', overrides: {} }],
    settings: sampleSettings(),
  }
  const base = await measure(catalog, job, true)
  const report = { id, pattern, process: job.process, base: compact(base) }
  const issue = bridgeIssue(base, 0)
  if (issue) return { ...report, limit: issue }
  const cases = []
  async function tryAngle(angle) {
    const proof = await measure(
      catalog,
      { ...job, settings: { ...job.settings, bridge_angle: String(angle) } },
      false
    )
    const check = compareBridge(base, proof, angle)
    cases.push({ angle, proof, check })
  }
  for (const angle of suggestions(base, { count: 4 })) await tryAngle(angle)
  if (opts.fine) {
    const next = refineAngles(base, [{ angle: base.angle, base: true, proof: base }, ...cases])
    for (const angle of next) await tryAngle(angle)
  }
  const best = bestBridge(base, cases)
  if (best) {
    A.ok(best.check.better)
    A.ok(best.proof.confirmed >= 0.8)
    A.ok(best.proof.peak <= base.peak + Math.max(0.16, base.grid * 2, best.proof.grid * 2))
    A.equal(best.proof.layerCount, base.layerCount)
  }
  return {
    ...report,
    profiles: cases.map((c) => ({ ...compact(c.proof), check: c.check })),
    choice: best?.angle ?? 0,
  }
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
    pattern = flag('example') || 'corner',
    report = flag('report')
  A.ok(Object.hasOwn(bridgeExamples, pattern))
  const jobs = catalog.catalog.filter(
    (e) => !e.personal && !e.block && e.nozzle === 0.4 && e.id.toLowerCase().includes(needle)
  )
  A.ok(jobs.length)
  if (report) fs.writeFileSync(report, '', { flag: 'wx' })
  const start = Date.now()
  let seen = 0,
    improved = 0,
    limited = 0,
    failed = 0,
    slices = 0
  for (const item of jobs) {
    const meta = catalog.meta(item.id)
    for (const name of process.argv.includes('--presets') ? meta.processes.map((p) => p.name) : [meta.proc]) {
      let row
      try {
        row = await checkBridge(catalog, item.id, pattern, {
          process: name,
          fine: process.argv.includes('--fine'),
        })
        slices += 1 + (row.profiles?.length || 0)
        if (row.choice) improved++
        if (row.limit) limited++
      } catch (error) {
        failed++
        row = { id: item.id, process: name, error: error.message.slice(0, 200) }
      }
      if (report) fs.appendFileSync(report, JSON.stringify(row) + '\n')
      if (!report || row.error) console.log(JSON.stringify(row))
      if (++seen % 10 === 0)
        console.log(
          seen,
          'checked',
          improved,
          'improved',
          limited,
          'limited',
          failed,
          'errors',
          slices,
          'slices',
          Math.round((Date.now() - start) / 1000) + 's'
        )
    }
  }
  console.log(JSON.stringify({ seen, improved, limited, failed, slices }))
  if (failed) process.exitCode = 1
}
if (require.main === module)
  run().catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
module.exports = { checkBridge, measure }

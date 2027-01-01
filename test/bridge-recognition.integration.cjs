'use strict'
const test = require('node:test')
const A = require('node:assert/strict')
const path = require('node:path')
const { init } = require('../core/catalog.cjs')
const { probeJob, inspectSample, benchmarkProbe } = require('../core/bridge-sample.mjs')
const { projectFor } = require('../core/printer-bench.mjs')
const { compileProject } = require('../core/project.cjs')
const { read3MF } = require('../core/three-mf.mjs')
const catalog = init({ base: path.join(__dirname, 'stock-only') })
const { rows } = require('../ui/verified-profiles.mjs').default

test('every desktop five-span reference exports a recognisable neutral 3MF for the exact stock profile', async () => {
  const profiles = rows.filter((r) => r.probe)
  A.ok(profiles.length > 0)
  for (const r of profiles) {
    const meta = catalog.meta(r.id)
    const job = await probeJob(meta)
    A.equal(job.id, r.id)
    A.equal(job.process, r.process)
    A.equal(job.tools.length, 1)
    A.equal(job.tools[0].material, r.material)
    A.equal(job.machine, undefined)
    A.equal(job.settings.bridge_angle, String(r.probe.angle))
    const file = compileProject(catalog, projectFor({ job }, 'Bridge test')).data
    const copy = read3MF(file)
    A.deepEqual(copy.warnings, [], r.id)
    A.equal(copy.setup.id, r.id)
    A.equal(copy.setup.process, r.process)
    const restored = await inspectSample({ ...copy.setup, models: copy.parts, events: copy.events })
    A.deepEqual(restored, { plan: benchmarkProbe, order: [0, 1, 2, 3, 4], slot: 1 }, r.id)
  }
})
test('example export refuses locally customised or disabled profile data', async () => {
  const m = catalog.meta('Creality/Creality K1 0.4 nozzle')
  await A.rejects(probeJob({ ...m, personal: true }))
  await A.rejects(probeJob({ ...m, block: 'Disabled' }))
  await A.rejects(probeJob(m, benchmarkProbe, 'Unavailable'))
})

'use strict'
const test = require('node:test')
const A = require('node:assert/strict')
const path = require('node:path')
const { init } = require('../core/catalog.cjs')
const { compileProject } = require('../core/project.cjs')
const { read3MF } = require('../core/three-mf.mjs')
const { projectFor } = require('../core/printer-bench.mjs')
const { bridgePair, sampleSettings } = require('../core/bridge-example.mjs')
const { slice } = require('../core/native.cjs')
const { parseMotion } = require('../core/motion.mjs')
const { supportMap } = require('../core/support.mjs')
const { partProbe, withPartAngles, verifyCombination, planPartAngles } = require('../core/bridge-parts.mjs')
const stock = init({ base: path.join(__dirname, 'stock-only') })
const k1 = 'Creality/Creality K1 0.4 nozzle',
  k2 = 'Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle'
async function measure(j, opts) {
  const raw = await slice(stock, j, { geometry: true, background: true, timeout: 85000 })
  const p = raw.parsed || parseMotion(raw.code),
    probe = partProbe(j, opts)
  const { report } = supportMap(p, undefined, probe)
  return probe.output(report, p, raw.code)
}
for (const [id, global, fine] of [
  [k1, 0, false],
  [k2, 0, true],
  [k1, 40, false],
]) {
  test('two independent channel roofs on one plate · ' + id + ' · ' + global + '°', async () => {
    const e = stock.meta(id)
    const source = {
      id,
      process: e.proc,
      models: await bridgePair(e.cx, e.cy),
      bed: e.bed,
      tools: [{ material: e.fil, color: '#58E5C4', overrides: {} }],
      settings: { ...sampleSettings(), bridge_angle: String(global) },
    }
    const snapshot = structuredClone(source),
      phases = []
    const out = await planPartAngles(source, measure, { fine, progress: (p) => phases.push(p.phase) })
    A.deepEqual(source, snapshot)
    A.equal(out.verified, true, out.reason)
    A.ok(out.calls <= 12 && out.calls === phases.length)
    A.equal(phases.at(-1), 'verify')
    A.equal(phases.includes('fine'), fine)
    A.equal(out.proof.unknown, 0)
    A.equal(out.proof.whole.angle, global)
    A.ok(out.proof.whole.peak < out.base.whole.peak)
    if (id === k2) {
      A.equal(out.base.whole.loss, 0)
      A.equal(out.proof.whole.loss, 0)
      A.equal(out.proof.whole.spans, out.proof.whole.count)
      A.ok(out.proof.whole.peak < 19.2)
    } else A.ok(out.proof.whole.loss < out.base.whole.loss)
    const job = withPartAngles(source, out.angles)
    if (global) {
      A.equal(job.models[0].settings, undefined)
      A.equal(out.angles[0], null)
      A.equal(out.proof.parts[0].peak, out.base.parts[0].peak)
    } else {
      A.ok(out.angles[0] > 0 && out.angles[1] > 0)
      A.ok(Math.abs(out.angles[1] - out.angles[0] - 90) <= 3)
    }
    for (const [i, p] of out.proof.parts.entries()) {
      A.equal(p.angle, out.angles[i] ?? global)
      A.ok(p.confirmed > 0.95)
      A.ok(p.important[0].image.pixels.length > 50)
      A.equal(p.partial, 0)
      if (id === k2) A.equal(out.base.parts[i].partial, 0)
    }
    const file = read3MF(compileProject(stock, projectFor({ job }, 'Gemeinsame Probe')).data)
    A.deepEqual(file.warnings, [])
    A.equal(file.setup.settings.bridge_angle, String(global))
    A.equal(file.parts.length, 2)
    for (const [i, m] of file.parts.entries()) {
      A.equal(m.settings?.bridge_angle, job.models[i].settings?.bridge_angle)
      A.ok(m.points.every((v, k) => Math.abs(job.models[i].points[k] - v) < 0.00005))
    }
    const round = await measure(
      { ...file.setup, models: file.parts, events: file.events, tower: file.tower },
      {}
    )
    A.equal(verifyCombination(out.base, round, out.angles), null)
    for (const [i, m] of round.parts.entries()) {
      A.equal(m.peak, out.proof.parts[i].peak)
      A.equal(m.loss, out.proof.parts[i].loss)
      A.deepEqual(m.axes, out.proof.parts[i].axes)
    }
    const wrong = structuredClone(out.proof)
    wrong.parts[1].confirmed = 0.04
    A.match(verifyCombination(out.base, wrong, out.angles), /teilweise/)
    if (global) {
      const changed = structuredClone(out.proof)
      changed.parts[0].count++
      changed.whole.count++
      A.match(verifyCombination(out.base, changed, out.angles), /unveränderten/)
    }
  })
}

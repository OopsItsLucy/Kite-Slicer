'use strict'
const test = require('node:test')
const A = require('node:assert/strict')
const {
  sampleModels,
  sampleProfile,
  findSample,
  inspectSample,
  inspectReadings,
} = require('../core/bridge-sample.mjs')

async function sample(angle = 46, target = 19.1, step = 3) {
  const plan = { angle, target, step }
  const models = await sampleModels(plan, { cx: 200, cy: 120 }, 2)
  const settings = sampleProfile({}, angle)
  return { models, settings }
}

test('reopened test plates are recognised from their geometry, including changed names, translations and order', async () => {
  for (const a of [[46], [137, 11.1, 0.5], [1, 66.3, 1.3], [90, 4, 16], [180, 100, 16]]) {
    const job = await sample(...a)
    const { models } = job
    const ref = findSample(job)
    A.ok(ref)
    const shuffled = [2, 4, 0, 1, 3].map((id, i) => ({
      ...models[id],
      name: 'unrelated',
      points: models[id].points.map((v, k) => v + (k % 3 === 0 ? i * 3 : 0)),
    }))
    const saved = { ...job, models: shuffled }
    const result = await inspectSample(saved)
    A.deepEqual(result, { ...ref, order: [2, 3, 0, 4, 1] })
    A.equal(result.slot, 2)
    A.equal(result.plan.angle, a[0])
    A.equal(result.plan.step, a[2] || 3)
  }
})
test('similar bounds cannot substitute for the original bridges or the numbered studs', async () => {
  const job = await sample()
  for (const change of [
    { slot: 1 },
    { role: 'negative' },
    { group: 'a' },
    { paint: { seam: [3] } },
    { settings: { bridge_angle: '46' } },
    { volumeSettings: { bridge_angle: '46' } },
    { heights: [3] },
    { ranges: [{ z: 1 }] },
    { ears: [{}] },
    { points: new Float32Array(9000) },
    { points: [NaN, 2, 1, 2, 1, 1, 2, 2, 2] },
  ]) {
    const changed = { ...job, models: job.models.map((m, i) => (i === 1 ? { ...m, ...change } : m)) }
    A.equal(findSample(changed), null)
  }
  for (const change of [
    { models: job.models.slice(0, 4) },
    { settings: { ...job.settings, bridge_angle: 47 } },
    { settings: { ...job.settings, enable_support: 1 } },
    { events: [{ kind: 'pause' }] },
  ])
    A.equal(findSample({ ...job, ...change }), null)
  const points = job.models[3].points
  const i = points.findIndex((v, i) => i % 3 === 2 && v > 6.3)
  A.ok(i >= 0)
  points[i] -= 0.2
  A.ok(findSample(job))
  A.equal(await inspectSample(job), null)
  A.throws(() => inspectReadings({ order: [0, 1, 2, 3, 3] }, { bridgeParts: { parts: job.models } }))
})

'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { cases, tryCase, resultFor, systemLabel, checkReport } = require('../core/checkup.mjs')
const { testCube } = require('../core/machine.mjs')
const sample = cases[0]
const entry = {
  id: sample.id,
  engine: sample.key,
  rectangle: true,
  minX: 0,
  maxX: 220,
  minY: 0,
  maxY: 220,
  cx: 110,
  cy: 110,
  H: 250,
  W: 220,
  D: 220,
  fil: 'PLA',
  proc: 'standard',
  bed: 'plate',
  nozzle: 0.4,
  address: 'local-only',
  machine: { secret: 'local-only' },
  settings: { secret: 'local-only' },
}
const cube = testCube(entry)
const stats = {
  layerCount: 30,
  printed: 6,
  total: 1.04,
  wallBounds: [cube.x - 5.8, cube.y - 5.8, 0.2, cube.x + 5.8, cube.y + 5.8, 6],
}
const adapter = { ready: { cp: true }, meta: async () => entry, estimate: async () => ({ stats }) }

test('probes use public fixtures and omit device or printer setup data', async () => {
  let actual
  const result = await tryCase(sample, {
    ...adapter,
    estimate: async (job) => {
      actual = job
      return { stats }
    },
  })
  assert.equal(actual.id, sample.id)
  assert.equal(actual.models.length, 1)
  assert.equal(actual.tools.length, 1)
  assert.doesNotMatch(JSON.stringify(actual), /local-only/)
  assert.deepEqual(result, { state: 'ok', layers: 30, grams: 1.04, error: 0 })
})
test('unavailable modules, custom profiles and cancellation cannot run the job', async () => {
  let calls = 0
  const estimate = () => {
    calls++
  }
  for (const [input, state] of [
    [{ ready: {} }, 'binary'],
    [{ meta: () => ({ ...entry, personal: true }) }, 'profile'],
    [{ meta: () => ({ ...entry, engine: 'wrong' }) }, 'profile'],
    [{ stopped: () => true }, 'cancelled'],
  ]) {
    assert.equal((await tryCase(sample, { ...adapter, ...input, estimate })).state, state)
  }
  assert.equal(calls, 0)
  let cancelled = false
  const r = await tryCase(sample, {
    ...adapter,
    stopped: () => cancelled,
    estimate: () => {
      cancelled = true
      return { stats }
    },
  })
  assert.equal(r.state, 'cancelled')
})
test('incomplete measurements and misplaced walls are flagged', () => {
  for (const bad of [{ layerCount: 0 }, { total: Infinity }, { printed: NaN }]) {
    assert.equal(resultFor(entry, cube, { ...stats, ...bad }).state, 'values')
  }
  for (const wallBounds of [undefined, [], [0, 0, 0, 1, 1, 1], [0, NaN, 0, 0, 0, 0]]) {
    assert.equal(resultFor(entry, cube, { ...stats, wallBounds }).state, 'bounds')
  }
})
test('reports contain only approved platform fields, public labels and results', async () => {
  const error = await tryCase(sample, {
    ...adapter,
    estimate: () => {
      throw Error('spawn EACCES local-only')
    },
  })
  assert.deepEqual(error, { state: 'start' })
  const report = checkReport(
    { version: '0.16.0-preview.1', host: { os: 'darwin', arch: 'arm64', name: 'local-only' } },
    { cp: { ...error, detail: 'local-only' }, orca: { state: 'local-only' } }
  )
  assert.equal(systemLabel({ os: 'win32', arch: 'x64' }), 'Windows x64')
  assert.match(report, /macOS arm64/)
  assert.match(report, /Kobra 2 Pro/)
  assert.doesNotMatch(report, /local-only/)
  assert.doesNotMatch(checkReport({ version: 'local-only', host: { os: 'local-only' } }, {}), /local-only/)
})

'use strict'
// Use with a public reference bundle. Tests the mapped process deltas, never
// the printer or material settings supplied by a source file.
const fs = require('node:fs')
const path = require('node:path')
const { init } = require('../core/catalog.cjs')
const { slice } = require('../core/native.cjs')
const { testCube, checkCube } = require('../core/machine.mjs')
const { parseMotion } = require('../core/motion.mjs')
const { readPrintProfiles } = require('../core/preset-files.mjs')
const { presetReview, presetChanges } = require('../core/preset-transfer.mjs')
async function run() {
  const input = process.argv[2]
  if (!input || !fs.statSync(input).isFile() || fs.statSync(input).size > 4 * 1024 * 1024)
    throw Error('Provide a preset file up to 4 MiB.')
  const records = readPrintProfiles({ name: path.basename(input), data: fs.readFileSync(input) })
  const catalog = init()
  let failed = 0
  for (const id of ['Creality/Creality K1 0.4 nozzle', 'Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle']) {
    const e = catalog.meta(id),
      current = { process: e.proc, settings: {} },
      cases = new Map()
    const count = { records: records.length, empty: 0, unique: 0, passed: 0, failed: 0, covered: 0 }
    for (const [index, record] of records.entries()) {
      const review = presetReview(record, e, 1, current)
      const keys = review.choices.filter((row) => !row.risk).map((row) => row.key)
      if (!keys.length) {
        count.empty++
        continue
      }
      const { settings } = presetChanges(review, e, 1, keys)
      const key = JSON.stringify(Object.entries(settings).sort(([a], [b]) => a.localeCompare(b)))
      if (!cases.has(key)) cases.set(key, { settings, rows: [] })
      cases.get(key).rows.push(index + 1)
    }
    count.unique = cases.size
    console.log(id, records.length, 'presets,', count.unique, 'distinct changes')
    const cube = testCube(e)
    for (const { settings, rows } of cases.values()) {
      const job = {
        id,
        process: e.proc,
        settings,
        bed: e.bed,
        machine: {},
        tools: [{ color: '#31D5CA', material: e.fil, overrides: {} }],
        models: [cube.model],
      }
      try {
        const output = await slice(catalog, job, { background: true })
        const parsed = parseMotion(output.code)
        const result = checkCube(e, cube, { ...parsed.stats, layerCount: parsed.layers.length })
        if (!result.layers || !Number.isFinite(result.error)) throw Error('Incomplete toolpaths.')
        count.passed++
        count.covered += rows.length
      } catch (error) {
        count.failed++
        failed++
        console.error('Rows', rows.join(','), String(error.message).split('\n')[0].slice(0, 250))
      }
    }
    console.log(id, JSON.stringify(count))
  }
  if (failed) process.exitCode = 1
}
run().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})

'use strict'
const test = require('node:test')
const A = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { init } = require('../core/catalog.cjs')
const { project, moduleFile, standalone } = require('../tools/stock-report.cjs')
const data = require('../ui/verified-profiles.mjs').default

test('offline measurements have exactly one record for each shipped profile and its actual capabilities', () => {
  const stock = init({ base: path.join(__dirname, 'stock-only') })
  const { rows } = data,
    all = new Map(rows.map((r) => [r.id, r]))
  A.equal(all.size, rows.length)
  A.equal(all.size, stock.catalog.length)
  for (const e of stock.catalog) {
    const r = all.get(e.id)
    A.ok(r, e.id)
    A.equal(r.model, e.model)
    A.equal(r.brand, e.v)
    A.equal(r.cap, e.cap)
    A.deepEqual(r.nozzles, [...new Set(e.nozzles)])
    A.equal(Boolean(r.reason), Boolean(e.block))
    A.equal(!!r.badge, !e.block)
    A.equal(!!r.colour, !e.block && e.cap >= 4)
    A.equal(!!r.shelf, !e.block && e.nozzle === 0.4)
    A.equal(!!r.flange, !!r.shelf)
    A.equal(!!r.pause, !!r.shelf)
    if (e.block) continue
    A.ok(r.first > 0 && r.layer > 0 && r.material && r.process)
    A.ok(r.badge.sec > 0 && r.badge.g > 0 && r.badge.n > 0)
    if (r.colour) A.ok(r.colour.swap >= 3 && r.colour.g > 0)
  }
  A.equal(all.get('Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle').pause, 'M600')
  A.equal(all.get('Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle').first, 0.24)
  A.equal(all.get('Creality/Creality K1_CFS-C 0.4 nozzle').shelf.full.local, 0)
  A.equal(all.get('LONGER/LONGER LK10 (0.2 nozzle)').first, 0.16)
  A.equal(all.get('Kingroon/Kingroon KP3S V1 0.4 nozzle').layer, 0.2)
  A.ok(rows.some((x) => x.reason === 'mixed'))
  A.ok(rows.some((x) => x.pause === '-'))
  A.equal(
    moduleFile(data),
    fs.readFileSync(require.resolve('../ui/verified-profiles.mjs'), 'utf8').replace(/\r\n/g, '\n')
  )
})

function example() {
  const catalog = {
    catalog: [
      {
        id: 'p',
        model: 'P',
        v: 'B',
        W: 200,
        D: 200,
        H: 200,
        rectangle: true,
        nozzle: 0.6,
        nozzles: [0.6],
        cap: 1,
        passed: true,
      },
    ],
    meta: () => ({ fil: 'Original material', proc: 'Original profile' }),
  }
  const badge = {
    id: 'p',
    source: 'badge',
    options: { material: '@stock' },
    material: 'Original material',
    process: 'Original profile',
    seconds: 1200,
    grams: 5.7,
    layer: 0.2,
    first: 0.25,
    layers: 42,
    changes: 0,
    tools: 1,
    drift: 0.00001,
    shift: 0,
    massDifference: 0,
    timeDifference: 1,
    comment: 'private library name',
    path: 'private scratch directory',
  }
  return { catalog, badge, runs: { badge: [badge], colour: [], shelf: [], flange: [], pauses: [] } }
}

test('published results contain an explicit selection of numeric output and stock metadata only', () => {
  const { catalog, badge, runs } = example()
  const out = project(catalog, runs)
  A.doesNotMatch(JSON.stringify(out), /private/)
  A.equal(out.rows[0].material, badge.material)
  badge.material = 'Unapproved material'
  A.throws(() => project(catalog, runs), /setup/)
  badge.material = 'Original material'
  badge.grams = '5.7'
  A.throws(() => project(catalog, runs), /Invalid/)
  badge.grams = 5.7
  badge.shift = 0.5
  A.throws(() => project(catalog, runs), /Invalid/)
})

test('incomplete, duplicate, private and failed runs cannot be published', () => {
  const { catalog, badge, runs } = example()
  for (const rows of [
    [],
    [badge, badge],
    [badge, { id: 'unknown' }],
    [{ ...badge, error: 'broken' }],
    [{ ...badge, process: 'old' }],
  ])
    A.throws(() => project(catalog, { ...runs, badge: rows }))
  catalog.catalog[0].personal = true
  A.throws(() => project(catalog, runs), /stock/)
})

test('the offline document has one inline script bound to an exact content policy digest', () => {
  const value = standalone({ version: '1', rows: [{ model: '</script><img src=x>', id: 'Ü & ä' }] })
  A.equal(value.split('</script>').length, 2)
  A.doesNotMatch(value, /<img|<script\s+src/)
  const source = value.match(/<script>([\s\S]+?)<\/script>/)[1]
  A.ok(value.includes("'sha256-" + createHash('sha256').update(source).digest('base64') + "'"))
  A.ok(value.includes("default-src 'none'"))
  A.match(source, /function mountTests/)
  A.match(source, /function printerQuery/)
})

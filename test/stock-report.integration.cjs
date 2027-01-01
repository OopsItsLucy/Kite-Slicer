'use strict'
const test = require('node:test')
const A = require('node:assert/strict')
const path = require('node:path')
const { init } = require('../core/catalog.cjs')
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
    A.equal(!!r.bridge, !!r.shelf)
    A.equal(!!r.probe, !!r.shelf)
    if (e.block) continue
    const meta = stock.meta(e.id)
    A.equal(r.process, meta.proc)
    A.equal(r.material, meta.fil)
  }
})

'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const {
  normalize,
  putSpool,
  assign,
  readSource,
  Monitor,
  usageFor,
  reconcile,
  importHistory,
  reverse,
  assignUsage,
  binding,
} = require('../core/ledger.mjs')
const { spoolTable, spoolCSV, readCSV } = require('../core/table.mjs')
const { aggregate, describeJob, series, interval } = require('../core/stats.mjs')
const { massFromLength, lengthFromMass, cost } = require('../core/cost.mjs')
const start = Date.UTC(2026, 1, 1, 10, 0)
const device = { type: 'creality', id: 'alpha', name: 'Lab', profile: 'unit' }
function testBox() {
  const inv = normalize(),
    monitor = new Monitor()
  const slots = ['#990019', '#156647'].map((color, i) => ({
    key: 'box' + i,
    slot: i + 1,
    type: 'PLA',
    color,
    loaded: true,
  }))
  const spools = slots.map((slot, i) =>
    putSpool(
      inv,
      {
        name: 'Spule ' + i,
        type: 'PLA',
        color: slot.color,
        diameter: 1.75,
        density: 1.24,
        total: 1000,
        remaining: 850,
        price: 22,
        threshold: 90,
        tare: 165,
        code: 'R' + i,
      },
      null,
      start
    )
  )
  for (let i = 0; i < spools.length; i++) assign(inv, device.id, slots[i], spools[i].id, true, start)
  const status = (s, mm, idx = 0) => ({
    online: true,
    cfs: true,
    jobId: 'example',
    state: 'printing',
    active: true,
    start,
    slots,
    mm,
    slotKey: slots[idx]?.key,
    seen: start + s * 1000,
    boxSeen: start + s * 1000,
    lengthSeen: start + s * 1000,
    elapsed: s,
    percent: 1,
  })
  const update = (s, mm, idx = 0, extra = {}) =>
    monitor.apply(inv, device, { ...status(s, mm, idx), ...extra }, start + s * 1000)
  return { inv, monitor, slots, spools, status, update }
}
test('CFS · only observed consecutive deltas can debit stock', () => {
  const { update, inv, spools } = testBox()
  const { job } = update(1, 1100)
  assert.equal(spools[0].remaining, 850)
  update(2, 1120)
  update(2, 1120)
  update(3, 1138)
  assert.equal(usageFor(inv, job).mm, 38)
  assert.equal(usageFor(inv, job).entries.length, 1)
  update(4, 1190, 1)
  update(5, 1203, 1)
  update(6, 1234, 5)
  update(7, 1250, 0)
  update(8, 1254, 0)
  const stat = usageFor(inv, job)
  assert.equal(stat.mm, 55)
  assert.equal(stat.pending, 1199)
  assert.ok(Math.abs(spools[0].remaining - (850 - massFromLength(42))) < 0.000002)
  assert.ok(Math.abs(spools[1].remaining - (850 - massFromLength(13))) < 0.000002)
})
test('CFS · no catch-up on disconnect, changed swatch, stale data or reset counter', () => {
  const { update, inv, slots, spools, status } = testBox()
  const { job } = update(0, 0)
  update(1, 20)
  update(2, 21, 0, { online: false })
  update(6, 150)
  update(33, 260)
  update(34, 12)
  update(35, 263)
  assert.equal(usageFor(inv, job).mm, 23)
  slots[0].color = '#778877'
  assert.equal(readSource(inv, device, status(35, 263)), null)
  update(36, 300)
  update(37, 315)
  assert.equal(usageFor(inv, job).mm, 23)
  slots[0].color = spools[0].color
  update(50, 340, 0, { lengthSeen: start + 2000 })
  update(51, 390)
  update(52, 10000)
  assert.equal(usageFor(inv, job).mm, 23)
})
test('CFS · reassigning a physical spool moves its association and clears the old one', () => {
  const { inv, slots, spools } = testBox()
  assign(inv, device.id, slots[1], spools[0].id, true, start)
  assert.equal(binding(inv, device.id, slots[0].key), null)
  assert.equal(binding(inv, device.id, slots[1].key).spool.id, spools[0].id)
  assert.throws(() => assign(inv, device.id, { ...slots[1], type: 'ABS' }, spools[1].id))
  assert.throws(() => putSpool(inv, { ...spools[0] }, null, start))
})
test('history · import is idempotent and historical use stays unassigned', () => {
  const { inv, spools } = testBox()
  const jobs = [
    { id: 'one', start: start / 1000, state: 'finished', file: 'box.gcode', mm: 2000, seconds: 3600 },
  ]
  assert.equal(importHistory(inv, device, jobs), 1)
  assert.equal(importHistory(inv, device, jobs), 0)
  const j = inv.jobs[0]
  assert.equal(j.start, start)
  assert.equal(usageFor(inv, j).pending, 2000)
  assert.equal(spools[0].remaining, 850)
  assert.throws(() => reconcile(inv, j, [{ spool: spools[0].id, mm: 2001 }]))
  assert.throws(() =>
    reconcile(inv, j, [
      { spool: spools[1].id, mm: 100 },
      { spool: 'absent', mm: 90 },
    ])
  )
  assert.equal(spools[1].remaining, 850)
  const result = reconcile(
    inv,
    j,
    spools.map((s) => ({ spool: s.id, mm: 1000 }))
  )
  assert.equal(result.pending, 0)
  assert.ok(Math.abs(result.grams - massFromLength(2000)) < 0.000002)
  reverse(inv, result.entries[0])
  assert.equal(spools[0].remaining, 850)
  assert.equal(usageFor(inv, j).pending, 1000)
  assert.throws(() => reverse(inv, result.entries[0]))
})
test('inventory · a dry spool can show a deficit, never a negative balance', () => {
  const {
      inv,
      spools: [s],
    } = testBox(),
    j = { id: 'a', mm: 10000 }
  putSpool(inv, { remaining: 1 }, s.id)
  const entry = assignUsage(inv, j, s.id, 5000)
  assert.equal(s.remaining, 0)
  assert.equal(entry.delta, -1)
  assert.ok(entry.uncovered > 13)
  reverse(inv, entry)
  assert.equal(s.remaining, 1)
})
test('cost · shared rolls, reserve, electricity, machine and labour are counted once', () => {
  const r = cost(
    { grams: [50, 75], seconds: 7200 },
    [{ spool: 's' }, { spool: 's' }],
    { reserve: 20, watts: 100, electricity: 0.5, machine: 2, labor: 10, minutes: 30, other: 1, markup: 25 },
    [{ id: 's', price: 20, remaining: 120 }]
  )
  assert.equal(r.needs.length, 1)
  assert.equal(r.needs[0].short, 30)
  assert.equal(r.material, 2.5)
  assert.equal(r.energy, 0.1)
  assert.ok(Math.abs(r.quote - 16.375) < 1e-8)
  assert.ok(Math.abs(lengthFromMass(massFromLength(25340, 2.85, 1.29), 2.85, 1.29) - 25.34) < 1e-8)
})
test('statistics · pending, active and failed jobs keep distinct totals', () => {
  const { inv } = testBox()
  const records = ['finished', 'failed', 'printing', 'unknown'].map((state, i) => ({
    start: start + i * 60000,
    state,
    id: String(i + 1),
    seconds: 10,
    mm: 100,
  }))
  importHistory(inv, device, records)
  const items = inv.jobs.map((j) => describeJob(j, inv)),
    sum = aggregate(items)
  assert.equal(sum.jobs, 4)
  assert.equal(sum.ratio, 50)
  assert.equal(sum.active, 1)
  assert.equal(sum.unassigned, 400)
  assert.equal(sum.charged, 0)
  assert.equal(sum.wasted, massFromLength(100))
  const [from, to] = interval(7, start)
  assert.equal(
    series(items, from, to).items.reduce((sum, v) => sum + v.value, 0),
    40
  )
})
test('CSV · decimals, multiline notes, formula-like names, quoting and alternate columns', () => {
  const { spools } = testBox()
  const text = spoolCSV([
    { ...spools[0], name: '=muster', notes: 'Zwei "Töne"\nRot;Blau', remaining: 52.375 },
  ])
  assert.ok(text.includes("'=muster"))
  const [row] = spoolTable(text)
  assert.equal(row.name, '=muster')
  assert.equal(row.notes, 'Zwei "Töne"\nRot;Blau')
  assert.equal(row.remaining, 52.375)
  assert.equal(spoolTable('Name,Material,remaining_g,colour\nB,PLA,52.3,778899')[0].color, '#778899')
  assert.throws(() => readCSV('name;color\n"unvollständig'))
})

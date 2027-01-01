'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { inventory, plate, file, now, hour, all } = require('./offline-fixtures.cjs')
const { parseMotion } = require('../core/motion.mjs')
const { feedCurves } = require('../core/reach.mjs')
const { planRelay, relayEvidence } = require('../core/spool-relay.mjs')
const { relayTemplate, confirmRelay, validRelay, hasRelay, usageLines } = require('../core/relay-use.mjs')
const { rememberRelay, needsProof, checkPrintedCopy, localRelay } = require('../ui/relay-session.mjs')
const { addOfflineCopies } = require('../core/offline-records.mjs')
const { previewOfflinePrint, postOfflinePrint, mayUsePlan } = require('../core/offline-usage.mjs')
const { plannedCost, offlineReport } = require('../core/offline-report.mjs')
const { reverse, usageFor } = require('../core/ledger.mjs')

function example() {
  const inv = inventory()
  const original = plate(inv, [6])
  const rolls = inv.spools
    .slice(0, 3)
    .map((s, i) => ({ name: s.name, id: s.id, color: s.color, stock: i === 0 ? 2.2 : 2.5 }))
  const pause = { command: 'M600' }
  const make = (insert) => {
    const code = [
      '; filament used [g] = 6',
      '; filament_density = 1.24',
      '; filament_diameter = 1.75',
      '; filament_type = PLA',
      '; filament_colour = ' + rolls[0].color,
      'M83',
      ...Array.from({ length: 6 }, (_, i) => [
        ';LAYER_CHANGE',
        ';Z:' + ((i + 1) * 0.2).toFixed(2),
        ';TYPE:Outer wall',
        insert && (i === 2 || i === 4) ? 'M600' : '',
        'G1 X' + (1 + i) * 12 + ' E1 F600',
      ]).flat(),
    ].join('\n')
    const m = parseMotion(code, { geometry: false, verifyRelay: true, pause })
    m.stats.layerCount = m.layers.length
    return {
      ...original,
      ...m,
      code,
      plate: insert ? 'second' : 'first',
      token: insert ? 'verified-token' : 'source',
      warnings: [],
      pause,
      ...(insert ? { relay: relayEvidence(m) } : {}),
    }
  }
  const base = make(false),
    p = make(true)
  const plan = planRelay(feedCurves(base)[0], rolls, {
    reserve: 10,
    prime: 0.25,
    keepFirst: true,
    optimize: false,
  })
  const template = relayTemplate(base, rolls, plan)
  return { inv, rolls, plan, base, p, template }
}
function receipt() {
  const setup = example()
  const { inv, p, template } = setup
  const relay = confirmRelay(template, p)
  const result = addOfflineCopies(
    inv,
    [{ file, p, relay: { ...relay, secret: 'ignored', code: p.code } }],
    now
  )
  const r = inv.offline[0],
    id = result.ids[0]
  const input = {
    key: 'offline-relay-job',
    printer: 'profile',
    state: 'finished',
    start: now - 2 * hour,
    seconds: 1901,
    stock: true,
  }
  const rows = usageLines(r).map((l) => ({ slot: l.slot, spool: l.spool, mode: 'plan' }))
  const review = (fields = {}) => previewOfflinePrint(inv, id, { ...input, rows, ...fields }, { now })
  const post = (q, approved = all) => postOfflinePrint(inv, q, approved, { now })
  return { ...setup, id, r, rows, review, post }
}
test('approval binds a plan to a plate and the newly calculated file token', () => {
  const { base, p, rolls, plan, inv } = example()
  const active = { id: 'second', models: [] }
  const saved = JSON.stringify(active),
    before = JSON.stringify(inv)
  assert.equal(rememberRelay(active, base, rolls, plan), true)
  assert.equal(needsProof(active), true)
  assert.equal(needsProof(structuredClone(active)), false)
  assert.equal(JSON.stringify(active), saved)
  checkPrintedCopy(active, p)
  assert.equal(p.relay, undefined)
  assert.equal(p.refillCount, 3, p.warnings.join(' '))
  assert.equal(localRelay(p).steps.length, 3)
  for (const change of [{ plate: 'first' }, { id: 'other' }, { external: true }, { token: 'new' }])
    assert.equal(localRelay({ ...p, ...change }), null)
  assert.equal(JSON.stringify(inv), before)
})
test('proof expires after any change of profile, pause or measured slice quantities', () => {
  const { base, p, plan, rolls, template } = example()
  const copy = { id: 'second' }
  rememberRelay(copy, base, rolls, plan)
  for (const change of [
    (a) => (a.process = 'Fast'),
    (a) => (a.hardware = 'x'),
    (a) => (a.id = 'another'),
    (a) => (a.stats.grams[0] = 6.5),
    (a) => (a.stats.used = [1]),
    (a) => (a.pause.command = 'PAUSE'),
    (a) => (a.relay.z[3] += 0.01),
    (a) => (a.relay.pauses[0].before = false),
    (a) => (a.relay.pauses[1].layer = 3),
    (a) => (a.relay.flow[2] *= 1.2),
    (a) => (a.stats.estimate = true),
    (a) => (a.external = true),
  ]) {
    const next = structuredClone(p)
    change(next)
    assert.throws(() => confirmRelay(template, next))
    checkPrintedCopy(copy, next)
    assert.equal(localRelay(next), null)
    assert.equal(next.refillUnclear, true)
  }
})
test('local receipt stores intervals and identifiers only, total does not include reserve or prime material', () => {
  const { inv, r, rolls, p } = receipt()
  assert.ok(hasRelay(r))
  assert.equal(r.usage.length, 1)
  assert.equal(r.usage[0].spool, null)
  assert.equal(inv.jobs.length, 0)
  assert.ok(!inv.entries.some((e) => e.offline))
  assert.deepEqual(
    usageLines(r).map((l) => [l.slot, l.source, l.from, l.to, l.grams]),
    [
      [1, 1, 1, 2, 2],
      [2, 1, 3, 4, 2],
      [3, 1, 5, 6, 2],
    ]
  )
  assert.deepEqual(
    usageLines(r, true).map((l) => l.grams),
    [2, 2.25, 2.25]
  )
  assert.deepEqual(
    usageLines(r).map((l) => l.spool),
    rolls.map((x) => x.id)
  )
  assert.equal(plannedCost(r), 0.129)
  assert.ok(!JSON.stringify(r).includes('ignored"'))
  assert.doesNotMatch(JSON.stringify(r), /LAYER_CHANGE|secret|Schiefer|Kreide|verified-token/)
  assert.equal(addOfflineCopies(inv, [{ file, p }], now).duplicates, 1)
  assert.equal(inv.offline.length, 1)
  assert.ok(hasRelay(JSON.parse(JSON.stringify(r))))
})
test('no allocation if recorded intervals are malformed or stale', () => {
  const { r, p, inv } = receipt()
  for (const change of [
    (t) => (t.steps[0].from = 0),
    (t) => (t.steps[1].from = 2),
    (t) => (t.steps[1].material = 80),
    (t) => (t.steps[0].color = '<bad>'),
    (t) => (t.steps[1].spool = t.steps[0].spool),
    (t) => (t.steps.at(-1).to = 7),
    (t) => (t.command = 'OTHER'),
    (t) => (t.reserve = Infinity),
    (t) => (t.prime = -1),
  ]) {
    const x = structuredClone(r)
    change(x.relay)
    assert.ok(!validRelay(x.relay, x.layers, x.grams, 1))
    assert.ok(!mayUsePlan(x))
  }
  addOfflineCopies(
    inv,
    [{ file: { ...file, filename: 'unbound.gcode' }, p: { ...p, refillUnclear: true } }],
    now
  )
  const unbound = inv.offline.find((v) => v.filename === 'unbound.gcode')
  assert.equal(unbound.checkChanges, true)
  assert.equal(mayUsePlan(unbound), false)
})
test('all debits require review, never charge safety reserve, never reuse a saved print', () => {
  const { inv, r, review, post } = receipt()
  const proposal = review({ withPrime: true }),
    before = JSON.stringify(inv)
  assert.equal(proposal.estimated, 6.5)
  assert.equal(proposal.grams, 6.5)
  assert.equal(JSON.stringify(inv), before)
  assert.throws(() => post(proposal, { actual: true }), /Schätzung|geschätzten/)
  assert.equal(JSON.stringify(inv), before)
  const result = post(proposal)
  assert.deepEqual(
    result.entries.map((e) => [e.slot, e.section, e.fromLayer, e.toLayer, e.extra]),
    [
      [1, 1, 1, 2, 0],
      [1, 2, 3, 4, 0.25],
      [1, 3, 5, 6, 0.25],
    ]
  )
  assert.equal(new Set(result.entries.map((e) => e.batch)).size, 1)
  assert.deepEqual(
    inv.spools.slice(0, 3).map((s) => s.remaining),
    [428, 177.75, 47.75]
  )
  assert.throws(() => post(proposal), /bereits gespeichert/)
  assert.equal(r.grams, 6)
  assert.equal(offlineReport(inv).items.length, 1)
  assert.equal(offlineReport(inv).items[0].booked, 6.5)
  reverse(inv, result.entries[1], now + 1000)
  assert.equal(inv.spools[1].remaining, 180)
  assert.equal(usageFor(inv, result.job).entries.length, 2)
})
test('failed prints accept actual measurements and unused intervals, never full estimates', () => {
  const { inv, review, post, rows } = receipt()
  assert.throws(() => review({ state: 'failed' }), /vollständig/)
  const q = review({
    state: 'failed',
    withPrime: true,
    rows: [
      { ...rows[0], mode: 'weigh', before: '629,5', after: '627,35' },
      { ...rows[1], mode: 'g', amount: '.7' },
      { ...rows[2], mode: 'skip' },
    ],
  })
  assert.equal(q.grams, 2.85)
  assert.equal(q.estimated, 0)
  assert.deepEqual(q.skipped, [3])
  assert.deepEqual(
    post(q).entries.map((e) => e.grams),
    [2.15, 0.7]
  )
  assert.equal(inv.spools[2].remaining, 50)
})
test('no double counting, silent substitutions or posting against stale stock', () => {
  const { inv, review, post, rows, r } = receipt()
  assert.throws(() => review({ rows: rows.slice(0, 2) }), /Abschnitte/)
  assert.throws(
    () => review({ rows: rows.map((row, i) => (i === 1 ? { ...row, spool: rows[0].spool } : row)) }),
    /nur einmal/
  )
  assert.throws(
    () => review({ rows: rows.map((row, i) => (i === 0 ? { ...row, spool: rows[2].spool } : row)) }),
    /Restrolle/
  )
  const a = review()
  inv.spools[0].remaining -= 0.1
  assert.throws(() => post(a), /geändert/)
  const b = review()
  r.relay.prime += 1
  assert.throws(() => post(b), /geändert/)
  assert.equal(inv.jobs.length, 0)
  assert.ok(!inv.entries.some((e) => e.offline))
})

const { assign, Monitor, importHistory } = require('../core/ledger.mjs')
const {
  recordTransfer,
  prediction,
  attachReceipt,
  canEstimate,
  observeReceipt,
  proposeSplit,
} = require('../core/transfers.mjs')
const { transferForSplit, previewTransferUsage, postTransferUsage } = require('../core/offline-usage.mjs')

function network({ repeat = false, noLink = false, final = 'finished' } = {}) {
  const x = example(),
    { inv, p, template } = x
  const start = now - hour
  const d = { id: 'station', name: 'Test device', profile: p.id, type: 'prusalink', status: { online: true } }
  const monitor = new Monitor()
  assign(inv, d.id, { key: 'direct', slot: 0 }, inv.spools[0].id, true, start - 60000)
  const values = prediction(inv, d, p, noLink ? null : confirmRelay(template, p))
  const filename = 'SpoolGears.gcode'
  const send = () => recordTransfer(inv, d, filename, p, { prepared: values, now: start - 20000, auto: true })
  const transfer = send()
  if (repeat) send()
  const update = (s, mm, state = 'printing', file = filename) => {
    const at = start + s * 1000
    d.status = {
      online: true,
      active: state === 'printing' || state === 'paused',
      start,
      state,
      elapsed: s,
      seen: at,
      jobId: 'x',
      mm,
      file,
      percent: state === 'finished' ? 100 : 30,
    }
    const out = monitor.apply(inv, d, d.status, at)
    observeReceipt(inv, d, out.job, at)
    return out
  }
  const before = JSON.stringify(inv.spools)
  update(1, 10)
  update(5, 72)
  update(12, 85, 'paused')
  update(17, 95)
  const { job } = update(27, 110, final)
  assert.equal(JSON.stringify(inv.spools), before)
  assert.ok(!inv.entries.some((e) => e.job))
  const rows = usageLines(transfer).map((l) => ({ slot: l.slot, spool: l.spool, mode: 'plan' }))
  const review = (fields = {}) =>
    previewTransferUsage(inv, job.id, { stock: true, job: job.id, rows, ...fields }, { now, devices: [d] })
  const post = (q, approved = { ...all, source: true }) =>
    postTransferUsage(inv, q, approved, { now, devices: [d] })
  return { ...x, transfer, job, d, review, post, rows }
}
test('a live device reporting only total length cannot charge every colour to its first spool', () => {
  const { job, d, inv, transfer, review, post } = network()
  assert.ok(transfer.manualChanges && job.manualChanges)
  assert.equal(transfer.usage.length, 1)
  assert.equal(transfer.usage[0].spool, null)
  assert.equal(transfer.auto, false)
  assert.equal(canEstimate(d, transfer), false)
  assert.equal(proposeSplit(inv, job), null)
  assert.equal(job.mm, 110)
  assert.equal(transferForSplit(inv, job), transfer)
  const q = review({ withPrime: true })
  assert.throws(() => post(q, all), /Restrollen bestätigen/)
  assert.equal(job.mm, 110)
  const result = post(q)
  assert.equal(inv.jobs.length, 1)
  assert.equal(result.job, job)
  assert.equal(job.reportedMM, 110)
  assert.equal(job.mm, q.mm)
  assert.equal(usageFor(inv, job).grams, 6.5)
  assert.ok(result.entries.every((e) => e.transfer === transfer.id && !e.offline && e.slot === 1))
  assert.throws(() => post(q), /bereits gebuchter/)
  importHistory(
    inv,
    d,
    [{ id: job.ref, file: job.file, start: job.start, state: 'finished', mm: 200, seconds: 28 }],
    now
  )
  assert.equal(job.mm, q.mm)
  assert.equal(inv.jobs.length, 1)
})
test('unverified, running and ambiguous network matches never become a split proposal', () => {
  for (const args of [{ repeat: true }, { noLink: true }, { final: 'printing' }, { final: 'paused' }]) {
    const { job, inv, transfer, review } = network(args)
    assert.equal(transferForSplit(inv, job), null)
    assert.equal(transfer.auto, false)
    assert.throws(() => review(), /Wechselplan/)
  }
})
test('no estimated totals for failed transfers and no double debit against a matching copy', () => {
  const { job, inv, review, post, rows } = network({ final: 'failed' })
  assert.throws(() => review(), /vollständig/)
  const q = review({ rows: rows.map((r, i) => ({ ...r, mode: i ? 'skip' : 'g', amount: 1.75 })) })
  const old = { ...job, id: 'earlier', local: true }
  inv.jobs.push(old)
  inv.entries.push({ id: 'taken', job: old.id, grams: 1.75 })
  assert.throws(() => post(q), /bereits ein Verbrauch/)
  inv.entries.pop()
  inv.jobs.pop()
  assert.equal(post(q).entries.length, 1)
  assert.equal(usageFor(inv, job).grams, 1.75)
})
test('changing a linked printer, receipt, stock or job during review aborts the whole operation', () => {
  for (const mutate of [
    (n) => (n.job.file = 'other.gcode'),
    (n) => (n.transfer.relay.steps[0].color = '#341234'),
    (n) => n.job.mm++,
    (n) => (n.job.state = 'printing'),
    (n) => n.inv.spools[1].remaining--,
  ]) {
    const n = network()
    const q = n.review()
    mutate(n)
    const before = JSON.stringify(n.inv)
    assert.throws(() => n.post(q))
    assert.equal(JSON.stringify(n.inv), before)
  }
})

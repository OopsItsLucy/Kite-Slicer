'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { normalize, assign, reconcile, reverse, usageFor, Monitor } = require('../core/ledger.mjs')
const {
  recordTransfer,
  prediction,
  attachReceipt,
  observeReceipt,
  interruptReceipts,
  canEstimate,
  proposeSplit,
  comparing,
  learnedTime,
} = require('../core/transfers.mjs')
const start = 1790000000000
function setup() {
  const inv = normalize()
  const d = {
    id: 'a',
    profile: 'unit1',
    name: 'Unit 1',
    type: 'prusalink',
    hardware: '',
    status: { online: true },
  }
  const tools = ['#447788', '#776655'].map((color, i) => ({
    color,
    material: 'Basic PLA',
    spool: 'a' + i,
    type: 'PLA',
  }))
  inv.spools = tools.map((t) => ({
    name: 'Demo',
    id: t.spool,
    type: t.type,
    color: t.color,
    remaining: 100,
    total: 1000,
    diameter: 1.75,
    density: 1.24,
    price: 20,
  }))
  assign(inv, d.id, { key: 'direct', slot: 0 }, tools[0].spool, false, start)
  const stats = {
    grams: [2.98, 5.96],
    diameter: [1.75, 1.75],
    lengths: [1000, 2000],
    seconds: 3600,
    changes: 5,
  }
  const values = { name: 'Trial', tools, stats }
  const single = { ...values, tools: tools.slice(0, 1), stats: { ...stats, changes: 0 } }
  const filename = 'Trial-123abcde.gcode'
  const job = {
    id: 'run',
    ref: 'link-92',
    file: filename,
    seconds: 3600,
    mm: 0,
    start: start + 2000,
    device: d.id,
    profile: d.profile,
    state: 'printing',
  }
  return { inv, d, values, single, job, filename }
}
test('CFS rerouting uses the verified physical spools and forgets a stale channel without debiting', () => {
  const { inv,d,values,filename }=setup()
  d.type='creality'
  const slots=values.tools.map((v,i)=>({key:'1.'+i,slot:i+1,color:v.color,type:v.type,loaded:true}))
  d.status={online:true,cfs:true,slots}
  slots.forEach((s,i)=>assign(inv,d.id,s,values.tools[i].spool,true,start))
  const prepared=prediction(inv,d,values)
  const routes=[{...slots[1],tool:1},{...slots[0],tool:2}]
  const p=recordTransfer(inv,d,filename,values,{prepared,routes,auto:true})
  assert.deepEqual(p.usage.map(r=>[r.slot,r.spool]),[[2,'a1'],[1,'a0']])
  assert.equal(p.auto,false)
  slots[1].color='#FFFFFF'
  const next=recordTransfer(inv,d,filename,values,{prepared,routes})
  assert.equal(next.usage[0].spool,null)
  assert.equal(next.usage[1].spool,'a0')
  assert.deepEqual(inv.spools.map(s=>s.remaining),[100,100])
})
test('A receipt never affects stock, matches exact device and file and rejects ambiguous histories', () => {
  const { inv, d, job, values, filename } = setup()
  const p = recordTransfer(inv, d, filename, values, { now: start, auto: true })
  assert.equal(p.auto, false)
  assert.equal(p.mm, 3000)
  assert.equal(inv.entries.length, 0)
  assert.equal(attachReceipt(inv, { ...job, file: 'Another.gcode' }), null)
  assert.equal(attachReceipt(inv, { ...job, device: 'other' }), null)
  assert.equal(attachReceipt(inv, { ...job, start: start - 600000 }), null)
  const j = { ...job, file: '/usb/' + filename.toUpperCase() }
  assert.equal(attachReceipt(inv, j, start + 3000), p)
  assert.ok(j.multi)
  recordTransfer(inv, d, filename, values, { now: start })
  assert.equal(attachReceipt(inv, job), null)
})
test('Completed multi-colour split respects earlier live readings and conserves total length', () => {
  const { inv, d, job, values, filename } = setup()
  recordTransfer(inv, d, filename, values, { now: start })
  attachReceipt(inv, job)
  assert.equal(proposeSplit(inv, job), null)
  job.state = 'finished'
  job.mm = 3600
  assert.deepEqual(proposeSplit(inv, job), [
    { spool: 'a0', mm: 1200 },
    { spool: 'a1', mm: 2400 },
  ])
  reconcile(inv, job, [{ spool: 'a0', mm: 450 }], start + 6000)
  const rows = proposeSplit(inv, job)
  assert.deepEqual(rows, [
    { spool: 'a0', mm: 750 },
    { spool: 'a1', mm: 2400 },
  ])
  reconcile(inv, job, rows, start + 7000)
  assert.equal(proposeSplit(inv, job), null)
  assert.equal(usageFor(inv, job).pending, 0)
  assert.equal(comparing(inv, job).lengthDiff, 600)
})
test('PrusaLink estimate is opt-in, single-use, reversible and requires monitored completion', () => {
  const { inv, d, job, single, filename } = setup()
  const draft = prediction(inv, d, single)
  assert.equal(canEstimate(d, draft), true)
  const plan = recordTransfer(inv, d, filename, single, { now: start, auto: true })
  assert.ok(plan.auto)
  const monitor = new Monitor()
  const tick = (state, at) => {
    d.status = {
      online: true,
      jobId: job.ref,
      state,
      start: job.start / 1000,
      file: filename,
      elapsed: at / 1000,
      active: state === 'printing',
      percent: state === 'printing' ? 45 : 100,
      mm: null,
      seen: start + at,
    }
    const ticked = monitor.apply(inv, d, d.status, start + at)
    return observeReceipt(inv, d, ticked.job, start + at)
  }
  tick('printing', 6000)
  tick('printing', 9000)
  assert.equal(inv.entries.length, 0)
  const a = tick('finished', 12000).entry
  assert.equal(a.method, 'plan')
  assert.equal(a.mm, 1000)
  assert.equal(inv.entries.length, 1)
  assert.equal(comparing(inv, inv.jobs[0]).lengthDiff, null)
  tick('finished', 15000)
  job.ref = 'link-93'
  tick('printing', 25000)
  tick('finished', 28000)
  assert.equal(inv.entries.length, 1)
  reverse(inv, a, start + 30000)
  assert.equal(inv.spools[0].remaining, 100)
  tick('finished', 35000)
  assert.equal(inv.entries.length, 2)
})
test('Missing readings, a relink, closed app, low stock and file changes all prevent a debit', () => {
  for (const mode of [
    'unconfirmed',
    'relink',
    'gap',
    'short',
    'read',
    'cancelled',
    'different',
    'offline',
    'duplicate',
    'other-source',
    'different-hardware',
    'no-start',
    'restart',
    'start-late',
    'reversed-clock',
  ]) {
    const { inv, d, job, single, filename } = setup()
    recordTransfer(inv, d, filename, single, { now: start, auto: mode !== 'unconfirmed' })
    d.status = { online: true, active: true, state: 'printing', jobId: job.ref, file: filename }
    if (mode !== 'no-start') observeReceipt(inv, d, job, start + (mode === 'start-late' ? 26000 : 5000))
    if (mode === 'restart') {
      assert.equal(interruptReceipts(inv, 'unrelated'), false)
      assert.equal(interruptReceipts(inv), true)
    }
    job.state = mode === 'cancelled' ? 'cancelled' : 'finished'
    d.status = { ...d.status, online: mode !== 'offline', active: false, state: job.state }
    if (mode === 'relink') assign(inv, d.id, { key: 'direct', slot: 0 }, 'a0', true, start + 7000)
    if (mode === 'short') inv.spools[0].remaining = 1
    if (mode === 'read') job.mm = 450
    if (mode === 'different') job.file = 'Another.gcode'
    if (mode === 'duplicate') job.id = 'new-run'
    if (mode === 'other-source') d.type = 'creality'
    if (mode === 'different-hardware') d.hardware = 'other'
    observeReceipt(
      inv,
      d,
      job,
      start +
        (mode === 'gap' ? 40000 : mode === 'start-late' ? 28000 : mode === 'reversed-clock' ? 4000 : 8500)
    )
    assert.equal(inv.entries.length, 0, mode)
  }
})
test('Empirical print time uses comparable completed jobs only, with robust outlier rejection', () => {
  const { inv, d, job, values, filename } = setup()
  assert.equal(learnedTime(inv, d, 1000), null)
  const p = recordTransfer(inv, d, filename, values, { now: start })
  for (const [i, n] of [1.1, 1.2, 1.5, 8, 1.1, 1.55, 1.55].entries()) {
    inv.jobs.push({
      ...job,
      plan: p.id,
      start: start + 100000 * i,
      seconds: 3600 * n,
      state: i === 4 ? 'failed' : 'finished',
      wasPaused: i > 4,
    })
  }
  const forecast = learnedTime(inv, d, 1000)
  assert.deepEqual([forecast.count, forecast.seconds], [3, 1200])
  assert.equal(learnedTime(inv, { ...d, id: 'other' }, 1000), null)
  assert.equal(learnedTime(inv, { ...d, hardware: 'other' }, 1000), null)
})

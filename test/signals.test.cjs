const test = require('node:test')
const assert = require('node:assert/strict')
const { WatchLog, quietAt, alertEnabled } = require('../core/signals.mjs')
const status = (state, extra = {}) => ({
  online: true,
  state,
  active: state === 'printing' || state === 'paused',
  jobId: 'A',
  ...extra,
})
test('Signal log treats reconnects, idle returns and actual completion separately', () => {
  const w = new WatchLog(),
    tick = (s, t = 1000) => w.change('id', s, t)
  assert.deepEqual(tick(status('printing')), [])
  assert.deepEqual(tick({ online: false }, 5000), [])
  assert.deepEqual(w.advance('id', 29000), [])
  assert.deepEqual(w.advance('id', 30300), ['offline'])
  assert.deepEqual(w.advance('id', 32500), [])
  assert.deepEqual(tick(status('idle'), 40000), ['online', 'unknown'])
  assert.deepEqual(tick(status('printing')), ['start'])
  assert.deepEqual(tick(status('paused')), ['pause'])
  assert.deepEqual(tick(status('paused')), [])
  assert.deepEqual(tick(status('printing')), ['resume'])
  assert.deepEqual(tick(status('finished')), ['finish'])
  assert.deepEqual(tick(status('finished')), [])
  tick(status('printing'))
  assert.deepEqual(tick(status('finished', { jobId: 'B' })), ['unknown'])
  w.reset('id')
  assert.deepEqual(tick(status('printing')), [])
})
test('A confirmed change is reported once, and low stock alerts are scoped to a roll and job', () => {
  const w = new WatchLog()
  w.change('id', status('printing', { slot: 1 }))
  assert.deepEqual(w.change('id', status('printing', { slot: 3 })), ['slot'])
  assert.deepEqual(w.change('id', status('paused', { attention: true, slot: 3 })), ['attention'])
  assert.deepEqual(w.change('id', status('paused', { attention: true, slot: 3 })), [])
  assert.deepEqual(w.change('id', status('failed', { error: 3 })), ['failed'])
  const spool = { id: 'a', threshold: 90, remaining: 75 }
  assert.deepEqual(w.consumption('id', spool, { id: 'j1' }), ['stock'])
  assert.deepEqual(w.consumption('id', spool, { id: 'j1' }), [])
  assert.deepEqual(w.consumption('id', spool, { id: 'j2' }), ['stock'])
  assert.deepEqual(w.consumption('id', { ...spool, remaining: 100 }, { id: 'j2' }), [])
})
test('Quiet hours support same-day and overnight intervals and exclude the upper bound', () => {
  const c = { notices: { quiet: true, from: '22:30', to: '07:20' } }
  const at = (h, m = 0) => new Date(2026, 1, 1, h, m)
  for (const [h, m, quiet] of [
    [22, 29, false],
    [22, 30, true],
    [0, 0, true],
    [7, 19, true],
    [7, 20, false],
    [14, 45, false],
  ]) {
    assert.equal(quietAt(c.notices, at(h, m)), quiet)
    assert.equal(alertEnabled(c, 'finish', at(h, m)), !quiet)
    assert.equal(alertEnabled(c, 'start', at(h, m)), false)
  }
  c.notices.from = '06:00'
  assert.equal(quietAt(c.notices, at(7)), true)
  assert.equal(quietAt(c.notices, at(5)), false)
  assert.equal(alertEnabled({ printNotice: false }, 'finish', at(12)), false)
  assert.equal(alertEnabled({}, 'constructor', at(12)), false)
})

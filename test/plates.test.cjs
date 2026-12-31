'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os')
const { PlateStore } = require('../core/plates.cjs')
const { nextStart, schedule, localStamp, windowMinute } = require('../core/schedule.mjs')
const { readCSV } = require('../core/table.mjs')
const { unzipSync, strFromU8 } = require('../lib/fflate.js')
function workspace(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'slicer-plates-'))
  const store = new PlateStore(home)
  t.after(() => {
    store.close()
    fs.rmSync(home, { recursive: true, force: true })
  })
  return { home, store, file: path.join(home, 'Print.zip') }
}
const item = (i, code, packet) => ({
  id: 'test',
  machine: 'Model',
  process: 'Standard',
  stats: { total: 42, seconds: i, changes: 1, layerCount: 55 },
  code,
  packet,
})
test('planning · local start windows may span midnight, use an exclusive end and allow overnight printing', () => {
  const ts = (d, h, m = 0) => new Date(2026, 1, d, h, m).getTime()
  const window = [windowMinute('08:00'), windowMinute('20:00')]
  assert.equal(nextStart(ts(1, 7, 59), window), ts(1, 8))
  assert.equal(nextStart(ts(1, 8), window), ts(1, 8))
  assert.equal(nextStart(ts(1, 20), window), ts(2, 8))
  assert.equal(nextStart(ts(1, 4), window.slice().reverse()), ts(1, 4))
  assert.equal(nextStart(ts(1, 13), window.slice().reverse()), ts(1, 20))
  assert.equal(localStamp(ts(1, 4), true), '2026-02-01T04:00')
  assert.throws(() => windowMinute('24:00'))
  assert.throws(() => nextStart(ts(1, 8), [400, 400]))
  const plan = schedule(
    [
      { index: 1, stats: { total: 10, seconds: 3600, changes: 0 } },
      { index: 2, stats: { total: 12, seconds: 7200, changes: 2 } },
    ],
    { window, gap: 5, start: ts(1, 19, 30), order: 'long' }
  )
  assert.deepEqual(
    plan.rows.map((r) => r.index),
    [2, 1]
  )
  assert.equal(plan.rows[0].end, ts(1, 21, 30))
  assert.equal(plan.rows[1].at, ts(2, 8))
  assert.equal(plan.rows[1].end, ts(2, 9))
  assert.equal(plan.waiting, 37800)
  assert.equal(plan.elapsed, plan.waiting + plan.seconds)
  assert.equal(plan.total, 22)
  assert.equal(schedule([], { rates: { labor: 200, minutes: 60 } }).cost, 0)
})
test('plates · a 12-plate archive retains the first plate, the last plate, independent 3MFs and the bill of materials', async (t) => {
  const { store, file } = workspace(t)
  const list = [],
    values = []
  for (let i = 1; i <= 12; i++) {
    const code = (';plate ' + i + ' – Maßstab\n').repeat(i === 1 ? 85000 : 2)
    const packet = i % 2 ? null : new Uint8Array([0x50, 0x4b, 0x03, 0x04, i])
    const p = await store.stage(item(i, code, packet))
    assert.equal(p.hasPacket, !!packet)
    list.push({ token: p.token, name: i === 9 ? '=/../doppel' : 'Düse A', index: i })
    values.push(code)
  }
  assert.equal(await store.read(list[0].token), values[0])
  assert.throws(() => store.plan(list, 'packet'))
  assert.throws(() => store.plan([list[0], list[0]], 'both'))
  const size = await store.archive(file, list, 'both')
  assert.equal(size, fs.statSync(file).size)
  const files = unzipSync(fs.readFileSync(file))
  assert.equal(Object.keys(files).length, 19)
  assert.equal(strFromU8(files['001-Düse_A.gcode']), values[0])
  assert.equal(strFromU8(files['012-Düse_A.gcode']), values[11])
  assert.deepEqual([...files['012-Düse_A.gcode.3mf']], [80, 75, 3, 4, 12])
  assert.ok(Object.keys(files).every((name) => !/[/\\]/.test(name)))
  const table = readCSV(strFromU8(files['Druckplan.csv']))
  assert.equal(table.length, 13)
  assert.equal(table[9][1].charAt(0), "'")
  store.release([list[0].token])
  await assert.rejects(store.read(list[0].token))
  assert.equal(await store.read(list[1].token), values[1])
  store.clear()
  assert.deepEqual(fs.readdirSync(store.dir), [])
})
test('plates · interrupted and invalid archives leave an existing destination intact', async (t) => {
  const { store, file, home } = workspace(t)
  fs.writeFileSync(file, 'original')
  const p = await store.stage(item(1, ';demo'.repeat(1e5)))
  const list = [{ token: p.token, index: 1, name: 'title' }]
  let task = store.archive(file, list, 'code')
  store.cancel()
  await assert.rejects(task, /Abgebrochen/)
  assert.equal(fs.readFileSync(file, 'utf8'), 'original')
  fs.writeFileSync(store.get(p.token).code.file, 'changed')
  await assert.rejects(store.read(p.token))
  await assert.rejects(store.archive(file, list, 'code'))
  assert.equal(fs.readFileSync(file, 'utf8'), 'original')
  assert.ok(!fs.readdirSync(home).some((n) => n.endsWith('.tmp')))
})
test('plates · a new session removes stale generated files only', async (t) => {
  const { store, home } = workspace(t)
  const p = await store.stage(item(1, ';demo', new Uint8Array([1, 2])))
  fs.writeFileSync(path.join(store.dir, 'keep.code'), 'other')
  const next = new PlateStore(home)
  assert.throws(() => next.get(p.token))
  assert.deepEqual(fs.readdirSync(next.dir), ['keep.code'])
})

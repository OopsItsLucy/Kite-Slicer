'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path')
const {
  parseK1,
  boxes,
  parseK1history,
  deviceConfig,
  display,
  local,
  allowed,
  crealityCommand,
  Creality,
  parseMoon,
  parseOcto,
  upload,
  uploadName,
  DeviceHub,
} = require('../core/devices.cjs')
const { createStore, writeJSON } = require('../core/storage.cjs')
const area = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slicer-fixture-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}
const conf = { type: 'creality', ip: '192.168.10.2', name: 'Demo', profile: 'K1', enabled: false }
const material = (id, color = 'F0403267', selected = 0) => ({
  id,
  type: 'PLA',
  name: 'Basic',
  state: 1,
  percent: 100,
  color,
  selected,
})
const cfs = {
  materialBoxs: [
    { id: 2, type: 0, materials: [material(0)] },
    { id: 1, type: 0, materials: [material(0), material(1, 'FF102030', 1), { id: 2, state: 0 }] },
    { id: 0, type: 1, materials: [material(0)] },
  ],
}
test('device list · only explicit, private targets with a valid port and a local camera path', () => {
  const d = deviceConfig(conf)
  assert.equal(d.cameraPort, 8080)
  for (let ip of ['10.0.0.1', '172.16.0.1', '172.31.0.254', '192.168.2.3']) assert.ok(local(ip))
  for (let ip of ['0.0.0.0', '172.32.0.1', '192.0.2.1', 'localhost', '127.0.0.1', 'example.org'])
    assert.equal(local(ip), false)
  for (let patch of [
    { ip: '192.0.2.1' },
    { port: 0 },
    { port: 65536 },
    { cameraPath: '//other' },
    { type: 'unknown' },
  ])
    assert.throws(() => deviceConfig({ ...conf, ...patch }))
  const saved = { ...d, secret: 'placeholder' }
  assert.equal(display(saved).hasKey, true)
  assert.ok(!('secret' in display(saved)))
  assert.equal(deviceConfig({ ...conf, ip: '192.168.10.3' }, saved).secret, undefined)
  assert.equal(deviceConfig(conf, saved).secret, 'placeholder')
})
test('device list · disabled devices stay local, duplicates are rejected and removal persists', (t) => {
  const folder = area(t)
  let hub = new DeviceHub(folder, null, () => {})
  t.after(() => hub.close())
  const { id, list } = hub.save(conf)
  assert.equal(list.length, 1)
  assert.equal(list[0].status.online, false)
  assert.throws(() => hub.link(id))
  assert.throws(() => hub.save(conf))
  hub.close()
  hub = new DeviceHub(folder, null, () => {})
  assert.equal(hub.list()[0].id, id)
  assert.deepEqual(hub.remove(id), [])
  assert.throws(() => hub.get(id))
})
test('CFS · physical slot numbers, external holder and ambiguous selection', () => {
  const slots = boxes(cfs)
  assert.deepEqual(
    slots.map((x) => x.slot),
    [1, 2, 3, 5, 0]
  )
  assert.equal(slots[1].color, '#102030')
  assert.equal(slots[2].loaded, false)
  const s = parseK1({
    state: 1,
    printProgress: '42',
    usedMaterialLength: null,
    slots,
    printFileName: '/gcodes/test.gcode',
  })
  assert.equal(s.active, true)
  assert.equal(s.percent, 42)
  assert.equal(s.mm, null)
  assert.equal(s.slot, 2)
  assert.equal(s.slotKey, '1.1')
  assert.equal(s.file, 'test.gcode')
  slots[3].selected = true
  assert.equal(parseK1({ state: 1, slots }).slot, null)
})
test('Creality · simulated status and history produce read-only traffic', async (t) => {
  const messages = [],
    observed = []
  const socket = {
    readyState: 1,
    send(a) {
      messages.push(JSON.parse(a))
    },
    close() {
      this.readyState = 3
    },
  }
  const d = new Creality(
    conf,
    (s) => observed.push(s),
    () => socket
  )
  t.after(() => d.close())
  const emit = (msg) => socket.onmessage({ data: JSON.stringify(msg) })
  socket.onopen()
  emit({ model: 'Demo', state: 1, printStartTime: 5001, usedMaterialLength: 80, boxsInfo: cfs })
  emit({ usedMaterialLength: 110, printProgress: 70, state: 1 })
  assert.equal(observed.at(-1).mm, 110)
  assert.equal(observed.at(-1).slot, 2)
  const pending = d.history()
  emit({
    historyList: [
      { starttime: 5001, ismulticolor: '1', filename: 'active' },
      { starttime: 4801, printfinish: 1, ismulticolor: '0', filename: 'finished' },
    ],
  })
  const list = await pending
  assert.deepEqual(
    list.map((r) => r.state),
    ['printing', 'finished']
  )
  assert.deepEqual(
    list.map((r) => r.multi),
    [true, false]
  )
  assert.equal(messages.length, 2)
  assert.ok(messages.every((m) => m.method === 'get'))
  assert.deepEqual(parseK1history([null, {}]), [])
})
test('controls · stale or incompatible commands cannot be queued', () => {
  const on = { state: 'printing', active: true, online: true }
  assert.deepEqual(crealityCommand('pause', on), { pause: 1 })
  assert.deepEqual(crealityCommand('resume', { ...on, state: 'paused' }), { pause: 0 })
  for (let c of ['resume', 'start', 'arbitrary', 'toString']) assert.throws(() => allowed(c, on))
  for (let c of ['lightOn', 'pause', 'cancel']) assert.throws(() => allowed(c, { ...on, online: false }))
  assert.throws(() => allowed('cancel', { online: true, state: 'idle', active: false }))
})
test('HTTP parsers · Klipper and OctoPrint telemetry carry distinct filament signals', () => {
  let m = parseMoon({
    print_stats: {
      state: 'printing',
      total_duration: 100,
      filament_used: 332,
      filename: 'folder/test.gcode',
      info: { current_layer: 5, total_layer: 20 },
    },
    virtual_sdcard: { progress: 0.25 },
    fan: { speed: 0.5 },
  })
  assert.deepEqual(
    [m.active, m.mm, m.file, m.layer, m.layers, m.percent, m.left, m.fan],
    [true, 332, 'test.gcode', 5, 20, 25, 300, 50]
  )
  let p = parseOcto(
    { job: { file: { name: 'job.gcode' } }, progress: { completion: 40, printTimeLeft: 100 } },
    {
      temperature: { tool0: { actual: 210, target: 215 } },
      state: { flags: { paused: true, printing: true } },
    }
  )
  assert.deepEqual([p.state, p.percent, p.left, p.mm, p.targetNozzle], ['paused', 40, 100, null, 215])
})
test('uploads · simulated receivers get a new safe name, a file and no automatic start', async (t) => {
  const name = uploadName('Ä/../Model – so ?.gcode')
  assert.match(name, /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]+\.gcode$/)
  let calls = []
  t.mock.method(global, 'fetch', async (url, options) => {
    calls.push({ url, options })
    return Response.json({ code: 200, item: { path: name }, files: { local: { name } } })
  })
  for (let type of ['creality', 'moonraker', 'octoprint']) {
    const d = deviceConfig({ ...conf, type })
    assert.equal(await upload(d, '', name, ';demo'), name)
    const {
      options: { body, redirect },
    } = calls.at(-1)
    assert.equal(redirect, 'error')
    assert.equal(body.get('file').name, name)
    if (type !== 'creality') assert.equal(body.get('print'), 'false')
    if (type === 'octoprint') assert.equal(body.get('select'), 'false')
  }
  await assert.rejects(upload(conf, '', '../../invalid', ';demo'))
  assert.equal(calls.length, 3)
})
test('storage · recover previous workspace, clear checkpoints and detect changed jobs', (t) => {
  const folder = area(t),
    s = createStore(folder)
  const initial = s.read()
  s.save({ ...initial, config: { theme: 'dark' } })
  s.save({ ...initial, config: { theme: 'light' } })
  fs.writeFileSync(path.join(folder, 'workspace.json'), '{')
  assert.equal(s.read().config.theme, 'dark')
  s.checkpoint(new Uint8Array([0, 5, 8]))
  assert.equal(s.recoveryInfo().bytes, 3)
  assert.deepEqual([...s.recover()], [0, 5, 8])
  s.checkpoint(null)
  assert.equal(s.recover(), null)
  s.enqueue('demo', ';foo', { id: 'demo-machine', machine: 'Demo', unused: 1 })
  assert.deepEqual(s.queueMeta('demo', s.readCode('demo')), { id: 'demo-machine', machine: 'Demo' })
  assert.throws(() => s.queueMeta('demo', ';edited'))
  assert.throws(() => s.readCode('../wrong'))
  assert.throws(() => s.enqueue('nested/file', ';demo'))
  s.forget('demo')
  assert.throws(() => s.readCode('demo'))
  assert.throws(() => writeJSON(path.join(folder, 'a.json'), { notes: 'big' }, 2))
})

'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { boxes, Creality, HttpDevice, parseK1 } = require('../core/devices.cjs')
const { startSupported } = require('../core/print-capability.mjs')
const { verifyIdle, mappingFor, locateCreality, routes } = require('../core/print-start.cjs')

test('Direct start requires a supported variant, matching live model and an idle printer', () => {
  const device = { type: 'creality' }
  const idle = { online: true, state: 'idle', model: 'K1C' }
  const profile = 'Creality K1C_CFS-C'
  assert.ok(startSupported(device.type, profile))
  assert.doesNotThrow(() => verifyIdle(device, idle, profile))
  for (const change of [
    { model: '' }, { model: 'K1' }, { model: 'K1 Max' }, { online: false }, { state: 'finished' },
    { active: true }, { busy: true }, { blocked: true }, { attention: true }, { error: 101 },
  ]) assert.throws(() => verifyIdle(device, { ...idle, ...change }, profile))
  for (const type of ['moonraker', 'octoprint', 'prusalink']) {
    assert.ok(startSupported(type, 'Demo'))
    assert.throws(() => verifyIdle({ type }, { ...idle, state: 'paused' }))
  }
  assert.equal(startSupported('storage', profile), false)
  assert.equal(startSupported('creality', 'Unknown model'), false)
})

test('Creality · finished stays finished while confirmed standby permits another reviewed job', () => {
  const d = {type:'creality'}
  const done = {model:'K1', state:2, deviceState:0, printProgress:100, printLeftTime:0,
    targetBedTemp0:0, targetNozzleTemp:0, err:{errcode:0}, realTimeSpeed:10, realTimeFlow:0.04}
  const parsed = change => ({...parseK1({...done, ...change}), online:true})
  const verify = change => verifyIdle(d,parsed(change),'Creality K1')
  assert.equal(parsed().state,'finished')
  for (const err of [null, {}, {errcode: ''}, {errcode: false}]) assert.throws(()=>verify({state:0,err}))
  assert.equal(parsed().active,false)
  verify()
  verify({state:'2',deviceState:'0',printLeftTime:'0',printProgress:'100.0',err:{errcode:'0'}})
  for(const key of ['deviceState','printProgress','printLeftTime','targetBedTemp0','targetNozzleTemp','state','err']){
    for(const bad of [false,null,undefined,[],{},'', '  ', '0abc',NaN]) assert.throws(()=>verify({[key]:bad}))
  }
  for(const change of [{deviceState:1},{deviceState:1,state:0},{printProgress:99.9},{printLeftTime:1},
    {targetBedTemp0:50},{targetNozzleTemp:220},{upgradeStatus:1},{bedTempAutoPid:1},{nozzleTempAutoPid:1},
    {feedState:1},{aiPausePrint:1},{repoPlrStatus:1},{err:{errcode:4}},{err:{errcode:null}},{model:'K1C'},
    ...[1,3,4,5,6].map(state=>({state}))]) assert.throws(()=>verify(change))
})

for (const model of ['Creality K1 Max 2025', 'Creality K1C 2025']) {
  test(model + ' · the corresponding CFS-C catalogue variant matches the reported base model', () => {
    const profile = model + '_CFS-C'
    const device = { type: 'creality' }
    const status = { online: true, state: 'idle', model }
    assert.ok(startSupported(device.type, profile))
    assert.doesNotThrow(() => verifyIdle(device, status, profile))
    assert.throws(() => verifyIdle(device, { ...status, model: 'Creality K1' }, profile))
  })
}

test('CFS checks slot age, physical identity, material and unique assignments for the used tools', () => {
  const now = 1800000000000
  const slots = boxes({ materialBoxs: [{ id: 1, type: 0, materials: [
    { id: 0, type: 'PLA', state: 1, color: 'FF004488' },
    { id: 3, type: 'PLA', state: 1, color: 'FFCC1133' },
  ] }] })
  const item = { direct: true, slots: 3, used: [2, 0], tools: [{ type: 'PLA' }, {}, { type: 'PLA' }] }
  const choice = { source: 'cfs', routes: { 0: '1.3', 2: '1.0' } }
  const state = { slots, cfs: true, boxSeen: now - 1000 }
  const map = (change, selection = choice) => mappingFor(item, { ...state, ...change }, selection, now)
  assert.deepEqual(map({}).map(x => [x.id, x.materialId]), [['T1A', 3], ['T1C', 0]])
  for (const change of [{ cfs: false }, { boxSeen: 0 }, { boxSeen: now - 25000 }, { boxSeen: now + 1 },
    { slots: [...slots, slots[0]] }]) assert.throws(() => map(change))
  for (const patch of [{ loaded: false }, { external: true }, { box: 2 }, { index: 2 },
    { type: 'PETG' }, { color: null }]) {
    assert.throws(() => map({ slots: [{ ...slots[0], ...patch }, slots[1]] }))
  }
  assert.throws(() => map({}, { source: 'external' }))
  assert.throws(() => map({}, { ...choice, routes: { 0: '1.3', 2: '1.3' } }))
})

test('Only an unambiguous printer path to the exact reviewed filename is eligible', () => {
  const name = 'Demo-1234.gcode'
  const path = '/mnt/UDISK/printer_data/gcodes'
  const row = { path, name }
  assert.equal(locateCreality([row], name), path + '/' + name)
  assert.equal(locateCreality([{ ...row, name: 'other.gcode' }], name), null)
  assert.throws(() => locateCreality([row, row], name))
  assert.throws(() => locateCreality([{ ...row, path: '/another/folder' }], name))
  assert.throws(() => routes('prusalink', name, '/usb/subdir'))
  for (const type of ['creality', 'moonraker', 'octoprint', 'prusalink']) {
    for (const file of ['../other.gcode', 'old%2Ffile.gcode', 'job.gcode?other', 'job.3mf'])
      assert.throws(() => routes(type, file, '/usb'))
  }
})

// Use the real status parsers and command adapters, with every transport replaced.
for (const type of ['creality', 'moonraker', 'octoprint', 'prusalink']) {
  test(type + ' · only a live, active job can be cancelled', async t => {
    let clock = 1800000000000
    t.mock.method(Date, 'now', () => clock)
    const sent = []
    const socket = { readyState: 1, send: data => sent.push(JSON.parse(data)), close() {} }
    t.mock.method(globalThis, 'WebSocket', function () { assert.fail('Unexpected socket') })
    t.mock.method(globalThis, 'fetch', async (url, opts) => {
      const path = new URL(url).pathname
      if (opts.method) {
        sent.push([opts.method, path, opts.body && JSON.parse(opts.body)])
        return new Response(null, { status: 204 })
      }
      if (path === '/printer/objects/query') return Response.json({ result: { status: { print_stats: { state: 'printing' } } } })
      if (path === '/api/job') return Response.json({ state: 'Printing' })
      if (path === '/api/printer') return Response.json({ state: { flags: { printing: true } } })
      if (path === '/api/v1/status') return Response.json({ printer: { state: 'PRINTING' }, job: { id: 41 } })
      if (path === '/api/v1/job') return Response.json({ id: 40, file: { name: 'old.gcode' } })
      assert.fail('Unexpected read ' + path)
    })
    const config = { type, ip: '192.0.2.10', port: 80, auth: 'key' }
    const ready = Promise.withResolvers()
    const link = type === 'creality' ? new Creality(config, ready.resolve, () => socket) :
      new HttpDevice(config, ready.resolve, () => 'fixture-key')
    t.after(() => link.close())
    if (type === 'creality') socket.onmessage({ data: JSON.stringify({ state: 1, printId: 41 }) })
    const status = await ready.promise
    assert.equal(status.state, 'printing')
    if (type === 'prusalink') assert.equal(status.file, '')
    await link.command('cancel')
    const expected = {
      creality: { method: 'set', params: { stop: 1 } },
      moonraker: ['POST', '/printer/print/cancel', undefined],
      octoprint: ['POST', '/api/job', { command: 'cancel' }],
      prusalink: ['DELETE', '/api/v1/job/41', undefined],
    }
    clock += 30000
    await assert.rejects(link.command('cancel'))
    assert.deepEqual(sent, [expected[type]])
  })
}

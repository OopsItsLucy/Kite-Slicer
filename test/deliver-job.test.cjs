'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { PlateStore } = require('../core/plates.cjs')
const { deliverJob } = require('../core/deliver-job.cjs')
const { boxes, parseK1 } = require('../core/devices.cjs')

// Only comments, including a multibyte character to distinguish byte and character counts.
const code = '; Prüfplatte A\n; fixture\n'
const root = '/usr/data/printer_data/gcodes'
const types = ['creality', 'moonraker', 'octoprint', 'prusalink']
const material = (type, color) => ({ type, color, material: 'Demo ' + type })
const external = [material('PLA', '#112233')]
const multi = [...external, material('PLA', '#ABCDEF'), material('PETG', '#004488')]

// Exercise the real plate cache, upload, read-back and start code. Only the
// modal, connection registry and wire transports are test doubles.
async function fixture(t, type = 'moonraker', { cfs = false, direct = true } = {}) {
  const dir = await fs.mkdtemp(path.join(process.env.TEST_HOME || os.tmpdir(), 'kite-delivery-'))
  const slices = new PlateStore(dir)
  t.after(async () => {
    slices.close()
    await fs.rm(dir, { recursive: true, force: true })
  })
  const model = type === 'creality' ? 'Creality K1C' : 'Demo'
  const profile = { id: model + '/0.4', model, nozzle: 0.4, W: 220, D: 220, H: 250 }
  const device = { id: 'target', type, profile: profile.id, hardware: '', enabled: true,
    name: 'Test printer', ip: '192.0.2.41', port: 8088, auth: 'key' }
  const { token } = await slices.stage({
    id: profile.id, machine: model, hardware: '', code, process: 'Standard',
    tools: cfs ? multi : external, stats: { used: cfs ? [2, 0] : [0], seconds: 50, total: 3 },
  }, { direct })
  const slots = boxes({ materialBoxs: [
    { id: 1, type: 0, materials: [{ id: 0, state: 1, type: 'PETG', color: 'FF004488' }] },
    { id: 2, type: 0, materials: [{ id: 3, state: 1, type: 'PLA', color: 'FF112233' }] },
  ] })
  const latest = type === 'creality'
    ? { ...parseK1({ state: 0, model: 'K1C', cfsConnect: +cfs, slots: cfs ? slots : [], boxSeen: Date.now() }), online: true }
    : { state: 'idle', online: true, active: false }
  const h = {
    device, slices, token, open: true, fresh: true, calls: [], frames: [], phases: [],
    choice: { id: device.id, name: 'Prüfplatte / 2.gcode', approve: true, checked: true,
      source: cfs ? 'cfs' : 'external', routes: cfs ? { 0: '2.3', 2: '1.0' } : {} },
    link: { latest, isFresh: () => h.fresh },
    status: {
      '/api/v1/status': { printer: { state: 'IDLE' }, storage: { path: '/usb/', read_only: false, free_space: 10000 } },
      '/api/printer': { state: { flags: { operational: true, ready: true } } },
      '/api/job': { state: 'Operational' },
      '/printer/objects/query': { result: { status: { webhooks: { state: 'ready' },
        print_stats: { state: 'standby' }, virtual_sdcard: { is_active: false }, idle_timeout: { state: 'Ready' } } } },
    },
  }
  if (type === 'creality') {
    h.link.files = async () => [{ path: root, name: h.filename }]
    h.link.socket = { readyState: 1, send(data) {
      h.frames.push(JSON.parse(data))
      h.afterFrame?.()
    } }
  }
  const key = type === 'creality' ? '' : 'fixture-key'
  const hub = {
    list: () => [{ ...h.device, status: h.link.latest }],
    get: () => h.device, link: () => h.link, key: () => key,
  }
  const assertOpen = () => { if (!h.open) throw Error('Review closed') }
  const review = async (data, approve, refresh) => {
    h.review = data
    h.refresh = refresh
    await h.beforeApproval?.()
    return approve(h.choice, { assertOpen, progress(phase) { assertOpen(); h.phases.push(phase) } })
  }
  h.send = request => deliverJob({ hub, slices, review, catalog: [profile] }, { token, intent: 'print', ...request })

  t.mock.method(globalThis, 'WebSocket', function () { assert.fail('Unexpected socket') })
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const { pathname, host } = new URL(url)
    const method = opts.method || 'GET'
    h.calls.push({ action: method + ' ' + pathname, host, ...opts })
    if (method === 'PUT' || opts.body instanceof FormData) {
      const file = opts.body instanceof FormData ? opts.body.get('file') : null
      h.filename = file ? file.name : pathname.split('/').at(-1)
      h.bytes = file ? Buffer.from(await file.arrayBuffer()) : Buffer.from(opts.body)
      await h.afterUpload?.()
      if (h.uploadReply) return Response.json(h.uploadReply)
      if (type === 'prusalink') return new Response(null, { status: 201 })
      if (type === 'creality') return Response.json({ code: 200 })
      if (type === 'octoprint') return Response.json({ files: { local: { path: h.filename } }, done: true })
      return Response.json({ item: { root: 'gcodes', path: h.filename }, print_started: false })
    }
    if (method === 'GET' && h.status[pathname]) return Response.json(h.status[pathname])
    if (method==='GET'&&type==='prusalink'&&pathname==='/api/v1/files/usb/'+h.filename)
      return Response.json({refs:{download:h.prusaRef??('/api/files/usb/'+h.filename+'/raw')}})
    if (method === 'GET' && pathname.includes(h.filename)) {
      h.onRead?.()
      return new Response(h.remote ?? h.bytes)
    }
    if (method === 'POST') {
      if (h.lostReply) throw Error('Connection lost after request')
      return type === 'moonraker' ? Response.json({ result: 'ok' }) : new Response(null, { status: 204 })
    }
    assert.fail('Unexpected request ' + method + ' ' + pathname)
  })
  return h
}

test('K1 · a finished job allows the next confirmed print without clearing the panel or repeating a start', async t => {
  const h = await fixture(t,'creality')
  h.link.latest={...parseK1({model:'K1C',state:2,deviceState:0,printProgress:100,printLeftTime:0,
    targetBedTemp0:0,targetNozzleTemp:0,err:{errcode:0}}),online:true}
  assert.equal((await h.send()).state,'requested')
  assert.equal(h.frames.length,1)
  await assert.rejects(h.send(),/bereits angefordert/)
  assert.equal(h.frames.length,1)
})

test('K1 · a busy state during the transfer vetoes a previously eligible completed job', async t => {
  const h = await fixture(t,'creality')
  const done={model:'K1C',state:2,deviceState:0,printProgress:100,printLeftTime:0,
    targetBedTemp0:0,targetNozzleTemp:0,err:{errcode:0}}
  h.link.latest={...parseK1(done),online:true}
  h.afterUpload=()=>{h.link.latest={...parseK1({...done,deviceState:1}),online:true}}
  assert.equal((await h.send()).state,'withheld')
  assert.equal(h.frames.length,0)
})

for (const type of types) {
  test(type + ' · storing only copies the file, printing verifies that exact copy before one start', async t => {
    const h = await fixture(t, type)
    const store = await h.send({ intent: 'store', checked: true, print: true })
    assert.equal(store.state, 'stored')
    assert.equal(h.review.kind, 'store')
    assert.deepEqual(h.phases, ['sending'])
    assert.equal(h.frames.length, 0)
    assert.equal(h.calls.length, type === 'prusalink' ? 2 : 1)
    const upload = h.calls.at(-1)
    if (type === 'prusalink') {
      assert.equal(upload.headers['Print-After-Upload'], '?0')
      assert.equal(upload.headers.Overwrite, '?0')
    } else {
      assert.equal(upload.body.get('print'), type === 'creality' ? null : 'false')
      if (type === 'octoprint') assert.equal(upload.body.get('select'), 'false')
    }
    h.calls.length = h.phases.length = 0
    const result = await h.send()
    const name = result.filename
    assert.equal(result.state, 'requested', result.reason)
    assert.equal(h.review.kind, 'print')
    assert.equal(name, h.filename)
    assert.match(name, /^[A-Za-z0-9_-]+\.gcode$/)
    assert.equal(h.bytes.toString(), code)
    assert.deepEqual(h.phases, ['sending', 'checking', 'starting'])
    for (const call of h.calls) {
      assert.equal(call.host, '192.0.2.41:8088')
      assert.equal(call.redirect, 'error')
      assert.equal(call.headers['X-Api-Key'], type === 'creality' ? undefined : 'fixture-key')
    }
    const actions = h.calls.map(c => c.action)
    const last = h.calls.at(-1)
    if (type === 'creality') {
      assert.deepEqual(actions, ['POST /upload/' + name, 'GET /downloads/gcode/' + name])
      assert.deepEqual(h.frames, [{ method: 'set', params: { opGcodeFile: 'printprt:' + root + '/' + name, enableSelfTest: 0 } }])
    } else if (type === 'moonraker') {
      assert.deepEqual(actions, ['POST /server/files/upload', 'GET /server/files/gcodes/' + name,
        'GET /printer/objects/query', 'POST /printer/print/start'])
      assert.deepEqual(JSON.parse(last.body), { filename: name })
    } else if (type === 'octoprint') {
      assert.equal(actions[0], 'POST /api/files/local')
      assert.equal(actions[1], 'GET /downloads/files/local/' + name)
      assert.deepEqual(actions.slice(2, -1).sort(), ['GET /api/job', 'GET /api/printer'])
      assert.equal(last.action, 'POST /api/files/local/' + name)
      assert.deepEqual(JSON.parse(last.body), { command: 'select', print: true })
    } else {
      const path = '/api/v1/files/usb/' + name
      assert.deepEqual(actions, ['GET /api/v1/status', 'PUT ' + path, 'GET '+path, 'GET /api/files/usb/' + name + '/raw',
        'GET /api/v1/status', 'POST ' + path])
      assert.equal(last.body, undefined)
    }
  })
}

test('PrusaLink · metadata cannot redirect verification to a different file or host',async t=>{
  const h=await fixture(t,'prusalink')
  h.prusaRef='https://unrelated.invalid/download'
  const result=await h.send()
  assert.equal(result.state,'withheld')
  assert.equal(h.calls.length,3)
  assert.ok(!h.calls.some(x=>x.method==='POST'))
})

test('Creality · sparse sliced tools are mapped to the approved CFS boxes before calibrated start', async t => {
  const h = await fixture(t, 'creality', { cfs: true })
  h.choice.calibrate = true
  const result = await h.send()
  assert.equal(result.state, 'requested', result.reason)
  assert.deepEqual(h.review.tools.map(tool => tool.index), [0, 2])
  assert.deepEqual(result.routes.map(({tool,key,slot}) => [tool,key,slot]), [[1,'2.3',8],[3,'1.0',1]])
  const path = root + '/' + result.filename
  assert.deepEqual(h.frames, [
    { method: 'set', params: { colorMatch: { path, list: [
      { id: 'T1A', type: 'PLA', color: '#112233', boxId: 2, materialId: 3 },
      { id: 'T1C', type: 'PETG', color: '#004488', boxId: 1, materialId: 0 },
    ] } } },
    { method: 'set', params: { multiColorPrint: { gcode: path, enableSelfTest: 1 } } },
  ])
})

test('Creality · a changed spool after colour matching prevents the final start frame', async t => {
  const h = await fixture(t, 'creality', { cfs: true })
  h.afterFrame = () => {
    const state = h.link.latest
    h.link.latest = { ...state, slots: state.slots.map(slot => ({ ...slot, color: '#99BB00' })) }
  }
  const result = await h.send()
  assert.equal(result.state, 'withheld')
  assert.equal(h.frames.length, 1)
  assert.ok(h.frames[0].params.colorMatch)
  assert.deepEqual(h.phases, ['sending', 'checking'])
})

test('The project request cannot approve, tick the readiness check or introduce an unreviewed target', async t => {
  const h = await fixture(t)
  const request = { approve: true, checked: true, id: h.device.id, filename: 'old.gcode' }
  h.choice.approve = false
  assert.equal(await h.send(request), null)
  h.choice.approve = true
  h.choice.checked = false
  await assert.rejects(h.send(request))
  h.choice.checked = true
  h.choice.id = 'other'
  await assert.rejects(h.send(request))
  assert.deepEqual(h.calls, [])
})

test('A queued file remains transferable but cannot gain direct-start permission from a request', async t => {
  const h = await fixture(t, 'moonraker', { direct: false })
  await assert.rejects(h.send({ direct: true }))
  assert.equal(h.review, undefined)
  assert.equal(h.calls.length, 0)
  assert.equal((await h.send({ intent: 'store' })).state, 'stored')
  assert.equal(h.calls.length, 1)
})

test('A same-size local edit or an expired plate token never reaches the network', async t => {
  const h = await fixture(t)
  await fs.writeFile(h.slices.get(h.token).code.file, code.replace(' A', ' B'))
  await assert.rejects(h.send())
  h.slices.release([h.token])
  await assert.rejects(h.send())
  assert.deepEqual(h.calls, [])
})

for (const [label, change] of [
  ['printer replaced', h => { h.device = { ...h.device, ip: '192.0.2.42' } }],
  ['connection replaced', h => { h.link = { ...h.link } }],
  ['socket reconnected', h => { h.link.socket = { ...h.link.socket } }],
  ['hardware changed', h => { h.device.hardware = '{"zOffset":0.2}' }],
  ['status stale', h => { h.fresh = false }],
]) {
  test('Review expires before upload when ' + label, async t => {
    const h = await fixture(t, 'creality')
    h.beforeApproval = () => change(h)
    await assert.rejects(h.send())
    assert.deepEqual(h.calls, [])
    assert.deepEqual(h.frames, [])
  })
}

for (const [label, change] of [
  ['review cancelled', h => { h.open = false }],
  ['plate released', h => { h.slices.release([h.token]) }],
  ['printer replaced', h => { h.device = { ...h.device, ip: '192.0.2.42' } }],
  ['new job', h => { h.link.latest = { online: true, active: true, state: 'printing', jobId: 'other' } }],
]) {
  test('Copy completes without a start when interrupted during upload · ' + label, async t => {
    const h = await fixture(t)
    h.afterUpload = () => change(h)
    const result = await h.send()
    assert.equal(result.state, 'withheld')
    assert.equal(result.filename, h.filename)
    assert.deepEqual(h.calls.map(c => c.action), ['POST /server/files/upload'])
  })
}

test('Wrong digest, truncated, empty and oversized read-backs each withhold a start', async t => {
  const h = await fixture(t)
  for (const remote of [code.replace(' A', ' B'), code.slice(0, -1), '', code + '\n']) {
    h.remote = remote
    const result = await h.send()
    assert.equal(result.state, 'withheld')
    assert.deepEqual(h.calls.map(c => c.action), ['POST /server/files/upload', 'GET /server/files/gcodes/' + result.filename])
    h.calls.length = 0
  }
})

for (const type of ['moonraker', 'octoprint']) {
  test(type + ' · an upload acknowledgement for another file is rejected', async t => {
    const h = await fixture(t, type)
    const other = { path: 'old.gcode' }
    h.uploadReply = { item: other, files: { local: other } }
    await assert.rejects(h.send())
    assert.equal(h.calls.length, 1)
  })
}

for (const type of ['moonraker', 'octoprint', 'prusalink']) {
  test(type + ' · the final live status overrides an idle snapshot', async t => {
    const h = await fixture(t, type)
    h.onRead = () => {
      if (type === 'moonraker') h.status['/printer/objects/query'].result.status.virtual_sdcard.is_active = true
      if (type === 'octoprint') h.status['/api/job'].state = 'Printing'
      if (type === 'prusalink') h.status['/api/v1/status'].job = { id: 21 }
    }
    assert.equal((await h.send()).state, 'withheld')
    assert.deepEqual(h.phases, ['sending', 'checking'])
    assert.equal(h.calls.filter(c => c.method === 'POST' || c.method === 'PUT').length, 1)
  })
}

test('Refresh an open review after a job finishes without sending or silently changing printers', async t => {
  const h = await fixture(t, 'creality')
  const latest = h.link.latest
  h.link.latest = { ...latest, active:true, state:'printing' }
  h.beforeApproval = () => {
    assert.ok(h.review.targets[0].issue)
    assert.throws(() => h.refresh('another'))
    h.link.latest = { ...latest, state:'finished', readyAfterFinish:true, percent:100 }
    assert.equal(h.refresh(h.device.id).issue, '')
    assert.equal(h.frames.length, 0)
    assert.equal(h.calls.length, 0)
  }
  assert.equal((await h.send()).state, 'requested')
  assert.equal(h.frames.length, 1)
})

test('Concurrent transfers are excluded and cancellation during read-back releases the printer', async t => {
  const h = await fixture(t)
  h.afterUpload = async () => {
    h.afterUpload = null
    await assert.rejects(h.send({ intent: 'store' }))
  }
  h.onRead = () => { h.open = false }
  assert.equal((await h.send()).state, 'withheld')
  assert.equal(h.calls.filter(c => c.method === 'POST').length, 1)
  h.open = true
  assert.equal((await h.send({ intent: 'store' })).state, 'stored')
})

test('Losing the start acknowledgement does not repeat the command or permit an immediate duplicate', async t => {
  const h = await fixture(t)
  h.lostReply = true
  assert.equal((await h.send()).state, 'uncertain')
  const count = h.calls.length
  assert.equal(h.calls.filter(c => c.action === 'POST /printer/print/start').length, 1)
  await assert.rejects(h.send())
  assert.equal(h.calls.length, count)
})

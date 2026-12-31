'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const {
  challenge,
  authorization,
  fetchPrusa,
  parsePrusa,
  prusaAction,
  chooseStorage,
  queryPrusa,
} = require('../core/prusalink.cjs')
const { deviceConfig, upload, HttpDevice } = require('../core/devices.cjs')
const testPrinter = () =>
  deviceConfig({
    type: 'prusalink',
    user: 'maker',
    name: 'Demo',
    ip: '192.168.10.45',
    enabled: false,
    profile: 'Demo',
  })
const status = {
  printer: {
    state: 'PRINTING',
    temp_bed: 55,
    temp_nozzle: 224,
    target_nozzle: 225,
    target_bed: 55,
    speed: 90,
    flow: 100,
    fan_print: 5030,
  },
  job: { id: 5, time_printing: 123, time_remaining: 335, progress: 25 },
  storage: { path: '/usb/', read_only: false, free_space: 4000 },
}
const detail = { id: 5, file: { display_name: 'Calibration.gcode' } }
const response = (body) =>
  new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } })
test('PrusaLink · known HTTP Digest interoperability vectors (RFC 7616 §3.9.1)', () => {
  // Public HTTP Digest example, https://www.rfc-editor.org/rfc/rfc7616#section-3.9.1
  const cnonce = 'f2/wE4q74E6zIJEtWaHKaf5wv/H5QzzpXusqGemxURZJ'
  for (const [algorithm, expected] of [
    ['SHA-256', '753927fa0e85d155564e2e272a28d1802ca10daf4496794697cf8db5856cb6c1'],
    ['MD5', '8ca523f5e9506fed4657c9700eebdbec'],
  ]) {
    const state = challenge(
      'Digest realm="http-auth@example.org", qop="auth, auth-int", algorithm=' +
        algorithm +
        ', nonce="7ypf/xlj9XXwfDPEoM4URrv/xwf94BcCAzFZH4GiTo0v"'
    )
    const header = authorization(state, 'Mufasa', 'Circle of Life', 'GET', '/dir/index.html', cnonce)
    assert.ok(header.includes('response="' + expected + '"'))
    assert.match(header, /nc=00000001/)
    assert.match(
      authorization(state, 'Mufasa', 'Circle of Life', 'GET', '/dir/index.html', cnonce),
      /nc=00000002/
    )
  }
  assert.throws(() => challenge('Basic realm="printer"'))
  assert.throws(() => challenge('Digest realm="printer",qop="bogus",nonce="test"'))
})
test('PrusaLink · fresh challenge uses a status read and never repeats a write', async (t) => {
  const routes = []
  t.mock.method(global, 'fetch', async (url, options) => {
    routes.push({ url, options })
    return new Response(null, {
      status: 401,
      headers: { 'WWW-Authenticate': 'Digest realm="printer", nonce="sample", qop="auth", stale=true' },
    })
  })
  const d = testPrinter()
  await assert.rejects(fetchPrusa(d, '/api/v1/job/2/pause', { method: 'PUT' }, 'example-input'))
  assert.equal(routes.length, 2)
  assert.match(routes[0].url, /\/api\/v1\/status$/)
  assert.equal(routes[0].options.method, undefined)
  assert.equal(routes[1].options.method, 'PUT')
  assert.ok(!JSON.stringify(routes).includes('example-input'))
  assert.equal(routes[1].options.redirect, 'error')
  const saved = { ...d, secret: 'stored' }
  for (const change of [
    { port: 81 },
    { user: 'other' },
    { auth: 'key' },
    { type: 'octoprint' },
    { ip: '192.168.1.23' },
  ])
    assert.equal(deviceConfig({ ...d, ...change }, saved).secret, undefined)
})
test('PrusaLink · known status, job identity, display units, missing fields and attention states', async () => {
  const s = await queryPrusa({}, async (uri) => (uri === '/api/v1/status' ? status : detail))
  assert.deepEqual(
    [s.state, s.requestId, s.file, s.percent, s.left, s.speedPercent, s.fanRpm, s.flowPercent, s.mm],
    ['printing', 5, 'Calibration.gcode', 25, 335, 90, 5030, 100, null]
  )
  assert.equal(parsePrusa(status, { ...detail, id: 6 }).file, '')
  assert.equal(parsePrusa({ printer: { state: 'READY' } }).nozzle, null)
  const attention = parsePrusa({ ...status, printer: { state: 'ATTENTION' } })
  assert.equal(attention.active, true)
  assert.equal(attention.blocked, true)
  assert.throws(() => prusaAction({ ...attention, online: true }, 'resume'))
  assert.throws(() => prusaAction({ ...s, online: true, requestId: null }, 'cancel'))
  assert.throws(() => prusaAction({ ...s, online: true }, 'resume'))
  assert.deepEqual(prusaAction({ ...s, online: true }, 'pause'), {
    path: '/api/v1/job/5/pause',
    method: 'PUT',
  })
  assert.deepEqual(prusaAction({ ...s, online: true }, 'cancel'), { path: '/api/v1/job/5', method: 'DELETE' })
  assert.deepEqual(prusaAction({ ...s, online: true, state: 'paused' }, 'resume'), {
    path: '/api/v1/job/5/resume',
    method: 'PUT',
  })
})
test('PrusaLink · polling and controls use the same reported job', async (t) => {
  const seen = []
  t.mock.method(global, 'fetch', async (url, opts) => {
    seen.push([new URL(url).pathname, opts.method || 'GET'])
    if (url.endsWith('/status')) return response(status)
    if (url.endsWith('/job')) return response(detail)
    return new Response(null, { status: 204 })
  })
  const link = await new Promise((resolve) => {
    const http = new HttpDevice(
      { ...testPrinter(), auth: 'key' },
      () => resolve(http),
      () => 'demo'
    )
  })
  t.after(() => link.close())
  assert.equal(link.latest.jobId, 'link-5')
  await link.command('pause')
  assert.deepEqual(seen, [
    ['/api/v1/status', 'GET'],
    ['/api/v1/job', 'GET'],
    ['/api/v1/job/5/pause', 'PUT'],
  ])
  await assert.rejects(link.history())
})
test('PrusaLink · file upload requires a writable volume, refuses overwrite and never initiates printing', async (t) => {
  const calls = []
  t.mock.method(global, 'fetch', async (url, opts) => {
    calls.push([url, opts])
    if (url.endsWith('/status')) return response(status)
    return new Response(null, { status: 201 })
  })
  const name = 'sample-1234.gcode',
    device = { ...testPrinter(), auth: 'key' }
  assert.equal(await upload(device, 'example', name, ';demo'), name)
  const [uri, options] = calls.at(-1)
  assert.equal(new URL(uri).pathname, '/api/v1/files/usb/' + name)
  assert.equal(options.method, 'PUT')
  assert.equal(options.headers['Print-After-Upload'], '?0')
  assert.equal(options.headers.Overwrite, '?0')
  assert.equal(options.body.toString(), ';demo')
  assert.equal(chooseStorage(null, { storage_list: [{ path: '/local', read_only: false }] }, 1), '/local')
  for (const storage of [
    { path: '/usb', read_only: true },
    { path: '/a/b', read_only: false },
    { path: '/usb', read_only: false, free_space: 80 },
  ])
    assert.throws(() => chooseStorage(storage, null, 100))
  assert.throws(() => chooseStorage({ path: '/usb' }, null, 100))
})

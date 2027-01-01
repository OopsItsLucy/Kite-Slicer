'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os')
const { DeviceHub } = require('../core/devices.cjs')
const {
  printerName,
  localLabel,
  setLocalLabel,
  modelLabel,
  deviceForLabel,
} = require('../core/printer-name.mjs')

test('a friendly label never changes a printer, variant or nozzle key', () => {
  const id = 'A/K1 0.4 nozzle',
    variant = 'favourite'
  assert.equal(modelLabel({ model: 'Creality K1', series: 'Imported K1' }), 'Creality K1')
  assert.equal(printerName('  Atelier   Nord  '), 'Atelier Nord')
  for (const v of ['  ', '', 'x'.repeat(61), 'a\nb', 'x\u202eabc', [], null])
    assert.throws(() => printerName(v))
  const a = setLocalLabel(null, id, null, 'K1 Links')
  const b = setLocalLabel(a, id, variant, 'K1 Rechts')
  assert.equal(localLabel(b, id, variant), 'K1 Rechts')
  assert.equal(localLabel(b, id, null), 'K1 Links')
  assert.equal(localLabel(a, id, variant), '')
  assert.equal(localLabel(b, 'A/K1 0.6 nozzle', null), '')
  assert.equal(localLabel(setLocalLabel(b, id, variant, null), id, variant), '')
  assert.equal(localLabel(b, id, variant), 'K1 Rechts')
})
test('current device wins over another printer with the same profile and only in the same variant', () => {
  const list = [
    { id: 'one', profile: 'a', status: { online: true } },
    { id: 'two', profile: 'a' },
    { id: 'three', profile: 'a', variant: 'variant' },
  ]
  assert.equal(deviceForLabel(list, 'a', null, 'two').id, 'two')
  assert.equal(deviceForLabel(list, 'a', null, 'three').id, 'one')
  assert.equal(deviceForLabel(list, 'a', 'variant', 'two').id, 'three')
  assert.equal(deviceForLabel(list, 'b', null, 'one'), undefined)
})
test('renaming is local, persistent and does not reconnect, rekey or recreate the device', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kite-name-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const hub = new DeviceHub(dir, null, () => {}, null)
  const { id } = hub.save({
    type: 'moonraker',
    ip: '192.168.5.11',
    name: 'Original',
    profile: 'A/Printer',
    enabled: false,
  })
  hub.get(id).secret = 'example-encrypted-value'
  const prior = { ...hub.get(id) }
  const second = hub.save({ name: 'Other', type: 'storage', profile: 'A/Printer', places: 2 }).id
  const keep = { latest: { online: true }, close: () => assert.fail('Link should stay open') }
  hub.links.set(id, keep)
  hub.start = () => assert.fail('Rename should not start a connection.')
  assert.deepEqual(hub.rename(id, 'Printer North'), { id, name: 'Printer North' })
  assert.equal(hub.link(id), keep)
  assert.deepEqual(hub.get(id), { ...prior, name: 'Printer North' })
  assert.equal(hub.list().find((d) => d.id === id).secret, undefined)
  assert.throws(() => hub.rename(id, 'Other'))
  assert.throws(() => hub.rename(second, '  '))
  const restored = new DeviceHub(dir, null, () => {}, null)
  assert.deepEqual(restored.get(id), { ...prior, name: 'Printer North' })
  assert.equal(restored.get(second).name, 'Other')
  hub.persist = () => {
    throw Error('Storage unavailable')
  }
  assert.throws(() => hub.rename(id, 'North'), /Storage unavailable/)
  assert.equal(hub.get(id).name, 'Printer North')
})

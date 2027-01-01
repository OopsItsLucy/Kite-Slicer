'use strict'
const test = require('node:test')
const A = require('node:assert/strict')
const {
  envelope,
  printerQuery,
  finderSize,
  matchPrinter,
  orderPrinterRows,
  printerVolume,
} = require('../core/printer-finder.mjs')
const machine = {
  series: 'Kobra 2 Pro',
  v: 'Anycubic',
  nozzle: 0.4,
  nozzles: [0.4],
  cap: 1,
  W: 220,
  D: 220,
  H: 250,
  circle: false,
  passed: true,
}
test('search by nickname, model number, German umlaut or system, without mixing accessory and model numbers', () => {
  const k2 = ['Anycubic Kobra 2 Pro', 'Büro Süd']
  for (const query of ['Buro', 'Buero Sued', '2 pro kobra', 'Cobra Pro 2', 'Anycubic Cobra 2 Pro', 'Cobra2Pro', 'KoBrA2Pro', 'süd anycubic', 'Kobra2', 'Üro Süd'])
    A.ok(printerQuery(query)(k2), query)
  const k4 = ['Anycubic Kobra 4 0.4 nozzle', 'Anycubic']
  A.ok(!printerQuery('Kobra 2 Pro')(k4, 'ACE 2 Pro'))
  A.ok(!printerQuery('2 Pro Anycubic Kobra')(k4, 'ACE 2 Pro'))
  A.ok(printerQuery('Kobra ACE 2 Pro')(k4, 'ACE 2 Pro'))
  A.ok(printerQuery('ACE')(k4, 'ACE 2 Pro'))
  A.ok(!printerQuery('Kobra 2')(['Anycubic Kobra 3 0.2 nozzle']))
  A.ok(printerQuery('Büro')(['Buero']))
  A.ok(printerQuery('Drucker SüD')(['Drucker Sued']))
  A.equal(printerQuery('+++')(k2), true)
})
test('rectangles, circular beds, 90-degree turns and customised dimensions', () => {
  const e = { ...machine, W: 240, D: 150 }
  const box = { width: 149, depth: 220, height: 250 }
  A.equal(finderSize(e, box, false), false)
  A.ok(finderSize(e, box))
  A.ok(!finderSize(e, { ...box, height: 250.01 }))
  A.ok(!finderSize(e, { ...box, depth: NaN }))
  const round = {
    ...e,
    custom: { setup: { machine: { size: { width: 160, depth: 160, height: 200, kind: 'circle' } } } },
  }
  A.deepEqual(envelope(round), { width: 160, depth: 160, height: 200, circle: true })
  A.ok(finderSize(round, { width: 96, depth: 128 }))
  A.ok(!finderSize(round, { width: 114, depth: 114 }))
  A.ok(!finderSize(round, { height: 201 }))
  A.ok(Math.abs(printerVolume(round) - Math.PI * 6400 * 200) < 0.001)
})
test('filter on actual nozzle list, tool count, vendor, stock checks and bed shape', () => {
  const multi = {
    ...machine,
    nozzles: [0.4, 0.4, 0.6, 0.6],
    cap: 4,
    system: 'Toolchanger',
    block: 'unsupported',
  }
  A.ok(matchPrinter(multi, { system: 'Toolchanger', diameter: 0.6, slots: 4 }))
  A.ok(!matchPrinter(multi, { onlyPassed: true }))
  for (let q of [{ system: 'AMS' }, { slots: 2 }, { shape: 'round' }, { vendor: 'Prusa' }, { diameter: 0.6 }])
    A.ok(!matchPrinter(machine, q))
  A.ok(
    matchPrinter(machine, { vendor: 'Anycubic', shape: 'flat', diameter: 0.4, slots: 1, onlyPassed: true })
  )
  A.ok(!matchPrinter({ ...machine, custom: { name: 'Custom' } }, { onlyPassed: true }))
})
test('sort groups without changing the order of nozzles, favourites or original catalogue', () => {
  const large = { ...machine, series: 'Kobra 12', W: 350, H: 350, cap: 4 }
  const group = [[large, machine], [{ ...large, block: 'x' }], [machine]]
  for (const order of ['smallest', 'name'])
    A.deepEqual(orderPrinterRows(group, order), [group[2], group[0], group[1]])
  for (const order of ['largest', 'slots'])
    A.deepEqual(orderPrinterRows(group, order), [group[0], group[2], group[1]])
  A.deepEqual(group[0], [large, machine])
  A.equal(orderPrinterRows(group, ''), group)
})

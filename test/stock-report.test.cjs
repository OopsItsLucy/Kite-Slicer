'use strict'
const test = require('node:test')
const A = require('node:assert/strict')
const fs = require('node:fs')
const { createHash } = require('node:crypto')
const { project, moduleFile, standalone, bridgeRecord, probeRecord } = require('../tools/stock-report.cjs')
const data = require('../ui/verified-profiles.mjs').default

test('the offline measurements match the checked-in compatibility matrix without a local installation', () => {
  const matrix = require('../compatibility.json')
  const { rows } = data,
    all = new Map(rows.map((r) => [r.id, r]))
  A.equal(all.size, rows.length)
  A.deepEqual([...all.keys()].sort(), Object.keys(matrix).sort())
  for (const [id, r] of all) {
    A.equal(!!r.reason, !matrix[id].pass)
    A.equal(!!r.badge, matrix[id].pass)
    A.equal(!!r.colour, matrix[id].pass && r.cap >= 4)
    if (!matrix[id].pass) continue
    A.ok(r.first > 0 && r.layer > 0 && r.material && r.process)
    A.ok(r.badge.sec > 0 && r.badge.g > 0 && r.badge.n > 0)
    if (r.colour) A.ok(r.colour.swap >= 3 && r.colour.g > 0)
  }
  A.equal(all.get('Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle').pause, 'M600')
  const k1 = all.get('Creality/Creality K1 0.4 nozzle').bridge,
    kobra = all.get('Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle').bridge
  A.ok(rows.every((r) => !!r.shelf === !!r.bridge))
  A.deepEqual([k1.start.angle, k1.fast.angle, k1.fine.angle], [0, 40, 46])
  A.ok(k1.fine.peak < k1.fast.peak && k1.fast.peak < k1.start.peak)
  A.equal(k1.fine.partial, 0)
  A.deepEqual([kobra.fast.angle, kobra.fine.angle], [45, 46])
  A.ok(kobra.fine.peak < kobra.fast.peak && kobra.fast.peak < kobra.start.peak)
  A.equal(kobra.fine.partial, 0)
  A.ok(
    rows.every(
      (r) => !!r.probe === !!r.shelf && (!r.probe || (r.probe.gaps.length === 5 && r.probe.deviation <= 0.05))
    )
  )
  A.equal(all.get('Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle').probe.gaps[2].peak, 19.997)
  A.equal(all.get('Creality/Creality K1 0.4 nozzle').probe.gaps[2].peak, 20.08)
  A.ok(rows.some((x) => x.bridge?.fine.angle === 0))
  A.ok(rows.every((r) => !r.bridge || (r.bridge.tests >= 5 && r.bridge.tests <= 10)))
  A.equal(all.get('Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle').first, 0.24)
  A.equal(all.get('Creality/Creality K1_CFS-C 0.4 nozzle').shelf.full.local, 0)
  A.equal(all.get('LONGER/LONGER LK10 (0.2 nozzle)').first, 0.16)
  A.equal(all.get('Kingroon/Kingroon KP3S V1 0.4 nozzle').layer, 0.2)
  A.ok(rows.some((x) => x.reason === 'mixed'))
  A.ok(rows.some((x) => x.pause === '-'))
  A.equal(
    moduleFile(data),
    fs.readFileSync(require.resolve('../ui/verified-profiles.mjs'), 'utf8').replace(/\r\n/g, '\n')
  )
})

test('five-span evidence strips notes, rejects mismatches and requires a measured round trip', () => {
  const readings = [14, 17, 20, 23, 26].map((span) => ({
    span,
    peak: span + 0.04,
    paths: 24,
    z: 4.2,
    note: 'private',
  }))
  const item = {
    id: 'digital',
    angle: 46,
    material: 'm',
    deviation: 0.01,
    seconds: 907,
    layers: 32,
    mass: 6.14,
    readings,
    path: 'private',
  }
  const output = probeRecord(item, 'm')
  A.equal(output.gaps.length, 5)
  A.doesNotMatch(JSON.stringify(output), /private/)
  for (const change of [
    { angle: 45 },
    { material: 'other' },
    { error: 'failure' },
    { mass: -0.01 },
    { layers: 0 },
    { seconds: 1.5 },
    { deviation: undefined },
    { deviation: 0.051 },
    { readings: readings.slice(0, 4) },
    ...[{ paths: 0 }, { paths: 0.1 }, { z: 4.8 }, { span: 22 }, { peak: 27 }].map((a) => ({
      readings: readings.map((r, i) => (i === 4 ? { ...r, ...a } : r)),
    })),
  ])
    A.throws(() => probeRecord({ ...item, ...change }, 'm'))
})

function example() {
  const catalog = {
    catalog: [
      {
        id: 'p',
        model: 'P',
        v: 'B',
        W: 200,
        D: 200,
        H: 200,
        rectangle: true,
        nozzle: 0.6,
        nozzles: [0.6],
        cap: 1,
        passed: true,
      },
    ],
    meta: () => ({ fil: 'Original material', proc: 'Original profile' }),
  }
  const badge = {
    id: 'p',
    source: 'badge',
    options: { material: '@stock' },
    material: 'Original material',
    process: 'Original profile',
    seconds: 1200,
    grams: 5.7,
    layer: 0.2,
    first: 0.25,
    layers: 42,
    changes: 0,
    tools: 1,
    drift: 0.00001,
    shift: 0,
    massDifference: 0,
    timeDifference: 1,
    comment: 'private library name',
    path: 'private scratch directory',
  }
  return {
    catalog,
    badge,
    runs: { badge: [badge], colour: [], shelf: [], flange: [], pauses: [], bridges: [], probes: [] },
  }
}

test('published results contain an explicit selection of numeric output and stock metadata only', () => {
  const { catalog, badge, runs } = example()
  const out = project(catalog, runs)
  A.doesNotMatch(JSON.stringify(out), /private/)
  A.equal(out.rows[0].material, badge.material)
  badge.material = 'Unapproved material'
  A.throws(() => project(catalog, runs), /setup/)
  badge.material = 'Original material'
  badge.grams = '5.7'
  A.throws(() => project(catalog, runs), /Invalid/)
  badge.grams = 5.7
  badge.shift = 0.5
  A.throws(() => project(catalog, runs), /Invalid/)
})

test('incomplete, duplicate, private and failed runs cannot be published', () => {
  const { catalog, badge, runs } = example()
  for (const rows of [
    [],
    [badge, badge],
    [badge, { id: 'unknown' }],
    [{ ...badge, error: 'broken' }],
    [{ ...badge, process: 'old' }],
  ])
    A.throws(() => project(catalog, { ...runs, badge: rows }))
  catalog.catalog[0].personal = true
  A.throws(() => project(catalog, runs), /stock/)
})

test('bridge comparisons check the selected direction and publish a numeric whitelist', () => {
  const base = {
    angle: 0,
    peak: 23,
    partial: 13,
    loss: 23,
    free: 2,
    mean: 10,
    count: 120,
    area: 740,
    mass: 6.7,
    seconds: 900,
    layerCount: 27,
    planes: 1,
    wholeSpan: 23,
    wholeLoose: 13,
    name: 'private report',
  }
  const source = {
    id: 'p',
    pattern: 'corner',
    base,
    profiles: [45, 50, 40, 55, 46].map((angle, i) => ({
      ...base,
      angle,
      peak: 22 - i,
      confirmed: 1,
      check: { better: true, delta: i + 1, lossDelta: 0 },
    })),
    choice: 46,
  }
  const out = bridgeRecord(source)
  A.deepEqual([out.start.angle, out.fast.angle, out.fine.angle], [0, 55, 46])
  A.equal(JSON.stringify(out).includes('private'), false)
  for (const alter of [
    (r) => (r.profiles[2].angle = 55),
    (r) => (r.pattern = 'windows'),
    (r) => r.profiles.pop(),
    (r) => (r.choice = 55),
    (r) => (r.choice = 0),
    (r) => (r.base.loss = -1),
    (r) => (r.profiles[1].confirmed = 0.4),
    (r) => (r.profiles[1].check.warning = 'inconsistent'),
    (r) => (r.profiles[0].partial = 30),
    (r) => r.profiles[2].layerCount++,
    (r) => (r.profiles[0].check.delta = -1),
    (r) => (r.profiles[1].area = Infinity),
  ]) {
    const copy = structuredClone(source)
    alter(copy)
    A.throws(() => bridgeRecord(copy))
  }
  for (const v of source.profiles) v.check = { warning: 'unsupported' }
  source.choice = 0
  const neutral = bridgeRecord(source)
  A.deepEqual(neutral.start, neutral.fine)
})

test('the offline document has one inline script bound to an exact content policy digest', () => {
  const value = standalone({ version: '1', rows: [{ model: '</script><img src=x>', id: 'Ü & ä' }] })
  A.equal(value.split('</script>').length, 2)
  A.doesNotMatch(value, /<img|<script\s+src/)
  const source = value.match(/<script>([\s\S]+?)<\/script>/)[1]
  A.ok(value.includes("'sha256-" + createHash('sha256').update(source).digest('base64') + "'"))
  A.ok(value.includes("default-src 'none'"))
  A.match(source, /function mountTests/)
  A.match(source, /function printerQuery/)
})

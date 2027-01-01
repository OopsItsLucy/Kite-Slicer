'use strict'
const test = require('node:test')
const A = require('node:assert/strict')
const {
  probeSource,
  sourceExample,
  benchMaterials,
  matchingMaterial,
  prepareBench,
  benchResult,
  projectFor,
  benchCSV,
} = require('../core/printer-bench.mjs')
const { readCSV } = require('../core/table.mjs')
const testPrinter = {
  id: 'Machine/Demo',
  W: 200,
  D: 200,
  H: 200,
  minX: -100,
  minY: -100,
  maxX: 100,
  maxY: 100,
  cx: 0,
  cy: 0,
  rectangle: true,
  nozzle: 0.4,
  proc: 'standard',
  cap: 1,
  fil: 'Generic PLA',
  bed: 'PEI',
  minLayer: 0.1,
  maxLayer: 0.3,
  processes: [
    { name: 'standard', layer_height: '.2', initial_layer_print_height: '.24' },
    { name: 'fine', layer_height: '.14', initial_layer_print_height: '.17' },
  ],
  materials: [
    { name: 'Generic PLA', type: 'PLA', temp: 200, initial: 210, beds: ['PEI'], bedTemps: { PEI: [60, 60] } },
    { name: 'Specialised', type: 'PLA', temp: 225, initial: 235, beds: ['PEI'], bedTemps: { PEI: [65, 65] } },
  ],
}
test('missing profiles, invalid sources and unprintable settings give precise errors', () => {
  A.throws(() => probeSource([]), /Druckgeometrie/)
  const model = sourceExample('cube').models[0]
  for (const change of [
    { role: 'modifier' },
    { points: [1, 2, 3] },
    { slot: -1 },
    { slot: 33 },
    { ears: {} },
  ])
    A.throws(() => probeSource([{ ...model, ...change }]))
  A.throws(() => sourceExample('fake'))
  const sample = sourceExample('badge')
  A.throws(() => prepareBench(sample, { ...testPrinter, block: 'Test' }), /deaktiviert/)
  A.throws(() => prepareBench(sample, testPrinter, { goal: 'equal', layer: 0.05 }), /Schichthöhe/)
  A.throws(() => prepareBench(sample, testPrinter, { goal: 'constructor' }), /Druckziel/)
  A.throws(() => prepareBench(sample, testPrinter, { material: 'PETG' }), /PETG/)
  A.throws(() => prepareBench(sourceExample('colour'), testPrinter), /4 Filamentplätze/)
  A.throws(() => prepareBench(sample, { ...testPrinter, H: 2 }), /Bauraum/)
})
test('compaction preserves colour geometry and never mutates the active project', () => {
  const p = sourceExample('cube').models[0]
  const input = [
    {
      ...p,
      slot: 3,
      paint: { color: { 1: 5 }, support: { 2: 1 }, seam: {} },
      settings: { wall_loops: 9 },
      ranges: [{ start: 1 }],
    },
    { ...p, role: 'negative', slot: 1 },
    { ...p, slot: 6, printable: false },
  ]
  const saved = structuredClone(input)
  const probe = probeSource(input, ['#000000', '#111111', '#222222', '#333333', '#444444'])
  A.deepEqual(probe.order, [3, 5])
  A.deepEqual(probe.colors, ['#222222', '#444444'])
  A.deepEqual(
    probe.models.map((m) => [m.role, m.slot]),
    [
      ['part', 1],
      ['negative', 1],
    ]
  )
  A.equal(probe.models[0].paint.color[1], 2)
  A.ok(!probe.models[0].settings && !probe.models[0].ranges)
  const single = probeSource(input, [], true)
  A.equal(single.colors.length, 1)
  A.deepEqual(single.models[0].paint.color, {})
  A.equal(single.models[0].paint.support[2], 1)
  A.deepEqual(input, saved)
})
test('material choices include actual default profiles, uncommon grades and availability counts', () => {
  const other = {
    ...testPrinter,
    fil: 'Print Basic',
    materials: [{ ...testPrinter.materials[0], name: 'Print Basic', type: 'PLA Basic' }],
  }
  const grade = {
    ...testPrinter,
    fil: 'Print Matte',
    materials: [{ ...testPrinter.materials[0], name: 'Print Matte', type: 'PLA Matte' }],
  }
  const available = benchMaterials([testPrinter, other, grade])
  A.equal(available.PLA, 'PLA · 2/3')
  A.equal(available['PLA MATTE'], 'PLA MATTE · 1/3')
  A.equal(matchingMaterial(other, 'PLA', 1).material, other.fil)
  A.equal(matchingMaterial(other, '@stock', 1).material, other.fil)
  A.throws(() => matchingMaterial(grade, 'PLA', 1))
  A.equal(matchingMaterial(grade, 'PLA MATTE', 1).material, grade.fil)
})
test('match materials by exact family, preferring the stock or a compatible generic material', () => {
  A.deepEqual(matchingMaterial(testPrinter, 'PLA', 1), { material: testPrinter.fil, bed: 'PEI' })
  A.equal(matchingMaterial({ ...testPrinter, fil: 'not present' }, 'PLA', 1).material, testPrinter.fil)
  A.throws(
    () =>
      matchingMaterial(
        { ...testPrinter, materials: [{ ...testPrinter.materials[0], type: 'PLA-CF' }] },
        'PLA',
        1
      ),
    /Kein Profil/
  )
})
test('exact layer tests leave the first layer intact. A rotation only happens when needed', () => {
  const sample = sourceExample('cube'),
    p = sample.models[0].points
  for (let k = 0; k < p.length; k += 3) p[k] = (p[k] - sample.box.cx) * 3 + sample.box.cx
  const slender = probeSource(sample.models)
  const target = { ...testPrinter, W: 30, minX: -15, maxX: 15 }
  A.throws(() => prepareBench(slender, target, { rotate: false }), /Bauraum/)
  const plan = prepareBench(slender, target, { goal: 'equal', layer: 0.15, rotate: true })
  A.equal(plan.turned, true)
  A.equal(plan.job.process, 'fine')
  A.equal(plan.layer, 0.15)
  A.equal(plan.first, 0.17)
  const placed = probeSource(plan.job.models)
  A.equal(placed.box.width, 12)
  A.equal(placed.box.depth, 36)
  A.equal(placed.box.height, 6)
  A.equal(prepareBench(slender, testPrinter, { rotate: true }).turned, false)
  const project = projectFor(plan, 'Test')
  A.equal(project.plates.length, 1)
  A.equal(project.plates[0].id, target.id)
  A.equal(project.plates[0].settings.layer_height, '0.15')
  A.ok(project.includeProfile)
})
test('report keeps missing time and support analysis separate from a genuine zero', () => {
  const plan = prepareBench(sourceExample('cube'), testPrinter)
  const stats = { total: 6.25, layerCount: 31, changes: 0, roleLengths: { 10: 58.3, 11: 2.1 } }
  const estimate = benchResult(plan, { stats })
  const { summarize } = require('../core/motion.mjs')
  const profile = summarize('; layer_height = 0.12\r\n; initial_layer_print_height = 0.16\r\n')
  const readBack = benchResult(plan, { stats: { ...stats, ...profile, total: 6.25, layerCount: 31 } })
  A.equal(readBack.layer, 0.12)
  A.equal(readBack.first, 0.16)
  A.equal(summarize('; layer_height = 100%').configuredLayer, undefined)
  A.equal(estimate.seconds, null)
  A.equal(estimate.loose, null)
  A.equal(estimate.support, 60.4)
  A.equal(benchResult(plan, { stats, summary: { scanned: true, longestLoose: 0 } }).loose, 0)
  A.throws(() => benchResult(plan, { stats: { ...stats, total: Infinity } }), /Schichten/)
  const txt = benchCSV([
    { name: '=1+1', entry: { machine: 'A', nozzle: 0.4 }, result: estimate },
    { name: 'B', entry: { machine: 'B', nozzle: 0.8 }, error: 'Kein Platz' },
  ])
  const rows = readCSV(txt)
  A.equal(rows.length, 3)
  A.equal(rows[1][0], "'=1+1")
  A.equal(rows[2].at(-1), 'Kein Platz')
})

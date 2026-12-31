#!/usr/bin/env node
'use strict'
// Offline end-to-end checks using only synthetic objects and stock profiles.
// Run after provisioning the platform's bundled profiles and native engines.
const path = require('node:path')
const assert = require('node:assert/strict')
const { init } = require('../core/catalog.cjs')
const { slice } = require('../core/native.cjs')
const { parseMotion } = require('../core/motion.mjs')
const { cube } = require('./matrix.cjs')
const { generateTrial, trials } = require('../core/calibration.mjs')
const { topology } = require('../core/inspect.mjs')
const { intent, intents, paired } = require('../core/options.mjs')
const { unzipSync, strFromU8 } = require('../lib/fflate.js')
const { supportMap } = require('../core/support.mjs')
const { adaptJob } = require('../core/overhang.mjs')
const { customBed } = require('../core/bed.mjs')
const { normalizeMachine, testCube, checkCube } = require('../core/machine.mjs')
const catalog = init({ base: path.join(__dirname, '..', 'test', 'stock-only') })
const lookup = (name) => {
  const found = catalog.catalog.find((x) => x.id.includes(name) && !x.personal && !x.block)
  assert.ok(found, 'Missing stock profile ' + name)
  return catalog.meta(found.id)
}
const k1 = lookup('Creality K1 0.4 nozzle'),
  a1 = lookup('Bambu Lab A1 0.4'),
  mmu = lookup('Prusa MK4 MMU3 0.4')
const tests = []
const colors = ['#7768EB', '#F49038', '#F2D570', '#C02953', '#304020']
const tools = (e, n) =>
  Array.from({ length: n }, (_, i) => ({ material: e.fil, color: colors[i % colors.length] }))
const group = (e, n) => ({
  tools: tools(e, n),
  models: Array.from({ length: n }, (_, i) =>
    cube(e, { slot: i + 1, x: e.cx + (i - (n - 1) / 2) * 16, h: 2.5 })
  ),
})
function check(label, e, build, verify, opts = {}) {
  tests.push({ label, e, build, verify, opts })
}
function hasTools(n) {
  return ({ stats }) =>
    assert.deepEqual(
      stats.used.slice().sort((x, y) => x - y),
      Array.from({ length: n }, (_, i) => i)
    )
}
for (const [e, prefix] of [
  [k1, 'K1'],
  [a1, 'A1'],
  [mmu, 'MK4'],
]) {
  for (const preset of intents) check(prefix + ' / ' + preset.id, e, () => intent(e, preset.id))
  check(
    prefix + ' / vase',
    e,
    () => ({ settings: paired('spiral_mode', '1', e) }),
    ({ code }) => assert.match(code, /^; spiral_mode = 1/m)
  )
  check(prefix + ' / direct support painting', e, (_, m) => {
    m.paint = { support: { 1: 1, 2: 2 } }
    return { settings: { enable_support: '1', support_type: 'tree(auto)' } }
  })
  check(prefix + ' / multicolor', e, () => group(e, 4), hasTools(4))
  check(
    prefix + ' / painted surface',
    e,
    (_, m) => {
      m.paint = { color: { 4: 3, 5: 3, 6: 4, 7: 4, 8: 2, 9: 2 } }
      return { tools: tools(e, 4) }
    },
    hasTools(4)
  )
  check(prefix + ' / speed range', e, (_, m) => {
    m.ranges = [{ from: 0.5, to: 5, settings: { outer_wall_speed: '15' } }]
  })
  check(
    prefix + ' / variable layers',
    e,
    (_, m) => {
      m.heights = [0, 0.2, 0.2, 0.2, 1, 0.1, 4, 0.1, 6, 0.22, 8, 0.22]
    },
    ({ layers }) => {
      assert.ok(new Set(layers.map((l) => l.height)).size >= 2)
    }
  )
  check(
    prefix + ' / negative part',
    e,
    (_, m) => {
      let b = cube(e, { w: 3, h: 10 })
      m.group = b.group = 'a'
      b.role = 'negative'
      return { models: [m, b] }
    },
    ({ stats }) => assert.ok(stats.roleLengths[1] > 1160)
  )
  if (e.engine === 'orca')
    check(
      prefix + ' / native packet',
      e,
      () => group(e, 2),
      ({ packet, code }) => {
        assert.ok(packet)
        assert.equal(strFromU8(unzipSync(packet)['Metadata/plate_1.gcode']), code)
      },
      { packet: true }
    )
}
check(
  'K1 / pause',
  k1,
  () => ({ events: [{ z: 3, type: 'pause' }] }),
  ({ stats }) => assert.ok(stats.events.some((e) => e.type === 'pause'))
)
check(
  'K1 / vertical color transition',
  k1,
  () => ({ tools: tools(k1, 2), events: [{ z: 3, type: 'tool', tool: 2 }] }),
  hasTools(2)
)
check(
  'K1 / overhangs',
  k1,
  () => ({
    settings: {
      make_overhang_printable: '1',
      enable_overhang_speed: '1',
      extra_perimeters_on_overhangs: '1',
      overhang_reverse: '1',
      sparse_infill_pattern: 'gyroid',
      wall_generator: 'arachne',
    },
  }),
  ({ code }) => assert.match(code, /^; make_overhang_printable = 1/m)
)
check(
  'MK4 / collision-safe tower',
  mmu,
  () => ({
    tools: tools(mmu, 4),
    models: [0, 1, 2, 3].map((i) => cube(mmu, { slot: i + 1, x: mmu.cx - 36 + i * 24, h: 6, w: 16 })),
    tower: { x: 12, y: 114 },
    autoTower: true,
  }),
  ({ relocated, stats }) => {
    assert.ok(relocated)
    assert.ok(stats.towerBounds)
  }
)
function trialFor(e, id) {
  const filaments = tools(e, id === 'colors' ? 4 : 1)
  const material = e.materials.find((t) => t.name === e.fil)
  const trial = generateTrial(id, { meta: e, material, tools: filaments, tool: filaments[0], slot: 1 })
  for (const m of trial.parts) {
    const t = topology(m.points)
    assert.ok(!(t.open + t.nonmanifold + t.reverse), 'Trial must be watertight')
    for (let i = 0; i < m.points.length; i += 3) {
      m.points[i] += e.cx
      m.points[i + 1] += e.cy
    }
  }
  return { models: trial.parts, settings: trial.settings, events: trial.events, tools: filaments }
}
for (const t of trials)
  check(
    'K1 / calibration / ' + t.id,
    k1,
    (e) => trialFor(e, t.id),
    ({ stats, job }) => {
      if (job.events?.some((e) => e.type === 'temp'))
        assert.deepEqual(
          stats.events.filter((e) => e.type === 'temp').map((x) => x.temp),
          job.events.filter((e) => e.type === 'temp').map((x) => x.temp)
        )
    }
  )
check(
  'K1 / adaptive contact',
  k1,
  (e) => {
    const trial = trialFor(e, 'slope')
    const { curves } = adaptJob(
      trial.models.map((m) => ({ ...m, role: 'part' })),
      { low: e.minLayer, max: e.maxLayer, first: 0.2, normal: 0.24, width: 0.42, overlap: 0.45 }
    )
    for (const [i, curve] of Object.entries(curves)) trial.models[+i].heights = curve
    return trial
  },
  ({ code }) => {
    const result = supportMap({ ...parseMotion(code), opts: {} })
    assert.ok(
      result.report.scanned > 1000 && result.report.longestLoose < 1,
      'Overhang test needs a closer look.'
    )
  }
)
for(const stock of catalog.catalog.filter(x=>x.cap===16&&x.nozzle===.4&&!x.personal&&!x.block)){
 const e=catalog.meta(stock.id)
 for(const count of [8,16,2]){
  const partial=count===2
  const n=partial?16:count
  check(stock.machine+' / extended '+(partial?'first and last':n),e,()=>({
   tools:tools(e,n),
   models:Array.from({length:n},(_,i)=>cube(e,{slot:i+1,x:e.cx+(i%4-1.5)*16,y:e.cy+(Math.floor(i/4)-1.5)*16,h:1.2})).filter((_,i)=>!partial||i===0||i===15)
  }),({stats,packet})=>{
   if(partial)assert.deepEqual(stats.used.slice().sort((x,y)=>x-y),[0,15])
   else hasTools(n)({stats})
   assert.equal(stats.grams.length,n)
   assert.ok(stats.changes>0)
   if(e.engine==='orca')assert.ok(packet?.length)
  },{packet:e.engine==='orca'})
 }
}
for(const stock of catalog.catalog.filter(x=>x.v==='Custom'&&!x.block)){
 const e=catalog.meta(stock.id)
 for(const [mode,size] of Object.entries({
   small:{width:135,depth:186,height:200},circle:{width:190,depth:190,height:160,origin:'center',kind:'circle'},tall:{width:280,depth:230,height:405,origin:'center',kind:'rect'}
 })){
 const machine={size,keepOut:[{x:2,y:16,w:20,d:9}],operation:{printSpeed:65,travelSpeed:125,maxTemp:255,maxBed:86,flow:11,acceleration:800}}
 if(e.firmware==='klipper'&&e.nozzles.length===1&&mode==='circle')machine.sequence='start_print'
 if(mode==='small')machine.feed=2.85
 const area=customBed(e,normalizeMachine(e,machine)),part=testCube(area)
 check('Custom / '+stock.machine+' / '+mode,e,()=>({machine,models:[part.model]}),({stats})=>{
  checkCube(area,part,stats)
  assert.ok(stats.maxSpeed<=65.05 && stats.maxTravel<=125.05)
  assert.equal(stats.diameter[0],machine.feed||1.75)
  if(machine.sequence==='start_print')assert.ok(stats.maxTemp>150&&stats.maxBed>20)
 })
 }
}
async function run() {
  const filter = new RegExp(process.argv[2] || '.', 'i')
  let pass = 0,
    fail = 0
  for (const { label, e, build, verify, opts } of tests) {
    if (!filter.test(label)) continue
    try {
      const m = cube(e),
        job = { id: e.id, models: [m], ...build(e, m) }
      const out = await slice(catalog, job, { timeout: 85000, background: true, ...opts })
      const { stats, layers } = out.parsed || parseMotion(out.code, { geometry: false })
      assert.ok(
        stats.total > 0 && stats.printed > 0 && layers.length > 0 && stats.objectBounds,
        'Expected model paths'
      )
      assert.equal(stats.printer?.trim(), e.machine)
      verify?.({ ...out, stats, layers, job })
      console.log('PASS', label, layers.length + ' layers', stats.total + ' g')
      pass++
    } catch (error) {
      fail++
      console.error('FAIL', label, error.message.slice(-420))
    }
  }
  console.log(pass + ' passed, ' + fail + ' failed')
  if (fail || !pass) process.exitCode = 1
}
if (require.main === module)
  run().catch((e) => {
    console.error(e.message)
    process.exitCode = 1
  })

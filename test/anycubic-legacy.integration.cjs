'use strict'
// Real engine, stock profiles, no connections, no model files.
// Run explicitly with node --test test/anycubic-legacy.integration.cjs.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {init}=require('../core/catalog.cjs')
const {slice,evaluate}=require('../core/native.cjs')
const {config}=require('../core/config.cjs')
const {testCube,checkCube}=require('../core/machine.mjs')
const {materialIssue,profileNote}=require('../core/material-guard.mjs')
const rows=require('../core/anycubic-legacy-models.json')
const parent=process.env.TEST_HOME||os.tmpdir()
fs.mkdirSync(parent,{recursive:true})
const catalog=init({base:path.join(__dirname,'stock-only')})
const lookup=row=>catalog.meta('Anycubic/'+row.model+' 0.4 nozzle')
const codes=new Set('G1 G21 G28 G90 G92 M83 M84 M104 M106 M107 M109 M140 M190 M204 M400'.split(' '))
function verifyGCode(result,job,row,e,m){
 const {code,ctx,parsed:{stats,layers}}=result
 assert.equal(stats.printer,e.machine)
 assert.deepEqual(stats.slots,[m.name])
 assert.deepEqual(stats.types,[m.type])
 assert.deepEqual(stats.used,[0])
 assert.equal(stats.nozzle,.4)
 assert.deepEqual(stats.diameter,[1.75])
 assert.equal(stats.changes,0)
 assert.equal(stats.violation,null)
 assert.equal(stats.arcCount,0)
 assert.ok(stats.total>0&&stats.printed>0&&stats.seconds>0&&stats.firstPrint)
 assert.ok(layers.length>=20&&layers.length<=52)
 assert.equal(layers[0].height,.2)
 assert.equal(layers[1].height,parseFloat(job.process))
 assert.equal(stats.maxTemp,m.initial)
 assert.equal(stats.maxBed,m.bedTemps[e.bed][1])
 assert.ok(stats.maxSpeed<=e.operation.printSpeed+.05)
 assert.ok(stats.maxTravel<=e.operation.travelSpeed+.05)
 // Feed rate rounding on individual short paths can give a slightly higher
 // instantaneous value than the nominal volumetric flow in the preset.
 assert.ok(stats.maxFlow<=m.volumetric*1.05,'flow '+stats.maxFlow)
 const commands=code.split(/\r?\n/).map(x=>x.split(';')[0].trim()).filter(Boolean)
 const delta=row.kind==='delta'
 const begin=['G21','G90','M83','M107'],end=['M400','M104 S0']
 if(row.heatedBed){
  begin.push('M140 S'+stats.maxBed)
  end.push('M140 S0')
 }else{
  assert.doesNotMatch(code,/^\s*(?:N\d+\s*)?M(?:140|190)(?!\d)/im)
  for(const injection of ['M140 S0','M190 S60','N13 m140S55*12','  N1M190S0']){
   assert.throws(()=>evaluate(injection+'\n'+code,ctx,job),/Heizbett/)
  }
 }
 if(delta)begin.push('G28')
 else begin.push('G28 X0 Y0','G28 Z0','G1 Z5 F240')
 if(row.heatedBed)begin.push('M190 S'+stats.maxBed)
 begin.push('M109 S'+stats.maxTemp,'G92 E0')
 end.push('M107')
 if(!delta)end.push('M84')
 assert.deepEqual(commands.slice(0,begin.length),begin)
 assert.deepEqual(commands.slice(-end.length),end)
 assert.ok(commands.includes('M104 S'+m.temp))
 assert.equal(commands.filter(x=>x.startsWith('G28')).length,delta?1:2)
 if(delta)assert.ok(!commands.some(x=>x.startsWith('M84')))
 let zMoves=0,feed=0
 for(const cmd of commands){
  const [opcode]=cmd.split(' ')
  assert.ok(codes.has(opcode),cmd)
  if(opcode==='M204')assert.ok(+cmd.split('S')[1]<=e.operation.acceleration,cmd)
  if(opcode!=='G1')continue
  const f=cmd.match(/\bF([.\d]+)/)
  if(f)feed=+f[1]
  if(/\bZ/.test(cmd)&&!/\b[XY]/.test(cmd)){
   assert.ok(feed>0&&feed<=(delta?600:240),cmd+' F'+feed)
   zMoves++
  }
 }
 assert.ok(zMoves>=layers.length)
}
test('Only the five targeted grades and the exact stock materials are exposed for each model',()=>{
 let materials=0,processes=0,pairs=0
 for(const row of rows){
  const e=lookup(row)
  assert.equal(e.model,row.model)
  assert.equal(e.engine,'orca')
  assert.equal(e.heatedBed,row.heatedBed)
  assert.equal(profileNote(e),row.note)
  assert.equal(e.fil,'PLA @'+row.model)
  assert.equal(e.proc,'0.20mm Standard @'+row.model)
  assert.deepEqual(e.materials.map(m=>m.name).sort(),row.materials.map(t=>t+' @'+row.model).sort())
  assert.deepEqual(e.processes.map(p=>+p.layer_height).sort(),[.12,.16,.2,.24,.28])
  for(const p of e.processes)assert.ok(p.name.endsWith(' @'+row.model),p.name)
  for(const m of e.materials){
   assert.equal(materialIssue(e,m,e.bed),'')
   assert.deepEqual(m.beds,[e.bed])
   assert.ok(m.bedTemps[e.bed].every(v=>row.heatedBed?v>0:v===0))
  }
  materials+=e.materials.length
  processes+=e.processes.length
  pairs+=e.materials.length*e.processes.length
 }
 assert.deepEqual([materials,processes,pairs],[17,45,85])
})
test('Hot/cold Mega Zero projects reject swapped materials, processes and temperature requests',()=>{
 const cold=lookup(rows.find(r=>!r.heatedBed)),hot=lookup(rows.find(r=>r.model.endsWith('Zero 2.0')))
 for(const [a,b] of [[cold,hot],[hot,cold]]){
  assert.throws(()=>config(catalog,{id:a.id,process:b.proc}),/Prozess/)
  assert.throws(()=>config(catalog,{id:a.id,material:b.fil}),/kompatibles Filament/)
  assert.throws(()=>config(catalog,{id:a.id,tools:[{},{}]}),/Werkzeugzahl/)
  for(const key of ['firstPlate','plate']){
   assert.throws(()=>config(catalog,{id:a.id,tools:[{overrides:{[key]:a.heatedBed?0:1}}]}),/Druckplatte|Druckbett|Betttemperatur/)
  }
  for(const key of ['firstTemp','temp'])assert.throws(()=>config(catalog,{id:a.id,tools:[{overrides:{[key]:245}}]}))
 }
 assert.throws(()=>config(catalog,{id:cold.id,machine:{operation:{maxBed:60}}}))
 assert.throws(()=>config(catalog,{id:hot.id,bed:cold.bed}),/Druckplatte/)
})
for(const row of rows){
 const e=lookup(row)
 for(const p of e.processes)for(const m of e.materials){
  test(row.model+' · '+m.type+' · '+p.layer_height+' mm',{timeout:90000},async()=>{
   const cube=testCube(e)
   const job={id:e.id,models:[cube.model],process:p.name,material:m.name}
   const out=await slice(catalog,job,{parent,timeout:60000,background:true})
   const check=checkCube(e,cube,out.parsed.stats)
   assert.ok(check.error<.01,'XY error '+check.error)
   verifyGCode(out,job,row,e,m)
  })
 }
}

function moved(e,x,y){
 const cube=testCube(e)
 const dx=x-cube.x,dy=y-cube.y
 cube.model.points=cube.model.points.map((v,i)=>+(v+(i%3===0?dx:i%3===1?dy:0)).toFixed(5))
 return {...cube,x,y}
}
const run=job=>slice(catalog,job,{parent,timeout:60000,background:true})
for(const row of rows.filter(r=>r.kind==='delta')){
 test(row.model+' · verify near-edge circular placement, rejected diagonals and clipped skirt',{timeout:90000},async()=>{
  const e=lookup(row),r=e.W/2
  const valid=moved(e,r-14,0)
  const out=await run({id:e.id,models:[valid.model]})
  assert.ok(checkCube(e,valid,out.parsed.stats).error<.01)
  assert.ok(out.parsed.stats.pathBounds[3]>r-6&&out.parsed.stats.pathBounds[3]<r)
  const outside=moved(e,r*.76,r*.76)
  await assert.rejects(run({id:e.id,models:[outside.model]}),/Bauraum/)
  const centre=moved(e,0,0)
  const withZone=x=>({id:e.id,models:[centre.model],machine:{keepOut:[{x,y:-3,w:5,d:6}]}})
  await assert.rejects(run(withZone(-3)),/Sperrzone|Gesperrter/)
  // This zone intersects the skirt, but the model itself is still in bounds.
  await assert.rejects(run(withZone(7)),/Druckbahn außerhalb/)
 })
}
test('Cold bed accepts only the stock surface and stays cold during a typed temperature change',{timeout:90000},async()=>{
 const e=lookup(rows.find(r=>!r.heatedBed)),cube=testCube(e)
 const job={id:e.id,models:[cube.model]}
 for(const other of Object.keys(e.machineData.bedTypes).filter(name=>name!==e.bed)){
  assert.throws(()=>config(catalog,{...job,bed:other}),/Heizbett|Druckplatte/)
 }
 const events=[{z:1.2,type:'temp',temp:200},{z:3.2,type:'temp',temp:215}]
 const out=await run({...job,events})
 assert.equal(out.parsed.stats.maxBed,0)
 assert.equal(out.parsed.stats.maxTemp,215)
 assert.doesNotMatch(out.code,/^\s*(?:N\d+\s*)?M(?:140|190)(?!\d)/im)
 assert.match(out.code,/^M104 S200 ; Slicer temperature 1/m)
 assert.match(out.code,/^M104 S215 ; Slicer temperature 2/m)
 await assert.rejects(run({...job,events:[{z:2,type:'temp',temp:235}]}),/Temperaturstufe/)
 await assert.rejects(run({...job,events:[{z:2,type:'pause'}]}),/Pausenbefehl/)
})
test('Legacy Z and E speed limits remain effective under process and drive overrides',{timeout:90000},async()=>{
 for(const row of rows){
  const e=lookup(row)
  const z=row.kind==='delta'?10:4
  const input={id:e.id,machine:{retraction_speed:99,deretraction_speed:99},settings:{travel_speed_z:'80'}}
  const {a}=config(catalog,input)
  assert.equal(+a.travel_speed_z,z)
  assert.equal(+a.retraction_speed,25)
  assert.equal(+a.deretraction_speed,25)
  assert.equal(+config(catalog,{id:e.id,settings:{travel_speed_z:'0'}}).a.travel_speed_z,z)
  const lower=config(catalog,{id:e.id,machine:{retraction_speed:14,deretraction_speed:15},settings:{travel_speed_z:'2'}}).a
  assert.deepEqual([+lower.travel_speed_z,+lower.retraction_speed,+lower.deretraction_speed],[2,14,15])
  if(row.heatedBed&&!row.model.endsWith('Linear Plus'))continue
  for(const speed of ['0','80']){
   const out=await run({...input,settings:{travel_speed_z:speed},models:[testCube(e).model]})
   const lines=out.code.split('\n').filter(cmd=>/^G1 Z/.test(cmd)&&!/\b[XY]/.test(cmd))
   assert.ok(lines.length>=out.parsed.layers.length)
   assert.ok(lines.some(cmd=>+cmd.match(/\bF([.\d]+)/)?.[1]===z*60))
   for(const cmd of lines.filter(x=>x.includes(' F')))assert.ok(+cmd.match(/\bF([.\d]+)/)?.[1]<=z*60,cmd)
   for(const [,f] of out.code.matchAll(/^G1 E[-.\d]+ F([.\d]+)/gm))assert.ok(+f<=1500)
  }
 }
})

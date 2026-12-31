'use strict'
// Explicit integration suite. Run after installing the public engine and
// profile assets, e.g. node --test test/lab-native.cjs. No printer connection.
const test=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const os=require('node:os')
const {randomUUID}=require('node:crypto')
const {init}=require('../core/catalog.cjs')
const {slice}=require('../core/native.cjs')
const {parseMotion}=require('../core/motion.mjs')
const {labContext,labDefaults,planLab,labMatrixAt}=require('../core/lab-plan.mjs')
const {labGeometry}=require('../core/lab-geometry.mjs')
const {labProbe,verifySeries}=require('../core/lab-proof.mjs')
const {labControl,verifyControl}=require('../core/lab-control.mjs')

// No local printer preferences, user-defined feed settings or custom scripts.
const source=init({base:path.join(os.tmpdir(),'slicer-fixture-'+randomUUID())})
const generic='Creality/Creality K1 0.4 nozzle'
const cfs='Creality/Creality K1_CFS-C 0.4 nozzle'
const mk='Prusa/Prusa MK4 0.4 nozzle'
const mmu='Prusa/Prusa MK4 MMU3 0.4 nozzle'
const a1='BBL/Bambu Lab A1 0.4 nozzle'
const ace='Anycubic/Anycubic Kobra 3 0.4 nozzle'

function trial(id,kind,{n=1,slot=1,settings={},...custom}={}){
 const m=source.meta(id)
 const tools=['#323331','#EEEEEE','#3344CC','#E84510'].slice(0,n).map(color=>({material:m.fil,color,overrides:{}}))
 const setup={id,process:m.proc,tools,bed:m.bed,autoTower:true,machine:{},settings}
 const ctx=labContext({meta:m,setup})
 const p=planLab(ctx,{...labDefaults(ctx,kind,slot),...custom})
 function build(index){
  const g=labGeometry(p,m,index)
  const models=g.parts.map(v=>({...v,points:v.points.map((x,i)=>i%3===0?x+m.cx:i%3===1?x+m.cy:x)}))
  return {...structuredClone(setup),models,settings:g.settings,matrix:kind==='purge'?labMatrixAt(ctx,p,index):undefined}
 }
 return {p,build}
}
async function read(p,job,index=0){
 const out=await slice(source,job,{geometry:true,background:true,timeout:60000})
 const parsed=out.parsed||parseMotion(out.code)
 return labProbe(p,{...parsed,models:job.models},index)
}

for(const id of [generic,cfs,mk,mmu,a1,ace,'BBL/Bambu Lab A1 0.2 nozzle','Creality/Creality K1 0.8 nozzle']){
 test('Actual layer extrusion follows the requested object flow · '+id,async()=>{
  const opt={count:5,step:1,settings:{print_flow_ratio:1.04,top_solid_infill_flow_ratio:1.03}}
  if([cfs,a1,ace,mmu].includes(id))Object.assign(opt,{n:4,slot:3,count:7,step:.5})
  const {p,build}=trial(id,'flow',opt)
  const page=await read(p,build(0))
  const report=verifySeries(p,[page])
  assert.equal(report.key,'flow')
  assert.ok(report.grams>0)
  assert.ok(report.seconds>0)
  assert.equal(report.values.length,p.count)
  const ref=labControl(p,build(0))
  verifyControl(p,[page],await read(ref.plan,ref.job))
  const i=p.count-1,direct=labControl(p,build(0),i)
  const control=await read(direct.plan,direct.job)
  const ratio=control.readings[i].value/report.values[i]
  // Some releases emit the selected filament's new flow in the header while
  // silently using channel 1 for the extrusions. Such a value must not commit.
  assert.ok(Math.abs(ratio-1)<.002,'Requested material flow must reach the selected channel')
  verifyControl(p,[page],control,i)
 })
}

for(const [id,n,slot,nozzle] of [['BBL/Bambu Lab X2D 0.4 nozzle',2,2,.4],['BBL/Bambu Lab X2D 0.6 nozzle',2,2,.6]]){
 test('A different drive or nozzle keeps the original slot in the reference · '+id,async()=>{
  const {p,build}=trial(id,'flow',{n,slot,count:3,step:2})
  assert.equal(p.from.variant,true)
  assert.equal(p.device.nozzle,nozzle)
  const ref=labControl(p,build(0))
  assert.equal(ref.plan.slot,slot)
  assert.equal(ref.job.tools.length,n)
  const page=await read(p,build(0))
  verifySeries(p,[page])
  verifyControl(p,[page],await read(ref.plan,ref.job))
  const direct=labControl(p,build(0),2)
  verifyControl(p,[page],await read(direct.plan,direct.job),2)
 })
}
test('A disabled mixed-nozzle profile is stopped at planning time',()=>{
 assert.throws(()=>trial('Snapmaker/Snapmaker U1 (0.4+0.6 nozzle)','flow',{n:4,slot:3}),/Profil deaktiviert/)
})
for(const id of [generic,cfs,mk,a1,ace]){
 test('Actual unsupported bridge lines differ without generated supports · '+id,async()=>{
  const {p,build}=trial(id,'bridge',{span:24})
  const page=await read(p,build(0))
  assert.equal(verifySeries(p,[page]).key,'bridge')
  const ref=labControl(p,build(0)),direct=labControl(p,build(0),0)
  verifyControl(p,[page],await read(ref.plan,ref.job))
  verifyControl(p,[page],await read(direct.plan,direct.job),0)
 })
}
for(const [id,expected] of [[cfs,'tower'],[a1,'flush'],[mmu,'tower'],[generic,null],[ace,null]]){
 test('Actual directional purge evidence · '+id,async()=>{
  const {p,build}=trial(id,'purge',{n:4,slot:4,target:2})
  const pages=[]
  for(let i=0;i<p.count;i++){
   const page=await read(p,build(i),i)
   assert.equal(page.transition.from,4)
   assert.equal(page.transition.to,2)
   pages.push(page)
  }
  if(expected){
   assert.equal(verifySeries(p,pages).key,expected)
   const direct=labControl(p,build(1),1)
   verifyControl(p,pages,await read(direct.plan,direct.job,1),1)
  }
  else{
   // In the tested standard K1 and ACE profiles a header or firmware macro
   // alone does not demonstrate a changed physical path.
   assert.throws(()=>verifySeries(p,pages),/Spülstufen/)
  }
 })
}

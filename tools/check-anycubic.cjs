#!/usr/bin/env node
'use strict'
// Offline tests, using only the two included engines. No user profiles or hardware.
const assert=require('node:assert/strict')
const path=require('node:path')
const {init}=require('../core/catalog.cjs')
const {slice}=require('../core/native.cjs')
const {config}=require('../core/config.cjs')
const {parseMotion}=require('../core/motion.mjs')
const {cube}=require('./matrix.cjs')
const {materialIssue}=require('../core/material-guard.mjs')
const catalog=init({base:path.join(__dirname,'..','test','stock-only')})
const devices=catalog.catalog.filter(e=>e.v==='Anycubic'&&!e.personal&&!e.block).map(e=>catalog.meta(e.id))
const tests=[]
const selected=process.argv.slice(2).find(a=>!a.startsWith('--'))
const check=(e,label,opts={},verify=()=>{})=>{
 const id=e.machine+' / '+label
 if(!selected||new RegExp(selected,'i').test(id))tests.push({id,e,opts,verify})
}
function multi(e,n,reduced=false){
 const tools=Array.from({length:n},(_,i)=>({material:e.fil,color:'#'+((0xdc805a+i*0x3f31c3)&0xffffff).toString(16).padStart(6,'0')}))
 const ids=reduced?[0,n-1]:tools.map((_,i)=>i)
 const models=ids.map((k,i)=>cube(e,{slot:k+1,x:e.cx+(i%5-2)*13,y:e.cy+(Math.floor(i/5)-2)*13,h:1.55}))
 check(e,(reduced?'endpoints ':'full ')+n,{models,tools},({stats,code})=>{
  assert.deepEqual(stats.used.slice().sort((a,b)=>a-b),ids)
  const commands=new Set([...code.matchAll(/^T(\d+)\b/gm)].map(x=>Number(x[1])))
  for(const id of ids.slice(1))assert.ok(commands.has(id),'missing T'+id)
  assert.ok(stats.changes>0)
 })
}
for(const e of devices){
 check(e,'base')
 if(e.cap>1){
  assert.ok(e.system)
  multi(e,e.cap)
  if(e.nozzle===.4){
   multi(e,e.cap,true)
   for(let size of [4,8,16])if(size<e.cap)multi(e,size)
  }
 }
 if(e.model==='Anycubic Kobra 2 Pro'){
  assert.deepEqual([e.W,e.D,e.H,e.nozzle,e.maxTemp,e.maxBed,e.cap],[220,220,250,.4,260,110,1])
  assert.deepEqual(e.processes.map(p=>parseFloat(p.name)),[.08,.12,.16,.2,.24,.28])
  for(let m of e.materials)for(let p of e.processes){
   check(e,m.name.split(' @')[0]+' '+parseFloat(p.name),{process:p.name,material:m.name},({layers,ctx})=>{
    const z=parseFloat(p.name)
    assert.equal(+ctx.a.layer_height,z)
    assert.ok(layers.length>5&&layers.some(l=>Math.abs(l.height-z)<.001))
   })
  }
  check(e,'pause',{events:[{z:2,type:'pause'}]},({code,stats})=>{
   assert.match(code,/^M600\b/m)
   assert.equal(stats.events.filter(ev=>ev.type==='pause').length,1)
  })
  check(e,'temp',{events:[{z:1,type:'temp',temp:215},{z:2,type:'temp',temp:205}]},({stats})=>{
   assert.deepEqual(stats.events.filter(ev=>ev.type==='temp').map(ev=>ev.temp),[215,205])
  })
  check(e,'overhangs',{settings:{make_overhang_printable:'1',enable_overhang_speed:'1',extra_perimeters_on_overhangs:'1',overhang_reverse:'1',sparse_infill_pattern:'gyroid',wall_generator:'arachne'}})
  assert.throws(()=>config(catalog,{id:e.id,models:[cube(e)],tools:[{material:e.fil},{material:e.fil}]}),/Werkzeugzahl/)
 }else if(process.argv.includes('--extended')||e.model==='Anycubic Kobra Go'||e.model==='Anycubic Kobra 4'){
  for(const m of e.materials)check(e,m.name.split(' @')[0],{material:m.name})
  for(const p of e.processes)check(e,p.name.split(' @')[0],{process:p.name})
 }
}
const count=tests.length
assert.ok(count>0)
let errors=0,passed=0,blocked=0
async function work(){
 while(tests.length){
  const {id,e,opts,verify}=tests.shift()
  try{
   const job={id:e.id,models:[cube(e,{x:e.cx-12,h:4.2})],...opts}
   const m=e.materials.find(t=>t.name===(job.material||e.fil))
   const reason=materialIssue(e,m,e.bed,{},job.tools?.length||1)
   if(reason){
    // No default, ACE check or Kobra 2 Pro case can be counted as a
    // deliberate rejection. The reviewed legacy conflicts are opt-in tests.
    assert.ok(opts.material&&e.model!=='Anycubic Kobra 2 Pro'&&opts.material!==e.fil)
    assert.throws(()=>config(catalog,job),err=>err.message===reason)
    if(m.beds.some(plate=>!materialIssue(e,m,plate))&&m.beds.includes('High Temp Plate')&&!materialIssue(e,m,'High Temp Plate')){
      const result=await slice(catalog,{...job,bed:'High Temp Plate'},{timeout:85000,background:true})
      const {stats}=result.parsed||parseMotion(result.code,{geometry:false})
      assert.ok(stats.total>0&&stats.maxBed<=e.maxBed&&stats.maxBed>0)
    }
    blocked++
    console.log('BLOCKED',id,reason)
    continue
   }
   const out=await slice(catalog,job,{timeout:85000,background:true})
   const {stats,layers}=out.parsed||parseMotion(out.code,{geometry:false})
   assert.ok(stats.total>0&&stats.printed>0&&stats.wallBounds&&layers.length>0)
   if(e.maxBed){
    assert.ok(stats.maxBed>0&&stats.maxBed<=e.maxBed,'bed '+stats.maxBed)
    assert.ok(stats.maxTemp>0&&stats.maxTemp<=e.maxTemp,'nozzle '+stats.maxTemp)
   }
   if(e.model==='Anycubic Kobra 2 Pro'){
    assert.match(out.code,/^G1 Y222 F1800\b/m)
    assert.doesNotMatch(out.code,/^G1 Y226 F1800\b/m)
   }
   verify({...out,stats,layers})
   passed++
   console.log('PASS',id,layers.length,stats.maxTemp,stats.maxBed,stats.changes)
  }catch(err){
   errors++
   console.error('FAIL',id,(err.message||'').replace(/\s+/g,' ').slice(-390))
  }
 }
}
Promise.all(Array.from({length:Math.min(3,Number(process.env.SLICER_JOBS)||2)},work)).then(()=>{
 console.log({tested:count,sliced:passed,blocked,errors})
 if(errors)process.exitCode=1
})

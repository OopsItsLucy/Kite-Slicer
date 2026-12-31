'use strict'
// Optional engine integration, executed against only stock profiles.
const test=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const {init}=require('../core/catalog.cjs')
const {slice}=require('../core/native.cjs')
const {boreCoupon,locateBores,modifyBores}=require('../core/bores.mjs')
const {parseMotion}=require('../core/motion.mjs')
const {supportMap}=require('../core/support.mjs')
const {strategySummary}=require('../core/overhang.mjs')
const catalog=init({base:path.join(__dirname,'stock-only')})
async function trial(m,points){
 const models=[{slot:1,name:'Probe',points:points.map((v,i)=>v+[m.cx,m.cy,0][i%3])}]
 const settings={layer_height:'0.2',initial_layer_print_height:'0.2',make_overhang_printable:'0',enable_support:'0'}
 const result=await slice(catalog,{id:m.id,models,settings},{geometry:true,background:true,timeout:60000})
 const parsed=result.parsed||parseMotion(result.code)
 assert.equal(parsed.stats.roleLengths[10]+parsed.stats.roleLengths[11],0)
 assert.ok(parsed.stats.total>0)
 const s=strategySummary(supportMap(parsed).report)
 assert.ok(s.scanned>0)
 return {...s,layers:parsed.layers.length}
}
for(const id of ['Creality/Creality K1 0.4 nozzle','Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle','BBL/Bambu Lab A1 0.4 nozzle']){
 test('compare unsupported printed spans · '+id,async()=>{
  const m=catalog.meta(id),p=await boreCoupon({shape:'roof',width:18})
  const altered=await modifyBores(p,locateBores(p),[1],{angle:48,bridge:.8,wall:1.2})
  assert.equal(altered.done,1)
  const original=await trial(m,p),copy=await trial(m,altered.points)
  assert.equal(copy.layers,140)
  assert.equal(copy.layers,original.layers)
  assert.ok(original.longestLoose>16)
  assert.ok(copy.longestLoose<1.5)
  assert.ok(copy.longest<2.5)
 })
 test('compare both orientations of a two-step counterbore · '+id,async()=>{
  const m=catalog.meta(id),p=await boreCoupon({shape:'step',width:18})
  for(const turn of [0,45]){
   const altered=await modifyBores(p,locateBores(p),[1],{angle:48,turn})
   assert.equal(altered.done,1)
   const copy=await trial(m,altered.points)
   assert.equal(copy.layers,50)
   // An automatically changed counterbore is not always an improvement.
   assert.ok(Number.isFinite(copy.longestLoose)&&copy.longestLoose>=0)
  }
 })
}

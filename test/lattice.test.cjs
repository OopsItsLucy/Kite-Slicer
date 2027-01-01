'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {latticeSample}=require('../core/lattice-sample.mjs')
const {latticeSource,latticeField}=require('../core/lattice-surfaces.mjs')
const {latticeRequest,latticeSettings,latticeProcess,latticeDefaults}=require('../core/lattice-profile.mjs')
const {latticeLayout,latticeGuard,latticeBox}=require('../core/lattice-layout.mjs')
const {latticeBuild}=require('../core/lattice-build.mjs')
const cfg=latticeSettings()
test('Lightweight parts require valid bead dimensions and fixed layer parameters',()=>{
 for(const bad of [{nozzle:0},{layer:NaN},{line:-.1},{first:3},{layer:.81,line:.24}])assert.throws(()=>latticeSettings(bad))
 const profile=latticeProcess(cfg)
 assert.equal(profile.enable_support,'0')
 assert.equal(profile.brim_type,'no_brim')
 assert.equal(profile.make_overhang_printable,'0')
 assert.equal(profile.xy_hole_compensation,'0')
 assert.equal(profile.layer_height,String(cfg.layer))
})
test('Keep-out shapes reject singular, negative and non-finite parameters',()=>{
 assert.throws(()=>latticeGuard({circle:true,x:1,y:2,r:-3}))
 assert.throws(()=>latticeGuard({circle:true,x:1,y:Infinity,r:3}))
 assert.throws(()=>latticeGuard(latticeBox(1,2,1.001,5)))
 assert.deepEqual(latticeBox(2,7,-4,2),{x:-4,y:2,X:2,Y:7})
 assert.equal(latticeGuard(latticeBox(2,7,-4,2)).length,4)
})
for(const up of [true,false]){
 const fixture=async()=>{
  const source=await latticeSource(await latticeSample(100,105,up),cfg)
  const field=await latticeField(source)
  const request=latticeRequest(cfg,up)
  return {source,field,request}
 }
 test('Existing features and hidden channel survive the optimized grid · upright '+up,async()=>{
  const {source,field,request}=await fixture()
  assert.equal(field.frame.standing,up)
  assert.ok(field.voidArea>100)
  assert.ok(field.available<field.area)
  const regular=await latticeLayout(field,request)
  const best=await latticeLayout(field,request,true)
  assert.ok(best.count>=regular.count&&best.count>4)
  assert.ok(best.spacing>=best.grid.web-.00001)
  assert.equal(best.count-regular.count,best.gained)
  const model=await latticeBuild(source,field,best)
  assert.ok(model.removed>0)
  assert.ok(Math.abs(model.removed-best.removed)<.1)
  assert.ok(Math.abs(model.removed-model.expected)<.1)
  assert.ok(Math.abs(model.original-model.volume-model.removed)<.001)
  assert.equal(model.points.length%9,0)
 })
 test('Manual deactivation and local keep-out zones survive a change of preset · upright '+up,async()=>{
  const {source,field,request}=await fixture()
  const full=await latticeLayout(field,request),cell=full.cells[0]
  const partial={...request,omitted:[cell.id]},oneLess=await latticeLayout(field,partial)
  assert.equal(oneLess.count,full.count-1)
  assert.equal(oneLess.cells[0].active,false)
  assert.ok((await latticeBuild(source,field,oneLess)).removed<full.removed)
  await assert.rejects(latticeLayout(field,partial,true))
  const none=await latticeLayout(field,{...request,omitted:full.cells.map(c=>c.id)})
  assert.ok(none.issue)
  for(const params of [request.params,latticeDefaults(cfg,up,'house')]){
   const guarded=await latticeLayout(field,{...request,params,guards:[{circle:true,x:cell.x,y:cell.y,r:2}]})
   assert.ok(guarded.cells.every(c=>Math.hypot(c.x-cell.x,c.y-cell.y)>2))
  }
 })
}

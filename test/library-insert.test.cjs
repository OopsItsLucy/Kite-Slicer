'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { profile, document, model, source } = require('./library-fixtures.cjs')
const { snapshot } = require('../core/library-archive.cjs')
const { packProject } = require('../core/archive.mjs')
const { writeMask, readMask } = require('../core/annotations.mjs')
const { sourcePalette, mapTools, transferable, prepareTransfer, fitPercentage } = require('../core/library-insert.mjs')
const { placementInput, planPlacement } = require('../core/library-placement.mjs')

function transferContext(data=document()){
 const meta=profile(),entry=snapshot(packProject(data),source),{doc,summary}=entry,plate=doc.plates[0]
 const setup={tools:structuredClone(doc.setup.tools).reverse(),matrix:[0,100,111,0]}
 const palette=sourcePalette(plate,{...summary,slots:summary.plates[0].slots},meta,setup.tools)
 const mapping=mapTools(palette,palette.initial,meta,setup)
 const params={doc,plate,models:structuredClone(plate.models),mapping,meta,ratio:1,keepSettings:true,keepProcess:true,keepEvents:true}
 return {meta,doc,summary,plate,setup,palette,mapping,params}
}
test('A transfer remaps object slots, paint subdivisions, process and tool events while leaving the source unchanged', ()=>{
 const data=document(),front=data.plates[0].models[0]
 front.paint.detail={color:{0:writeMask({splits:1,side:1,parts:[1,2]})},support:{},seam:{}}
 data.plates[0].processProfile.settings.support_filament='2'
 const {params,palette,plate}=transferContext(data)
 assert.deepEqual(palette.initial,[2,1])
 const result=prepareTransfer(params)
 assert.equal(result.ignored,0)
 assert.deepEqual(result.models.map(m=>m.slot),[2,2,1])
 assert.equal(result.models[0].paint.color[3],1)
 assert.equal(result.models[0].paint.seam[2],2)
 assert.equal(result.models[0].paint.support[4],1)
 const remapped=result.models[0].paint.detail.color[0]
 assert.deepEqual(readMask(remapped).root.parts,[2,1])
 assert.equal(result.events[0].tool,1)
 assert.equal(result.processProfile.settings.support_filament,'1')
 assert.equal(result.processProfile.settings.wall_loops,'5')
 assert.equal(result.models[0].settings.wall_loops,'4')
 assert.equal(plate.models[0].slot,1)
 assert.equal(plate.models[0].paint.color[3],2)
 assert.equal(plate.events[0].tool,2)
 assert.equal(plate.processProfile.settings.support_filament,'2')
})
test('Adding matching material slots preserves existing assignments and the prior flush submatrix',()=>{
 const {meta,palette,setup}=transferContext(),prior=structuredClone(setup)
 const added=mapTools(palette,['new',1],meta,setup)
 assert.deepEqual(added.added,[{color:'#1483D9',material:'Test PLA',overrides:{}}])
 assert.equal(added.targets.length,3)
 assert.equal(added.matrix.length,9)
 assert.equal(added.matrix[1],100)
 assert.equal(added.matrix[3],111)
 assert.equal(added.slots.get(1),3)
 assert.equal(added.slots.get(2),1)
 assert.deepEqual(setup,prior)
 assert.throws(()=>mapTools(palette,['new','new'],{...meta,cap:3},setup),/höchstens/)
 assert.throws(()=>mapTools(palette,[3,1],meta,setup),/zuordnen/)
 assert.throws(()=>mapTools(palette,[1],meta,setup),/zuordnen/)
})
test('A single-color target reports merged and dissimilar materials, requiring temperature events to be omitted',()=>{
 const {params,doc,plate,summary,meta}=transferContext(),setup={tools:doc.setup.tools.slice(0,1)}
 const palette=sourcePalette(plate,summary,meta,setup.tools),mapping=mapTools(palette,palette.initial,meta,setup)
 assert.deepEqual(palette.initial,[1,1])
 assert.equal(mapping.result.unlike,1)
 assert.equal(mapping.result.merged,1)
 assert.throws(()=>prepareTransfer({...params,mapping}),/Temperaturaktionen/)
 const next=prepareTransfer({...params,models:structuredClone(plate.models),mapping,keepEvents:false})
 assert.deepEqual(next.models.map(m=>m.slot),[1,1,1])
 assert.deepEqual(next.events,[])
})
test('A uniform size change preserves offsets and mirror signs, remaps layer positions, and leaves layer thickness unchanged',()=>{
 const data=document()
 data.plates[0].models[0].scale[1]=-1
 const {params}=transferContext(data)
 const moved=prepareTransfer({...params,ratio:.5})
 assert.deepEqual(moved.models[0].scale,[.5,-.5,.5])
 assert.deepEqual(moved.models[2].position,[82.5,67.5,0])
 assert.deepEqual(moved.models[0].heights,[0,.16,2.5,.24])
 assert.equal(moved.models[0].ranges[0].from,.5)
 assert.equal(moved.models[0].ranges[0].to,2.5)
 assert.deepEqual(moved.events.map(e=>e.z),[1,2,3])
 assert.deepEqual(moved.dims,[36.5,34,4])
 assert.throws(()=>prepareTransfer({...params,ratio:0}),/Maßstab/)
 assert.throws(()=>prepareTransfer({...params,ratio:11}),/Maßstab/)
})
test('A centered mesh stays on the bed when scaling an assembly with layer actions',()=>{
 const {params}=transferContext()
 const part=params.models[0]
 for(let i=2;i<part.points.length;i+=3)part.points[i]-=4
 part.position[2]=4
 const moved=prepareTransfer({...params,ratio:.75})
 const min=Math.min(...moved.models[0].points.filter((_,i)=>i%3===2))
 assert.equal(min*moved.models[0].scale[2]+moved.models[0].position[2],0)
 assert.equal(moved.events[0].z,1.5)
})
test('An unrelated profile cannot silently activate process or event settings',()=>{
 const data=document()
 data.plates[0].models[0].settings.outer_wall_speed='80'
 const {params,meta,doc,plate}=transferContext(data)
 const other={...meta,id:'Other/0.6',nozzle:.6}
 assert.equal(transferable(doc,plate,other).same,false)
 assert.throws(()=>prepareTransfer({...params,meta:other}),/Prozessprofil/)
 assert.throws(()=>prepareTransfer({...params,meta:other,keepProcess:false}),/Schichtaktionen/)
 const result=prepareTransfer({...params,meta:other,keepProcess:false,keepEvents:false})
 assert.equal(result.processProfile,null)
 assert.equal(result.models[0].settings.outer_wall_speed,undefined)
 assert.deepEqual(result.events,[])
 const omitted=prepareTransfer({...params,models:structuredClone(plate.models),keepSettings:false,keepProcess:false,keepEvents:false})
 assert.deepEqual(omitted.models[0].heights,[])
 assert.deepEqual(omitted.models[0].ranges,[])
 assert.deepEqual(omitted.models[0].settings,{})
 assert.equal(omitted.models[0].paint.color[3],1)
})
test('Fit never enlarges and respects height, circular beds and optional quarter turns',()=>{
 const bed=profile()
 assert.equal(fitPercentage([21,31,8],bed),100)
 assert.equal(fitPercentage([12,164,1],bed),100)
 assert.ok(fitPercentage([12,164,1],bed,5,false)<90)
 assert.ok(fitPercentage([12,164,380],bed)<50)
 assert.ok(fitPercentage([140,140,10],{...bed,circle:true})<75)
 assert.throws(()=>fitPercentage([9,9,3],bed,100),/Maßstab/)
})
const box=(x,y,w,d,h=4)=>model('Teil',x,y,w,d,h)
function scene(incoming,extra={}){
 const bed=profile()
 return {bed,meta:bed,settings:{brim_type:'no_brim',skirt_loops:'0'},events:[],tower:null,
  targets:[{slot:1,color:'#1483D9'}],matrix:null,gap:2,rotate:true,existing:[],incoming,...extra}
}
test('An insertion respects a fixed plate, preserves a rigid assembly and sends no device references to its worker',async()=>{
 const fixed=box(25,60,32,87),incoming=[box(35,40,30,30),box(101,50,45,24)]
 fixed.locked=true
 const context=scene(incoming.map(m=>[m]),{existing:[[fixed]]})
 context.bed.device='LOCAL_DEVICE';context.meta.machineData.token='LOCAL_KEY'
 const payload=placementInput(context)
 assert.doesNotMatch(JSON.stringify(payload),/LOCAL_/)
 const result=await planPlacement(payload)
 assert.ok(result.checked)
 assert.deepEqual(result.row.placed[0],{id:0,copy:0,x:25,y:60,angle:0,fixed:true})
 assert.equal(result.row.placed.length,2)
 assert.equal(result.parts.length,2)
 assert.equal(result.target.fixed,false)
 assert.equal(result.target.id,payload.incomingID)
 assert.deepEqual(fixed.position,[25,60,0])
 assert.deepEqual(incoming[1].position,[101,50,0])
})
test('Parts may interlock in free space inside a rigid ring when their true boundaries clear',async()=>{
 const ring=[box(90,18,162,20),box(90,137,162,20),box(19,77.5,20,99),box(161,77.5,20,99)]
 const context=scene([[box(90,78,94,50)]],{existing:[ring]})
 const result=await planPlacement(placementInput(context))
 assert.equal(result.row.placed.length,2)
 assert.ok(result.target.x>76&&result.target.x<104&&result.target.y>54&&result.target.y<101)
})
test('The independent final check rejects collisions or insufficient clearance within the incoming selection',async()=>{
 const overlap=[[box(50,60,40,40)],[box(75,60,30,30)]]
 await assert.rejects(planPlacement(placementInput(scene(overlap))),/Abstand/)
 const tight=[[box(40,40,20,25)],[box(61,40,20,25)]]
 await assert.rejects(planPlacement(placementInput(scene(tight))),/Abstand/)
 assert.ok((await planPlacement(placementInput(scene(tight,{gap:.5})))).checked)
 const high=box(115,100,12,12)
 high.position[2]=3
 await assert.rejects(planPlacement(placementInput(scene([[high],[box(60,40,10,10)]]))),/schweben/)
})
test('The planner honors a keep-out zone, quarter turns, headroom and height limits',async()=>{
 const bed=profile()
 bed.keepOut=[[0,0],[79,0],[79,155],[0,155]]
 const wide=scene([[box(20,20,116,44)]],{bed})
 const result=await planPlacement(placementInput(wide))
 assert.ok([90,270].includes(result.target.angle))
 assert.ok(result.target.x>100)
 assert.ok(result.blocked.length>0)
 await assert.rejects(planPlacement(placementInput({...wide,rotate:false})))
 await assert.rejects(planPlacement(placementInput(scene([[box(12,12,16,16,199)]]))),/Bauhöhe/)
 const sequence=scene([[box(50,60,28,12)],[box(130,60,28,12)]],{settings:{print_sequence:'by object'}})
 await assert.rejects(planPlacement(placementInput(sequence)),/Kopffreiheit/)
})
test('Changing the number of materially used slots affects tower planning without modifying the source',async()=>{
 const a=box(53,42,18,18),targets=[{slot:1,color:'#1483D9'},{slot:2,color:'#D98C14'}]
 const single=await planPlacement(placementInput(scene([[a]],{targets})))
 assert.equal(single.row.towerBox,null)
 a.paint.color[2]=2
 const dual=await planPlacement(placementInput(scene([[a]],{targets})))
 assert.ok(dual.row.towerBox)
 assert.deepEqual(dual.row.slots,[1,2])
 assert.throws(()=>placementInput(scene([[a]])),/Filamentplätze/)
 const off=await planPlacement(placementInput(scene([[a]],{targets,settings:{enable_prime_tower:'0'}})))
 assert.equal(off.row.towerBox,null)
})

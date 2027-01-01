'use strict'
const test=require('node:test')
const A=require('node:assert/strict')
const {setPlateTool,plateMaterials,setupFor,copyMaterials,reshapeMaterials}=require('../core/plate-materials.mjs')
const {packProject,unpackProject}=require('../core/archive.mjs')
const {schedule}=require('../core/schedule.mjs')
const roll=(material,color,spool)=>({material,color,spool,overrides:{}})
const pla=roll('PLA','#009570','1'),petg=roll('PETG','#0888ff','2'),abs=roll('ABS','#dd1524','3')
const fixture=()=>({setup:{id:'Kite',tools:structuredClone([pla,abs]),matrix:[0,80,40,0]},
 plates:[{name:'One',events:[],models:[]},{name:'Two',events:[],models:[]},{name:'Three',events:[],models:[]}]})
test('plate-only, shared and all-plates assignments remain separate after project save',()=>{
 const d=fixture(),{setup,plates}=d
 setPlateTool(plates,plates[1],setup,0,petg,'plate')
 const view=()=>plates.map(p=>plateMaterials(p,setup).tools[0].material)
 A.deepEqual(view(),['PLA','PETG','PLA'])
 const local=setupFor(plates[1],setup)
 local.matrix[1]=100
 A.equal(setup.matrix[1],80)
 local.tools[0].overrides.temp=249
 const doc=unpackProject(packProject(d))
 A.equal(doc.plates[1].materialProfile.tools[0].overrides.temp,249)
 A.equal(doc.plates[1].materialProfile.tools[0].spool,'2')
 A.equal(doc.plates[1].materialProfile.matrix[1],100)
 A.equal(doc.plates[2].materialProfile,undefined)
 setPlateTool(plates,plates[0],setup,0,abs,'project')
 A.deepEqual(view(),['ABS','PETG','ABS'])
 setPlateTool(plates,plates[2],setup,0,pla,'all')
 A.deepEqual(view(),['PLA','PLA','PLA'])
 A.notEqual(local.tools[0],setup.tools[0])
})
test('adding, swapping and deleting slots keeps each independent palette and purge matrix aligned',()=>{
 const {setup,plates}=fixture()
 setPlateTool(plates,plates[1],setup,0,petg,'plate')
 const own=plates[1].materialProfile
 own.matrix=[0,12,23,0]
 reshapeMaterials(plates,plates[1],setup,[abs,petg,pla],[0,23,5,12,0,5,5,5,0],[2,1,0])
 A.deepEqual(setup.tools,[abs,pla,pla])
 A.deepEqual(own.tools,[abs,petg,pla])
 A.equal(setup.matrix[1],40);A.equal(setup.matrix[3],80)
 A.notEqual(setup.tools[2],own.tools[2])
 reshapeMaterials(plates,plates[0],setup,[pla,abs],[0,80,40,0],[2,1])
 A.deepEqual(own.tools,[petg,abs]);A.deepEqual(own.matrix,[0,12,23,0])
 plates[2].materialProfile=copyMaterials(setup)
 plates[2].materialProfile.tools.pop()
 A.throws(()=>packProject({setup,plates}),/unvollständig/)
})
test('planner bills the actual plate and shares the reserve between repeated uses of a spool',()=>{
 const entries=[pla,petg,pla].map((t,i)=>({index:i,raw:{tools:[t]},stats:{grams:[100],total:100,seconds:3600,changes:0}}))
 const spools=[{id:'1',name:'A',price:20,remaining:210},{id:'2',name:'B',price:40,remaining:300}]
 const result=schedule(entries,{spools,tools:[abs],rates:{watts:0,reserve:10,other:1}})
 A.ok(Math.abs(result.cost-11.8)<1e-8)
 A.ok(Math.abs(result.needs[0].short-10)<1e-8)
 A.deepEqual(result.needs.map(s=>s.grams),[200,100])
 A.deepEqual(result.usage.map(s=>s.tool.material),['PLA','PETG'])
 A.deepEqual(result.rows.map(r=>r.cost),[3.2,5.4,3.2])
})

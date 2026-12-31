'use strict'
// Optional offline end-to-end checks with the existing stock profiles and
// local slicing engines. No user files, printer addresses or printer I/O.
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { init } = require('../core/catalog.cjs')
const { packProject, unpackProject } = require('../core/archive.mjs')
const { worldMesh } = require('../core/library-model.mjs')
const { LibraryStore } = require('../core/library-store.cjs')
const { sourcePalette, mapTools, prepareTransfer } = require('../core/library-insert.mjs')
const { placementInput, planPlacement } = require('../core/library-placement.mjs')
const { slice } = require('../core/native.cjs')
const { parseMotion } = require('../core/motion.mjs')
const { effective } = require('../core/options.mjs')
const { model, folder } = require('./library-fixtures.cjs')

const catalog = init({base:path.join(__dirname,'stock-only')})
const k1='Creality/Creality K1_CFS-C 0.4 nozzle',mk4='Prusa/Prusa MK4 0.4 nozzle'
const settings={layer_height:'0.2',brim_type:'no_brim',skirt_loops:'0'}
const tools=(meta,colors)=>colors.map(color=>({material:meta.fil,color,overrides:{}}))
function captureAndTransport(t){
 const home=folder(t),db=new LibraryStore(path.join(home,'source')),target=new LibraryStore(path.join(home,'target'))
 const bed=catalog.meta(k1)
 assert.ok(!bed.personal&&!bed.block)
 const first=model('Verbindung',60,50,21,24,2,1),second=model('Schieber',82,48,9,16,2,2),hole=model('Durchgang',60,50,5,7,3)
 first.group=hole.group='assembly';hole.role='negative'
 first.settings.wall_loops='3'
 const setup={id:k1,process:bed.proc,tools:tools(bed,['#207BC9','#E98417']),settings,bed:bed.bed}
 const doc={name:'Zwei Teile',current:0,setup,plates:[
  {name:'Test',models:[first,second,hole],events:[],processProfile:{process:bed.proc,settings:{...settings,wall_loops:'4'}}},
  {name:'Leer',models:[],events:[]},
 ]}
 const item=db.request({op:'capture',kind:'project',title:doc.name,data:packProject(doc),source:{nozzle:.4,materials:['PLA','PLA']}}).item
 const file=path.join(home,'test.slicerlib')
 db.request({op:'export',ids:[item.id]},file)
 const {ticket}=target.request({op:'inspect'},file)
 const {ids:[id]}=target.request({op:'import',ticket,indices:[0]})
 const entry=target.request({op:'entry',id})
 assert.ok(entry.latest.preview)
 return {doc:unpackProject(target.request({op:'read',id})),summary:entry.versions[0].summary}
}
function move(m,origin,target){
 const points=worldMesh(m),angle=target.angle*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle)
 for(let i=0;i<points.length;i+=3){
  const x=points[i]-origin.x,y=points[i+1]-origin.y
  points[i]=target.x+x*c-y*s
  points[i+1]=target.y+x*s+y*c
  points[i+2]-=origin.z
 }
 return {...m,points}
}
for(const [id,colors,append,expected] of [
 [k1,['#444444','#E98417','#EEEEEE','#207BC9'],false,[4,2]],
 [k1,['#207BC9'],true,[1,2]],
 [mk4,['#207BC9'],false,[1,1]],
]){
 test('library native · transport and insert · '+id+' · '+(append?'additional slot':colors.length+' existing slots'),{timeout:100000},async t=>{
  const {doc,summary}=captureAndTransport(t),plate=doc.plates[0]
  assert.equal(doc.plates.length,2)
  const meta=catalog.meta(id),setup={tools:tools(meta,colors),matrix:null}
  assert.ok(!meta.personal&&!meta.block)
  const palette=sourcePalette(plate,{...summary,slots:summary.plates[0].slots},meta,setup.tools)
  const mapping=mapTools(palette,append?[1,'new']:palette.initial,meta,setup)
  const result=prepareTransfer({doc,plate,models:structuredClone(plate.models),mapping,meta,ratio:1,keepSettings:true,keepProcess:id===k1,keepEvents:false})
  const [a,b,hole]=result.models
  assert.deepEqual([a.slot,b.slot],expected)
  const chosen=result.processProfile||{process:meta.proc,settings}
  const input=placementInput({bed:meta,meta,existing:[],incoming:[[a,hole],[b]],settings:effective(meta,chosen.process,chosen.settings),
   events:[],targets:mapping.targets,matrix:mapping.matrix,gap:2,rotate:true})
  const plan=await planPlacement(input)
  assert.ok(plan.checked)
  assert.equal(!!plan.row.towerBox,id===k1)
  const job={id,process:chosen.process,bed:meta.bed,settings:chosen.settings,tools:[...setup.tools,...mapping.added],matrix:mapping.matrix,
   models:result.models.map(m=>move(m,plan.origin,plan.target)),events:[],tower:plan.row.tower,autoTower:false}
  const out=await slice(catalog,job,{parent:process.env.TEST_HOME,timeout:60000})
  const {stats,layers}=out.parsed||parseMotion(out.code,{geometry:false})
  assert.ok(stats.firstPrint&&stats.total>0&&layers.length>0)
  assert.ok(out.info.every(i=>!i.invalid))
  const [x,y,,X,Y,Z]=stats.objectBounds
  assert.ok(x>=meta.minX&&X<=meta.maxX&&y>=meta.minY&&Y<=meta.maxY)
  assert.ok(Z>0&&Z<3)
  if(id===k1)for(const slot of expected)assert.match(out.code,new RegExp('^T'+(slot-1)+'\\b','m'))
 })
}

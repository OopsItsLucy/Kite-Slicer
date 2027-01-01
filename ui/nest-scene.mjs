// Bridge between immutable worker input and undoable editor state.
import * as T from 'three'
import {S,clone,call,toast,uid} from './base.mjs'
import {materialsFor,copyPlateSupply} from './document.mjs'
import {bed,activeProcess,process,grouped,makeMatrix,transformed,copyModels,newPlate,applyAround,shift,edit,select,checkPlate,hasTower,tower} from './document.mjs'
import {towerSize} from '../core/bed.mjs'
import {cfsTowerProfile,towerUse} from '../core/tower-clearance.mjs'
import {allowances} from '../core/nest-clearance.mjs'
import {rememberPlacement} from '../core/nest-proof.mjs'

const eligible=p=>p.models.some(m=>m.role==='part'&&m.printable)
function blocking(p){
 return !!(p.events?.length||p.calibration||p.models.some(m=>String(m.settings?.flush_into_objects)==='1'))
}
export function nestScope(){
 const pages=S.plates.filter(eligible)
 const selection=S.chosen
 const selected=grouped(S.models).some(g=>g.some(m=>selection.includes(m))&&eligible({models:g}))
 return {count:pages.length,active:eligible(S.plate),selected}
}
function tooling(p,values,minHeight){
 const {tools,matrix}=materialsFor(p),n=tools.length
 if(n<=1||values.enable_prime_tower==='0')return null
 const context={matrix,colors:tools.map(t=>t.color),minHeight}
 const sizes={}
 if(n<=4&&(cfsTowerProfile(S.meta)||S.meta.feeder)){
  // A plate can gain or lose an active slot during the search. Send only
  // the dimensions for its possible subsets to the geometry worker.
  for(let mask=1;mask<(1<<n);mask++){
   const slots=tools.flatMap((_,i)=>mask&(1<<i)?[i+1]:[])
   if(slots.length>1)sizes[slots.join(',')]=towerSize(S.meta,n,values,{...context,slots})
  }
 }
 return {enabled:true,manual:p.tower?{x:p.tower.x,y:p.tower.y}:null,current:hasTower(p)?tower(p):null,
  size:towerSize(S.meta,n,values,context),sizes,forced:towerUse([],values).forced}
}
function summarize(guard,next){
 for(const key of ['pad','rim','brim','raft','skirt'])guard[key]=Math.max(guard[key],next[key])
 for(const key of ['automatic','support','variableSkirt'])guard[key]||=next[key]
 return guard
}
function bedData(){
 const e=bed()
 const keys=['minX','maxX','minY','maxY','W','D','H','cx','cy','nozzle','rectangle','circle','area','exclusion','multiExclusion','keepOut','multi']
 return Object.fromEntries(keys.map(k=>[k,e[k]]))
}
export function nestInput(scope,options){
 const selection=new Set(S.chosen)
 const chosen=(scope==='all'?S.plates:[S.plate]).filter(eligible)
 if(!chosen.length)throw Error('Auf der gewählten Platte liegen keine druckbaren Bauteile.')
 const pages=[],items=[],sourceGroups=new Map(),templates=new Map(),materials=new Map(),keep=new Map()
 const profile=S.meta.machineData,minHeights=new Map()
 let repeatTriangles=0,repeatModels=0
 const partTriangles=S.plates.reduce((n,p)=>n+p.models.reduce((v,m)=>v+m.points.length/9,0),0)
 const baseSettings=active=>JSON.stringify([active.process,active.intent,active.processUid,Object.entries(active.settings||{}).sort(([a],[b])=>a.localeCompare(b))])
 for(let p of chosen){
  const values=process(p),active=activeProcess(p),noSplit=blocking(p)
  const family=noSplit||p.tower||p.note||p.materialProfile?'isolated:'+p.id:(p.processProfile?'override:':'linked:')+baseSettings(active)
  pages.push({id:p.id,name:p.name,family,noSplit})
  templates.set(p.id,p)
  const leftovers=[]
  for(const models of grouped(p.models)){
   const solids=models.filter(m=>m.printable&&m.role==='part')
   if(!solids.length){
    if(models.some(m=>m.printable))throw Error('Modifikator ohne Bauteil · '+models[0].name)
    leftovers.push(...models);continue
   }
   const id=items.length,main=solids[0]
   const fixed=models.some(m=>m.locked)||scope==='selection'&&!models.some(m=>selection.has(m))
   if(!fixed){
    repeatModels+=models.length
    repeatTriangles+=models.reduce((n,m)=>n+m.points.length/9,0)
   }
   const {slots,minHeight,forced}=towerUse(models,values,p.events)
   minHeights.set(family,Math.min(minHeights.get(family)??Infinity,minHeight))
   const numbered=slots.map(k=>{
    const material=materialsFor(p).tools[k-1]?.material
    if(!material)throw Error('Filamentplatz überprüfen · '+main.name)
    if(!materials.has(material))materials.set(material,materials.size)
    return materials.get(material)
   })
   const guard=solids.map(m=>allowances({...values,...m.settings},S.meta.nozzle,profile,options.autoBrim)).reduce(summarize)
   const meshes=solids.map(m=>transformed(m.points,makeMatrix(m)))
   const faces=models.reduce((sum,m)=>sum+(m.printable?m.points.length/9:0),0)
   items.push({id,page:p.id,name:main.name,slots,forced,materials:numbered,fixed,guard,meshes,solo:values.spiral_mode==='1',faces,volumes:models.length})
   sourceGroups.set(id,{models,solids,meshes})
  }
  keep.set(p.id,leftovers)
  pages.at(-1).reserved=leftovers.length
 }
 for(const page of pages){
  const p=templates.get(page.id)
  page.tower=tooling(p,process(p),minHeights.get(page.family))
 }
 const extra=options.copies-1
 if(extra>0&&(repeatModels*extra>10000||partTriangles+repeatTriangles*extra>12000000))throw Error('Die Serie übersteigt die Projektgröße. Bitte weniger Sätze oder kleinere Netze wählen.')
 const limit=200-(S.plates.length-chosen.length)
 return {input:{bed:bedData(),toolCount:S.tools.length,pages,items,options:{...options,limit}},sourceGroups,templates,keep,serial:S.serial,current:S.plate.id}
}
function checkSource(source){
 if(S.serial!==source.serial||S.plate.id!==source.current)throw Error('Das Projekt hat sich geändert. Bitte neu berechnen.')
 for(const {solids,meshes} of source.sourceGroups.values())for(const [i,m] of solids.entries()){
  const fresh=transformed(m.points,makeMatrix(m)),cached=meshes[i]
  if(fresh.length!==cached.length)throw Error('Die Geometrie wurde verändert. Bitte neu berechnen.')
  for(let j=0;j<fresh.length;j++)if(fresh[j]!==cached[j])throw Error('Die Geometrie wurde verändert. Bitte neu berechnen.')
 }
}
function moved(group,part,placement){
 if(placement.fixed)return copyModels(group.models)
 // Read all copies from the unchanged source. Otherwise rotations would
 // accumulate across copies and slowly distort a large series.
 const models=copyModels(group.models,placement.copy>0)
 if(placement.angle){
  const mat=new T.Matrix4().makeRotationZ(placement.angle*Math.PI/180)
  applyAround(models,mat,{x:part.x,y:part.y,z:0})
 }
 shift(models,placement.x-part.x,placement.y-part.y,-part.z)
 return models
}
// Build on demand so the optional trial slice only materializes the plate
// being tested. It uses exactly the same transforms as the undoable edit.
export function prepareNest(source,plan){
 if(!plan?.checked)throw Error('Die Abstandsprüfung fehlt.')
 checkSource(source)
 const {templates,sourceGroups,keep}=source
 const parts=new Map(plan.parts.map(p=>[p.id,p]))
 return row=>{
  if(S.serial!==source.serial)throw Error('Das Projekt hat sich geändert. Bitte neu berechnen.')
  const base=templates.get(row.template)
  if(!base)throw Error('Die Druckplatte ist nicht mehr verfügbar.')
  const original=templates.get(row.id)
  const next=original?{...base,models:[...keep.get(row.id)]}:{...copyPlateSupply(newPlate(row.name),base),processProfile:clone(base.processProfile)||null}
  let adjusted=false
  const keys=new Set(next.models.map(m=>m.group||m.id))
  for(const placement of row.placed){
   const group=sourceGroups.get(placement.id),part=parts.get(placement.id)
   const models=moved(group,part,placement)
   // Imports can use the same local group ID on two different plates.
   // Such groups must remain independent after combining the plates.
   const name=models[0].group
   if(name&&keys.has(name)){
    const newKey=uid()
    for(let model of models)model.group=newKey
   }
   keys.add(models[0].group||models[0].id)
   next.models.push(...models)
  }
  if(next.models.length>2000)throw Error('Mehr als 2.000 Teile auf einer Platte. Bitte die Serie verkleinern.')
  if(hasTower(next)){
   const actual=tower(next)
   if(!row.tower)throw Error('Spülturm konnte nicht reserviert werden. Bitte Farbplätze prüfen.')
   if(Math.hypot(actual.x-row.tower.x,actual.y-row.tower.y)>.001){
    next.tower={...row.tower};adjusted=true
   }
  }
  const problem=checkPlate(next).find(w=>w.level==='block')
  if(problem)throw Error(next.name+' · '+problem.text)
  return {next,original,adjusted}
 }
}
export function useNest(source,plan){
 const build=prepareNest(source,plan)
 const {templates,keep}=source,before=S.plate.id,selected=new Set(S.chosen.map(m=>m.id))
 const assignments=new Map(),additional=[],proposed=[],proof=[]
 let fixedTower=0
 for(const row of plan.after.pages){
  const {next,original,adjusted}=build(row)
  if(adjusted)fixedTower++
  if(original)assignments.set(next.id,next)
  else additional.push(next)
  proposed.push(next)
  if(row.needsProof)proof.push(next)
 }
 const updated=[]
 for(const p of S.plates){
  if(!templates.has(p.id))updated.push(p)
  else if(assignments.has(p.id))updated.push(assignments.get(p.id))
  else if(keep.get(p.id)?.length)updated.push({...p,models:keep.get(p.id)})
 }
 updated.push(...additional)
 if(updated.length>200)throw Error('Dem Projekt stehen insgesamt 200 Druckplatten zur Verfügung.')
 edit('Platten optimieren',()=>{
  S.plates=updated
  const destination=proposed.find(p=>p.id===before)||proposed.find(p=>p.models.some(m=>selected.has(m.id)))||proposed[0]
  S.current=S.plates.indexOf(destination)
  if(S.current<0)throw Error('Keine Zielplatte vorhanden.')
  const retain=S.models.filter(m=>selected.has(m.id))
  select(retain,false)
  S.showcase=false;S.tool='select';S.analysis=false;S.tree=false
  for(const p of proof)rememberPlacement(p,S.serial+1)
 },'all')
 S.renderer?.measure([]);S.renderer?.cutPlane(null);S.renderer?.view('home')
 call('prepare')
 const count=plan.after.count
 toast('Anordnung übernommen · '+count+(count===1?' Platte':' Platten')+' · Rückgängig mit Strg / ⌘ + Z')
 if(fixedTower)toast('Die berechnete Spülturmposition wurde übernommen. Bitte vor dem Druck prüfen.','info')
}

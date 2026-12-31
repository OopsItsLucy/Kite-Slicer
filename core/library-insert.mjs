// Local-only transfer rules. A target tool is an existing slot or a *new*
// slot with a compatible local material. Existing tools are never edited.
import {growMatrix} from './channels.mjs'
import {matchPalette,mappingSummary,mismatch,remapPlate} from './palette.mjs'
import {filterObject,processInput} from './interchange.mjs'
import {towerUse} from './tower-clearance.mjs'
import {worldMesh,dimensions} from './library-model.mjs'

const typeOf=(meta,name)=>meta.materials.find(t=>t.name===name)?.type||''
const toolsOf=(meta,tools)=>tools.map(({material,color},i)=>({slot:i+1,material,color,type:typeOf(meta,material)}))
function localMaterial(meta,source){
 if(meta.filaments.includes(source.material))return source.material
 if(!source.type)return ''
 const same=meta.materials.filter(t=>t.type&&!mismatch(source,t)&&meta.filaments.includes(t.name))
 return same.find(t=>t.name===meta.fil)?.name||same[0]?.name||''
}
export function sourcePalette(plate,summary,meta,tools){
 const all=plate.models.map(m=>({...m,printable:true}))
 const slots=new Set(towerUse(all,{},plate.events).slots)
 for(const m of all)slots.add(m.slot)
 for(const n of summary.slots||[])slots.add(n)
 const source=summary.tools.filter(t=>slots.has(t.slot)).map(t=>({...t,local:localMaterial(meta,t)}))
 if(!source.length||source.length!==slots.size)throw Error('Die Bibliothek enthält einen unbekannten Farbplatz.')
 const target=toolsOf(meta,tools)
 const initial=matchPalette(source,target)
 return {source,target,initial}
}
export function mapTools(palette,choices,meta,setup){
 if(!Array.isArray(choices)||choices.length!==palette.source.length)throw Error('Jeden Farbplatz zuordnen.')
 const added=[],targets=palette.target.slice()
 const mapped=choices.map((choice,i)=>{
  if(choice==='new'){
   if(targets.length>=meta.cap)throw Error('Das Zielprofil erlaubt höchstens '+meta.cap+' Filamentplätze.')
   const {color,local}=palette.source[i]
   if(!local||!meta.filaments.includes(local))throw Error('Für dieses Filament fehlt ein passendes Materialprofil.')
   const slot=targets.length+1
   added.push({color,material:local,overrides:{}})
   targets.push({slot,color,material:local,type:typeOf(meta,local)})
   return slot
  }
  if(!Number.isInteger(choice)||!palette.target.some(t=>t.slot===choice))throw Error('Bitte jeden Farbplatz zuordnen.')
  return choice
 })
 const result=mappingSummary(palette.source,targets,mapped)
 const slots=new Map(palette.source.map((t,i)=>[t.slot,mapped[i]]))
 const matrix=added.length?growMatrix(setup.matrix,targets.map(t=>t.color),null,meta.flush):setup.matrix
 return {targets,added,matrix,slots,result}
}
export function fitPercentage(dims,bed,margin=5,rotate=true){
 if(!dims||!Number.isFinite(margin)||margin<0)throw Error('Abmessungen prüfen.')
 const [w,d,h]=dims
 const width=bed.W-2*margin,depth=bed.D-2*margin
 const normal=Math.min(width/w,depth/d),turned=Math.min(width/d,depth/w)
 const xy=bed.circle?Math.min(width,depth)/Math.hypot(w,d):rotate?Math.max(normal,turned):normal
 const ratio=Math.min(1,xy,(bed.H-.1)/h)
 if(!Number.isFinite(ratio)||ratio<.001)throw Error('Der Maßstab lässt sich für diese Druckplatte nicht ermitteln.')
 return Math.floor(ratio*10000)/100
}
// Scale the entire assembly uniformly around one reference point. This
// preserves offsets, mirrored parts, face indices and per-object rotations.
function scaleAssembly(models,ratio){
 if(ratio===1)return
 const origin=[models[0].position[0],models[0].position[1],0]
 for(const m of models){
  m.scale=m.scale.map(n=>n*ratio)
  m.position=m.position.map((n,i)=>origin[i]+(n-origin[i])*ratio)
  if(m.scale.some(x=>Math.abs(x)>10000||Math.abs(x)<.00001))throw Error('Maßstab liegt außerhalb des unterstützten Bereichs.')
  for(const range of m.ranges){range.from*=ratio;range.to*=ratio}
  for(let i=0;i<m.heights.length;i+=2)m.heights[i]*=ratio
 }
}
export function transferable(doc,plate,meta){
 const process=(plate.processProfile||doc.setup).process
 const same=doc.setup.id===meta.id&&doc.setup.id!=='Slicer/Individuelles Profil'
 return {same,process,profile:same&&meta.processes.some(p=>p.name===process)}
}
export function prepareTransfer({doc,plate,models,mapping,meta,ratio,keepSettings,keepProcess,keepEvents}){
 if(!Number.isFinite(ratio)||ratio<.001||ratio>10)throw Error('Bitte einen Maßstab zwischen 0,1 und 1.000 % eingeben.')
 if(!models.length||!models.some(m=>m.role==='part'&&m.printable))throw Error('Auf dieser Platte ist kein Bauteil zum Drucken freigegeben. Du kannst sie als Projektkopie öffnen.')
 const compatibility=transferable(doc,plate,meta)
 if(keepProcess&&!compatibility.profile)throw Error('Das ursprüngliche Prozessprofil ist für diesen Drucker nicht verfügbar.')
 if(keepEvents&&!compatibility.same)throw Error('Schichtaktionen lassen sich nur mit demselben Druckerprofil übernehmen.')
 const stored=plate.processProfile||doc.setup
 const processProfile=keepProcess?{process:stored.process,intent:stored.intent,settings:structuredClone(stored.settings)}:null
 const events=keepEvents?structuredClone(plate.events):[]
 const next={models,events,processProfile}
 const n=mapping.targets.length
 if(!keepSettings){
  for(const m of models){m.settings={};m.volumeSettings={};m.heights=[];m.ranges=[]}
 }
 scaleAssembly(models,ratio)
 remapPlate(next,slot=>{
  const result=mapping.slots.get(slot)
  if(!result)throw Error('Der Filamentplatz '+slot+' ist nicht zugeordnet.')
  return result
 })
 let ignored=0
 if(processProfile){
  const values=processInput(processProfile.settings,meta,n,'process',false)
  ignored+=values.ignored.length
  processProfile.settings=values.settings
 }
 for(const m of models)ignored+=filterObject(m,meta,n,compatibility.same,!compatibility.same)
 const dims=dimensions(models)
 if(!dims||dims[2]>meta.H+.001)throw Error('Die Auswahl überschreitet die Bauhöhe. Bitte den Maßstab anpassen.')
 for(const ev of events){
  ev.z=Math.round(ev.z*ratio*1e5)/1e5
  if(ev.z<=0||ev.z>dims[2]+.01)throw Error('Eine Schichtaktion liegt außerhalb des Bauteils. Bitte ohne Schichtaktionen einfügen.')
  if(ev.type==='temp'&&(mapping.result.unlike||mapping.result.merged))throw Error('Bei abweichenden Materialien oder zusammengelegten Plätzen bitte die Temperaturaktionen weglassen.')
 }
 return {...next,ignored,dims}
}

// Build a short-lived transferable copy for the placement worker. No target
// configuration, library ID, custom name or local machine address is needed.
export function meshGroup(models){
 const solids=models.filter(m=>m.printable&&m.role==='part')
 if(!solids.length){
  if(models.some(m=>m.printable))throw Error('Ein Modifikator hat kein druckbares Bauteil.')
  return null
 }
 return solids.map(worldMesh)
}

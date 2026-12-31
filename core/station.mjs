// Manual station slots belong to a physical device. No telemetry or automatic
// changes are inferred from a local camera, a file copy, or an active preset.
import {binding} from './ledger.mjs'
import {materialAt} from './variant.mjs'
import {materialIssue} from './material-guard.mjs'
import {fitsDevice} from './machine.mjs'
export function manualSlots(d){
 const n=d?.type==='storage'&&Number.isInteger(d.places)&&d.places>=1&&d.places<=32?d.places:0
 return Array.from({length:n},(_,i)=>({key:'slot'+(i+1),slot:i+1,loaded:true,direct:true,manual:true,selected:false}))
}
export function cameraOnly(d){return d?.type==='storage'&&!!d.cameraIp&&!!d.cameraPath&&!!d.enabled}
export function checkStation(d,p,inventory){
 if(d?.type!=='storage'||!fitsDevice(d,p?.id,p?.hardware))return null
 const entries=[]
 const stats=p.stats||{}
 const count=Math.max(p.tools?.length||0,stats.grams?.length||0,stats.lengths?.length||0,Math.max(-1,...(stats.used||[]))+1)
 for(let i=0;i<count;i++){
  const grams=+stats.grams?.[i]||(count===1?+stats.total:0)||0
  if(!grams&&!stats.used?.includes(i)&&!(stats.lengths?.[i]>0))continue
  const tool=p.tools?.[i]||{}
  const slot=i+1
  // In copy and mirror modes the second head follows the first one.
  // Its spool is explicitly chosen on the tool, independently of slot 1.
  const twin=!!stats.tandem&&slot===2
  const spool=twin?inventory.spools.find(s=>!s.archived&&s.id===tool.spool):binding(inventory,d.id,'slot'+slot)?.spool
  const material=String(tool.type||stats.types?.[i]||'')
  const diameter=+(stats.diameter?.[i]||tool.diameter||0)
  const wanted=String(tool.color||stats.colors?.[i]||'').toUpperCase()
  const issues=[]
  if(!grams)issues.push('Menge unklar')
  if(!twin&&slot>d.places)issues.push('Kein eingerichteter Platz')
  else if(!spool)issues.push(twin?'Zweite Spule am Drucker prüfen':'Spule am Drucker prüfen')
  else{
   if(!material||!diameter)issues.push('Materialdaten unvollständig')
   if(material&&spool.type.toUpperCase()!==material.toUpperCase())issues.push('Material weicht ab')
   if(diameter&&Math.abs(spool.diameter-diameter)>=.01)issues.push('Durchmesser weicht ab')
   if(wanted&&spool.color.toUpperCase()!==wanted)issues.push('Farbe weicht ab')
   if(tool.spool&&spool.id!==tool.spool)issues.push('Andere Spule geplant')
   if(spool.remaining+.005<grams)issues.push('Restmenge reicht voraussichtlich nicht')
  }
  entries.push({slot,material,grams,spool:spool?.id,color:spool?.color||wanted,name:spool?.name,remaining:spool?.remaining,issues,twin})
 }
 return entries
}

export function stationCheckList(d,plates,inventory){
 const bySlot=new Map(),demand=new Map()
 for(const p of plates){
  const found=checkStation(d,p,inventory)
  if(!found)return null
  for(const entry of found){
   const key=entry.slot+'|'+(entry.spool||'')
   if(!bySlot.has(key))bySlot.set(key,{...entry,grams:0,issues:[]})
   const row=bySlot.get(key)
   row.grams+=entry.grams
   row.issues=[...new Set([...row.issues,...entry.issues])]
   if(entry.spool)demand.set(entry.spool,(demand.get(entry.spool)||0)+entry.grams)
  }
 }
 for(const row of bySlot.values()){
  if(row.spool&&demand.get(row.spool)>row.remaining+.005&&!row.issues.includes('Restmenge reicht voraussichtlich nicht'))row.issues.push('Restmenge reicht voraussichtlich nicht')
 }
 return [...bySlot.values()].sort((a,b)=>a.slot-b.slot)
}
export function stationMaterials(d,inventory,meta,setup){
 if(d.type!=='storage'||d.profile!==meta.id)throw Error('Zuerst das richtige Druckerprofil wählen.')
 const slots=manualSlots(d)
 const rows=slots.map((slot,i)=>{
  const spool=binding(inventory,d.id,slot.key)?.spool
  const before=setup.tools[i]
  if(!spool)return {slot:slot.slot,before,choices:[]}
  const choices=[]
  for(const entry of meta.materials){
   const m=materialAt(meta,entry.name,i+1)
   if(m.type.toUpperCase()!==spool.type.toUpperCase()||Math.abs(+(setup.machine?.feed||m.diameter)-spool.diameter)>=.01)continue
   const adjust=before?.material===m.name?before.overrides||{}:{}
   const issue=materialIssue(meta,m,setup.bed,adjust,Math.max(i+1,setup.tools.length))
   choices.push({name:m.name,issue})
  }
  const eligible=choices.filter(t=>!t.issue)
  const chosen=eligible.find(c=>c.name===spool.profile)||eligible.find(c=>c.name===before?.material)||eligible[0]
  return {slot:slot.slot,spool,before,choices,selected:chosen?.name}
 })
 return rows
}
export function manualTool(row,material){
 const {before,spool}=row
 if(!spool||!row.choices.some(c=>c.name===material&&!c.issue))throw Error('Ein geeignetes Filamentprofil für Platz '+row.slot+' wählen.')
 const keep=before?.material===material?before:null
 return {material,spool:spool.id,color:spool.color,profile:keep?.profile||null,overrides:{...keep?.overrides,price:spool.price,density:spool.density},...(keep?.twinSpool?{twinSpool:keep.twinSpool}:{})}
}

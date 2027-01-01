import {placedEars,saveEars} from './ears-record.mjs'
import {nearestEar,checkEar} from './ears-outline.mjs'
import {earLimit} from './ears-shape.mjs'

const worldPoints=m=>m.points
const basicPart=(points,name,options)=>({points,name,role:'part',...options})

// Keep unrecognizable geometry. A stale record must never cause the editor
// to discard an unrelated replacement mesh from its new working copy.
export function separateEars(models,positions=worldPoints){
 const source=[],entries=[]
 let stale=0,removed=0
 for(const m of models){
  if(!m.ears){source.push(m);continue}
  const {ears,...body}=m
  let rec
  try{rec=placedEars(positions(m),ears)}catch{stale++}
  if(rec?.type==='geometry'){
   const own=m.group&&models.some(other=>other!==m&&other.group===m.group&&other.ears?.type!=='geometry')
   if(!own){source.push(body);stale++;continue}
   removed++
  }else source.push(body)
  if(rec)entries.push(...rec.points)
 }
 return {source,entries,stale,removed}
}

export function recallEars(layout,entries){
 const points=[]
 let stale=0,next=1
 for(const entry of entries){
  if(points.length>=earLimit){stale++;continue}
  try{
   const hit=nearestEar(layout,entry,0,.03)
   if(!hit||hit.nx*entry.nx+hit.ny*entry.ny<.99)throw Error()
   const id=points.some(p=>p.id===entry.id)?next:entry.id
   const item=checkEar(layout,{...entry,...hit,id},points)
   points.push(item);next=Math.max(next,id+1)
  }catch{stale++}
 }
 points.sort((a,b)=>a.id-b.id)
 return {points,stale,next}
}

export function attachEars(models,design,profile,options={}){
 const positions=options.positions||worldPoints
 const makePart=options.makePart||basicPart
 const createGroup=options.group||((i)=>'ears-'+i)
 const result=models.map(m=>({...m}))
 const marks=new Map()
 for(const item of design.items){
  const m=result[item.group]
  if(!m||m.ears)throw Error('Das zugehörige Druckteil fehlt oder hat unerwartete Haftohren.')
  if(item.point.kind==='ear'){
   if(!marks.has(m))marks.set(m,[])
   marks.get(m).push(item.point)
  }else{
   if(!item.mesh?.length)throw Error('Die einlagige Lasche fehlt.')
   if(!m.group){
    const key=createGroup(item.group)
    if(!key||result.some(x=>x.group===key))throw Error('Bitte die Gruppe des Haftohrs prüfen.')
    m.group=key
   }
   const name=(item.point.kind==='tab'?'Abreißlasche ':'Haftscheibe ')+item.point.id
   const added=makePart(item.mesh,name,{slot:item.slot,group:m.group,placed:true})
   added.ears=saveEars(positions(added),[item.point],profile,'geometry')
   result.push(added)
  }
 }
 for(const [m,points] of marks)m.ears=saveEars(positions(m),points,profile,'native')
 return result
}

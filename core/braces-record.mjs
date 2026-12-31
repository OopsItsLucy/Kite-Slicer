// Optional, bounded editing data for our own project format. The meshes
// remain authoritative. Never restore a previous print proof or an object ID.
import {braceSettings,braceHead,normalizeBraces,braceLimit} from './braces-settings.mjs'

const dimensions=['nozzle','line','first','layer','gap','neck','stem','foot']
const vector=v=>Array.isArray(v)&&v.length===3&&v.every(x=>Number.isFinite(x)&&Math.abs(x)<1000000)
const id=n=>Number.isSafeInteger(n)&&n>0&&n<100000000
const validCount=(parts,total,trees)=>Number.isInteger(parts)&&parts>0&&parts<=256&&total===parts+trees
const clonePosition=p=>({x:p.x,y:p.y})

export function restoreBraces(raw){
 try{
  if(!raw||raw.v!==1||!Array.isArray(raw.families)||!raw.families.length||raw.families.length>braceLimit||
     !Array.isArray(raw.bodies)||!validCount(raw.parts,raw.bodies.length,raw.families.length))return null
  if(!dimensions.every(k=>Number.isFinite(raw.settings?.[k])))return null
  const settings=braceSettings(raw.settings)
  const families=[]
  for(const f of raw.families){
   if(!id(f?.id)||!Array.isArray(f.contacts)||!f.contacts.length||f.contacts.length>6)return null
   const contacts=[]
   for(const p of f.contacts){
    if(!id(p?.id)||!Number.isFinite(p.span)||p.span<=0||p.span>28||
      !(p.turn===null||Number.isFinite(p.turn)&&Math.abs(p.turn)<=360)||
      !['pin','pad','bridge'].includes(p.shape))return null
    const {id:point,x,y,z,shape,turn,span}=p
    const contact={id:point,x,y,z,shape,turn,span}
    braceHead(contact,settings)
    contacts.push(contact)
   }
   if(f.id!==contacts[0].id)return null
   families.push({id:f.id,style:f.style,fork:f.fork,base:clonePosition(f.base),contacts})
  }
  normalizeBraces(families)
  const bodies=[]
  for(const row of raw.bodies){
   if(!vector(row?.position)||!vector(row.rotation)||!vector(row.scale)||row.scale.some(k=>Math.abs(k)<1e-8)||
     typeof row.mesh!=='string'||!/^[0-9a-f]{64}$/.test(row.mesh))return null
   bodies.push({mesh:row.mesh,position:[...row.position],rotation:[...row.rotation],scale:[...row.scale]})
  }
  return {v:1,parts:raw.parts,settings,families,bodies}
 }catch{return null}
}

async function fingerprint(model){
 const {points,position,rotation,scale}=model
 if(!(points instanceof Float32Array)||points.length%9||!points.length||!globalThis.crypto?.subtle)return null
 // A standard digest detects edits even when the bounds and face count
 // are unchanged. This value is not a signature of origin or a trust flag.
 const bytes=await globalThis.crypto.subtle.digest('SHA-256',points)
 const mesh=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
 return {mesh,position:[...position],rotation:[...rotation],scale:[...scale]}
}

export async function saveBraces(edit,models){
 const parts=models.length-edit.families.length
 if(!validCount(parts,models.length,edit.families.length))return null
 const bodies=[]
 for(const m of models){
  const item=await fingerprint(m)
  if(!item)return null
  bodies.push(item)
 }
 return restoreBraces({v:1,parts,bodies,settings:edit.settings,families:edit.families})
}

const sameVector=(v,w)=>v.every((x,j)=>Math.abs(x-w[j])<1e-7)
const shifted=(p,x,y)=>({x:p.x+x,y:p.y+y})

export async function matchBraces(raw,group,current){
 const record=restoreBraces(raw)
 if(!record||!Array.isArray(group)||group.length!==record.bodies.length||
   !group[0]?.group||group.some(m=>m.group!==group[0].group||m.role!=='part'||m.printable===false||m.hidden))return null
 if(group.reduce((sum,m)=>sum+(m.points?.length||0),0)>6400000)return null
 const remaining=[]
 for(const m of group){
  const info=await fingerprint(m)
  if(!info)return null
  remaining.push({...info,m})
 }
 // Reordering, copied group IDs and uniform XY translations are harmless.
 // Any change to the part set, shape, individual placement, rotation, scale
 // or vertical position invalidates the association.
 const offset=k=>record.bodies.reduce((sum,b,i)=>sum+remaining[i].position[k]-b.position[k],0)/group.length
 const dx=offset(0),dy=offset(1)
 const ordered=[]
 for(const b of record.bodies){
  const p=[b.position[0]+dx,b.position[1]+dy,b.position[2]]
  const i=remaining.findIndex(r=>r.mesh===b.mesh&&sameVector(r.position,p)&&sameVector(r.scale,b.scale)&&sameVector(r.rotation,b.rotation))
  if(i<0)return null
  ordered.push(remaining.splice(i,1)[0].m)
 }
 const defaults=braceSettings(current)
 const rescale=Math.abs(defaults.line-record.settings.line)>.0001||Math.abs(defaults.nozzle-record.settings.nozzle)>.0001
 const heights=Math.abs(defaults.layer-record.settings.layer)>.0001||Math.abs(defaults.first-record.settings.first)>.0001
 const settings=braceSettings({...rescale?defaults:record.settings,gap:record.settings.gap,layer:defaults.layer,first:defaults.first})
 let next=1
 for(const f of record.families){
  f.base=shifted(f.base,dx,dy)
  for(const p of f.contacts){
   Object.assign(p,shifted(p,dx,dy))
   next=Math.max(next,p.id+1)
  }
 }
 normalizeBraces(record.families)
 return {parts:ordered.slice(0,record.parts),supports:ordered.slice(record.parts),rescale,heights,
  edit:{settings,families:record.families,next,selected:record.families[0].contacts[0].id}}
}

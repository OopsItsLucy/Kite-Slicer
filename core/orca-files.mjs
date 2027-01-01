'use strict'
// A local OrcaSlicer export can contain whole presets or only user changes.
// Read data fields in memory. Do not follow file paths, URLs or named
// parent profiles outside the selected files.
import {unpack} from './archive.mjs'

const MB=1024**2, maxFiles=512
const list=v=>Array.isArray(v)?v:v==null?[]:[v]
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const label=(s,n=96)=>typeof s==='string'?s.replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim().slice(0,n):''
const unsupported=new Set(['constructor','prototype','__proto__','length','toString'])
const forbidden=/g_?code|post_process|token|key|password|host|secret|addr|serial_number|printer_select_mac|api_|access_|user_id|uuid|certificat|script|url|ip_address|physical_printer|(?:^|_)texture(?:_|$)|firmware|note|description/i
const metadata=new Set(['name','type','from','version','inherits','setting_id','filament_id','instantiation',
 'compatible_printers','compatible_printers_condition','compatible_prints','filament_settings_id','printer_settings_id','print_settings_id','compatible_prints_condition'])
const byType={printer:'machine',machine:'machine',filament:'filament',process:'process',print:'process'}
export const bundleFile=name=>/\.(?:orca_printer|orca_bundle|orca_filament|zip)$/i.test(name)
export const orcaFile=name=>/\.json$/i.test(name)||bundleFile(name)
function decode(data){
 if(!(data instanceof Uint8Array)||!data.byteLength||data.byteLength>4*MB)throw Error('Das einzelne Profil darf bis zu 4 MB groß sein.')
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data).replace(/^\uFEFF/,''),
  (k,v)=>unsupported.has(k)?undefined:v)
}
function kindOf(path,r){
 if(!object(r)||r.format)return ''
 const type=label(r.type).toLowerCase()
 if(type&&!Object.hasOwn(byType,type))return ''
 const folder=path.toLowerCase().split('/').filter(p=>Object.hasOwn(byType,p)).at(-1)
 const ids=['printer','filament','print'].filter(x=>Object.hasOwn(r,x+'_settings_id'))
 // A full project configuration has multiple settings IDs. It must not be
 // mistaken for a single preset or silently split without the project.
 if(ids.length>1)return ''
 const idsType=ids[0]?byType[ids[0]]:''
 const kinds=new Set([type?byType[type]:'',folder?byType[folder]:'',idsType].filter(Boolean))
 if(kinds.size)return kinds.size===1?[...kinds][0]:''
 if(['nozzle_diameter','printer_model','printable_area','machine_max_speed_x','retraction_length'].some(k=>k in r))return 'machine'
 if(['filament_type','filament_density','filament_flow_ratio','filament_cost','filament_max_volumetric_speed','nozzle_temperature'].some(k=>k in r))return 'filament'
 if(['layer_height','wall_loops','sparse_infill_density','enable_support','outer_wall_speed','top_shell_layers','ironing_type'].some(k=>k in r))return 'process'
 return ''
}
export function otherOrcaPreset(file){
 if(bundleFile(file.name))return true
 if(!/\.json$/i.test(file.name))return false
 try{return ['machine','filament'].includes(kindOf(file.name,decode(file.data)))}catch{return false}
}
function cleanProfile(path,r){
 const kind=kindOf(path,r)
 if(!kind)return null
 const id={machine:'printer',filament:'filament',process:'print'}[kind]+'_settings_id'
 const name=label(r.name)||label(list(r[id])[0])||label(path.split('/').at(-1).replace(/\.json$/i,''))
 const parent=label(r.inherits,220)
 const targets=list(r.compatible_printers).slice(0,200).map(x=>label(x,220)).filter(Boolean)
 if(!name)return null
 const entries=Object.entries(object(r.settings)?r.settings:r)
 if(entries.length>2400)throw Error('Zu viele Einträge in einem Profil.')
 const values=Object.create(null)
 let protectedCount=0,skipped=0
 for(const [k,v] of entries){
  if(metadata.has(k))continue
  if(forbidden.test(k)){protectedCount++;continue}
  if(!/^[a-z][a-z0-9_]{0,80}$/.test(k)||unsupported.has(k)){skipped++;continue}
  const a=list(v)
  if(!a.length||a.length>80||a.some(x=>!['number','string','boolean'].includes(typeof x)||
    typeof x==='number'&&!Number.isFinite(x)||typeof x==='string'&&(x.length>230||/[\r\n\x00]/.test(x)))){skipped++;continue}
  values[k]=v
 }
 return {kind,name,parent,targets,values,protectedCount,skipped}
}

export function readOrcaFiles(files){
 if(!Array.isArray(files)||files.length<1||files.length>90)throw Error('Bitte bis zu 90 Profilpakete oder JSON-Dateien auswählen.')
 let size=0,total=0,n=0,omitted=0,fields=0
 const profiles=[]
 const admit=bytes=>{
  total+=bytes
  if(++n>maxFiles||bytes>4*MB||total>24*MB)throw Error('Profilpaket zu groß. Bitte weniger Profile auf einmal exportieren.')
 }
 const add=(path,bytes)=>{
  let record
  try{record=cleanProfile(path,decode(bytes))}catch{omitted++;return}
  if(!record){omitted++;return}
  fields+=Object.keys(record.values).length
  if(fields>65000)throw Error('Bitte weniger Profile auf einmal auswählen.')
  profiles.push(record)
 }
 for(const file of files){
  if(!file||!orcaFile(file.name)||!(file.data instanceof Uint8Array)||!file.data.byteLength)throw Error('Ein Profilpaket oder eine JSON-Profildatei wählen.')
  size+=file.data.byteLength
  if(size>64*MB)throw Error('Die gewählten Dateien dürfen zusammen bis zu 64 MB groß sein.')
  if(!bundleFile(file.name)){admit(file.data.byteLength);add(file.name,file.data);continue}
  let count=0
  const filesInZip=unpack(file.data,(path,length)=>{
   if(++count>2500)throw Error('Zu viele Dateien im Profilpaket.')
   if(!/\.json$/i.test(path)||/(^|\/)(?:bundle_structure|bundle_metadata|manifest|metadata)\.json$/i.test(path)||
     /(^|\/)(?:__MACOSX|assets?|printer_asset)(?:\/|$)/i.test(path)||/(^|\/)\./.test(path))return false
   admit(length)
   return true
  })
  for(const [path,bytes] of Object.entries(filesInZip))add(path,bytes)
 }
 if(!profiles.length)throw Error('Keine passenden Drucker-, Filament- oder Druckprofile gefunden.')
 // Resolve only exact, unambiguous parents of the same kind in this import.
 const index=new Map(),key=(k,name)=>k+'\n'+name
 for(const p of profiles){
  const k=key(p.kind,p.name)
  index.set(k,index.has(k)?null:p)
 }
 let mergedFields=0
 const items=profiles.map((p,i)=>{
  const seen=new Set([p]),chain=[]
  let at=p,broken=false
  while(at.parent&&index.has(key(p.kind,at.parent))){
   const parent=index.get(key(p.kind,at.parent))
   if(!parent||seen.has(parent)||chain.length>=12){broken=true;break}
   seen.add(parent);chain.unshift(parent);at=parent
  }
  const parents=broken?[]:chain,all=[...parents,p]
  const values=Object.assign(Object.create(null),...all.map(x=>x.values))
  mergedFields+=Object.keys(values).length
  if(mergedFields>110000)throw Error('Bitte weniger verknüpfte Profile auf einmal auswählen.')
  return {...p,index:i,values,broken,root:broken?'':at.parent,parents:parents.map(x=>x.name),
   protectedCount:all.reduce((a,x)=>a+x.protectedCount,0),
   targets:all.findLast(x=>x.targets.length)?.targets||[]}
 })
 return {items,omitted}
}

'use strict'
// Only typed registry entries assigned by the Anycubic integration may
// supply a printer or control. Never infer identity from display names.
const {createHash}=require('node:crypto')
const {insist,provider,origin}=require('./ac-host.cjs')
const {kobraModel}=require('./kobra-transport.cjs')
const {cloudModel}=require('./anycubic-cloud.mjs')
const {printerName}=require('./printer-name.mjs')

const machine=id=>({20021:'Anycubic Kobra 2 Pro',20022:'Anycubic Kobra 2 Plus',20023:'Anycubic Kobra 2 Max'})[String(id)]||kobraModel(id)
const normalize=s=>String(s??'').trim().toLowerCase().replace(/^anycubic[ _-]+/,'').replace(/[-_ ]+/g,'')
const known=new Map(Array.from({length:12},(_,i)=>20021+i).map(machine).filter(Boolean).map(model=>[normalize(model),model]))
const modelOf=name=>known.get(normalize(name))||''
const isId=x=>typeof x==='string'&&/^(?:[0-9a-f]{32}|[0-9A-HJKMNP-TV-Z]{26}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i.test(x)
const hardwareKey=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
const clean=(value,max=72)=>String(value??'').replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,max)
const digest=(...parts)=>createHash('sha256').update(JSON.stringify(parts)).digest('hex')
const classes={
 sensor:['current_status','job_name','job_progress','job_time_elapsed','job_time_remaining','job_current_layer','job_total_layers','job_state',
  'curr_nozzle_temp','curr_hotbed_temp','target_hotbed_temp','target_nozzle_temp','nozzle_diameter','fan_speed_pct','print_speed_pct'],
 binary_sensor:['printer_online','job_in_progress','job_is_paused','job_complete','job_failed','is_busy','is_available'],
 button:['pause_print','resume_print','cancel_print']
}
function findKey(entry){
 const [domain]=entry.entity_id.split('.')
 if(!Object.hasOwn(classes,domain))return ''
 const keys=classes[domain]
 if(entry.translation_key)return keys.includes(entry.translation_key)?entry.translation_key:''
 return keys.find(k=>String(entry.unique_id).endsWith('-'+k))||''
}
function label(entry,defaultName){
 return clean(entry.name_by_user||entry.name||entry.original_name,60)||defaultName
}
function printers(host,{devices,entities,start,button}){
 const base=origin(host)
 const active=entities.filter(x=>x&&!x.disabled_by&&typeof x.entity_id==='string'&&/^(sensor|binary_sensor|button|camera)\.[a-z0-9_]{1,140}$/.test(x.entity_id))
 const duplicates=new Set(),seen=new Set()
 for(const e of active){
  if(seen.has(e.entity_id))duplicates.add(e.entity_id)
  seen.add(e.entity_id)
 }
 const results=[]
 for(const d of devices){
  if(!d||d.disabled_by||!isId(d.id)||clean(d.manufacturer).toLowerCase()!=='anycubic'||!Array.isArray(d.identifiers))continue
  const model=modelOf(d.model)
  const ids=d.identifiers.filter(x=>Array.isArray(x)&&x.length===2&&x[0]===provider&&typeof x[1]==='string'&&/^[A-Za-z0-9_.-]{1,98}-[1-9]\d{0,20}$/.test(x[1]))
  if(!model||ids.length!==1)continue
  const hardware=ids[0][1]
  if(d.serial_number&&String(d.serial_number)!==hardware.split('-').at(-1))continue
  const parts=active.filter(e=>e.device_id===d.id&&e.platform===provider&&findKey(e))
  const entries=new Set(parts.map(e=>e.config_entry_id))
  const [entry]=entries
  if(entries.size!==1||!isId(entry)||Array.isArray(d.config_entries)&&!d.config_entries.includes(entry)||
    d.primary_config_entry&&d.primary_config_entry!==entry)continue
  const fields={},unique={}
  let valid=true
  for(const e of parts){
   const key=findKey(e)
   if(duplicates.has(e.entity_id)||Object.hasOwn(fields,key)||!e.unique_id){valid=false;break}
   fields[key]=e.entity_id
   unique[key]=String(e.unique_id)
  }
  if(!valid||!fields.current_status||!fields.printer_online)continue
  const fingerprint=digest(base,d.id,entry,hardware,model,unique.current_status,unique.printer_online)
  results.push({model,name:label(d,model),firmware:clean(d.sw_version),device:d.id,entry,fingerprint,
    fields,signature:digest(Object.keys(fields).sort().map(k=>[k,fields[k],unique[k]])),
    start:!!start,button:!!button})
 }
 return results.filter((x,i,all)=>all.every((p,j)=>i===j||p.device!==x.device))
}
function cameras(host,{entities}){
 const base=origin(host)
 const rows=entities.filter(e=>e&&!e.disabled_by&&typeof e.entity_id==='string'&&/^camera\.[a-z0-9_]{1,140}$/.test(e.entity_id)&&e.unique_id&&e.platform)
 return rows.filter(x=>rows.filter(y=>y.entity_id===x.entity_id).length===1).slice(0,100).map((e,index)=>({
  id:e.entity_id,name:label(e,'Camera '+(index+1)),device:e.device_id,fingerprint:digest(base,e.entity_id,e.platform,e.config_entry_id,e.device_id,e.unique_id)
 }))
}
function resolve(config,data){
 const peer=printers(config.host,data).find(x=>x.fingerprint===config.fingerprint)
 insist(peer&&peer.model===config.model&&cloudModel(config.profile)===peer.model,'match')
 const camera=config.cameraKey?cameras(config.host,data).find(c=>c.fingerprint===config.cameraKey):null
 return {...peer,camera:camera?.id||''}
}
function record(input){
 const host=origin(input.host),u=new URL(host)
 const profile=input.profile,model=cloudModel(profile)
 insist(input.type==='acbridge'&&model&&model===input.model&&isId(input.id)&&hardwareKey(input.fingerprint)&&
  (!input.cameraKey||hardwareKey(input.cameraKey))&&!input.variant&&!input.hardware,'match')
 const cameraKey=input.cameraKey||''
 return {type:'acbridge',id:input.id,profile,model,name:printerName(input.name),host,
  ip:u.hostname,port:Number(u.port)||(u.protocol==='https:'?443:80),fingerprint:input.fingerprint,
  cameraKey,cameraPath:cameraKey?'ha-snapshot':'',cameraMode:'snap',cameraRate:5,
  enabled:input.enabled!==false,secret:input.secret||'',variant:'',hardware:''}
}
module.exports={printers,cameras,resolve,record,modelOf,machine,clean,digest}

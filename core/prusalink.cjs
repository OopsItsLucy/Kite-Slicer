'use strict'
// PrusaLink v1. All requests are tied to the configured LAN device.
// https://github.com/prusa3d/Prusa-Link-Web/blob/master/spec/openapi.yaml
// https://www.rfc-editor.org/rfc/rfc7616
const {createHash,randomBytes}=require('node:crypto')
const sessions=new WeakMap()
const statusPath='/api/v1/status'
const quote=value=>'"'+String(value).replace(/[\\"]/g,'\\$&')+'"'
const authError=()=>Error('PrusaLink-Anmeldung prüfen. Benutzername und Passwort bzw. API-Schlüssel am Drucker abgleichen.')
function challenge(header){
 if(typeof header!=='string'||header.length>4096||!/^\s*Digest\s+/i.test(header)||/[\r\n\x00]/.test(header))throw authError()
 const fields=Object.create(null)
 for(const [,key,quoted,token] of header.matchAll(/([a-z][\w-]*)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^,\s]+))/gi)){
  fields[key.toLowerCase()]=quoted==null?token:quoted.replace(/\\(.)/g,'$1')
 }
 const alg=(fields.algorithm||'MD5').toUpperCase()
 if(!['MD5','SHA-256'].includes(alg)||!fields.realm||!fields.nonce||fields.userhash==='true'||(fields.qop&&!fields.qop.toLowerCase().split(',').some(t=>t.trim()==='auth')))throw authError()
 return {algorithm:alg,realm:fields.realm,nonce:fields.nonce,opaque:fields.opaque,qop:!!fields.qop,count:0,at:Date.now()}
}
function authorization(session,user,secret,method,endpoint,cnonce=randomBytes(16).toString('hex')){
 if(!user||/[\r\n\x00:]/.test(user)||!secret||!endpoint.startsWith('/')||/[\r\n]/.test(endpoint))throw authError()
 const H=v=>createHash(session.algorithm).update(v,'utf8').digest('hex')
 const nc=(++session.count).toString(16).padStart(8,'0')
 const first=H([user,session.realm,secret].join(':'))
 const second=H([method,endpoint].join(':'))
 const response=H([first,session.nonce,...(session.qop?[nc,cnonce,'auth']:[]),second].join(':'))
 const params=['username='+quote(user),'realm='+quote(session.realm),'nonce='+quote(session.nonce),'uri='+quote(endpoint),'algorithm='+session.algorithm,'response='+quote(response)]
 if(session.opaque!=null)params.push('opaque='+quote(session.opaque))
 if(session.qop)params.push('qop=auth','nc='+nc,'cnonce='+quote(cnonce))
 return 'Digest '+params.join(', ')
}
function forget(d){sessions.delete(d)}
async function fetchPrusa(d,path,options,key){
 const raw=(options.method||'GET')==='GET'&&/^\/api\/files\/[a-zA-Z0-9_-]{1,32}\/[A-Za-z0-9_-][A-Za-z0-9_.-]{1,78}\.gcode\/raw$/.test(path)
 if((!raw&&!/^\/api\/v1\/[a-z]/i.test(path))||path.includes('..')||/[?#\\\r\n]/.test(path))throw Error('Ungültiger PrusaLink-Pfad.')
 const base='http://'+d.ip+':'+d.port
 const method=options.method||'GET'
 const fetchOne=(uri,opts)=>fetch(base+uri,{...opts,redirect:'error'})
 const discard=async replica=>{if(replica.body)await replica.body.cancel().catch(()=>{})}
 const headers={...options.headers}
 if(d.auth==='key'){
  if(!key)throw authError()
  headers['X-Api-Key']=key
  const r=await fetchOne(path,{...options,headers})
  if(r.status===401){await discard(r);throw authError()}
  return r
 }
 const make=async response=>{
  const h=response.headers.get('www-authenticate')
  await discard(response)
  const session=challenge(h)
  sessions.set(d,session)
  return session
 }
 let session=sessions.get(d)
 if(session&&Date.now()-session.at>60000){forget(d);session=null}
 if(!session){
  // Only a read can be used to obtain a new authentication challenge.
  const r=await fetchOne(statusPath,{signal:options.signal,headers:{Accept:'application/json'}})
  if(r.status!==401){
   if(path===statusPath&&method==='GET')return r
   await discard(r)
   throw Error('PrusaLink bietet keine Digest-Anmeldung an. Anmeldemethode prüfen.')
  }
  session=await make(r)
 }
 for(let attempt=0;attempt<2;attempt++){
  headers.Authorization=authorization(session,d.user,key,method,path)
  const reply=await fetchOne(path,{...options,headers:{...headers}})
  if(reply.status!==401)return reply
  forget(d)
  const renew=/\bstale\s*=\s*"?true"?/i.test(reply.headers.get('www-authenticate')||'')
  if(method!=='GET'||attempt!==0||!renew){await discard(reply);throw authError()}
  session=await make(reply)
 }
 throw authError()
}
const states={IDLE:'idle',READY:'idle',BUSY:'busy',PRINTING:'printing',PAUSED:'paused',FINISHED:'finished',STOPPED:'cancelled',ERROR:'failed',ATTENTION:'attention'}
const measured=x=>x==null||x===''||!Number.isFinite(+x)?null:+x
const value=x=>Math.max(0,measured(x)||0)
const jobId=id=>Number.isSafeInteger(id)&&id>=0?id:null
const text=x=>String(x||'').replace(/[\x00-\x1f]/g,' ').slice(0,180)
function parsePrusa(data,detail){
 const {job,printer:p}=data||{}
 if(!p||typeof p.state!=='string')throw Error('PrusaLink meldet keinen Druckstatus.')
 const attention=p.state==='ATTENTION'
 const state=attention&&job?'paused':Object.hasOwn(states,p.state)?states[p.state]:'unknown'
 const requestId=jobId(job?.id)
 const info=requestId!=null&&requestId===detail?.id?detail:{}
 const active=state==='printing'||state==='paused'
 return {state,active,attention,busy:state==='busy',requestId,
  blocked:attention||active&&requestId==null,
  message:text(p.status_printer?.message),model:'PrusaLink',
  percent:Math.min(100,value(job?.progress??info.progress??(state==='finished'?100:0))),
  elapsed:value(job?.time_printing??info.time_printing),left:value(job?.time_remaining??info.time_remaining),
  file:text(info.file?.display_name||info.file?.name).split(/[\\/]/).at(-1),
  nozzle:measured(p.temp_nozzle),targetNozzle:measured(p.target_nozzle),bed:measured(p.temp_bed),targetBed:measured(p.target_bed),
  fanRpm:measured(p.fan_print),flowPercent:measured(p.flow),speedPercent:measured(p.speed),height:measured(p.axis_z),
  mm:null,slots:[],slot:null,storage:data.storage?.path?text(data.storage.path):null}
}
function prusaAction(s,command){
 if(!s.online||!s.active||s.blocked||jobId(s.requestId)==null||!(command==='cancel'||command==='pause'&&s.state==='printing'||command==='resume'&&s.state==='paused'))throw Error('PrusaLink-Auftrag und Druckerstatus prüfen.')
 return {path:'/api/v1/job/'+s.requestId+(command==='cancel'?'':'/'+command),method:command==='cancel'?'DELETE':'PUT'}
}
function chooseStorage(storage,all,size){
 const candidates=[storage,...(Array.isArray(all?.storage_list)?all.storage_list:[])].filter(x=>x&&x.read_only===false&&typeof x.path==='string'&&/^\/[a-zA-Z0-9_-]{1,32}\/?$/.test(x.path))
 if(!candidates.length)throw Error('PrusaLink meldet keinen beschreibbaren Speicher. Speichermedium prüfen.')
 const volume=candidates[0]
 if(measured(volume.free_space)!=null&&Number(volume.free_space)<size)throw Error('Zu wenig Speicherplatz auf dem Drucker.')
 return volume.path.replace(/\/$/,'')
}
async function uploadPrusa(d,key,name,code,read,proof){
 const {storage}=await read(statusPath)
 const devices=storage?null:await read('/api/v1/storage')
 const body=Buffer.from(code)
 const target=chooseStorage(storage,devices,body.byteLength)
 const endpoint='/api/v1/files'+target+'/'+encodeURIComponent(name)
 const r=await fetchPrusa(d,endpoint,{
  method:'PUT',body,signal:AbortSignal.timeout(180000),
  headers:{'Content-Type':'application/octet-stream','Print-After-Upload':'?0','Overwrite':'?0',Accept:'application/json'}
 },key)
 if(r.body)await r.body.cancel().catch(()=>{})
 if(r.status!==201)throw Error('PrusaLink hat die Datei nicht bestätigt · HTTP '+r.status+'. Speicher prüfen.')
 if(proof)proof.storage=target
 return name
}
async function queryPrusa(prev,read){
 const status=await read(statusPath)
 const record=parsePrusa(status)
 if(record.active&&record.requestId!=null){
  if(prev.requestId===record.requestId&&prev.active&&prev.file)record.file=prev.file
  else{
   let detail
   try{detail=await read('/api/v1/job')}catch{}
   if(detail?.id===record.requestId)return parsePrusa(status,detail)
  }
 }
 if(!record.active&&prev.active)record.file=prev.file
 return record
}
module.exports={parsePrusa,prusaAction,queryPrusa,uploadPrusa,chooseStorage,challenge,authorization,fetchPrusa,forget}

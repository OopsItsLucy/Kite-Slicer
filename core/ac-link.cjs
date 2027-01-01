'use strict'
// Adapter for pre-existing Home Assistant / Anycubic Cloud installations.
// Reads are renewed on reconnect. A losing connection never replays a write.
const {createHash}=require('node:crypto')
const {insist,secret,LinkError,grant,request,service,provider,action}=require('./ac-host.cjs')
const {HomeSocket,registry}=require('./ac-socket.cjs')
const {resolve}=require('./ac-printers.cjs')
const {PrinterState}=require('./ac-state.cjs')
const {uploadLimit}=require('./anycubic-cloud.mjs')

const single=item=>item.direct&&item.slots===1&&item.used?.length===1&&item.used[0]===0&&
 item.tools?.length===1&&!item.hardware
const fileId=x=>typeof x==='string'&&/^[a-f0-9]{32}$/i.test(x)
const codeId=code=>createHash('sha256').update(code).digest('hex')
const statusKeys=['printer_online','current_status','is_available','is_busy','job_is_paused','job_in_progress','job_state','nozzle_diameter']
const actionKeys=[...statusKeys,'job_name','job_complete','job_failed']
const same=(link,s)=>insist(s&&link.session===s&&!s.abort.signal.aborted&&s.socket?.connected,'stale')

async function discard(host,access,file,fetch){
 if(!fileId(file))return
 try{
  await request(host,'/api/file_upload',{method:'DELETE',body:JSON.stringify({file_id:file}),
   headers:{'Content-Type':'application/json'}},{access,fetch,timeout:6500,empty:true})
 }catch{/* Only the unused temporary upload belongs to us. No retry. */}
}
class AcLink{
 constructor(config,emit,key,options={}){
  this.config=config;this.emit=emit;this.key=key;this.options=options
  this.latest={online:false,state:'offline'}
  this.tries=0;this.closed=false;this.busy=false;this.nextWrite=0
  this.ready=this.open()
 }
 async open(){
  if(this.closed)return
  const s=this.session={abort:new AbortController(),revision:0,stamp:null,receipt:null}
  const signal=s.abort.signal
  try{
   const refresh=this.key()
   insist(secret(refresh),'auth')
   const creds=await grant(this.config.host,{grant_type:'refresh_token',refresh_token:refresh},
    {signal,fetch:this.options.fetch})
   if(this.session!==s)return
   s.access=creds.access;s.expiry=creds.expiry
   s.socket=new HomeSocket(this.config.host,s.access,{socket:this.options.socket,signal,lost:err=>this.disconnect(s,err)})
   await s.socket.ready
   s.peer=resolve(this.config,await registry(s.socket))
   same(this,s)
   s.state=new PrinterState(s.peer)
   await s.socket.ask('subscribe_entities',{entity_ids:Object.values(s.peer.fields)},event=>{
    if(s!==this.session)return
    s.state.merge(event)
    if(s.initialized)this.publish(s)
   })
   await this.read(s,['current_status','printer_online'])
   same(this,s)
   s.initialized=true
   this.tries=0
   this.publish(s)
   this.schedule(s)
  }catch(error){this.disconnect(s,error)}
 }
 schedule(s){
  if(this.session!==s||this.closed)return
  s.timer=setTimeout(async()=>{
   if(this.session!==s)return
   try{
    if(Date.now()>s.expiry-45000&&!this.busy&&!s.receipt){
     this.drop(s)
     this.ready=this.open()
     return
    }
    await s.socket.ask('ping')
    if(!this.busy)await this.read(s,['current_status','printer_online'])
    this.publish(s)
    this.schedule(s)
   }catch(error){this.disconnect(s,error)}
  },15000)
  s.timer.unref?.()
 }
 async read(s,keys){
  same(this,s)
  for(const key of keys){
   const id=s.peer.fields[key]
   if(!id)continue
   const response=await request(this.config.host,'/api/states/'+id,{},
    {access:s.access,signal:s.abort.signal,fetch:this.options.fetch})
   same(this,s)
   s.state.accept(id,response)
  }
 }
 publish(s){
  if(this.session!==s||!s.initialized)return
  const status=s.state.read()
  const stamp=JSON.stringify([status.online,status.state,status.canStart,status.jobId,status.nozzleDiameter])
  if(s.stamp!==null&&s.stamp!==stamp){
   s.revision++
   if(status.state!==this.latest.state||status.jobId!==this.latest.jobId)this.nextWrite=0
  }
  s.stamp=stamp
  this.emit(this.latest=status)
 }
 drop(s){
  if(!s||this.session!==s)return
  this.session=null
  clearTimeout(s.timer)
  this.discard(s)
  s.abort.abort()
  s.socket?.close()
 }
 disconnect(s,reason){
  if(this.closed||this.session!==s)return
  this.drop(s)
  const issue=reason instanceof LinkError?reason:new LinkError('offline')
  this.emit(this.latest={online:false,active:false,state:'offline',error:issue.message,canStart:false,controls:[],blocked:true,readOnly:true})
  const delay=['auth','match'].includes(issue.kind)?120000:Math.min(60000,3000*2**Math.min(5,this.tries++))
  this.retry=setTimeout(()=>{this.ready=this.open()},delay)
  this.retry.unref?.()
 }
 close(){
  this.closed=true;clearTimeout(this.retry)
  this.drop(this.session)
  this.latest={online:false,state:'offline'}
 }
 isFresh(){
  const s=this.session,now=Date.now()
  return !!(s?.initialized&&s.socket.connected&&s.expiry>now&&this.latest.online&&
   now-s.socket.last<39000&&now-this.latest.seen<39000&&s.state.read(now).online)
 }
 async validate(s,keys){
  same(this,s)
  const current=resolve(this.config,await registry(s.socket))
  same(this,s)
  insist(current.signature===s.peer.signature&&current.start===s.peer.start&&
   current.button===s.peer.button,'match')
  await this.read(s,keys)
  this.publish(s)
 }
 async camera(signal){
  const s=this.session
  insist(s?.peer?.camera&&this.isFresh(),'camera')
  const abort=signal?AbortSignal.any([signal,s.abort.signal]):s.abort.signal
  // Check the selected entity before reading an image. An entity name
  // could have been reused for an unrelated camera after a device change.
  const entities=await s.socket.ask('config/entity_registry/list')
  const {cameras}=require('./ac-printers.cjs')
  same(this,s)
  insist(Array.isArray(entities)&&cameras(this.config.host,{entities}).some(x=>
   x.id===s.peer.camera&&x.fingerprint===this.config.cameraKey),'camera')
  const image=await request(this.config.host,'/api/camera_proxy/'+s.peer.camera,{},
   {access:s.access,signal:abort,fetch:this.options.fetch,image:true,kind:'camera'})
  same(this,s)
  return image
 }
 guard(s,revision){
  same(this,s)
  insist(this.isFresh()&&s.revision===revision&&Date.now()<s.expiry-5000,'stale')
  insist(Date.now()>=this.nextWrite,'busy')
 }
 prepareCommand(cmd){
  insist(['pause','resume','cancel'].includes(cmd),'missing')
  const s=this.session,revision=s?.revision,{jobId,state}=this.latest
  const allowed=()=>{
   this.guard(s,revision)
   insist(jobId&&jobId===this.latest.jobId&&this.latest.state===state&&this.latest.controls?.includes(cmd),'stale')
  }
  allowed()
  let used=false
  return async()=>{
   insist(!used&&!this.busy&&!s.receipt,'busy')
   allowed()
   used=this.busy=true
   try{
    await this.validate(s,[...actionKeys,cmd+'_print'])
    allowed()
    this.nextWrite=Date.now()+8000
    return await service(this.config.host,s.access,'button/press',{entity_id:s.peer.fields[cmd+'_print']},
     {signal:s.abort.signal,fetch:this.options.fetch})
   }finally{this.busy=false}
  }
 }
 checkStart(s,revision,profile){
  this.guard(s,revision)
  const status=this.latest
  insist(status.canStart&&!status.active&&status.state==='idle'&&status.model===profile.model&&
   profile.model===this.config.model&&profile.id===this.config.profile,'ready')
  insist(status.nozzleDiameter==null||status.nozzleDiameter===profile.nozzle,'match')
 }
 prepareUpload(item,profile){
  const s=this.session,revision=s?.revision
  this.checkStart(s,revision,profile)
  insist(item.id===this.config.profile&&single(item)&&Number.isSafeInteger(item.code?.bytes)&&
   item.code.bytes>0&&item.code.bytes<=uploadLimit&&/^[a-f0-9]{64}$/.test(item.code.sha),'file')
  let used=false
  const deliver=async(filename,code,check)=>{
   const verify=()=>{check();this.checkStart(s,revision,profile)}
   verify()
   insist(!used&&!this.busy&&!s.receipt,'busy')
   insist(/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{1,78}\.gcode$/.test(filename)&&code instanceof Uint8Array&&
    code.length===item.code.bytes&&codeId(code)===item.code.sha,'file')
   used=this.busy=true
   let file=''
   try{
    await this.validate(s,statusKeys)
    verify()
    const body=new FormData()
    body.append('file',new Blob([code],{type:'application/octet-stream'}),filename)
    const result=await request(this.config.host,'/api/file_upload',{method:'POST',body},
     {access:s.access,signal:s.abort.signal,timeout:90000,fetch:this.options.fetch,kind:'file'})
    insist(fileId(result?.file_id),'file')
    file=result.file_id
    verify()
    s.receipt={file,filename,sha:item.code.sha,profile,revision,expires:Date.now()+90000,checked:false}
    file=''
   }finally{
    this.busy=false
    if(file)await discard(this.config.host,s.access,file,this.options.fetch)
   }
  }
  deliver.detail='G-Code und Dateiname gehen über Home Assistant an die Anycubic Cloud. Die Druckaktion legt keine Kopie in deiner Cloud-Dateiliste an.'
  return deliver
 }
 discard(s=this.session){
  const r=s?.receipt
  if(!r)return
  s.receipt=null
  return discard(this.config.host,s.access,r.file,this.options.fetch)
 }
 async confirmFile(filename,item,check){
  const s=this.session,r=s?.receipt
  insist(r&&r.filename===filename&&r.sha===item.code.sha&&!r.checked&&Date.now()<r.expires,'file')
  this.checkStart(s,r.revision,r.profile)
  await this.validate(s,statusKeys)
  check()
  this.checkStart(s,r.revision,r.profile)
  insist(s.receipt===r&&Date.now()<r.expires,'file')
  r.checked=true
 }
 prepareStart({filename,slots,mapping}){
  const s=this.session,r=s?.receipt
  const verify=()=>{
   insist(r&&r.checked&&r.filename===filename&&r===s.receipt&&slots===1&&mapping?.length===0&&
    Date.now()<r.expires&&!this.busy,'file')
   this.checkStart(s,r.revision,r.profile)
  }
  verify()
  return async()=>{
   verify()
   const data={device_id:s.peer.device,config_entry:s.peer.entry,uploaded_gcode_file:r.file}
   // From here the service may already have consumed the temporary file
   // and started printing. Never delete or dispatch it a second time.
   s.receipt=null
   this.busy=true;this.nextWrite=Date.now()+12000
   try{
    await service(this.config.host,s.access,provider+'/'+action,data,{signal:s.abort.signal,fetch:this.options.fetch})
    return 'requested'
   }finally{this.busy=false}
  }
 }
}
module.exports={AcLink}

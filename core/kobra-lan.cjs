'use strict'
// A short-lived MQTT session per configured printer. No retained commands,
// QoS retries, arbitrary topics or file paths supplied by the renderer.
const {randomUUID,randomBytes}=require('node:crypto')
const {field,packet,reader}=require('./mqtt31.cjs')
const {discover,login,secure,sendFile,plain,KobraError,problem,firmware,changed}=require('./kobra-transport.cjs')
const {report,readAce,startData}=require('./kobra-status.cjs')
const unavailable='Keine aktuelle Statusmeldung vom Anycubic. LAN-Verbindung prüfen.'
const stale=()=>problem(unavailable)
const root='anycubic/anycubicCloud/v1/'
const codeOk=r=>r.code===200||r.code===0
const idleStatus=message=>({online:false,readOnly:true,active:false,blocked:true,canStart:false,canUpload:false,slots:[],message})
const current=(seen,ms=20000)=>Number.isFinite(seen)&&Date.now()>=seen&&Date.now()-seen<ms
function connectPacket({username,password}){
 const secret=field(password)
 try{return packet(0x10,field('MQTT'),Buffer.from([4,0xc2,0,45]),field('kite'+randomBytes(8).toString('hex')),field(username),secret)}
 finally{secret.fill(0)}
}
function envelope(s,type,action,data={},actor='web'){
 if(!['info/query','multiColorBox/getInfo','file/listLocal','print/start','print/pause','print/resume','print/stop'].includes(type+'/'+action))
  throw stale()
 const msgid=randomUUID()
 const bytes=Buffer.from(JSON.stringify({type,action,data,msgid,timestamp:Date.now()}))
 const topic=root+actor+'/printer/'+s.address+'/'+type
 return packet(0x30,field(topic),bytes)
}
function decode(s,payload){
 const n=payload.readUInt16BE()
 if(n<1||n+2>=payload.length)throw stale()
 const path=payload.subarray(2,2+n).toString('utf8')
 if(!path.startsWith(s.prefix))return
 const type=path.slice(s.prefix.length).split('/')[0]
 if(!['info','file','print','multiColorBox'].includes(type))return
 let m
 try{m=JSON.parse(payload.subarray(2+n).toString('utf8'))}catch{return}
 if(!plain(m)||!m.action||m.type!==undefined&&m.type!==type)return
 return {...m,type}
}
function requireSame(s,instance){
 if(!s||s!==instance.session||instance.closed||s.socket?.destroyed)throw stale()
}
class KobraLan{
 constructor(config,emit,_key,options={}){
  this.config=config;this.emit=emit;this.options=options
  this.closed=false;this.session=null
  this.latest=idleStatus('Verbindung zum Anycubic wird aufgebaut.')
  this.retry=2000;this.next=0
  this.timer=setInterval(()=>this.tick(),1000)
  this.timer.unref?.()
  this.tick()
 }
 publish(fields){this.latest=fields;this.emit(fields)}
 isFresh(){
  const s=this.session
  return !!s&&!this.closed&&this.latest.online&&current(this.latest.seen)&&
   (this.config.uploadOnly||s.phase==='live'&&s.socket?.destroyed===false)
 }
 reset(s,e){
  if(this.session!==s||this.closed)return
  this.detach()
  this.next=Date.now()+this.retry
  this.retry=Math.min(this.retry*2,60000)
  this.publish(idleStatus(e instanceof KobraError?e.message:unavailable))
 }
 detach(){
  const s=this.session
  this.session=null
  if(!s)return
  s.socket?.destroy()
  for(const entry of s.waiting.values())entry.reject(stale())
  s.waiting.clear()
 }
 close(){this.closed=true;clearInterval(this.timer);this.detach()}
 tick(){
  if(this.closed)return
  const s=this.session,now=Date.now()
  if(!s){
   if(now>=this.next)this.open()
   return
  }
  try{
   if(!current(s.last||s.born,30000))throw stale()
   if(s.phase==='live'&&now-s.asked>6500){
    if(this.config.uploadOnly)this.pollUpload(s)
    else this.status(s)
   }
  }catch(e){this.reset(s,e)}
 }
 async pollUpload(s){
  if(s.poll)return
  s.poll=true;s.asked=Date.now()
  try{
   await discover(this.config,this.options.request)
   requireSame(s,this)
   s.last=Date.now();s.phase='live';this.retry=2000
   this.publish({online:true,state:'unknown',model:this.config.model,seen:s.last,
    slots:[],active:false,blocked:false,readOnly:true,canStart:false,canUpload:true})
  }catch(e){this.reset(s,e)}
  finally{s.poll=false}
 }
 async open(){
  const d=this.config
  const s=this.session={born:Date.now(),waiting:new Map(),phase:'connecting',ace:{ace:false,slots:[]}}
  if(d.uploadOnly)return this.pollUpload(s)
  try{
   const hello=await discover(d,this.options.request)
   requireSame(s,this)
   const credentials=await login(d,hello,this.options.request)
   requireSame(s,this)
   const tls=await secure(d,this.options.connect)
   if(this.session!==s||this.closed||tls.key!==d.fingerprint){tls.socket.destroy();throw problem(changed)}
   const socket=s.socket=tls.socket
   s.address=credentials.id+'/'+credentials.deviceId
   s.prefix=root+'printer/public/'+s.address+'/'
   const parse=reader((kind,data)=>this.receive(s,kind,data),stale,1024*1024)
   socket.once('error',()=>this.reset(s,stale()))
   socket.once('close',()=>this.reset(s,stale()))
   socket.on('data',chunk=>{
    if(s!==this.session||this.closed)return
    try{parse(chunk)}catch(e){this.reset(s,e)}
   })
   const message=connectPacket(credentials)
   s.phase='login'
   try{socket.write(message,()=>message.fill(0))}catch(e){message.fill(0);throw e}
  }catch(e){this.reset(s,e)}
 }
 status(s){
  requireSame(s,this)
  s.asked=Date.now()
  s.socket.write(envelope(s,'info','query'))
  s.socket.write(envelope(s,'multiColorBox','getInfo'))
 }
 receive(s,kind,data){
  requireSame(s,this)
  if(s.phase==='login'){
   if(kind!==0x20||data[0]!==0||data[1]!==0)throw problem(firmware)
   s.phase='subscribe'
   s.socket.write(packet(0x82,Buffer.from([0,1]),field(s.prefix+'#'),Buffer.from([0])))
   return
  }
  if(s.phase==='subscribe'){
   if(kind===0x31||kind===0x30)return
   if(kind!==0x90||data.readUInt16BE()!==1||data[2]!==0)throw problem(firmware)
   s.phase='live'
   this.status(s)
   return
  }
  if(kind===0x31||kind===0xd0)return
  if(kind!==0x30||s.phase!=='live'||s.last&&!current(s.last))throw stale()
  const msg=decode(s,data)
  if(!msg)return
  const {type,action,state}=msg
  const entry=s.waiting.get(type)
  const failed=!codeOk(msg)||state==='failed'||state==='error'
  if(type==='info'&&['query','report'].includes(action)){
   if(failed||state!=='done'||!plain(msg.data))throw stale()
   s.status=report(this.config,msg.data,this.latest)
   s.last=Date.now();this.retry=2000
   if(!current(s.ace.boxSeen,25000))s.ace={ace:false,slots:[]}
   this.publish({...s.status,...s.ace})
  }else if(type==='multiColorBox'&&['report','reportInfo','getInfo'].includes(action)){
   s.ace=readAce(failed?null:msg.data,Date.now())
   if(s.status)this.publish({...s.status,...s.ace})
  }else if(type==='print'&&['start','pause','resume','stop','report'].includes(action)){
   // Incoming changes veto a pending start until a fresh full report.
   if(s.status&&!s.status.active){
    s.status={...s.status,state:'busy',busy:true,canStart:false,canUpload:false}
    this.publish({...s.status,...s.ace})
   }
   s.asked=0
  }else if(type!=='file'||action!=='listLocal')return
  if(entry&&entry.accept(msg)){
   if(failed)entry.reject(problem('Der Anycubic hat die Anfrage abgelehnt. Anzeige am Gerät prüfen.'))
   else entry.resolve(msg)
  }
 }
 ask(s,type,action,data,accept,actor='web'){
  requireSame(s,this)
  if(s.waiting.has(type))throw stale()
  const frame=envelope(s,type,action,data,actor)
  return new Promise((resolve,reject)=>{
   const done=(cb,value)=>{clearTimeout(timer);s.waiting.delete(type);cb(value)}
   const timer=setTimeout(()=>done(reject,stale()),9000)
   const entry={accept,resolve:x=>done(resolve,x),reject:e=>done(reject,e)}
   s.waiting.set(type,entry)
   try{s.socket.write(frame)}catch{entry.reject(stale())}
  })
 }
 prepareUpload(item,profile){
  const s=this.session,d=this.config
  if(!this.isFresh()||!this.latest.canUpload||profile.id!==d.profile||item.id!==d.profile||profile.model!==d.model)
   throw stale()
  return async(name,code,check)=>{
   const guard=()=>{
    check()
    requireSame(s,this)
    if(!this.isFresh()||!this.latest.canUpload)throw stale()
   }
   guard()
   await sendFile(d,name,code,guard,this.options.request)
  }
 }
 async confirmFile(filename,item,check){
  const s=this.session
  if(this.config.uploadOnly||!this.isFresh())throw stale()
  const match=msg=>msg.action==='listLocal'
  const {data,state}=await this.ask(s,'file','listLocal',{path:'/',keyword:'',page_num:1,page_size:20},match)
  const rows=state==='done'&&Array.isArray(data?.records)?data.records.filter(r=>r?.filename===filename):[]
  if(rows.length!==1||rows[0].is_dir!==false||rows[0].size!==item.code.bytes)
   throw problem('Dateiname oder Größe im Druckerspeicher nicht bestätigt.')
  const mapping=check()
  if(mapping.length)await this.ask(s,'multiColorBox','getInfo',{},m=>['success','done'].includes(m.state))
  check()
  await this.ask(s,'info','query',{},m=>m.state==='done')
  check()
 }
 prepareStart({filename,mapping,calibrate}){
  const s=this.session
  requireSame(s,this)
  if(!this.isFresh()||this.config.uploadOnly||!this.latest.canStart)throw stale()
  const frame=envelope(s,'print','start',startData(filename,mapping,calibrate),'slicer')
  let used=false
  return ()=>{
   requireSame(s,this)
   if(used||!this.isFresh()||!this.latest.canStart)throw stale()
   used=true
   s.socket.write(frame)
   s.asked=0
   return 'requested'
  }
 }
 prepareCommand(cmd){
  const action={pause:'pause',resume:'resume',cancel:'stop'}[cmd]
  const s=this.session,{jobId,requestId,state}=this.latest
  const permitted=()=>this.isFresh()&&!this.config.uploadOnly&&this.session===s&&
   this.latest.jobId===jobId&&this.latest.requestId===requestId&&!this.latest.blocked&&
   this.latest.active&&state===this.latest.state&&(action==='stop'||action==='pause'&&state==='printing'||action==='resume'&&state==='paused')
  if(!permitted())throw stale()
  let used=false
  return async()=>{
   if(used||!permitted())throw stale()
   used=true
   await this.ask(s,'print',action,{taskid:String(requestId)},r=>r.action===action&&String(r.data?.taskid??r.data?.task_id)===String(requestId))
   return true
  }
 }
}
module.exports={KobraLan}

'use strict'
// Manual LAN connections only. No discovery, cloud, pairing changes,
// signature emulation or console. File access is paired separately.
const {randomInt}=require('node:crypto')
const {setTimeout:delay}=require('node:timers/promises')
const {sendBambu}=require('./bambu-ftps.cjs')
const {BambuError,safeError,bambuSerial,bambuPin,bambuCode,bambuModel,bambuHasCamera,
 endpoint,matches,openTLS,access,writeSecret,probeBambu,bambuCamera}=require('./bambu-transport.cjs')
const mqtt=require('./bambu-mqtt.cjs')
const {BambuStatus}=require('./bambu-status.cjs')
const {fresh,record}=require('./bambu-ams.cjs')

const stale='Keine aktuelle Statusmeldung vom Bambu-Drucker. Lokale Verbindung prüfen.'
const changed='Drucker, Sitzung oder Auftrag geändert. Die Aktion erneut prüfen.'
const loginIssue='Anmeldung am Bambu-Drucker nicht bestätigt. Lokalen Zugriff und Zugangscode prüfen.'
const readOnly='Nur Statusanzeige verfügbar. Den Bambu-Drucker direkt am Gerät bedienen.'
const unconfirmed='Die Aktion ist unbestätigt. Den Druckstatus direkt am Gerät prüfen.'
const offline=message=>({online:false,active:false,readOnly:true,blocked:true,canList:false,canUpload:false,
 message,slots:[],slot:null,slotKey:null,ams:false})
const actionNames={pause:'pause',resume:'resume',cancel:'stop'}
function permitted(command,fields){
 if(typeof command!=='string'||!Object.hasOwn(actionNames,command))throw new BambuError('Aktion nicht unterstützt.')
 if(fields?.readOnly)throw new BambuError(readOnly)
 if(fields?.blocked)throw new BambuError('Bitte die Meldung direkt am Drucker prüfen.')
 if(!fields?.active||!fields.jobId||command==='pause'&&fields.state!=='printing'||command==='resume'&&fields.state!=='paused')
  throw new BambuError('Die Aktion passt nicht zum aktuellen Druckerstatus.')
}
function settle(s,error){
 const pending=s.pending
 if(!pending)return
 s.pending=null
 if(error)pending.reject(error)
 else pending.resolve(true)
}
function checkResult(s,fields){
 const p=s.pending
 if(!p)return
 if(fields.jobId!==p.jobId)return settle(s,new BambuError(changed))
 if(p.command==='pause'&&fields.state==='paused'||p.command==='resume'&&fields.state==='printing'||
   p.command==='cancel'&&(fields.state==='cancelled'||fields.state==='idle'&&p.acknowledged))return settle(s)
 if(p.command==='cancel'&&fields.active&&s.status.cancelled)return
 if(!fields.active||fields.blocked)settle(s,new BambuError(unconfirmed))
}
class BambuLan{
 constructor(config,send,getKey,options={}){
  this.config=config
  this.emit=send
  this.getKey=getKey
  this.now=options.now||Date.now
  this.connect=options.connect
  this.fileNetwork=options.fileNetwork
  this.clearTimer=options.clearInterval||clearInterval
  this.closed=false
  this.session=null
  this.retry=3000
  this.retryAt=0
  this.latest=offline('Warte auf den Bambu-Drucker.')
  try{this.target=endpoint(config)}
  catch(e){this.closed=true;this.latest=offline(safeError(e).message);return}
  this.timer=(options.setInterval||setInterval)(()=>this.tick(),500)
  this.timer?.unref?.()
  this.open()
 }
 open(){
  if(this.closed||this.session)return
  const now=this.now()
  const s=this.session={born:now,phase:'tls',sequence:randomInt(100000,900000),status:new BambuStatus(this.target),
   windowAt:now,bytes:0,packets:0,action:0,denied:false,pending:null,pingAt:null}
  try{
   this.ensure(s)
   const decode=mqtt.reader((kind,data)=>{
    if(this.closed||this.session!==s)return
    if(++s.packets>128)throw mqtt.invalid()
    this.packet(s,kind,data)
   })
   s.socket=openTLS(this.target,this.connect,(socket)=>{
    if(this.closed||this.session!==s)return
    const code=access(this.config,this.target,this.getKey)
    if(this.closed||this.session!==s||socket.destroyed)return
    s.phase='login'
    writeSecret(socket,mqtt.login(code))
   },chunk=>{
    if(this.closed||this.session!==s)return
    this.ensure(s)
    const now=this.now()
    if(!fresh(s.windowAt,now,1000)){s.windowAt=now;s.bytes=s.packets=0}
    s.bytes+=chunk.length
    if(s.bytes>1024*1024)throw mqtt.invalid()
    decode(chunk)
   },error=>this.drop(s,error))
  }catch(e){this.drop(s,e)}
 }
 ensure(s){
  if(this.closed||this.session!==s||s.socket?.destroyed||!matches(this.config,this.target))
   throw new BambuError(changed,true)
 }
 #write(s,bytes){
  this.ensure(s)
  s.socket.write(bytes)
  s.written=this.now()
 }
 #snapshot(s){
  this.#write(s,mqtt.request(this.target.serial,'pushall',++s.sequence))
  s.asked=this.now()
 }
 #expire(s,now){
  if(!s.pending||fresh(s.pending.sent,now,14000))return
  // Unknown delivery is never grounds to retry a printer control.
  s.denied=true
  settle(s,new BambuError(unconfirmed))
  this.publish(s)
 }
 packet(s,kind,data){
  if(s.phase==='login'){
   if(kind!==0x20||data[0]!==0)throw mqtt.invalid()
   if(data[1]!==0){
    if(data[1]===3){s.phase='unavailable';throw new BambuError(stale)}
    throw new BambuError(loginIssue,true)
   }
   s.phase='subscribe'
   this.#write(s,mqtt.subscribe(this.target.serial))
   return
  }
  if(s.phase==='subscribe'){
   if(kind===0x30||kind===0x31)return
   if(kind!==0x90||data.readUInt16BE()!==1)throw mqtt.invalid()
   if(data[2]!==0)throw new BambuError('Kein Zugriff auf den lokalen Bambu-Status. Seriennummer und Freigabe prüfen.',true)
   s.phase='reports'
   this.#write(s,mqtt.request(this.target.serial,'get_version',++s.sequence))
   this.#snapshot(s)
   return
  }
  if(s.phase!=='reports')throw mqtt.invalid()
  // On wake, data can arrive before the first timer tick. It cannot revive a
  // stale session or confirm a command issued before the machine slept.
  if(s.status.fields&&!this.isFresh())throw new BambuError(stale)
  this.#expire(s,this.now())
  if(kind===0xd0){s.pingAt=null;return}
  if(kind===0x31)return // Retained records can pre-date this TLS connection.
  if(kind!==0x30)throw mqtt.invalid()
  const msg=mqtt.report(this.target.serial,data)
  if(!msg)return
  s.status.version(msg.info)
  const p=msg.print
  if(!record(p))return
  if(p.command==='project_file'){
   if(s.startReply&&String(p.sequence_id)===String(s.startReply.sequence)&&typeof p.result==='string'){
    const accepted=p.result.toLowerCase()==='success'
    s.startReply.settle(accepted?'requested':'uncertain')
    if(!accepted){s.denied=true;this.publish(s)}
   }
   return
  }
  if(s.pending&&p.command===actionNames[s.pending.command]&&
     (p.sequence_id===s.pending.id||p.sequence_id===String(s.pending.id))){
   // An echo carries no outcome. Keep waiting for the printer's state.
   if(!Object.hasOwn(p,'result')&&!Object.hasOwn(p,'reason'))return
   if(typeof p.result==='string'&&p.result.toLowerCase()==='success')s.pending.acknowledged=true
   else{
    s.denied=true
    settle(s,new BambuError(readOnly))
    this.publish(s)
   }
   return
  }
  const fields=s.status.update(p,this.now())
  if(!fields)return
  if(p.msg===0||p.msg===undefined&&Object.hasOwn(p,'gcode_state'))s.snapshotCount=(s.snapshotCount||0)+1
  if(s.startReply&&fields.active)s.startReply.settle('requested')
  this.retry=3000
  checkResult(s,fields)
  this.publish(s)
 }
 publish(s){
  const status=s.status.fields
  if(!status||this.closed||s!==this.session)return
  const files=!!this.config.fileFingerprint&&this.config.bambuFiles===true
  const canUpload=files&&!status.attention&&!status.noCard&&!status.active&&!status.busy&&!s.pending&&
   ['idle','finished'].includes(status.state)
  this.latest={...status,readOnly:status.readOnly||s.denied,blocked:status.blocked||s.denied||!!s.pending,
   canUpload,canStart:canUpload&&status.canStart&&!s.denied&&!status.readOnly,
   uploadIssue:canUpload?'':'Bambu-Drucker muss frei sein. Speicherkarte und Dateifreigabe prüfen.',
   startIssue:status.readOnly||s.denied?'Die Firmware erlaubt keinen lokalen Druckstart. LAN-Freigabe am Bambu prüfen.':'Druckstatus und Speicherkarte am Bambu prüfen.',
   commandPending:!!s.pending}
  this.emit(this.latest)
 }
 tick(){
  if(this.closed)return
  const s=this.session,now=this.now()
  if(!s){
   if(now>=this.retryAt)this.open()
   return
  }
  try{
   this.ensure(s)
   const status=s.status
   if(!status.fields){
    if(!fresh(s.born,now,15000))throw new BambuError(stale)
    return
   }
   if(!this.isFresh()||s.pingAt!==null&&!fresh(s.pingAt,now,10000))throw new BambuError(stale)
   this.#expire(s,now)
   const refresh=!fresh(status.snapshotAt,now,22000)||!fresh(status.fields.seen,now,12000)||
     s.pending&&!fresh(s.pending.sent,now,5000)
   if(refresh&&!fresh(s.asked,now,10000))this.#snapshot(s)
   else if(s.pingAt===null&&!fresh(s.written,now,15000)){
    s.pingAt=now
    this.#write(s,Buffer.from([0xc0,0]))
   }
  }catch(e){this.drop(s,e)}
 }
 detach(){
  const s=this.session
  this.session=null
  if(!s)return
  settle(s,new BambuError(unconfirmed))
  s.startReply?.settle('uncertain')
  try{s.socket?.destroy()}catch{}
 }
 drop(s,error){
  if(this.closed||this.session!==s)return
  const issue=s.phase==='login'?new BambuError(loginIssue,true):safeError(error)
  this.detach()
  if(issue.stop){
   this.closed=true
   this.clearTimer(this.timer)
  }else{
   this.retryAt=this.now()+this.retry
   this.retry=Math.min(60000,this.retry*2)
  }
  this.emit(this.latest=offline(issue.message))
 }
 close(){
  if(this.closed)return
  this.closed=true
  this.clearTimer(this.timer)
  this.detach()
  this.latest=offline('Verbindung deaktiviert.')
 }
 isFresh(){
  const s=this.session,now=this.now()
  return !this.closed&&s?.phase==='reports'&&!s.socket.destroyed&&matches(this.config,this.target)&&
   fresh(s.status.fields?.seen,now,20000)&&fresh(s.status.stateAt,now,35000)&&fresh(s.status.snapshotAt,now,35000)
 }
 prepareUpload(item,profile){
  const s=this.session,d=this.config,revision=s?.status?.revision
  let used=false
  const verify=()=>{
   this.ensure(s)
   if(s.status.revision!==revision||!this.isFresh()||!this.latest.canUpload||!d.fileFingerprint||!item.packet||
      item.id!==d.profile||item.id!==profile.id||this.latest.model!==profile.model)throw new BambuError(changed)
  }
  verify()
  return async(filename,bytes,assertCurrent)=>{
   if(used)throw new BambuError(changed)
   used=true
   const guard=()=>{assertCurrent();verify()}
   guard()
   await sendBambu({device:d,getKey:this.getKey,filename,bytes,expected:item.packet,guard,network:this.fileNetwork})
   guard()
   s.receipt={filename,item,revision:s.status.revision,at:this.now()}
  }
 }
 async confirmFile(filename,item,check){
  const s=this.session
  this.ensure(s)
  const proof=s.receipt
  if(proof?.filename!==filename||proof.item!==item||!fresh(proof.at,this.now(),15000))
   throw new BambuError(changed)
  check()
  // Require a new complete printer snapshot *after* verifying both transfers.
  const snapshot=s.snapshotCount||0
  this.#snapshot(s)
  for(let n=0;n<100;n++){
   await delay(100)
   check()
   if(this.session!==s||s.status.revision!==proof.revision)throw new BambuError(changed)
   if(s.snapshotCount>snapshot){proof.confirmed=true;return}
  }
  throw new BambuError(stale)
 }
 prepareStart(job){
  const s=this.session
  this.ensure(s)
  const proof=s.receipt
  if(!proof?.confirmed||proof.filename!==job.filename||proof.item.plateMD5!==job.plateMD5||
     proof.revision!==s.status.revision||!this.latest.canStart||!this.isFresh()||s.pending||s.denied)
   throw new BambuError(changed)
  const sequence=++s.sequence,frame=mqtt.project(this.target,sequence,job)
  return ()=>{
   this.ensure(s)
   if(!this.isFresh()||s.receipt!==proof||!this.latest.canStart||s.status.revision!==proof.revision||
      s.pending||s.denied||!fresh(proof.at,this.now(),27000))throw new BambuError(changed)
   s.receipt=null;s.action++
   return new Promise(resolve=>{
    const timer=setTimeout(()=>settle('uncertain'),12000)
    const settle=value=>{
     clearTimeout(timer)
     s.startReply=null
     resolve(value)
    }
    s.startReply={sequence,settle}
    try{this.#write(s,frame)}catch{settle('uncertain')}
   })
  }
 }
 // Take the proof before displaying the native confirmation. Any change
 // of session, job, permissions or print state invalidates it, even if the
 // previous state returns before confirmation.
 prepareCommand(command){
  if(!this.isFresh())throw new BambuError(stale)
  const s=this.session,issued=this.now(),revision=s.status.revision,action=s.action
  if(s.denied)throw new BambuError(readOnly)
  if(s.pending)throw new BambuError('Die vorherige Aktion ist noch nicht bestätigt.')
  permitted(command,s.status.fields)
  let used=false
  return async()=>{
   if(used||this.session!==s||!this.isFresh()||s.denied||s.pending||s.status.revision!==revision||
     s.action!==action||!fresh(issued,this.now(),60000))throw new BambuError(changed)
   used=true
   permitted(command,s.status.fields)
   const id=++s.sequence
   s.action++
   return new Promise((resolve,reject)=>{
    s.pending={command,id,resolve,reject,sent:this.now(),jobId:s.status.fields.jobId}
    try{
     this.#write(s,mqtt.request(this.target.serial,actionNames[command],id))
     this.publish(s)
    }catch(e){this.drop(s,e)}
   })
  }
 }
 async command(command){return this.prepareCommand(command)()}
}
module.exports={BambuLan,probeBambu,bambuSerial,bambuPin,bambuCode,bambuModel,bambuHasCamera,bambuCamera}

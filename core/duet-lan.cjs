'use strict'
// Manual Duet connections. All requests are typed in duet-http.cjs.
// Only a separately confirmed, verified plate can be selected for printing.
const {DuetHttp,DuetError,address}=require('./duet-http.cjs')
const {parseModel}=require('./duet-model.cjs')
const {snapshot,validated,listed,matches}=require('./duet-file.cjs')

const stale='Keine aktuelle Verbindung zum Duet. Betriebsart und Adresse prüfen.'
const changed='Drucker, Sitzung oder Auftrag wurde geändert. Die Übertragung erneut prüfen.'
const wrongBoard='Die Duet-Kennung hat sich geändert. Gerät und Adresse überprüfen und die Verbindung neu einrichten.'
const missed='Die Dateiablage ist unbestätigt. Vor einem weiteren Versuch den G-Code-Ordner auf dem Duet prüfen. Es wurde kein Druckstart gesendet.'
const notEnough='Der Duet meldet zu wenig freien Speicherplatz für die Druckdatei.'
const inactive=message=>({online:false,readOnly:true,canUpload:false,uploadIssue:message,message,slots:[]})
const fresh=(then,now,limit)=>Number.isFinite(then)&&now>=then&&now-then<limit
const safeMessage=e=>e instanceof DuetError?e.message:stale
const validConfig=d=>!d?.hardware&&!d?.variant&&typeof d?.profile==='string'&&d.profile.length>0&&d.profile.length<=255

class DuetLan{
 constructor(config,send,getKey,options={}){
  this.config=config
  this.emit=send
  this.getKey=getKey
  this.now=options.now||Date.now
  this.request=options.request
  this.clearTimer=options.clearInterval||clearInterval
  this.session=null
  this.closed=false
  this.retry=3000
  this.retryAt=0
  this.board=''
  this.latest=inactive('Auf den Duet und den FFF-Modus warten.')
  try{
   address(config)
   if(!validConfig(config))throw new DuetError('Eine unveränderte RepRapFirmware-Vorlage auswählen.')
  }catch(e){this.closed=true;this.latest=inactive(safeMessage(e));return}
  this.timer=(options.setInterval||setInterval)(()=>this.tick(),500)
  this.timer?.unref?.()
  this.ready=this.open()
 }
 async open(){
  if(this.closed||this.session)return
  const s=this.session={born:this.now(),profile:this.config.profile,abort:new AbortController(),
   revision:0,next:0,status:null,transfer:null,writing:false,queue:Promise.resolve(),pending:0,listing:null}
  try{
   s.http=new DuetHttp(this.config,this.getKey,this.request)
   await this.serial(s,async()=>{
    await s.http.login()
    await this.refresh(s,true)
   })
  }catch(e){this.drop(s,e)}
 }
 ensure(s){
  if(this.closed||!s||s!==this.session||s.abort.signal.aborted||
     this.config.profile!==s.profile||!validConfig(this.config)||!s.http.matches(this.config))
   throw new DuetError(changed,true)
 }
 serial(s,operation){
  s.pending++
  const work=s.queue.then(async()=>{
   this.ensure(s)
   return operation()
  }).finally(()=>{s.pending--})
  s.queue=work.catch(()=>{})
  return work
 }
 tick(){
  if(this.closed)return
  const s=this.session,now=this.now()
  if(!s){
   if(now>=this.retryAt)return this.open()
   return
  }
  if(!s.writing&&!fresh(s.status?.fields.seen??s.born,now,15000))return this.drop(s,new DuetError(stale))
  if(s.pending||now<s.next)return
  return this.serial(s,()=>this.refresh(s)).catch(e=>this.drop(s,e))
 }
 async refresh(s,full=false){
  try{
   this.ensure(s)
   const cached=!full&&!s.http.sbc&&fresh(s.hardwareAt,this.now(),15000)?s.hardware:null
   const model=await s.http.model(cached)
   this.ensure(s)
   const now=this.now(),old=s.status
   const next=parseModel(model,s.http,this.config,now,old?.fields)
   if(this.board&&this.board!==next.id)throw new DuetError(wrongBoard,true)
   if(next.id)this.board=next.id
   if(old?.uptime!=null&&next.uptime!=null&&next.uptime<old.uptime)
    throw new DuetError('Der Duet wurde erneut gestartet. Verbindung wird erneuert.')
   if(next.issue||next.shape!==old?.shape)s.revision++
   if(!cached&&!s.http.sbc){
    s.hardware={axes:model.move.axes,kinematics:model.move.kinematics,
     directories:model.directories,volume:model.volumes[0]}
    s.hardwareAt=now
   }
   s.status=next
   s.next=now+s.http.interval
   this.retry=3000
   this.publish(s)
  }catch(e){
   this.drop(s,e)
   throw e
  }
 }
 publish(s){
  if(this.closed||s!==this.session||!s.status)return
  const issue=s.transfer?'Eine Datei wird geprüft oder übertragen.':s.status.issue
  this.latest={...s.status.fields,canUpload:!issue,uploadIssue:issue,canList:s.status.storage}
  this.emit(this.latest)
 }
 detach(s,graceful){
  if(!s||s!==this.session)return
  this.session=null
  s.abort.abort()
  s.http?.close(graceful).catch(()=>{})
 }
 drop(s,error){
  if(this.closed||!s||s!==this.session)return
  this.detach(s,false)
  if(error instanceof DuetError&&error.stop){
   this.closed=true
   this.clearTimer(this.timer)
  }else{
   this.retryAt=this.now()+this.retry
   this.retry=Math.min(60000,this.retry*2)
  }
  this.emit(this.latest=inactive(safeMessage(error)))
 }
 close(){
  if(this.closed)return
  this.closed=true
  this.clearTimer(this.timer)
  this.detach(this.session,true)
  this.latest=inactive('Verbindung deaktiviert.')
 }
 isFresh(){
  const s=this.session
  return !this.closed&&!!s?.status&&s.http.active&&s.http.matches(this.config)&&
   s.profile===this.config.profile&&validConfig(this.config)&&fresh(s.status.fields.seen,this.now(),15000)
 }
 async command(){throw new DuetError('Den Drucker direkt am Gerät bedienen.')}
 async history(){throw new DuetError('Es steht nur der lokal beobachtete Verlauf zur Verfügung.')}
 async files({op,token}={}){
  if(op!=='list'||token)throw new DuetError('Nur die Dateiliste im G-Code-Ordner des Duet ist verfügbar.')
  if(!this.isFresh())throw new DuetError(stale)
  const s=this.session
  if(s.transfer)throw new DuetError('Während der Übertragung ist die Dateiliste gesperrt.')
  if(!s.status.storage)throw new DuetError('Den Standardordner 0:/gcodes und die Speicherkarte prüfen.')
  if(s.listing)return s.listing
  const task=this.serial(s,async()=>{
   try{
    await this.refresh(s,true)
    if(!s.status.storage)throw new DuetError('Den Duet-Speicher prüfen.')
    const result=await s.http.list()
    this.ensure(s)
    if(!this.isFresh())throw new DuetError(stale)
    return listed(result)
   }catch(e){
    if(e?.stop||!s.http.active)this.drop(s,e)
    throw new DuetError(safeMessage(e))
   }
  })
  s.listing=task
  try{return await task}finally{if(s.listing===task)s.listing=null}
 }
 async confirmFile(filename,item,check){
  const s=this.session
  this.ensure(s)
  const proof=s.receipt
  if(!proof||proof.filename!==filename||proof.sha!==item.code.sha||proof.revision!==s.revision)throw new DuetError(changed)
  await this.serial(s,async()=>{
   this.ensure(s)
   check()
   s.writing=true
   try{
    await s.http.verifyPlate(filename,item.code)
    this.ensure(s)
    await this.refresh(s,true)
    check()
    if(s.revision!==proof.revision||s.status.issue||!this.latest.canUpload)throw new DuetError(changed)
    proof.confirmed=this.now()
   }finally{s.writing=false}
  })
 }
 prepareStart({filename}){
  const s=this.session
  this.ensure(s)
  const proof=s.receipt
  if(!proof||proof.filename!==filename||!fresh(proof.confirmed,this.now(),5000))throw new DuetError(changed)
  return async()=>{
   this.ensure(s)
   if(s.receipt!==proof||!this.isFresh()||!this.latest.canUpload||s.revision!==proof.revision||
      s.pending||!fresh(proof.confirmed,this.now(),5000))throw new DuetError(changed)
   s.receipt=null
   const response=await s.http.startPlate(filename)
   s.next=0
   return response?'requested':'uncertain'
  }
 }
 prepareUpload(item,e){
  if(!this.isFresh())throw new DuetError(stale)
  const s=this.session,issued=this.now()
  const {status,revision}=s
  if(status.issue)throw new DuetError(status.issue)
  if(s.transfer)throw new DuetError('Es läuft bereits eine Übertragung.')
  const target=snapshot(this.config,item,e,status.hardware)
  if(target.bytes>status.free)throw new DuetError(notEnough)
  const proof={}
  const guard=(beforeWrite=true)=>{
   this.ensure(s)
   if(!this.isFresh()||s.revision!==revision||s.status.issue||s.transfer&&s.transfer!==proof)
    throw new DuetError(changed)
   if(beforeWrite){
    if(!fresh(issued,this.now(),120000))throw new DuetError('Freigabe abgelaufen. Übertragung erneut prüfen.')
    if(target.bytes>s.status.free)throw new DuetError(notEnough)
   }
  }
  let used=false
  const deliver=async(filename,code)=>{
   if(used)throw new DuetError('Zur Übertragung erneut bestätigen.')
   used=true
   guard()
   s.receipt=null
   s.transfer=proof
   this.publish(s)
   let attempted=false
   try{
    const bytes=await validated(target,filename,code,s.abort.signal)
    guard()
    return await this.serial(s,async()=>{
     guard()
     const before=await s.http.list()
     guard()
     if(matches(before,filename).length)throw new DuetError('Dieser Name existiert bereits auf dem Duet. Anderen Dateinamen wählen.')
     await this.refresh(s,true)
     guard()
     // One file write. A timeout is never an instruction to resend.
     s.writing=true
     attempted=true
     await s.http.store(filename,bytes)
     this.ensure(s)
     await this.refresh(s,true)
     guard(false)
     const hits=matches(await s.http.list(),filename)
     guard(false)
     if(hits.length!==1||hits[0].folder||hits[0].name!==filename||hits[0].bytes!==bytes.length)
      throw new DuetError(missed)
     s.receipt={filename,sha:item.code.sha,revision:s.revision+1}
     return filename
    })
   }catch(e){
    if(attempted){
     this.drop(s,new DuetError(missed))
     throw new DuetError(missed)
    }
    throw new DuetError(safeMessage(e))
   }finally{
    s.writing=false
    s.transfer=null
    s.revision++
    if(this.session===s){
     if(!this.isFresh())this.drop(s,new DuetError(stale))
     else this.publish(s)
    }
   }
  }
  const f=status.fields,t=target.stock
  deliver.detail=f.board+' · RepRapFirmware '+f.firmware+(f.dsfVersion?' · DSF '+f.dsfVersion:'')+
   '\n'+(t.circle?'Ø '+t.W:t.W+' × '+t.D)+' × '+t.H+' mm · Düse '+String(t.nozzle).replace('.',',')+
   ' mm · ein Werkzeug. Die Düsengröße wird nicht vom Duet bestätigt.'+
   ' Vor Ort mit der Vorlage abgleichen. Speicherort 0:/gcodes.'
  return deliver
 }
}
module.exports={DuetLan}

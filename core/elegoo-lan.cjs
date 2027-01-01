'use strict'
// Elegoo Centauri Carbon (first generation) only. No discovery, cloud,
// arbitrary RPC or automatic print start. All wire routes
// and message numbers are fixed here, independent of incoming data.
const {randomInt,randomUUID}=require('node:crypto')
const {allowsElegoo}=require('./elegoo-lan-profile.mjs')
const {record,attributes,readStatus,readCanvas,canvasView}=require('./elegoo-lan-status.cjs')
const {endpoint,snapshot,storeFile}=require('./elegoo-lan-file.cjs')

const regular={
 attributes:[1,45000],
 status:[0,4000],
 canvas:[324,8000]
}
const stale='Keine aktuelle Meldung vom Centauri Carbon. Verbindung prüfen.'
const changed='Drucker, Verbindung oder Belegung hat sich geändert. Vor der Übertragung erneut prüfen.'
const idle='Die Datei kann erst bei bestätigtem Leerlauf abgelegt werden.'
const invalid='Unerwartete Antwort des Centauri Carbon. Verbindung und Firmware prüfen.'
const fresh=(then,now,limit)=>Number.isFinite(then)&&now>=then&&now-then<limit
const freshCanvas=(session,now)=>fresh(session?.canvasAt,now,20000)?session.canvas:null
function current(session,now){
 return !!session?.open&&session.socket.readyState===1&&!!session.identity&&
  fresh(session.confirmedAt,now,75000)&&fresh(session.status?.fields.seen,now,15000)
}
function temperaturesValid(fields){
 const plausible=(v,max)=>Number.isFinite(v)&&v>=0&&v<=max
 return [fields.bed,fields.targetBed].every(v=>plausible(v,110))&&
  [fields.nozzle,fields.targetNozzle].every(v=>plausible(v,320))
}
function uploadIssue(s,now,writing=false){
 if(!current(s,now))return stale
 if(!s.identity.board||!s.identity.supported)return 'Gerätekennung oder Firmware nicht bestätigt. Nur Statusanzeige verfügbar.'
 if(s.config.hardware||s.config.variant)return 'Für die Dateiablage am Gerät die unveränderte Centauri-Carbon-Vorlage wählen.'
 const fields=s.status.fields
 if(s.awaiting||fields.state!=='idle'&&!(writing&&s.status.writing))return idle
 if(!temperaturesValid(fields))
  return 'Vor der Übertragung Temperaturmeldungen und Geräteprofil prüfen.'
 return ''
}
function canUseCanvas(s,now){
 if(!s.identity.canvas)throw Error('Die gemeldete Firmware bestätigt keine CANVAS-Zuordnung.')
 const c=freshCanvas(s,now)
 if(!c?.connected||!c.slots.length)throw Error('Für mehrere Filamente ist eine aktuelle CANVAS-Belegung erforderlich.')
 return c
}
function observe(s,when){
 const report=s.status?.fields
 if(!current(s,when))return {online:false,message:stale,canUpload:false,uploadIssue:stale,slots:[]}
 const assignment=freshCanvas(s,when)
 const issue=s.transmitting?'Eine Datei wird übertragen.':uploadIssue(s,when)
 return {...report,...canvasView(s.identity,assignment),boxSeen:assignment?s.canvasAt:0,
  canUpload:!issue,uploadIssue:issue,readOnly:true}
}
function query(s,kind,now){
 const [cmd]=regular[kind]
 const id=String(++s.serial)
 const board=s.identity?.board||''
 s.when[kind]=now
 if(kind==='canvas')s.canvasRequest=id
 // First request uses the local connection identifier. The board identifier
 // is learned from Attributes. No broadcast or request to another host.
 const message={Id:board,Topic:'',Data:{Cmd:cmd,From:1,RequestID:id,TimeStamp:now,
  MainboardID:board||s.localId,Data:{}}}
 s.socket.send(JSON.stringify(message))
}
function verifiedRequest(s,cmd,payload){
 const board=s.identity.board,id=randomUUID().replaceAll('-','')
 if(s.probe||!board||s.socket.readyState!==1||![128,258].includes(cmd))throw Error(changed)
 return new Promise((resolve,reject)=>{
  const finish=(data)=>{
   clearTimeout(timer)
   s.probe=null
   if(!data||data.Ack!==0)reject(Error('Der Centauri Carbon hat die Anfrage nicht bestätigt.'))
   else resolve(data)
  }
  const timer=setTimeout(()=>finish(null),9000)
  s.probe={cmd,id,finish}
  try{
   s.socket.send(JSON.stringify({Id:board,Topic:'',Data:{Cmd:cmd,From:1,RequestID:id,TimeStamp:Date.now(),
    MainboardID:board,Data:payload}}))
  }catch{finish(null)}
 })
}
function newStatus(s,value,now){
 const before=s.status?.fields
 const result=readStatus(value,s.identity,now,before)
 if(!result||!temperaturesValid(result.fields)||
    result.fields.state!=='idle'&&!(s.transmitting&&result.writing))s.revision++
 s.status=result
 s.awaiting=false
}
function acceptCanvas(s,data,now){
 if(!s.identity?.canvas||!s.canvasRequest||!record(data)||data.RequestID!==s.canvasRequest)return false
 if(data.Cmd!==undefined&&data.Cmd!==regular.canvas[0])return false
 s.canvasRequest=null
 const previous=freshCanvas(s,now)
 const next=readCanvas(data.Data)
 if(next?.signature!==previous?.signature||previous?.connected!==next?.connected)s.revision++
 s.canvas=next
 s.canvasAt=now
 return true
}
function offline(message){
 return {online:false,canUpload:false,readOnly:true,message,uploadIssue:message,canvas:false,slots:[]}
}

class ElegooLan{
 constructor(config,send,options={}){
  this.config=config
  this.emit=send
  this.now=options.now||Date.now
  this.connect=options.connect||(address=>new WebSocket(address))
  this.request=options.request||((...args)=>fetch(...args))
  this.latest=offline('Warte auf Gerätemodell und Druckstatus.')
  this.clearTimer=options.clearInterval||clearInterval
  this.closed=false
  this.retry=3000
  this.retryAt=0
  this.board=''
  this.session=null
  try{this.ip=endpoint(config)}
  catch(e){this.closed=true;this.latest=offline(e.message);return}
  this.timer=(options.setInterval||setInterval)(()=>this.tick(),1000)
  this.timer?.unref?.()
  this.open()
 }
 open(){
  if(this.closed||this.session)return
  const born=this.now()
  const s=this.session={born,config:this.config,open:false,serial:randomInt(100000,900000),localId:randomUUID(),
   revision:0,when:{},transmitting:null,awaiting:false}
  try{
   const socket=s.socket=this.connect('ws://'+this.ip+':3030/websocket')
   socket.onopen=()=>{
    if(s!==this.session||this.closed)return
    s.open=true
    this.ask(s,'attributes')
   }
   socket.onmessage=event=>{
    if(s!==this.session||this.closed||!s.open)return
    const raw=event.data
    if(typeof raw!=='string'||raw.length>262144)return this.drop(s,invalid)
    const now=this.now()
    if(!fresh(s.burst,now,1000)){s.burst=now;s.messages=0}
    if(++s.messages>100)return this.drop(s,invalid)
    let msg
    try{msg=JSON.parse(raw)}catch{return this.drop(s,invalid)}
    if(!record(msg))return
    if(Object.hasOwn(msg,'Attributes')){
     let info
     try{info=attributes(msg.Attributes)}catch(e){this.drop(s,e.message,true);return}
     if(info.board&&this.board&&info.board!==this.board){
      this.drop(s,'Unter dieser Adresse antwortet eine andere Hauptplatine. Prüfe den Drucker und richte die Verbindung neu ein.',true)
      return
     }
     if(info.board)this.board=info.board
     if(!s.identity||info.board!==s.identity.board||info.firmware!==s.identity.firmware){
      s.revision++
      s.status=null
      s.canvas=null
      s.canvasRequest=null
      s.when={}
     }
     s.identity=info
     s.confirmedAt=now
     s.when.attributes=now
     if(!s.status&&this.latest.online)this.publish(s)
     if(!s.status&&!this.ask(s,'status'))return
     if(info.canvas&&!s.when.canvas&&!this.ask(s,'canvas'))return
    }
    if(!s.identity)return
    if(msg.MainboardID!=null&&s.identity.board&&msg.MainboardID!==s.identity.board)return this.drop(s,changed,true)
    if(s.probe&&msg.Data?.RequestID===s.probe.id&&msg.Data.Cmd===s.probe.cmd){
     if(msg.Data.MainboardID&&msg.Data.MainboardID!==s.identity.board)return this.drop(s,changed,true)
     s.probe.finish(msg.Data.Data)
     return
    }
    if(Object.hasOwn(msg,'Status')){
     const source=msg.Status?.MainboardID
     if(source!=null&&s.identity.board&&source!==s.identity.board)return this.drop(s,changed,true)
     newStatus(s,msg.Status,now)
     if(!s.status)return this.drop(s,invalid)
     this.retry=3000
    }else if(!acceptCanvas(s,msg.Data,now)&&!msg.Attributes)return
    if(s.transmitting)try{s.transmitting.guard()}catch{s.transmitting.abort.abort()}
    if(s.status)this.publish(s)
   }
   socket.onclose=()=>this.drop(s,stale)
   socket.onerror=()=>this.drop(s,'Keine Verbindung zum Centauri Carbon. Lokale Adresse, Firmware und Netzwerk prüfen.')
  }catch{this.drop(s,stale)}
 }
 ask(s,kind){
  if(this.closed||this.session!==s||!s.open||!Object.hasOwn(regular,kind))return false
  try{query(s,kind,this.now());return true}
  catch{this.drop(s,stale);return false}
 }
 tick(){
  if(this.closed)return
  const s=this.session,now=this.now()
  if(!s){
   if(now>=this.retryAt)this.open()
   return
  }
  if(!fresh(s.status?.fields.seen??s.born,now,15000)||s.identity&&!fresh(s.confirmedAt,now,75000))return this.drop(s,stale)
  if(!s.open)return
  if(s.canvas&&!freshCanvas(s,now)){
   s.canvas=null;s.revision++
   if(s.transmitting)s.transmitting.abort.abort()
   this.publish(s)
  }
  for(const [kind,[,interval]] of Object.entries(regular)){
   if(kind!=='attributes'&&!s.identity||kind==='canvas'&&!s.identity?.canvas)continue
   if(!fresh(s.when[kind],now,interval)&&!this.ask(s,kind))return
  }
 }
 publish(s){
  if(this.session!==s||this.closed)return
  this.latest=observe(s,this.now())
  this.emit(this.latest)
 }
 detach(){
  const s=this.session
  this.session=null
  s?.transmitting?.abort.abort()
  s?.probe?.finish(null)
  if(s?.socket){
   const sock=s.socket
   sock.onopen=sock.onmessage=sock.onerror=sock.onclose=null
   try{sock.close()}catch{}
  }
 }
 drop(s,message,stop=false){
  if(this.closed||this.session!==s)return
  this.detach()
  if(stop){
   this.closed=true
   this.clearTimer(this.timer)
  }else{
   this.retryAt=this.now()+this.retry
   this.retry=Math.min(60000,this.retry*2)
  }
  this.emit(this.latest=offline(message))
 }
 close(){
  if(this.closed)return
  this.closed=true
  this.clearTimer(this.timer)
  this.detach()
  this.latest=offline('Verbindung deaktiviert.')
 }
 isFresh(){return !this.closed&&current(this.session,this.now())}
 async command(){throw Error('Der Centauri Carbon wird ausschließlich am Gerät bedient.')}
 async history(){throw Error('Nur der lokal beobachtete Verlauf ist verfügbar.')}
 async files(){throw Error('Druckerspeicher am Centauri Carbon prüfen.')}
 async confirmFile(filename,item,check){
  const s=this.session,proof=s?.receipt
  if(!proof||proof.filename!==filename||proof.sha!==item.code.sha||item.slots!==1||!this.isFresh())
   throw Error(changed)
  const reply=await verifiedRequest(s,258,{Url:'/local'})
  const rows=Array.isArray(reply.FileList)?reply.FileList.filter(r=>r?.name==='/local/'+filename):[]
  if(rows.length!==1||Number(rows[0].FileSize)!==item.code.bytes)
   throw Error('Dateiname oder Größe im Druckerspeicher nicht bestätigt.')
  check()
  s.awaiting=true
  if(!this.ask(s,'status'))throw Error(stale)
  for(let n=0;n<75&&s.awaiting;n++)await new Promise(r=>setTimeout(r,100))
  check()
  if(s!==this.session||s.revision!==proof.revision||uploadIssue(s,this.now())||this.latest.canvas)
   throw Error('Druckerstatus und Filamentzufuhr am Centauri Carbon prüfen.')
  proof.confirmed=this.now()
 }
 prepareStart({filename}){
  const s=this.session,proof=s?.receipt
  if(!proof||!fresh(proof.confirmed,this.now(),5000)||proof.filename!==filename||this.latest.canvas)
   throw Error(changed)
  return async()=>{
   if(s!==this.session||s.receipt!==proof||uploadIssue(s,this.now())||s.revision!==proof.revision||
      !fresh(proof.confirmed,this.now(),5000)||this.latest.canvas)throw Error(changed)
   s.receipt=null
   await verifiedRequest(s,128,{Filename:'/local/'+filename,StartLayer:0,Calibration_switch:0,PrintPlatformType:0,Tlp_Switch:0})
   this.ask(s,'status')
   return 'requested'
  }
 }
 prepareUpload(item){
  const s=this.session,issued=this.now()
  const issue=uploadIssue(s,issued)
  if(issue)throw Error(issue)
  if(s.transmitting)throw Error('Eine Datei wird bereits übertragen.')
  const target=snapshot(this.config,item)
  const canvas=target.n>1?canUseCanvas(s,issued):null
  const revision=s.revision
  const issuer=this.ip
  const proof={abort:new AbortController()}
  proof.guard=()=>{
   const now=this.now()
   if(this.closed||this.session!==s||s.revision!==revision||proof.abort.signal.aborted||
     this.config.profile!==target.id||endpoint(this.config)!==issuer)throw Error(changed)
   if(s.transmitting&&s.transmitting!==proof)throw Error('Eine Datei wird bereits übertragen.')
   const problem=uploadIssue(s,now,s.transmitting===proof)
   if(problem)throw Error(problem)
   if(canvas&&canUseCanvas(s,now).signature!==canvas.signature)throw Error(changed)
  }
  let used=false
  const deliver=async(filename,code)=>{
   if(used||!fresh(issued,this.now(),120000))throw Error('Bestätigung abgelaufen. Übertragung erneut prüfen.')
   used=true
   proof.guard()
   s.receipt=null
   s.transmitting=proof
   this.publish(s)
   try{
    const stored=await storeFile({config:this.config,snapshot:target,filename,code,canvas,
     guard:proof.guard,request:this.request,signal:proof.abort.signal})
    s.receipt={filename:stored,sha:item.code.sha,revision:s.revision+1}
    return stored
   }finally{
    s.transmitting=null
    if(this.session===s){
     s.awaiting=true
     s.revision++
     this.publish(s)
     this.ask(s,'status')
    }
   }
  }
  deliver.detail='Centauri Carbon · Firmware '+s.identity.firmware+' · Düse '+String(target.nozzle).replace('.',',')+
   ' mm. Bitte die montierte Düse und den Drucker vor Ort abgleichen.'+
   (canvas?' Die CANVAS-Zuordnung beim Start direkt am Gerät prüfen.':'')
  return deliver
 }
}
module.exports={ElegooLan,allowsElegoo}

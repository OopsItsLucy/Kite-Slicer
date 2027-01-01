'use strict'
// Network adapters expose typed observations. Only explicit, confirmed commands can change a device.
const net=require('node:net'),path=require('node:path')
const {randomUUID}=require('node:crypto')
const {cloudModel}=require('./anycubic-cloud.mjs')
const {printerName}=require('./printer-name.mjs')
const {KobraLan}=require('./kobra-lan.cjs')
const {AcLink}=require('./ac-link.cjs')
const {record:bridgeRecord}=require('./ac-printers.cjs')
const {secret:bridgeSecret,revoke}=require('./ac-host.cjs')
const {record:kobraRecord}=require('./kobra-transport.cjs')
const {BambuLan,bambuCamera,bambuCode}=require('./bambu-lan.cjs')
const {record:bambuRecord}=require('./bambu-device.cjs')
const {isDuet}=require('./duet-profile.mjs')
const {DuetLan}=require('./duet-lan.cjs')
const {ElegooLan}=require('./elegoo-lan.cjs')
const {carbonProfile}=require('./elegoo-lan-profile.mjs')
const {fetchPrusa,uploadPrusa,queryPrusa,prusaAction,forget}=require('./prusalink.cjs')
const {deviceFiles,kRows,limitedBytes}=require('./device-files.cjs')
const {readJSON,writeJSON}=require('./storage.cjs')
const finite=(value,fallback=0)=>value!=null&&value!==''&&Number.isFinite(+value)?+value:fallback
const clean=(value,n=160)=>String(value??'').replace(/[\x00-\x1f\x7f]/g,' ').slice(0,n).trim()
const basename=f=>clean(String(f||'').split(/[\\/]/).pop())
function local(ip){
 if(!net.isIPv4(ip))return false
 let [a,b]=ip.split('.').map(Number)
 return a===10||a===192&&b===168||a===172&&b>=16&&b<=31
}
function port(v,defaultPort){
 if(v==null||v==='')return defaultPort
 if(!Number.isInteger(+v)||+v<1||+v>65535)throw Error('Port zwischen 1 und 65535 wählen.')
 return +v
}
function deviceConfig(item,prior={}){
 const type=item.type,ip=clean(item.ip,45)
 if(type==='acbridge')return bridgeRecord(item)
 if(type==='storage'){
  const name=clean(item.name,60)
  if(!name)throw Error('Einen Namen für diesen Drucker eingeben.')
  const places=Number(item.places??1)
  if(!Number.isInteger(places)||places<1||places>32)throw Error('Anzahl der Filamentplätze prüfen.')
  const cameraPath=clean(item.cameraPath,260)
  const cameraIp=cameraPath?clean(item.cameraIp,45):''
  if(cameraPath&&!local(cameraIp))throw Error('Die private IPv4-Adresse der separaten Kamera eingeben.')
  if(cameraPath&&(!/^\/(?!\/)/.test(cameraPath)||/[\s\\#]|(?:^|\/)\.\./.test(cameraPath)))throw Error('Lokalen Kamerapfad mit einem Schrägstrich angeben.')
  const cloud=item.cloud==='anycubic'&&cloudModel(item.profile)&&!item.hardware&&!item.variant
  return {id:prior.id||randomUUID(),type,...(cloud?{cloud:'anycubic'}:{}),name,places,ip:'',profile:clean(item.profile,255),variant:clean(item.variant,80),hardware:clean(item.hardware,2450),
   cameraIp,cameraPath,cameraPort:cameraPath?port(item.cameraPort,80):80,cameraRate:[2,5,10,15,30,60].includes(+item.cameraRate)?+item.cameraRate:10,
   cameraMode:item.cameraMode==='snap'?'snap':'stream',enabled:!!cameraPath&&item.enabled!==false}
 }
 if(!local(ip))throw Error('Bitte die private IPv4-Adresse des Druckers im Heimnetz eintragen.')
 if(type==='anycubic')return kobraRecord({...item,ip},prior)
 if(type==='bambu')return bambuRecord({...item,ip},prior)
 if(!['creality','moonraker','octoprint','prusalink','elegoo','duet','dsf'].includes(type))throw Error('Unbekannter Gerätetyp.')
 if(type==='elegoo'&&(!carbonProfile(item.profile)||item.variant||item.hardware||port(item.port,80)!==80))
  throw Error('Für Elegoo LAN ein unverändertes Centauri-Carbon-Profil der ersten Generation und Port 80 verwenden.')
 if(isDuet(type)&&(!item.profile||item.variant||item.hardware))throw Error('Eine unveränderte RepRapFirmware-Vorlage auswählen.')
 const auth=type==='prusalink'?item.auth==='key'?'key':'digest':''
 const user=auth==='digest'?clean(item.user||'maker',80):''
 if(auth==='digest'&&(!user||user.includes(':')))throw Error('PrusaLink-Benutzername prüfen.')
 const rawCamera=item.cameraPath==null?(type==='creality'?'/?action=stream':['prusalink','elegoo','duet','dsf'].includes(type)?'':'/webcam/?action=stream'):clean(item.cameraPath,260)
 if(rawCamera&&(!/^\/(?!\/)/.test(rawCamera)||/[\s\\#]|(?:^|\/)\.\./.test(rawCamera)))throw Error('Kamerapfad muss mit einem einfachen Schrägstrich beginnen.')
 const cameraIp=isDuet(type)&&rawCamera?clean(item.cameraIp,45):''
 if(isDuet(type)&&rawCamera&&!local(cameraIp))throw Error('Die private IPv4-Adresse der separaten Kamera eingeben.')
 const cameraPort=port(item.cameraPort,type==='creality'?8080:80)
 return {id:prior.id||randomUUID(),type,ip,auth,user,name:clean(item.name,60)||ip,profile:clean(item.profile,255),variant:clean(item.variant,80),hardware:clean(item.hardware,2450),enabled:item.enabled!==false,port:port(item.port,type==='moonraker'?7125:80),...(isDuet(type)?{cameraIp}:{}),cameraPort,cameraPath:rawCamera,cameraMode:item.cameraMode==='snap'?'snap':'stream',cameraRate:[2,5,10,15,30,60].includes(+item.cameraRate)?+item.cameraRate:10,secret:type!=='elegoo'&&ip===prior.ip&&type===prior.type&&user===(prior.user||'')&&auth===(prior.auth||'')&&port(item.port,type==='moonraker'?7125:80)===prior.port?prior.secret:undefined}
}
function display(d){
 const {secret,...data}=d
 if(d.type==='acbridge'){
  delete data.fingerprint;delete data.cameraKey
 }
 return {...data,hasKey:!!secret}
}
const binding=d=>[d.type,d.id,d.host,d.fingerprint,d.profile,d.cameraKey]
const bridgePrefix='Kite-HA-1\n'
function boxes(info){
 const rows=[]
 for(let b of (Array.isArray(info?.materialBoxs)?info.materialBoxs:[]).slice(0,8)){
  if(!Array.isArray(b?.materials))continue
  for(let m of b.materials.slice(0,16)){
   if(!m||!Number.isInteger(+m.id)||!Number.isInteger(+b.id))continue
   const external=+b.type===1
   const rgb=String(m.color||'').replace(/^#/,'').slice(-6)
   rows.push({box:+b.id,index:+m.id,key:b.id+'.'+m.id,slot:external?0:Math.max(0,+b.id-1)*4+(+m.id)+1,
    external,selected:+m.selected===1,loaded:+m.state===1&&!!(m.type||m.name),type:clean(m.type,24),name:clean(m.name,70),vendor:clean(m.vendor,40),
    color:/^[a-f0-9]{6}$/i.test(rgb)?'#'+rgb.toUpperCase():null,reported:finite(m.percent,null),
    humidity:finite(b.humidity,null),temperature:finite(b.temp,null),low:finite(m.minTemp),high:finite(m.maxTemp),tagged:!!m.rfid&&!/^0+$/.test(m.rfid)})
  }
 }
 return rows.sort((a,b)=>a.external-b.external||a.slot-b.slot)
}
const k1keys=('model state deviceState upgradeStatus bedTempAutoPid nozzleTempAutoPid feedState aiPausePrint repoPlrStatus printProgress nozzleTemp bedTemp0 boxTemp layer TotalLayer printLeftTime realTimeSpeed cfsConnect targetBedTemp0 targetNozzleTemp usedMaterialLength printJobTime printStartTime printId printFileName lightSw fan fanCase fanAuxiliary modelFanPct realTimeFlow totalUsageTime totalUsageMaterial maxNozzleTemp maxBedTemp nozzleMoveSnapshot err').split(' ')
const k1states=['idle','printing','finished','failed','cancelled','paused']
const active=s=>s==='printing'||s==='paused'
// A completed job can stay on the panel until the user clears it. Keep
// "finished" for history. Missing telemetry must never look like zero.
const k1number=value=>typeof value==='number'&&Number.isFinite(value)?value:
 typeof value==='string'&&/^\d+(?:\.\d+)?$/.test(value.trim())?Number(value):NaN
function parseK1(raw){
 const state=k1states[k1number(raw.state)]||'unknown'
 const busy=(Object.hasOwn(raw,'err')&&!Number.isFinite(k1number(raw.err?.errcode)))||['deviceState','upgradeStatus','bedTempAutoPid','nozzleTempAutoPid','feedState','aiPausePrint','repoPlrStatus']
  .some(key=>Object.hasOwn(raw,key)&&k1number(raw[key])!==0)
 const readyAfterFinish=state==='finished'&&!busy&&k1number(raw.printProgress)===100&&
  [raw.deviceState,raw.printLeftTime,raw.targetNozzleTemp,raw.targetBedTemp0,raw.err?.errcode].every(n=>k1number(n)===0)
 const a=raw.slots||[]
 const selected=a.filter(x=>x.selected&&x.loaded)
 return {state,busy,readyAfterFinish,model:clean(raw.model,80),active:active(state),percent:finite(raw.printProgress),nozzle:finite(raw.nozzleTemp),bed:finite(raw.bedTemp0),chamber:finite(raw.boxTemp,null),
  targetBed:finite(raw.targetBedTemp0),targetNozzle:finite(raw.targetNozzleTemp),layer:finite(raw.layer),layers:finite(raw.TotalLayer),left:finite(raw.printLeftTime),elapsed:finite(raw.printJobTime),
  speed:finite(raw.realTimeSpeed),flow:finite(raw.realTimeFlow),fan:finite(raw.modelFanPct),light:+raw.lightSw===1,
  cfs:+raw.cfsConnect===1,slots:a,slot:selected.length===1?selected[0].slot:null,slotKey:selected.length===1?selected[0].key:null,mm:finite(raw.usedMaterialLength,null),boxSeen:raw.boxSeen||0,lengthSeen:raw.lengthSeen||0,
  file:basename(raw.printFileName),start:finite(raw.printStartTime),jobId:clean(raw.printStartTime||raw.printId,50),error:finite(raw.err?.errcode),totalSeconds:finite(raw.totalUsageTime),totalMM:finite(raw.totalUsageMaterial)}
}
function parseK1history(items,current){
 return (Array.isArray(items)?items:[]).slice(0,500).filter(Boolean).map(x=>{
  const id=clean(x.starttime||x.id,60)
  return {id,start:finite(x.starttime||x.ctime),file:basename(x.filename),seconds:finite(x.usagetime),mm:finite(x.usagematerial),
   state:current?.active&&id===current.jobId?current.state:+x.printfinish===1?'finished':'unfinished',multi:+x.ismulticolor===1||x.ismulticolor===true}
 }).filter(x=>x.id&&x.start>0)
}
class Creality{
 constructor(config,send,connect=address=>new WebSocket(address)){
  this.config=config;this.emit=send;this.connect=connect;this.raw={}
  this.retry=2000;this.closed=false;this.last=0;this.nextBox=0;this.latest={}
  this.start()
  this.timer=setInterval(()=>this.tick(),2000)
 }
 start(){
  const s=this.socket=this.connect('ws://'+this.config.ip+':9999')
  const born=Date.now();this.born=born
  s.onopen=()=>{this.retry=2000;this.askBoxes()}
  s.onmessage=e=>{
   if(s!==this.socket||this.closed||typeof e.data!=='string'||e.data.length>16e6)return
   try{
    const msg=JSON.parse(e.data)
    if(!msg||typeof msg!=='object')return
    const now=Date.now()
    this.last=now
    for(let k of k1keys)if(Object.hasOwn(msg,k))this.raw[k]=msg[k]
    if(msg.boxsInfo?.materialBoxs){this.raw.slots=boxes(msg.boxsInfo);this.raw.boxSeen=now}
    if(Object.hasOwn(msg,'usedMaterialLength'))this.raw.lengthSeen=now
    if(+this.raw.state===1&&this.nextBox>now+7000)this.nextBox=now+6000
    this.latest={...parseK1(this.raw),online:true,seen:now}
    if(this.waitFiles){const rows=kRows(msg);if(rows!==null)this.waitFiles(rows)}
    if(msg.historyList&&this.waitHistory)this.waitHistory(parseK1history(msg.historyList,this.latest))
    if(msg.boxsInfo||msg.state!=null||now-(this.sent||0)>800){this.emit(this.latest);this.sent=now}
   }catch{}
  }
  s.onerror=()=>{try{s.close()}catch{}}
  s.onclose=()=>{
   if(this.closed||s!==this.socket)return
   this.last=0;this.emit(this.latest={...this.latest,online:false});this.raw={}
   clearTimeout(this.reconnect)
   this.reconnect=setTimeout(()=>{if(!this.closed)this.start()},this.retry)
   this.retry=Math.min(60000,this.retry*1.6)
  }
 }
 askBoxes(){
  if(this.socket.readyState!==1)return
  this.socket.send(JSON.stringify({method:'get',params:{boxsInfo:1}}))
  this.nextBox=Date.now()+(this.latest.active?6000:16000)
 }
 tick(){
  if(this.closed)return
  const dt=Date.now()-(this.last||this.born)
  if(dt>36000&&this.socket.readyState<2){this.socket.close();return}
  if(Date.now()>this.nextBox&&this.socket.readyState===1)this.askBoxes()
 }
 history(){
  if(!this.isFresh())return Promise.reject(Error('Drucker ist offline.'))
  if(this.pending)return this.pending
  this.pending=new Promise((resolve,reject)=>{
   let timeout=setTimeout(()=>reject(Error('Der Drucker hat keinen Verlauf gesendet.')),10000)
   this.waitHistory=data=>{clearTimeout(timeout);resolve(data)}
   this.socket.send(JSON.stringify({method:'get',params:{reqHistory:1}}))
  }).finally(()=>{this.waitHistory=null;this.pending=null})
  return this.pending
 }
 files(){
  if(!this.isFresh())return Promise.reject(Error('Drucker ist offline.'))
  if(this.pendingFiles)return this.pendingFiles
  this.pendingFiles=new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Der Drucker hat keine Dateiliste gesendet.')),12000)
   this.waitFiles=rows=>{clearTimeout(timer);resolve(rows)}
   try{this.socket.send(JSON.stringify({method:'get',params:{reqGcodeFile:1}}))}catch(e){clearTimeout(timer);reject(e)}
  }).finally(()=>{this.waitFiles=null;this.pendingFiles=null})
  return this.pendingFiles
 }
 isFresh(){return this.socket?.readyState===1&&this.last>0&&Date.now()-this.last<18000}
 async command(cmd){
  if(!this.isFresh())throw Error('Status veraltet. Bitte erneut verbinden.')
  const params=crealityCommand(cmd,this.latest)
  this.socket.send(JSON.stringify({method:'set',params}))
  return true
 }
 close(){
  this.closed=true;clearTimeout(this.reconnect);clearInterval(this.timer)
  try{this.socket.close()}catch{}
 }
}
function allowed(cmd,s){
 if(!s?.online)throw Error('Keine aktuelle Verbindung.')
 if(s.blocked&&!['lightOn','lightOff'].includes(cmd))throw Error('Bitte die Meldung direkt am Drucker prüfen.')
 if(cmd==='pause'&&s.state==='printing'||cmd==='resume'&&s.state==='paused'||cmd==='cancel'&&s.active||['lightOn','lightOff'].includes(cmd))return
 throw Error('Die Aktion passt nicht zum aktuellen Druckerstatus.')
}
function crealityCommand(cmd,s){
 allowed(cmd,s)
 return {pause:{pause:1},resume:{pause:0},cancel:{stop:1},lightOn:{lightSw:1},lightOff:{lightSw:0}}[cmd]
}
function parseMoon(status={}){
 const p=status.print_stats||{},file=status.virtual_sdcard||{},e=status.extruder||{},bed=status.heater_bed||{}
 const state=({printing:'printing',paused:'paused',complete:'finished',error:'failed',cancelled:'cancelled',standby:'idle'})[p.state]||'unknown'
 const elapsed=finite(p.total_duration),progress=finite(file.progress||status.display_status?.progress)
 return {state,active:active(state),percent:progress*100,elapsed,left:progress>.001?elapsed*(1-progress)/progress:0,nozzle:finite(e.temperature),targetNozzle:finite(e.target),bed:finite(bed.temperature),targetBed:finite(bed.target),fan:finite(status.fan?.speed)*100,
 layer:finite(p.info?.current_layer),layers:finite(p.info?.total_layer),mm:finite(p.filament_used,null),file:basename(p.filename),slots:[],slot:null,flow:null,speed:finite(status.motion_report?.live_velocity,null)}
}
function parseOcto(job={},printer={}){
 const t=printer.temperature||{},st=printer.state?.flags||{},p=job.progress||{}
 const state=st.paused?'paused':st.printing?'printing':st.error?'failed':st.operational?'idle':'unknown'
 return {state,active:active(state),percent:finite(p.completion),elapsed:finite(p.printTime),left:finite(p.printTimeLeft),nozzle:finite(t.tool0?.actual),targetNozzle:finite(t.tool0?.target),bed:finite(t.bed?.actual),targetBed:finite(t.bed?.target),mm:null,file:basename(job.job?.file?.name),slots:[],slot:null}
}
function httpAddress(d){return 'http://'+d.ip+':'+d.port}
async function request(d,endpoint,options={},key='',timeout=5500){
 const headers={Accept:'application/json',...options.headers}
 if(key&&d.type!=='prusalink')headers['X-Api-Key']=key
 const opts={...options,headers,redirect:'error',signal:AbortSignal.timeout(timeout)}
 const r=d.type==='prusalink'?await fetchPrusa(d,endpoint,opts,key):await fetch(httpAddress(d)+endpoint,opts)
 if(!r.ok)throw Error('Drucker antwortet mit HTTP '+r.status)
 if(r.status===204)return {}
 if(Number(r.headers.get('content-length'))>12e6)throw Error('Antwort des Geräts zu groß.')
 const response=(await limitedBytes(r,12e6)).toString('utf8')
 if(response.length>12e6)throw Error('Antwort des Geräts zu groß.')
 if(!response)return {}
 try{return JSON.parse(response)}catch{throw Error('Gerät antwortet in einem unbekannten Format.')}
}
class HttpDevice{
 constructor(d,send,key){this.config=d;this.emit=send;this.latest={};this.key=key;this.poll()}
 async poll(){
  try{
   const get=k=>request(this.config,k,{},this.key())
   let a
   if(this.config.type==='moonraker'){
    let data=await get('/printer/objects/query?print_stats&virtual_sdcard&extruder&heater_bed&fan&display_status&motion_report')
    if(!data.result?.status?.print_stats)throw Error('Klipper meldet keinen Druckstatus.')
    a=parseMoon(data.result.status)
   }else if(this.config.type==='prusalink'){
    a=await queryPrusa(this.latest,get)
   }else{
    let [job,printer]=await Promise.all([get('/api/job'),get('/api/printer')])
    if(!printer.state)throw Error('Druckstatus fehlt.')
    a=parseOcto(job,printer)
   }
   if(this.closed)return
   const prev=this.latest
   if(a.active){
    a.start=Math.round(Date.now()/1000-a.elapsed)
    if(prev.active&&prev.requestId===a.requestId&&(!prev.file||!a.file||prev.file===a.file)&&a.elapsed>=prev.elapsed-2)a.start=prev.start
    a.jobId=a.requestId!=null?'link-'+a.requestId:String(a.start)
   }else if(prev.active&&prev.jobId){
    a.jobId=prev.jobId;a.start=prev.start
   }
   this.emit(this.latest={...a,online:true,seen:Date.now()})
  }catch(e){if(!this.closed)this.emit(this.latest={...this.latest,online:false,message:clean(e.message)})}
  if(!this.closed)this.timer=setTimeout(()=>this.poll(),this.latest.online?3500:15000)
 }
 close(){this.closed=true;clearTimeout(this.timer);forget(this.config)}
 isFresh(){return this.latest.online&&Date.now()-this.latest.seen<15000}
 async history(){
  if(this.config.type!=='moonraker')throw Error('Aufträge dieses Geräts werden während des Betriebs lokal erfasst.')
  const data=await request(this.config,'/server/history/list?limit=250&order=desc',{},this.key())
  return (data.result?.jobs||[]).map(x=>({id:String(Math.round(x.start_time)),start:finite(x.start_time),seconds:finite(x.total_duration),file:basename(x.filename),mm:finite(x.filament_used),state:x.status==='completed'?'finished':x.status==='in_progress'?'printing':x.status==='cancelled'?'cancelled':'unfinished'}))
 }
 async command(cmd){
  if(!this.isFresh())throw Error('Status veraltet. Verbindung prüfen.')
  allowed(cmd,this.latest)
  if(!['pause','resume','cancel'].includes(cmd))throw Error('Aktion nicht unterstützt.')
  if(this.config.type==='moonraker')await request(this.config,'/printer/print/'+cmd,{method:'POST'},this.key())
  else if(this.config.type==='prusalink'){
   const action=prusaAction(this.latest,cmd)
   await request(this.config,action.path,{method:action.method},this.key())
  }
  else await request(this.config,'/api/job',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(cmd==='cancel'?{command:'cancel'}:{command:'pause',action:cmd})},this.key())
  return true
 }
}

function uploadName(name){
 const base=clean(name,58).replace(/\.gcode$/i,'').normalize('NFD').replace(/\p{M}+/gu,'').replace(/[^a-zA-Z0-9._-]+/g,'-').replace(/-{2,}/g,'-').replace(/^[.-]+|[.-]+$/g,'').replace(/\.{2,}/g,'-').slice(0,40)||'Platte'
 return base+'-'+randomUUID().slice(0,8)+'.gcode'
}
async function upload(item,key,name,code,proof){
 if(item?.type==='bambu')throw Error('Zum Übertragen an Bambu die gekoppelte Dateiverbindung verwenden.')
 if(!/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{1,78}\.gcode$/.test(name))throw Error('Dateiname ungültig.')
 if(item.type==='prusalink')return uploadPrusa(item,key,name,code,endpoint=>request(item,endpoint,{},key),proof)
 const body=new FormData()
 body.append('file',new Blob([code],{type:'application/octet-stream'}),name)
 let endpoint
 if(item.type==='creality')endpoint='/upload/'+encodeURIComponent(name)
 else if(item.type==='moonraker'){endpoint='/server/files/upload';body.append('root','gcodes');body.append('print','false')}
 else if(item.type==='octoprint'){endpoint='/api/files/local';body.append('select','false');body.append('print','false')}
 else throw Error('Gerät empfängt keine Dateien.')
 const reply=await request(item,endpoint,{method:'POST',body},key,180000)
 if(item.type==='creality'&&+reply.code!==200||item.type==='moonraker'&&!reply.item?.path||item.type==='octoprint'&&!reply.files?.local)throw Error('Die Übertragung wurde nicht durch das Gerät bestätigt.')
 if(proof){
  if(item.type==='moonraker' && (reply.item.path!==name || (reply.item.root && reply.item.root!=='gcodes') || reply.print_started===true))throw Error('Zieldatei von Moonraker prüfen.')
  if(item.type==='octoprint' && ((reply.files.local.path||reply.files.local.name)!==name || reply.done===false))throw Error('Zieldatei von OctoPrint prüfen.')
 }
 return name
}
class DeviceHub{
 constructor(folder,defaults,notify,secrets){
  this.file=path.join(folder,'devices.json');this.notify=notify;this.secrets=secrets;this.links=new Map();this.cameraSeen=new WeakMap();this.data=[]
  const raw=readJSON(this.file,defaults?.ip?[defaults]:[])
  for(let d of raw.slice(0,24)){
   try{this.data.push(deviceConfig(d,d))}catch{}
  }
  if(!this.data.length&&defaults?.ip)try{if(!require('node:fs').existsSync(this.file))this.data=[deviceConfig(defaults)]}catch{}
  if(this.data.length){if(!require('node:fs').existsSync(this.file))this.persist();for(let d of this.data)this.start(d)}
 }
 persist(){writeJSON(this.file,this.data,100000,false)}
 start(d){
  if(!d.enabled||d.type==='storage')return
  const send=status=>this.notify({id:d.id,status})
  const link=d.type==='acbridge'?new AcLink(d,send,()=>this.key(d)):d.type==='anycubic'?new KobraLan(d,send):d.type==='bambu'?new BambuLan(d,send,()=>this.key(d)):isDuet(d.type)?new DuetLan(d,send,()=>this.key(d)):d.type==='elegoo'?new ElegooLan(d,send):d.type==='creality'?new Creality(d,send):new HttpDevice(d,send,()=>this.key(d))
  this.links.set(d.id,link)
 }
 key(d){
  if(!d.secret)return ''
  try{
   const value=this.secrets.decryptString(Buffer.from(d.secret,'base64'))
   if(value.startsWith(bridgePrefix)||d.type==='acbridge'){
    if(d.type!=='acbridge'||!value.startsWith(bridgePrefix))throw Error()
    const {refresh,bound}=JSON.parse(value.slice(bridgePrefix.length))
    if(!bridgeSecret(refresh)||JSON.stringify(bound)!==JSON.stringify(binding(d)))throw Error()
    return refresh
   }
   return value
  }
  catch{throw Error('Den API-Schlüssel auf diesem Gerät neu eingeben.')}
 }
 list(){return this.data.map(d=>({...display(d),status:this.links.get(d.id)?.latest||{online:false}}))}
 get(id){
  const item=this.data.find(d=>d.id===id)
  if(!item)throw Error('Drucker nicht eingerichtet.')
  return item
 }
 link(id){
  const link=this.links.get(id)
  if(!link)throw Error('Verbindung deaktiviert.')
  return link
 }
 rename(id,value){
  const device=this.get(id),name=printerName(value),prior=device.name
  if(prior===name)return {id,name}
  if(this.data.some(other=>other.id!==id&&other.name.toLowerCase()===name.toLowerCase()))throw Error('Dieser Druckername ist bereits vergeben.')
  // Keep the live link and all associated status/telemetry intact.
  device.name=name
  try{this.persist()}catch(error){device.name=prior;throw error}
  return {id,name}
 }
 attachBridge(config,refresh,prior){
  if(!prior&&this.data.length>=24)throw Error('Höchstens 24 lokale Verbindungen.')
  const d=bridgeRecord(config)
  if(prior&&(this.get(d.id)!==prior||d.fingerprint!==prior.fingerprint||d.profile!==prior.profile||d.host!==prior.host))throw Error('Geräteverbindung geändert.')
  if(this.data.some(x=>x!==prior&&(x.id===d.id||x.type==='acbridge'&&x.fingerprint===d.fingerprint)))throw Error('Dieser Drucker wurde bereits eingerichtet.')
  if(this.data.some(x=>x!==prior&&x.name.toLowerCase()===d.name.toLowerCase()))throw Error('Dieser Druckername ist bereits vergeben.')
  if(!bridgeSecret(refresh)||!this.secrets?.isEncryptionAvailable())throw Error('Der geschützte Schlüsselspeicher ist nicht verfügbar.')
  d.secret=this.secrets.encryptString(bridgePrefix+JSON.stringify({refresh,bound:binding(d)})).toString('base64')
  const before=this.data
  this.data=prior?before.map(x=>x===prior?d:x):[...before,d]
  try{this.persist()}catch(e){this.data=before;throw e}
  if(prior){
   this.links.get(d.id)?.close();this.links.delete(d.id)
   try{const old=this.key(prior);if(old&&old!==refresh)revoke(prior.host,old).catch(()=>{})}catch{}
  }
  this.start(d)
  return {id:d.id,list:this.list()}
 }
 save(value){
  if(value.type==='acbridge'||value.id&&this.get(value.id).type==='acbridge')throw Error('Über Home Assistant erneut verbinden.')
  if(!value.id&&this.data.length>=24)throw Error('Höchstens 24 lokale Verbindungen.')
  const prior=value.id?this.get(value.id):undefined
  const d=deviceConfig(value,prior)
  if(d.type==='storage'&&this.data.some(x=>x.id!==d.id&&x.type==='storage'&&x.name.toLowerCase()===d.name.toLowerCase()))throw Error('Dieser Name ist bereits vergeben. Wähle einen eindeutigen Druckernamen.')
  if(d.type!=='storage'&&this.data.some(x=>x.id!==d.id&&x.ip===d.ip&&x.port===d.port&&x.type===d.type))throw Error('Dieser Drucker wurde bereits eingerichtet.')
  if(d.type==='bambu'&&d.enabled&&(value.clearKey||!value.apiKey&&!d.secret))throw Error('Den LAN-Zugangscode vom Drucker eingeben.')
  if(d.type==='bambu'&&value.apiKey)bambuCode(value.apiKey)
  if(value.clearKey||['creality','storage','elegoo','anycubic'].includes(d.type))delete d.secret
  else if(value.apiKey){
   if(!this.secrets?.isEncryptionAvailable())throw Error('Der geschützte Schlüsselspeicher ist nicht verfügbar.')
   if(typeof value.apiKey!=='string'||value.apiKey.length>1024||/[\r\n]/.test(value.apiKey))throw Error('Zugangsdaten prüfen.')
   d.secret=this.secrets.encryptString(d.auth==='digest'||isDuet(d.type)?value.apiKey:value.apiKey.trim()).toString('base64')
  }
  if(prior){
   this.links.get(d.id)?.close();this.links.delete(d.id)
   this.data[this.data.indexOf(prior)]=d
  }else this.data.push(d)
  this.persist();this.start(d);return {id:d.id,list:this.list()}
 }
 remove(id){
  const d=this.get(id)
  const before=this.data
  this.data=before.filter(item=>item!==d)
  try{this.persist()}catch(error){this.data=before;throw error}
  this.links.get(id)?.close();this.links.delete(id)
  if(d.type==='acbridge'){
   let refresh
   try{refresh=this.key(d)}catch{}
   return revoke(d.host,refresh).then(revoked=>({list:this.list(),revoked}))
  }
  return this.list()
 }
 history(id){const link=this.link(id);if(!link.history)throw Error('Der Drucker stellt keinen Verlauf zum Abrufen bereit.');return link.history()}
 files(args){
  const link=this.link(args.id),config=link.config
  if(isDuet(config.type))return link.files(args)
  if(['anycubic','acbridge'].includes(config.type))throw Error('Dateien direkt am Anycubic verwalten.')
  if(config.type==='bambu')throw Error('Dateien auf der Speicherkarte am Bambu-Drucker verwalten.')
  if(config.type==='elegoo')throw Error('Den Dateispeicher am Centauri Carbon aufrufen.')
  const key=()=>this.key(config)
  return deviceFiles(link,args,endpoint=>request(config,endpoint,{},key(),15000),key)
 }
 readyForRecording(id){
  const d=this.get(id)
  return this.cameraFresh(id)&&(d.type==='storage'||this.links.get(id)?.isFresh()===true)
 }
 cameraFresh(id){
  const d=this.get(id)
  const age=Date.now()-(this.cameraSeen.get(d)||0)
  return d.enabled&&!!d.cameraPath&&age>=0&&age<(d.cameraMode==='snap'?d.cameraRate*1000:0)+18000
 }
 async camera(id,signal){
  const d=this.get(id)
  if(!d.enabled||!d.cameraPath)throw Error('Keine Kamera eingerichtet.')
  if(d.type==='acbridge'){
   const link=this.link(id),{mime,bytes}=await link.camera(signal)
   if(this.get(id)!==d||this.link(id)!==link||signal?.aborted)throw Error('Geräteverbindung geändert.')
   this.cameraSeen.set(d,Date.now())
   return new Response(bytes,{headers:{'Content-Type':mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
  }
  if(d.type==='bambu'){
   const bytes=await bambuCamera(d,()=>{
    if(this.get(id)!==d||signal?.aborted)throw Error('Geräteverbindung geändert.')
    return this.key(d)
   },signal)
   if(this.get(id)!==d||signal?.aborted)throw Error('Geräteverbindung geändert.')
   this.cameraSeen.set(d,Date.now())
   return new Response(bytes,{headers:{'Content-Type':'image/jpeg','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
  }
  const host=d.type==='storage'||isDuet(d.type)?d.cameraIp:d.ip
  if(!local(host))throw Error('Kameraadresse im Heimnetz prüfen.')
  const source='http://'+host+':'+d.cameraPort+d.cameraPath
  const ctrl=new AbortController()
  const timer=setTimeout(()=>ctrl.abort(),9000)
  try{
   const options={signal:signal?AbortSignal.any([ctrl.signal,signal]):ctrl.signal,redirect:'error',headers:{Accept:'multipart/x-mixed-replace, image/jpeg, image/png'}}
   const snap=d.type==='prusalink'&&d.port===d.cameraPort&&/^\/api\/v1\/cameras\/(?:[A-Za-z0-9_-]+\/)?snap$/.test(d.cameraPath)
   const result=snap?await fetchPrusa(d,d.cameraPath,options,this.key(d)):await fetch(source,options)
   const mime=result.headers.get('content-type')||''
   if(!result.ok||! /^(multipart\/x-mixed-replace|image\/(?:jpeg|png))(?:[;\s]|$)/i.test(mime)){
    ctrl.abort();throw Error('Kein kompatibles Kamerabild.')
   }
   if(!result.body)throw Error('Kein Kamerabild empfangen.')
   const seen=this.cameraSeen
   const monitored=result.body.pipeThrough(new TransformStream({transform(chunk,controller){
    if(chunk.byteLength)seen.set(d,Date.now())
    controller.enqueue(chunk)
   }}))
   return new Response(monitored,{headers:{'Content-Type':mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
  }finally{clearTimeout(timer)}
 }
 close(){for(let c of this.links.values())c.close();this.links.clear()}
}
module.exports={request,DeviceHub,HttpDevice,Creality,parseK1,parseK1history,parseMoon,parseOcto,local,deviceConfig,display,boxes,allowed,crealityCommand,upload,uploadName}

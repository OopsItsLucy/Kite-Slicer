'use strict'
// Wire fields and state numbers follow the public Elegoo Link CC adapter.
// Keep hardware IDs and raw messages in the main process. The renderer gets
// a small projection, never a remote URL, an instruction or an access token.
const {createHash}=require('node:crypto')
const {carbonModel}=require('./elegoo-lan-profile.mjs')
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max
const number=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max?v:null
const text=(v,max=100)=>typeof v==='string'?v.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,max):''
const name=v=>text(typeof v==='string'?v.split(/[\\/]/).at(-1):'',180)
const color=v=>typeof v==='string'&&/^#?[0-9a-f]{6}$/i.test(v)?'#'+v.slice(-6).toUpperCase():null
const digest=value=>createHash('sha256').update(value).digest('hex').slice(0,24)
const unsupported=()=>Error('Nur der ursprüngliche Elegoo Centauri Carbon unterstützt diese Verbindung. Modell und Adresse prüfen.')
function attributes(value){
 if(!record(value)||typeof value.MachineName!=='string'||value.MachineName.length>80||
   !/^(?:ELEGOO[ _-]*)?Centauri[ _-]*Carbon$/i.test(value.MachineName.trim()))throw unsupported()
 const id=value.MainboardID
 const board=typeof id==='string'&&/^[a-zA-Z0-9_-]{4,96}$/.test(id)&&!/^(?:[0-]+|[f-]+|none|null|unknown|undefined)$/i.test(id)?id:''
 const version=value.FirmwareVersion
 const valid=typeof version==='string'&&version.length<=50&&version.match(/^v?(\d{1,3})\.(\d{1,3})(?:\.\d{1,6}){0,3}(?:[-_+ ][\w.-]+)?$/i)
 const firmware=valid?version:''
 const supported=!!valid&&+valid[1]>0
 return {board,firmware,supported,canvas:supported&&(+valid[1]>1||+valid[2]>1)}
}
const activities={
 1:'Referenzfahrt',5:'Pausiert gleich',6:'Pausiert',7:'Druck wird beendet',8:'Abgebrochen',9:'Fertig',
 10:'Datei wird geprüft',11:'Gerät wird geprüft',12:'Wird fortgesetzt',13:'Druckt',14:'Druckfehler',
 15:'Nivelliert',16:'Heizt auf',17:'Resonanztest',18:'Druck beginnt',19:'Nivellierung beendet',
 20:'Aufheizen beendet',21:'Referenzfahrt beendet',22:'Resonanztest beendet'
}
const functions={2:'Dateiübertragung',4:'Selbsttest',5:'Nivellierung',6:'Resonanztest',7:'Beschäftigt',8:'Dateiprüfung',9:'Referenzfahrt',10:'Filament wird entladen',11:'PID-Prüfung'}
const terminal={8:'cancelled',9:'finished',14:'failed'}
function activity(frames,job){
 if(!Array.isArray(frames)||!frames.length||frames.length>12||!frames.every(x=>integer(x,0,11)&&x!==3))return null
 const first=frames[0]===2&&frames.length>1?frames[1]:frames[0]
 if(frames.some(x=>x!==first&&x!==2))return null
 const sub=job?.Status
 const transfer=frames.includes(2)
 if(first===1){
  if(sub!==0&&(!Number.isInteger(sub)||!Object.hasOwn(activities,sub)))return null
  return {state:terminal[sub]||(sub===6?'paused':'printing'),phase:activities[sub]||'Druckt',writing:false}
 }
 if(first===0||first===2){
  if(sub!==undefined&&sub!==0){
   if(Number.isInteger(sub)&&terminal[sub])return {state:terminal[sub],phase:activities[sub],writing:false}
   return null
  }
  return transfer?{state:'busy',phase:functions[2],writing:true}:{state:'idle',phase:'Bereit',writing:false}
 }
 return {state:'busy',phase:functions[first],writing:first===8&&(!job||sub===0)}
}
function task(job,board){
 const raw=job?.TaskId
 const id=typeof raw==='string'?text(raw,128):Number.isSafeInteger(raw)?String(raw):''
 return id&&id!=='0'?'cc-'+digest(board+'\n'+id):''
}
function track(status,job,previous,board,now){
 const id=task(job,board)
 const old=previous?.jobId&&previous.active&&(!id||id===previous.jobId)&&
  (!status.file||!previous.file||status.file===previous.file)
 if(!status.active){
  // Idle alone is not proof of a successful print.
  if(old&&['finished','failed','cancelled','idle'].includes(status.state)){
   status.jobId=previous.jobId
   status.start=previous.start
   status.file=status.file||previous.file
   status.elapsed=Math.max(status.elapsed,previous.elapsed)
  }
  return
 }
 const ongoing=old&&(!status.elapsed||status.elapsed>=previous.elapsed-2)
 status.start=ongoing?previous.start:Math.max(1,Math.floor(now/1000)-status.elapsed)
 status.jobId=ongoing?previous.jobId:id||'cc-'+digest(board+'\n'+status.file+'\n'+status.start)
}
function readStatus(value,identity,now,previous){
 if(!record(value)||!Object.hasOwn(value,'CurrentStatus'))return null
 if(value.PrintInfo!=null&&!record(value.PrintInfo))return null
 const j=value.PrintInfo||{}
 const activityRow=activity(value.CurrentStatus,j)
 const {state,phase,writing}=activityRow||{state:'unknown',phase:'Unklarer Gerätestatus',writing:false}
 const active=state==='printing'||state==='paused'
 const job=active||['finished','failed','cancelled'].includes(state)
 const elapsed=job?number(j.CurrentTicks,0,31536000):null
 const total=job?number(j.TotalTicks,0,31536000):null
 const layers=job&&integer(j.TotalLayer,0,10000000)?j.TotalLayer:0
 const fields={
  state,active,phase,busy:state==='busy',blocked:state==='unknown'||state==='failed',
  percent:state==='finished'?100:job?number(j.Progress,0,100)??0:0,
  layer:job&&integer(j.CurrentLayer,0,layers||10000000)?j.CurrentLayer:0,layers,
  elapsed:Math.floor(elapsed||0),left:active&&elapsed!=null&&total>elapsed?Math.floor(total-elapsed):0,
  file:job?name(j.Filename):'',model:carbonModel,firmware:identity.firmware,
  nozzle:number(value.TempOfNozzle,-50,600),bed:number(value.TempOfHotbed,-50,250),
  targetNozzle:number(value.TempTargetNozzle,0,600),targetBed:number(value.TempTargetHotbed,0,250),
  chamber:number(value.TempOfBox,-50,200),fan:number(value.CurrentFanSpeed?.ModelFan,0,100),
  speedPercent:job?number(j.PrintSpeedPct,0,1000):null,mm:null,flow:null,cfs:false,
  online:true,seen:now
 }
 track(fields,j,previous,identity.board,now)
 return {fields,writing}
}
function readTray(t,box,selected){
 if(!record(t)||!integer(t.tray_id,1,4)||!integer(t.status,0,2))return null
 const slot=t.tray_id,loaded=t.status>0
 const low=number(t.min_nozzle_temp,100,500),high=number(t.max_nozzle_temp,100,500)
 if(high!=null&&low!=null&&high<low)return null
 const row={
  slot,key:'canvas.'+box+'.'+slot,box,index:slot-1,external:false,
  loaded,selected:loaded&&slot===selected&&t.status===2,preloaded:t.status===1,
  type:loaded?text(t.filament_type,32):'',name:loaded?text(t.filament_name,80):'',
  vendor:loaded?text(t.brand,50):'',color:loaded?color(t.filament_color):null,
  low:loaded?low:null,high:loaded?high:null,reported:null,tagged:false
 }
 return Object.freeze(row)
}
function readCanvas(answer){
 if(!record(answer)||answer.Ack!==0||!Array.isArray(answer.canvas_list)||answer.canvas_list.length>4)return null
 const rows=answer.canvas_list
 if(rows.some(c=>!record(c)||!integer(c.canvas_id,0,4)||![true,false,1,0].includes(c.connected)))return null
 if(new Set(rows.map(c=>c.canvas_id)).size!==rows.length)return null
 const present=rows.filter(c=>c.connected)
 if(present.length===0)return {connected:false,slots:[]}
 if(present.length!==1)return null
 const group=present[0],id=group.canvas_id
 if(!Array.isArray(group.tray_list)||group.tray_list.length>4)return null
 const current=answer.active_tray_id??0
 if(!integer(current,0,4)||current>0&&answer.active_canvas_id!==id)return null
 const trays=group.tray_list.map(t=>readTray(t,id,current))
 if(trays.some(t=>!t)||new Set(trays.map(t=>t.slot)).size!==trays.length)return null
 const slots=Object.freeze(trays.sort((a,b)=>a.slot-b.slot))
 const active=slots.find(t=>t.selected)
 return {
  connected:true,slots,slot:active?.slot??null,slotKey:active?.key??null,
  signature:digest(JSON.stringify([id,slots,answer.auto_refill===true]))
 }
}
function canvasView(identity,canvas){
 let note
 if(!identity?.canvas)note='Für CANVAS ist eine neuere, unterstützte Firmware erforderlich.'
 else if(!canvas)note='Keine aktuelle CANVAS-Meldung. Mehrfarbversand gesperrt.'
 else if(!canvas.connected)note='Kein CANVAS verbunden. Eine einzelne externe Rolle verwenden.'
 else if(!canvas.slots.length)note='CANVAS verbunden. Es liegen keine Angaben zu den Plätzen vor.'
 else if(canvas.slots.some(t=>t.loaded&&(!t.type||!t.color)))note='CANVAS verbunden. Material oder Farbe einzelner Plätze ist noch unbekannt.'
 else {
  const n=canvas.slots.filter(t=>t.loaded).length
  note='CANVAS meldet '+(n===1?'einen belegten Platz':n+' belegte Plätze')+'. Verbrauch von Hand buchen.'
 }
 return {canvas:!!canvas?.connected,canvasNote:note,slots:canvas?.slots||[],slot:canvas?.slot??null,slotKey:canvas?.slotKey??null}
}
module.exports={record,attributes,readStatus,readCanvas,canvasView}

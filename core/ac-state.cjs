'use strict'
const {machine,modelOf,clean,digest}=require('./ac-printers.cjs')
const {insist}=require('./ac-host.cjs')

const numeric=(s,hi=1e7)=>{
 if(!['number','string'].includes(typeof s)||!/^\d+(?:\.\d+)?$/.test(String(s).trim()))return null
 const v=Number(s)
 return Number.isFinite(v)&&v>=0&&v<=hi?v:null
}
const known=x=>typeof x==='string'&&x.length>0&&!['unknown','unavailable'].includes(x)
const fieldNames=new Set(['model','machine_type','device_status_code','is_printing_code','print_status_code','created_timestamp','finished_timestamp','restored'])
const attrs=a=>Object.fromEntries(Object.entries(a||{}).filter(([k,v])=>fieldNames.has(k)&&['string','number','boolean'].includes(typeof v)))
const validTime=(time,now)=>Number.isFinite(time)&&now-time<150000&&time-now<=5000
const activeStates=['printing','paused','checking','preheating','leveling','downloading','slicing']
const validButton=x=>typeof x==='string'&&x!=='unavailable'

// Partial entity events from Home Assistant only include changed fields.
// Keep no device identifiers, URLs or unrelated attributes in the cache.
class PrinterState{
 constructor(peer){
  this.peer=peer
  this.ids=new Map(Object.entries(peer.fields).map(([key,id])=>[id,key]))
  this.values=Object.create(null)
 }
 merge(event){
  const values=this.values
  for(const id of event?.r||[]){const key=this.ids.get(id);if(key)delete values[key]}
  for(const [id,p] of Object.entries(event?.a||{})){
   const key=this.ids.get(id)
   if(key)values[key]={s:p?.s,a:attrs(p?.a),time:Number(p?.lu||p?.lc)*1000}
  }
  for(const [id,delta] of Object.entries(event?.c||{})){
   const key=this.ids.get(id)
   if(!key||!values[key])continue
   const add=delta['+']||{},old=values[key]
   const a={...old.a,...attrs(add.a)}
   for(const name of delta['-']?.a||[])delete a[name]
   values[key]={s:add.s??old.s,a,time:Number(add.lu||add.lc)*1000||old.time}
  }
 }
 // The status entity may have the same value for hours. Verify HA's
 // last_reported time over REST instead of treating a socket ping as proof.
 accept(id,response){
  const key=this.ids.get(id)
  insist(key&&response?.entity_id===id&&typeof response.state==='string','stale')
  const time=Date.parse(response.last_reported||response.last_updated)
  insist(Number.isFinite(time)&&(key!=='current_status'||validTime(time,Date.now())),'stale')
  const value={s:response.state,a:attrs(response.attributes),time}
  const prior=this.values[key]
  // A concurrent state change must win over the older REST response.
  if(prior?.time>time){
   insist(prior&&prior.s===value.s&&JSON.stringify(prior.a)===JSON.stringify(value.a),'stale')
   return
  }
  this.values[key]=value
 }
 read(now=Date.now()){
  const {peer,values:v}=this
  const get=key=>v[key]?.s
  const number=(key,max)=>numeric(get(key),max)
  const sw=k=>!peer.fields[k]||get(k)==='off'
  const current=v.current_status,fields=current?.a||{}
  const identity=machine(fields.machine_type)
  const reported=modelOf(fields.model)
  const matches=identity===peer.model&&(!reported||reported===peer.model)
  const fresh=validTime(current?.time,now)&&!fields.restored
  const online=matches&&fresh&&get('printer_online')==='on'&&numeric(fields.device_status_code)===1&&known(current.s)
  const std={seen:now,model:peer.model,firmware:peer.firmware,slots:[],canUpload:false,canList:false}
  if(!online)return {...std,online:false,state:'offline',active:false,readOnly:true,blocked:true,canStart:false,
   error:!matches&&current?'Anycubic-Modell und Verbindung prüfen.':!fresh?'Auf aktuellen Druckerstatus warten.':'Drucker in der Anycubic Cloud offline.'}
  const phase=get('job_state')
  const print=numeric(fields.print_status_code),activity=numeric(fields.is_printing_code)
  const working=activity===2&&current.s==='busy'
  const paused=phase==='paused'||get('job_is_paused')==='on'
  const running=activeStates.includes(phase)||get('job_in_progress')==='on'||paused||[1,4,5,6,7,9].includes(print)
  const idle=activity===1&&current.s==='available'&&!running&&(!peer.fields.is_available||get('is_available')==='on')&&
   sw('is_busy')&&sw('job_is_paused')&&sw('job_in_progress')&&(!('print_status_code' in fields)||[0,2,3].includes(print))
  const active=working&&running
  const state=active?(paused?'paused':'printing'):idle?'idle':'busy'
  const name=known(get('job_name'))?clean(get('job_name'),200).split(/[\\/]/).at(-1):''
  const created=numeric(v.job_name?.a.created_timestamp,1e14)
  const start=created>1e11?Math.floor(created/1000):created
  const jobId=name&&start&&start*1000<=now+5000?'ha-'+digest(peer.fingerprint,name,start).slice(0,32):''
  const canAct=!!(active&&peer.button&&print===1&&jobId&&!numeric(v.job_name?.a.finished_timestamp,1e14)&&
   sw('job_complete')&&sw('job_failed')&&
   (paused?phase==='paused'&&get('job_is_paused')==='on':phase==='printing'&&get('job_in_progress')==='on'&&sw('job_is_paused')))
  const controls=['pause','resume','cancel'].filter(k=>canAct&&validButton(get(k+'_print'))&&
    (k==='cancel'||k==='resume'&&paused||k==='pause'&&!paused))
  const nozzleDiameter=number('nozzle_diameter',2)
  const badDiameter=known(get('nozzle_diameter'))&&!(nozzleDiameter>0)
  const canStart=idle&&peer.start&&!badDiameter&&/^Anycubic Kobra 2 (Pro|Plus|Max)$/.test(peer.model)
  return {...std,online,state,active,canStart,controls,blocked:active?!controls.length:!idle,busy:!active&&!idle,
   readOnly:!canStart&&!controls.length,nozzleDiameter,
   startIssue:!idle?'Druckerstatus und Druckplatte prüfen.':badDiameter?'Düsendurchmesser prüfen.':
     !canStart?'Direktstart erfordert einen Kobra 2 Pro, Plus oder Max und die passende Druckaktion in Home Assistant.':'',
   file:name,jobId,start:start||null,elapsed:(number('job_time_elapsed')||0)*60,left:(number('job_time_remaining')||0)*60,
   percent:number('job_progress',100)??0,layer:number('job_current_layer'),layers:number('job_total_layers'),
   nozzle:number('curr_nozzle_temp',600),bed:number('curr_hotbed_temp',250),targetNozzle:number('target_nozzle_temp',600),
   targetBed:number('target_hotbed_temp',250),fan:number('fan_speed_pct',100),speedPercent:number('print_speed_pct',100)}
 }
}
module.exports={PrinterState,validTime}

'use strict'
const {createHash}=require('node:crypto')
const {dualBambu}=require('./print-capability.mjs')
const {BambuError,bambuModel}=require('./bambu-transport.cjs')
const {BambuAms,number,integer,label,record,fresh}=require('./bambu-ams.cjs')

const states={RUNNING:'printing',PAUSE:'paused',IDLE:'idle',FAILED:'failed',FINISH:'finished',
 CANCELLED:'cancelled',CANCELED:'cancelled',INIT:'busy',PREPARE:'busy',SLICING:'busy'}
const own=(v,key)=>Object.hasOwn(v,key)
const active=state=>state==='printing'||state==='paused'
const terminal=state=>['failed','finished','cancelled'].includes(state)
const pathname=v=>label(v,1024).split(/[\\/]/).at(-1).slice(0,200).trim()
const id=value=>typeof value==='string'&&/^[a-zA-Z0-9._-]{1,64}$/.test(value)&&!/^(?:0+|-1)$/.test(value)?
 value:Number.isSafeInteger(value)&&value>0?String(value):''
const digest=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0,24)
const mismatch=()=>new BambuError('Die Gerätekennung passt nicht zum Bambu-Drucker. Adresse und Seriennummer prüfen.',true)
const badStatus=()=>new BambuError('Der Bambu-Drucker meldet keinen gültigen Druckstatus.')
const frameKeys=('gcode_state gcode_file subtask_name gcode_start_time task_id subtask_id plate_idx mc_percent mc_remaining_time '+
 'nozzle_diameter sdcard layer_num total_layer_num print_error hms nozzle_temper nozzle_target_temper bed_temper bed_target_temper '+
 'chamber_temper cooling_fan_speed spd_mag ams vt_tray vir_slot device fun flag3 '+
 'stg_cur stage print_type hw_switch_state home_flag').split(' ')

// Missing/ambiguous capability data is display-only, as is a printer that
// requires signed commands. A delta may revoke permission but cannot grant it.
function allowsControl(p){
 let known=false
 if(own(p,'fun')&&p.fun!==''){
  if(typeof p.fun!=='string'||!/^[a-f\d]{1,64}$/i.test(p.fun))return false
  if(parseInt(p.fun.slice(-8),16)&0x20000000)return false
  known=true
 }
 if(own(p,'flag3')){
  if(!Number.isInteger(p.flag3)||p.flag3<0||p.flag3>0xffffffff||p.flag3&0x10)return false
  if(p.flag3&0x10000)known=true
 }
 return known
}
function temperatures(p,v,dual){
 for(const [key,name,lo,hi] of [
  ['nozzle_temper','nozzle',-50,600],['nozzle_target_temper','targetNozzle',0,600],
  ['bed_temper','bed',-50,250],['bed_target_temper','targetBed',0,250],['chamber_temper','chamber',0.1,200]
 ])if(own(p,key))v[name]=number(p[key],lo,hi)
 const head=p.device?.extruder?.info
 if(Array.isArray(head)&&(head.length>(dual?2:1)||head.some((e,i)=>e?.id!==i)))throw mismatch()
 const unpack=(raw,key,target,high)=>{
  if(raw===undefined)return
  const packed=integer(raw,0,0xffffffff)
  v[key]=packed===null?null:number(packed&65535,0,high)
  if(target)v[target]=packed===null?null:number(packed>>>16,0,high)
 }
 unpack(head?.[0]?.temp,'nozzle','targetNozzle',600)
 unpack(p.device?.bed?.info?.temp??p.device?.bed_temp,'bed','targetBed',250)
 unpack(p.device?.ctc?.info?.temp,'chamber',null,200)
}
function jobData(p,previous,seconds){
 const job={...previous}
 if(own(p,'gcode_start_time'))job.epoch=integer(p.gcode_start_time,Math.max(1,seconds-31*86400),seconds)
 if(own(p,'task_id'))job.task=id(p.task_id)
 if(own(p,'subtask_id'))job.subtask=id(p.subtask_id)
 if(own(p,'plate_idx'))job.plate=integer(p.plate_idx,0,10000)
 if(own(p,'gcode_file'))job.gcode=pathname(p.gcode_file)
 if(own(p,'subtask_name'))job.name=pathname(p.subtask_name)
 return job
}
function jobChanged(job,old){
 return ['epoch','task','subtask','gcode','name','plate'].some(k=>
  job[k]!=null&&job[k]!==''&&old[k]!=null&&old[k]!==''&&job[k]!==old[k])
}
function track(fields,prev,job,old,serial,now){
 const seconds=Math.max(1,Math.floor(now/1000))
 const same=prev?.jobId&&!jobChanged(job,old)
 const running=same&&prev.active
 const ending=same&&!fields.active&&(terminal(fields.state)||prev.active&&fields.state==='idle')
 fields.file=job.name||job.gcode||''
 fields.elapsed=0
 if(fields.active){
  fields.start=job.epoch||(running?prev.start:seconds)
  fields.startEstimated=!job.epoch&&(!running||prev.startEstimated)
  fields.jobId=running?prev.jobId:'bambu-'+digest([serial,job.epoch||now,job.task,job.subtask,job.plate,job.gcode,job.name])
  fields.elapsed=Math.max(0,seconds-fields.start)
 }else if(ending){
  fields.jobId=prev.jobId
  fields.start=prev.start
  fields.startEstimated=prev.startEstimated
  fields.file||=prev.file
  fields.elapsed=prev.active?Math.max(prev.elapsed,seconds-prev.start):prev.elapsed
 }
}
class BambuStatus{
 constructor(target){
  this.model=bambuModel(target.profile)
  this.serial=target.serial
  this.ams=new BambuAms()
  this.firmware=''
  this.values={}
  this.job={}
  this.permitted=false
  this.revision=0
 }
 version(info){
  if(!record(info)||info.command!=='get_version'||!Array.isArray(info.module))return
  if(info.module.length>128)throw mismatch()
  for(const entry of info.module){
   if(entry?.name!=='ota')continue
   if(entry.sn!=null&&entry.sn!==''&&
      (typeof entry.sn!=='string'||entry.sn.toUpperCase()!==this.serial))throw mismatch()
   const version=label(entry.sw_ver,40)
   if(/^\d{1,3}(?:\.\d{1,5}){2,4}(?:[-_][a-z\d.-]+)?$/i.test(version))this.firmware=version
  }
 }
 update(p,now){
  if(!record(p)||p.command!=='push_status')return null
  if(own(p,'msg')&&![0,1].includes(p.msg))throw badStatus()
  const full=p.msg===0||p.msg===undefined&&own(p,'gcode_state')
  if(!full&&!this.fields)return null
  if(full&&!own(p,'gcode_state'))throw badStatus()
  if(!frameKeys.some(key=>own(p,key)))return null
  const prev=this.fields
  if(full){
   this.snapshotAt=now
   this.permitted=allowsControl(p)
   this.values={}
  }else if((own(p,'fun')||own(p,'flag3'))&&!allowsControl(p))this.permitted=false
  const v=this.values
  if(own(p,'gcode_state')){
   if(p.gcode_state==='OFFLINE')throw badStatus()
   this.stateAt=now
   v.state=typeof p.gcode_state==='string'&&own(states,p.gcode_state)?states[p.gcode_state]:'unknown'
  }
  if(own(p,'print_type'))v.printType=label(p.print_type,24).toLowerCase()
  if(own(p,'stg_cur')||own(p,'stage'))v.stage=integer(p.stg_cur??p.stage?._id,0,255)
  const seconds=Math.floor(now/1000)
  const newJob=active(v.state)&&!prev?.active
  let job=jobData(p,newJob||full?{}:this.job,seconds)
  const replaced=prev?.active&&active(v.state)&&jobChanged(job,this.job)
  if(replaced&&!full)job=jobData(p,{},seconds)
  if(newJob||replaced){
   this.cancelled=false
   v.percent=v.layer=v.layers=v.left=0
  }
  if(own(p,'nozzle_diameter'))v.nozzleDiameter=number(p.nozzle_diameter,0.1,2)
  if(own(p,'sdcard'))v.noCard=p.sdcard===false||p.sdcard===0
  if(own(p,'print_error'))v.error=integer(p.print_error,0,0xffffffff)
  if(own(p,'hms'))v.alert=!Array.isArray(p.hms)||p.hms.length>0
  if(v.error===50348044)this.cancelled=true
  if(own(p,'mc_percent'))v.percent=number(p.mc_percent,0,100)
  if(own(p,'mc_remaining_time'))v.left=(number(p.mc_remaining_time,0,525600)??0)*60
  if(own(p,'layer_num'))v.layer=integer(p.layer_num,0,10000000)
  if(own(p,'total_layer_num'))v.layers=integer(p.total_layer_num,0,10000000)
  if(own(p,'spd_mag'))v.speedPercent=number(p.spd_mag,0,1000)
  if(own(p,'cooling_fan_speed')){
   const fan=integer(p.cooling_fan_speed,0,15)
   v.fan=fan===null?null:Math.round(fan*100/15)
  }
  const dual=dualBambu('Bambu Lab '+this.model)
  temperatures(p,v,dual)
  this.ams.update(p,now,full)
  const stopped=this.cancelled&&(v.state==='failed'||prev?.active&&v.state==='idle')
  const state=v.printType==='system'&&active(v.state)?'busy':stopped?'cancelled':v.state
  const identified=!!(job.epoch||job.task||job.subtask||job.gcode||job.name)
  const readOnly=dual||!this.permitted||!fresh(this.snapshotAt,now,35000)
  const attention=!!(v.alert||v.error&&v.error!==50348044)
  const printing=active(state)
  // Never resume an intervention, runout or calibration as a user pause.
  const printingStage=v.stage===undefined||v.stage===(state==='paused'?16:0)
  const printJob=v.printType===undefined||v.printType==='local'||v.printType==='cloud'
  const blocked=attention||state==='unknown'||printing&&(readOnly||!identified||v.error!==0||!printingStage||!printJob)
  const fields={
   online:true,seen:now,model:'Bambu Lab '+this.model,firmware:this.firmware,state,active:printing,busy:state==='busy',
   nozzleDiameter:v.nozzleDiameter,canStart:!readOnly&&!attention&&v.error===0&&!v.noCard&&['idle','finished'].includes(state),noCard:v.noCard===true,
   readOnly,blocked,attention,error:v.error===50348044?0:v.error??0,canUpload:false,canList:false,
   percent:state==='finished'?100:printing||terminal(state)?v.percent??0:0,left:printing?v.left??0:0,
   layer:v.layers&&v.layer>v.layers?0:v.layer??0,layers:v.layers??0,mm:null,flow:null,speed:null,
   nozzle:v.nozzle??null,bed:v.bed??null,targetNozzle:v.targetNozzle??null,targetBed:v.targetBed??null,
   chamber:/^(X|H2|P2)/.test(this.model)?v.chamber??null:null,fan:v.fan??null,speedPercent:v.speedPercent??null,
   ...this.ams.view(now)
  }
  track(fields,prev,job,this.job,this.serial,now)
  const mark=JSON.stringify([state,fields.jobId,blocked,readOnly,fields.file,job.epoch,job.task,job.subtask,job.plate,job.gcode])
  if(mark!==this.mark)this.revision++
  this.mark=mark
  this.job=job
  return this.fields=Object.freeze(fields)
 }
}
module.exports={BambuStatus}

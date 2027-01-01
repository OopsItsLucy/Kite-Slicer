'use strict'
const {plain,sameModel,problem,changed}=require('./kobra-transport.cjs')
const text=(v,n=60)=>typeof v==='string'?v.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,n):''
const number=(x,max=1e9)=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=max?x:null
const rgb=a=>Array.isArray(a)&&[3,4].includes(a.length)&&a.every(x=>Number.isInteger(x)&&x>=0&&x<=255)?
 '#'+Buffer.from(a.slice(0,3)).toString('hex').toUpperCase():null
function readAce(data,now){
 if(!Array.isArray(data?.multi_color_box)||data.multi_color_box.length>5)return {ace:false,slots:[],boxSeen:0}
 const slots=[],ids=new Set()
 for(const box of data.multi_color_box){
  if(!Number.isInteger(box?.id)||box.id<0||box.id>3||!Array.isArray(box.slots))continue
  for(const slot of box.slots.slice(0,4)){
   const index=slot?.index
   if(!Number.isInteger(index)||index<0||index>3)continue
   const n=box.id*4+index+1
   if(ids.has(n))return {ace:false,slots:[],boxSeen:0}
   ids.add(n)
   const type=text(slot.type,24),color=rgb(slot.color)
   const loaded=!!type&&!!color&&slot.edit_status!==2&&[1,2,3,4,5].includes(slot.status)
   slots.push({box:box.id,index,key:'ace.'+box.id+'.'+index,slot:n,external:false,
    selected:loaded&&(slot.status===5||index===box.loaded_slot),loaded,type,name:text(slot.name)||type,
    color,humidity:null,temperature:number(box.temp,120),reported:null})
  }
 }
 const selected=slots.filter(s=>s.selected)
 return {ace:slots.length>0,slots:slots.sort((a,b)=>a.slot-b.slot),boxSeen:now,
  slot:selected.length===1?selected[0].slot:null,slotKey:selected.length===1?selected[0].key:null}
}
function report(device,data,prior={},now=Date.now()){
 if(!plain(data)||data.ip&&data.ip!==device.ip||data.model&&!sameModel(data.model,device.model))throw problem(changed)
 const p=plain(data.project)?data.project:null
 const free=data.state==='free'&&data.project===null
 const active=!!p&&![2,3].includes(p.print_status)
 const finished=!!p&&p.print_status===2
 const state=free?'idle':active?(p.pause===1||p.state==='paused'?'paused':'printing'):finished?'finished':p?.print_status===3?'cancelled':'busy'
 const busy=!free&&!active
 const issue=Boolean(data.error||data.fault||data.error_code||p?.error_code)
 const name=text(p?.filename,520).split(/[\\/]/).at(-1)
 const elapsed=(number(p?.print_time)??0)*60
 const same=active&&prior.active&&prior.file===name&&prior.requestId===p.task_id
 const start=same?prior.start:Math.max(1,Math.floor(now/1000)-elapsed)
 const id=typeof p?.task_id==='number'||typeof p?.task_id==='string'?String(p.task_id):''
 const hasControl=active&&/^-?\d{1,22}$/.test(id)&&!!name&&!issue
 const temp=data.temp
 return {online:true,seen:now,model:device.model,firmware:text(data.version),state,busy,active,
  canStart:free&&!issue,canUpload:free&&!issue,canList:false,readOnly:false,attention:issue,
  uploadIssue:free&&!issue?'':'Der Anycubic ist beschäftigt oder meldet einen Fehler.',
  startIssue:'Aktuellen Auftrag und Meldungen am Anycubic prüfen.',
  blocked:issue||busy||active&&!hasControl,file:name||'',elapsed,percent:number(p?.progress,100)??0,
  jobId:active?'ac-'+start+'-'+id:prior.jobId,start:active?start:prior.start,requestId:p?.task_id,
  left:(number(p?.remain_time)??0)*60,layer:number(p?.curr_layer),layers:number(p?.total_layers),mm:number(p?.supplies_usage),
  bed:number(temp?.curr_hotbed_temp,250),nozzle:number(temp?.curr_nozzle_temp,600),
  chamber:number(temp?.curr_chamber_temp,150)||null,fan:number(data.fan_speed_pct,100),
  targetBed:number(temp?.target_hotbed_temp,250),targetNozzle:number(temp?.target_nozzle_temp,600)}
}
const asRgb=hex=>Array.from(Buffer.from(hex.slice(1),'hex'))
function startData(filename,mapping,calibrate){
 if(typeof filename!=='string'||filename.includes('..')||!/^[A-Za-z0-9_-][A-Za-z0-9_.-]{1,78}\.gcode$/.test(filename))throw problem('Dateiname ungültig.')
 const ams_box_mapping=mapping.map(m=>({paint_index:m.tool,ams_index:m.channel,
  paint_color:asRgb(m.from),ams_color:asRgb(m.to),material_type:m.type}))
 return {taskid:'-1',filename,filepath:'/',filetype:1,file_key:'',file_name:'',project_type:1,
  task_settings:{ai_detect:0,camera_timelapse:0,...(calibrate?{auto_leveling:1}:{})},
  ams_settings:{use_ams:mapping.length>0,ams_box_mapping}}
}
module.exports={readAce,report,startData}

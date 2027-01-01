'use strict'
// Simulated Duet protocols. No listener, device request, or system secret.
const {createHash}=require('node:crypto')
const {DuetLan}=require('../core/duet-lan.cjs')
const {duetTemplate}=require('../core/duet-profile.mjs')
const key='Synthetic-session_23'
const uid='EXAMPLE-TEST-DUET-3512'
const ip='192.168.144.135'
const dir='0:/gcodes'
const name='Workpiece-1234abcd.gcode'
const data=(value,status=200,headers={})=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json',...headers}})
function profile(delta=false){
 const id=delta?'SeeMeCNC/SeeMeCNC Artemis 0.4 nozzle':'CONSTRUCT3D/Construct 1 0.4 nozzle'
 const source=duetTemplate(id)
 return {...source,source:'orca',firmware:'reprapfirmware',cap:1,nozzles:[source.nozzle]}
}
function machine(e=profile()){
 return {
  boards:[{name:'Duet 3 MB6HC',shortName:'MB6HC',uniqueId:uid,firmwareVersion:'3.6.1'}],
  sbc:{dsf:{version:'3.6.2'}},
  state:{status:'idle',machineMode:'FFF',upTime:7200,currentTool:0,messageBox:null},
  directories:{gCodes:dir+'/'},
  volumes:[{mounted:true,freeSpace:1024**3}],
  move:{
   axes:['X','Y','Z'].map((letter,i)=>({letter,min:[e.minX,e.minY,0][i],max:[e.maxX,e.maxY,e.H][i],visible:true})),
   kinematics:e.circle?{name:'delta',printRadius:e.W/2,homedHeight:e.H+5}:{name:'coreXY'},speedFactor:1.2
  },
  tools:[{number:0,extruders:[0],heaters:[1],fans:[0],offsets:[0,0,0]}],
  heat:{heaters:[
   {active:55,current:22.3,max:100,state:'off'},
   {active:215,current:23,max:285,state:'off'},
   {active:0,current:26,max:60,state:'off'}
  ],bedHeaters:[0],chamberHeaters:[2]},
  fans:[{actualValue:.5}],
  job:{file:{fileName:null},duration:null,lastFileName:null}
 }
}
function printing(m,status='processing'){
 m.state.status=status
 m.job={file:{fileName:dir+'/'+name,size:100000,numLayers:80},filePosition:25000,duration:123,
  layer:21,rawExtrusion:8123,timesLeft:{slicer:389,file:375,filament:420}}
 m.heat.heaters[0].state='active'
 m.heat.heaters[1].state='active'
 return m
}
function finish(m,values={}){
 m.state.status='idle'
 m.job={file:{fileName:null},duration:null,lastFileName:dir+'/'+name,lastDuration:476,
  lastFileAborted:false,lastFileCancelled:false,lastFileSimulated:false,...values}
 return m
}
function code(e=profile(),extra=''){
 const x=e.circle?0:60,y=e.circle?0:60
 return [
  '; HEADER_BLOCK_START','; HEADER_BLOCK_END','; EXECUTABLE_BLOCK_START',
  'G90','G28','M83','M190 S55','M109 S220','T0','G1 X'+x+' Y'+y+' Z0.2 F1800',
  '; CHANGE_LAYER','G1 X'+(x+10)+' E1.2',extra,'M104 S0','M140 S0',
  '; EXECUTABLE_BLOCK_END','; CONFIG_BLOCK_START',
  '; printer_settings_id = '+e.machine,'; printer_model = '+e.model,'; gcode_flavor = reprapfirmware',
  '; nozzle_diameter = '+e.nozzle,'; filament_diameter = 1.75',
  '; single_extruder_multi_material = '+(e.model==='SeeMeCNC BOSSdelta 500 0521'?0:1),
  '; manual_filament_change = 0','; filament_self_index = 1','; filament_type = PLA',
  '; nozzle_temperature = 210','; nozzle_temperature_initial_layer = 220','; CONFIG_BLOCK_END',''
 ].join('\n')
}
function item(e,text,patch={}){
 return {id:e.id,machine:e.machine,hardware:'',slots:1,
  code:{sha:createHash('sha256').update(text).digest('hex'),bytes:Buffer.byteLength(text)},...patch}
}
function transport(opts={}){
 const type=opts.type||'duet',sbc=type==='dsf'
 const model=opts.model||profile()
 const files=opts.files||[]
 const config={type,profile:model.id,ip,port:80,enabled:true,variant:'',hardware:'',...opts.config}
 const request=async(url,params)=>{
  const u=new URL(url)
  const path=u.pathname
  const p={url,headers:params.headers,method:params.method,params,path,q:u.searchParams}
  r.calls.push(p)
  if(opts.before){
   const response=await opts.before(p,r)
   if(response)return response
  }
  if(params.signal.aborted)throw Error('aborted test')
  let answer
  if(path==='/rr_connect'||path==='/machine/connect'){
   r.logins++
   answer=sbc?data({sessionKey:key}):data({err:0,sessionKey:987654,boardType:'duet3mb6hc101',sessionTimeout:8000})
  }else if(path==='/rr_disconnect'||path==='/machine/disconnect'){
   answer=sbc?new Response(null,{status:204}):data({err:0})
  }else if(path==='/rr_model'){
   const k=p.q.get('key')
   const result=k.split(/[\[\].]+/).filter(Boolean).reduce((obj,part)=>obj?.[part],r.m)
   answer=data({key:k,flags:p.q.get('flags'),result})
  }else if(path==='/machine/model')answer=data(r.m)
  else if(path==='/rr_filelist'||path.startsWith('/machine/directory/')){
   const offset=Number(p.q.get('first')||0)
   const size=opts.pageSize||10000
   r.lists++
   answer=sbc?data(files):data({dir,err:0,first:offset,next:offset+size<files.length?offset+size:0,files:files.slice(offset,offset+size)})
  }else if(path==='/rr_upload'||path.startsWith('/machine/file/')){
   const target=sbc?decodeURIComponent(path.split('/').at(-1)):p.q.get('name')
   const entry={name:target.split('/').at(-1),type:'f',size:params.body.length,date:'2026-03-04T16:01:05Z'}
   r.writes.push({...p,target})
   files.push(entry)
   answer=sbc?new Response(null,{status:201}):data({err:0})
  }else{
   r.unexpected.push(p)
   throw Error('unexpected test URL')
  }
  return (await opts.after?.(p,r,answer))||answer
 }
 const r={model,m:opts.m||machine(model),sbc,type,config,files,request,logins:0,lists:0,calls:[],writes:[],unexpected:[]}
 return r
}
async function rig(opts={}){
 const r=transport(opts)
 const timers=new Set(),messages=[]
 let now=1800000000000
 const link=new DuetLan(r.config,value=>messages.push(value),opts.secret||(()=>opts.password||''),{
  now:()=>now,request:r.request,setInterval:tick=>{timers.add(tick);return tick},clearInterval:tick=>timers.delete(tick)
 })
 Object.assign(r,{link,timers,messages,
  async advance(ms=3000){now+=ms;for(const tick of timers)await tick()},
  upload(text=code(r.model),filename=name){return link.prepareUpload(item(r.model,text),r.model)(filename,text)}
 })
 await link.ready
 return r
}
module.exports={profile,machine,printing,finish,code,item,transport,rig,data,name,uid,ip,key,dir}

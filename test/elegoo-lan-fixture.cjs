'use strict'
// In-memory transport only. No listener, socket, HTTP client or driver is used.
const {createHash}=require('node:crypto')
const {ElegooLan}=require('../core/elegoo-lan.cjs')
const {carbonModel}=require('../core/elegoo-lan-profile.mjs')
const colors=['#112244','#552233','#335544','#FFBB33']
const board='Example-ABCDEF0123'
function profile(nozzle=.4){
 const machine=carbonModel+' '+nozzle+' nozzle'
 return {id:'Elegoo/'+machine,machine,model:carbonModel,v:'Elegoo',source:'orca',firmware:'klipper',
  nozzle,nozzles:[nozzle],minX:0,minY:0,W:256,D:256,H:256,cap:4,feeder:{kind:'canvas'}}
}
function job(e,code,n=1,patch={}){
 const bytes=Buffer.byteLength(code),sha=createHash('sha256').update(code).digest('hex')
 return {id:e.id,machine:e.machine,hardware:'',slots:n,code:{sha,bytes},...patch}
}
function gcode(e,n=1,selected=Array.from({length:n},(_,i)=>i),extra=''){
 const values=v=>Array(n).fill(v).join(',')
 return [
  '; HEADER_BLOCK_START','; HEADER_BLOCK_END','; EXECUTABLE_BLOCK_START','; CHANGE_LAYER',
  ...selected.flatMap(t=>['M6211 T'+t+' Q215 R230 S210','T'+t,'G1 X110 Y108 E1.2']),
  extra,'; EXECUTABLE_BLOCK_END','; CONFIG_BLOCK_START',
  '; printer_settings_id = '+e.machine,'; printer_model = '+e.model,'; gcode_flavor = klipper',
  '; nozzle_diameter = '+e.nozzle,'; single_extruder_multi_material = 1','; manual_filament_change = 0',
  '; filament_type = '+Array(n).fill('PLA').join(';'),'; filament_colour = '+colors.slice(0,n).join(';'),
  '; filament_diameter = '+values('1.75'),'; filament_self_index = '+Array.from({length:n},(_,i)=>i+1).join(','),
  '; nozzle_temperature = '+values(210),'; nozzle_temperature_initial_layer = '+values(215),'; CONFIG_BLOCK_END',''
 ].join('\n')
}
function info(changes={}){return {MachineName:carbonModel,MainboardID:board,FirmwareVersion:'V1.4.46',...changes}}
function status(changes={}){
 return {CurrentStatus:[0],PrintInfo:{Status:0},TempOfHotbed:24,TempTargetHotbed:0,
  TempOfNozzle:23.3,TempTargetNozzle:0,TempOfBox:27,CurrentFanSpeed:{ModelFan:20},...changes}
}
function printing(statusCode=13,changes={}){
 return status({CurrentStatus:[1],PrintInfo:{Status:statusCode,Filename:'/local/Example.gcode',
  TaskId:'example-job-7',CurrentTicks:75,TotalTicks:300,Progress:25,CurrentLayer:4,TotalLayer:16,PrintSpeedPct:125,...changes}})
}
function canvas(){
 return {Ack:0,active_canvas_id:1,active_tray_id:2,canvas_list:[{canvas_id:1,connected:1,tray_list:
  colors.map((color,i)=>({tray_id:i+1,status:i===1?2:1,filament_type:'PLA',filament_name:'Sample',brand:'Example',
    filament_color:color,min_nozzle_temp:190,max_nozzle_temp:240}))}]}
}
const ok=()=>new Response(JSON.stringify({code:'000000'}))
function mockSocket(address){
 const sent=[]
 return {
  address,sent,readyState:0,
  open(){this.readyState=1;this.onopen?.()},
  close(){this.readyState=3;this.onclose?.()},
  receive(data){this.onmessage?.({data:typeof data==='string'?data:JSON.stringify(data)})},
  send(data){sent.push(JSON.parse(data))},
  attrs(value=info()){this.receive({Topic:'sdcp/attributes',Attributes:value})},
  report(value=status()){this.receive({Topic:'sdcp/status',Status:value})},
  respond(value=canvas(),id=sent.findLast(r=>r.Data.Cmd===324)?.Data.RequestID){
   this.receive({Topic:'sdcp/response',Data:{Cmd:324,RequestID:id,Data:value}})
  }
 }
}
function rig({model=profile(),configuration={},reply=ok,failConnect=false}={}){
 let time=1800000000000
 const config={type:'elegoo',ip:'192.168.144.131',port:80,enabled:true,profile:model.id,hardware:'',...configuration}
 const sockets=[],messages=[],requests=[],timers=new Set()
 const link=new ElegooLan(config,s=>messages.push(s),{
  now:()=>time,
  setInterval:fn=>{timers.add(fn);return fn},
  clearInterval:fn=>timers.delete(fn),
  connect:address=>{
   if(failConnect)throw Error('ignored')
   const fake=mockSocket(address)
   sockets.push(fake)
   return fake
  },
  request:async(url,options)=>{
   requests.push({url,...options})
   return reply(url,options,requests.length)
  }
 })
 const session={
  link,sockets,get ws(){return sockets.at(-1)},messages,requests,timers,config,model,
  get now(){return time},
  advance(ms=1000){time+=ms;for(const tick of timers)tick()},
  start(attr=info(),frame=status(),frameCanvas=canvas()){
   this.ws.open();this.ws.attrs(attr);this.ws.report(frame)
   if(frameCanvas)this.ws.respond(frameCanvas)
   return this
  },
  file(n=1,selected,extra=''){
   const code=gcode(model,n,selected,extra)
   return {item:job(model,code,n),code}
  },
  async send(n=1,selected,extra=''){
   const {code,item}=this.file(n,selected,extra)
   return link.prepareUpload(item)('local-test.gcode',code)
  }
 }
 return session
}
module.exports={colors,board,profile,job,gcode,info,status,printing,canvas,ok,mockSocket,rig}

'use strict'
// MQTT 3.1.1 clean sessions, one exact QoS 0 subscription, no retained
// requests, no delivery retries and no arbitrary topic or payload input.
const {randomBytes}=require('node:crypto')
const {BambuError}=require('./bambu-transport.cjs')

const invalid=()=>new BambuError('Unerwartete Antwort des Bambu-Druckers. Verbindung und Firmware prüfen.')
const utf8=new TextDecoder('utf-8',{fatal:true})
const reportTopic=serial=>'device/'+serial+'/report'
const requestTopic=serial=>'device/'+serial+'/request'
const {field,packet,reader:decode}=require('./mqtt31.cjs')
function login(code){
 const clientId='kite'+randomBytes(9).toString('hex')
 const password=field(code)
 try{
  // Username, password, clean session, no will. Keepalive is 30 seconds.
  return packet(0x10,field('MQTT'),Buffer.from([4,0xc2,0,30]),field(clientId),field('bblp'),password)
 }finally{password.fill(0)}
}
function subscribe(serial){
 return packet(0x82,Buffer.from([0,1]),field(reportTopic(serial)),Buffer.from([0]))
}
const commands={get_version:'info',pushall:'pushing',pause:'print',resume:'print',stop:'print'}
function request(serial,command,id){
 if(typeof command!=='string'||!Object.hasOwn(commands,command)||!Number.isSafeInteger(id)||id<1)throw invalid()
 const payload={[commands[command]]:{command,sequence_id:String(id)}}
 return packet(0x30,field(requestTopic(serial)),Buffer.from(JSON.stringify(payload)))
}
// Project starts have their own typed builder. The ordinary command API
// still cannot start a job or supply arbitrary G-code, URLs or options.
function project(target,id,{filename,plateMD5,slots,mapping,calibrate}){
 const {checkedName}=require('./bambu-ftps.cjs')
 const {bambuModel,bambuSerial}=require('./bambu-transport.cjs')
 const model=bambuModel(target.profile)
 if(require('./print-capability.mjs').dualBambu('Bambu Lab '+model))throw invalid()
 if(!model||!checkedName(filename)||typeof plateMD5!=='string'||!/^[\da-f]{32}$/i.test(plateMD5)||
    !Number.isSafeInteger(id)||id<1||!Number.isInteger(slots)||slots<1||slots>16||
    !Array.isArray(mapping)||!mapping.length&&slots!==1)throw invalid()
 const ams=Array(slots).fill(-1)
 for(const {tool,channel} of mapping){
  if(!Number.isInteger(tool)||tool<0||tool>=slots||ams[tool]!==-1||!Number.isInteger(channel)||
     channel<0||channel>=16||ams.includes(channel)||model.startsWith('A')&&channel>3)throw invalid()
  ams[tool]=channel
 }
 const use_ams=mapping.length>0
 const print={command:'project_file',sequence_id:String(id),param:'Metadata/plate_1.gcode',
  project_id:'0',profile_id:'0',task_id:'0',subtask_id:'0',subtask_name:filename.slice(0,-10),
  url:(model.startsWith('X1')?'file:///sdcard/':'ftp:///')+filename,
  file:filename,md5:plateMD5,bed_type:'auto',bed_leveling:calibrate===true,timelapse:false,flow_cali:false,
  vibration_cali:false,layer_inspect:false,use_ams,ams_mapping:ams}
 if(use_ams&&ams.every(n=>n>=0))print.ams_mapping2=ams.map(n=>({ams_id:Math.floor(n/4),slot_id:n%4}))
 return packet(0x30,field(requestTopic(bambuSerial(target.serial))),Buffer.from(JSON.stringify({print})))
}
function report(serial,payload){
 if(payload.length<2)throw invalid()
 const n=payload.readUInt16BE(0)
 if(!n||n+2>payload.length)throw invalid()
 if(!payload.subarray(2,2+n).equals(Buffer.from(reportTopic(serial))))return null
 let value
 try{value=JSON.parse(utf8.decode(payload.subarray(2+n)))}catch{throw invalid()}
 if(!value||typeof value!=='object'||Array.isArray(value))throw invalid()
 return value
}
const reader=receive=>decode(receive,invalid)
module.exports={login,subscribe,request,report,reader,invalid,project}

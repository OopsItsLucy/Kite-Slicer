'use strict'
// MQTT 3.1.1 clean sessions, one exact QoS 0 subscription, no retained
// requests, no delivery retries and no arbitrary topic or payload input.
const {randomBytes}=require('node:crypto')
const {BambuError}=require('./bambu-transport.cjs')

const invalid=()=>new BambuError('Unerwartete Antwort des Bambu-Druckers. Verbindung und Firmware prüfen.')
const utf8=new TextDecoder('utf-8',{fatal:true})
const reportTopic=serial=>'device/'+serial+'/report'
const requestTopic=serial=>'device/'+serial+'/request'
function field(value){
 const length=Buffer.byteLength(value)
 const bytes=Buffer.allocUnsafe(length+2)
 bytes.writeUInt16BE(length,0)
 bytes.write(value,2)
 return bytes
}
function packet(header,...parts){
 let remaining=parts.reduce((sum,bytes)=>sum+bytes.length,0)
 const prefix=[header]
 do{
  const digit=remaining&127
  remaining>>>=7
  prefix.push(remaining?digit|128:digit)
 }while(remaining)
 return Buffer.concat([Buffer.from(prefix),...parts])
}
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
// Decode multiple or fragmented packets without repeatedly concatenating
// an accumulating buffer. The declared length is bounded before allocation.
function reader(consume){
 let header=null,length=0,digits=0,payload,offset=0
 return chunk=>{
  let pos=0
  while(pos<chunk.length){
   if(header===null){
    header=chunk[pos++]
    if(![0x20,0x90,0x30,0x31,0xd0].includes(header))throw invalid()
   }
   if(!payload){
    if(pos===chunk.length)return
    const byte=chunk[pos++]
    length+=(byte&127)*128**digits
    digits++
    if(length>262144||digits>=3&&(byte&128))throw invalid()
    if(byte&128)continue
    if(digits>1&&byte===0||header===0x20&&length!==2||header===0x90&&length!==3||
       header===0xd0&&length!==0||header>>4===3&&length<3)throw invalid()
    payload=Buffer.allocUnsafe(length)
   }
   const n=chunk.copy(payload,offset,pos)
   pos+=n
   offset+=n
   if(offset!==length)return
   consume(header,payload)
   header=null
   digits=length=offset=0
   payload=null
  }
 }
}
module.exports={login,subscribe,request,report,reader,invalid}

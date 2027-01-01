'use strict'
// Shared framing only. Each adapter owns its allowed topics and payloads.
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

// Decode multiple or fragmented packets without repeatedly concatenating
// an accumulating buffer. The declared length is bounded before allocation.
function reader(consume,invalid,limit=262144){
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
    if(length>limit||digits>=3&&(byte&128))throw invalid()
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

module.exports={field,packet,reader}

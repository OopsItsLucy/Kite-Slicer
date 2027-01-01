'use strict'
const {createHash}=require('node:crypto')
const {cloudModel,uploadLimit,uploadPart,portalPage}=require('./anycubic-cloud.mjs')
const {materialsOf}=require('./print-start.cjs')
const {uploadName}=require('./devices.cjs')

// A local G-code preview, an external file and a cloud upload are separate
// things. Only a fresh machine-checked slice may enter the portal.
function prepareCloudFile({catalog,slices},{profile,token,name}={}){
 const machine=catalog.find(x=>x.id===profile&&!x.block)
 if(!machine||!cloudModel(profile)||machine.model!==cloudModel(profile))
  throw Error('Ein kompatibles Anycubic-Druckerprofil wählen.')
 const details={model:machine.model,nozzle:machine.nozzle}
 if(token==null)return {details}
 const item=slices.get(token)
 if(!item.direct||item.id!==profile||item.hardware||!Number.isSafeInteger(item.code?.bytes)||item.code.bytes<1)
  throw Error('Bitte die aktuelle Druckplatte neu slicen.')
 const tools=materialsOf(item)
 if(item.slots!==1||tools.length!==1||tools[0].index!==0)
  throw Error('Für mehrere Filamente die Plätze am Drucker prüfen und das Druckpaket lokal übertragen.')
 const filename=uploadName(typeof name==='string'?name:'Kite')
 const meta={filename,bytes:item.code.bytes,manual:item.code.bytes>uploadLimit}
 const valid=()=>slices.get(token)===item
 const read=async()=>{
  if(!valid())throw Error('Druckplatte geändert.')
  const body=Buffer.from(await slices.read(token),'utf8')
  if(!valid()||body.length!==meta.bytes||createHash('sha256').update(body).digest('hex')!==item.code.sha)
   throw Error('Die Druckdatei hat sich geändert. Bitte neu slicen.')
  return body
 }
 return {details:{...details,...meta,material:String(tools[0].material||tools[0].type||'').slice(0,100),
  seconds:item.seconds,grams:item.total,warnings:(item.warnings||[]).map(t=>String(t).slice(0,410)).slice(0,40)},
  valid,read}
}

// Each explicit hand-off has a dedicated port. The remote site never
// receives a local path, access to the app bridge, or an arbitrary reader.
function handoff({MessageChannelMain,contents,attempt,current,body,filename,timeout=90000}){
 return new Promise(resolve=>{
  const {port1,port2}=new MessageChannelMain()
  let offset=0,settled=false
  const allowed=()=>current(attempt)&&!contents.isDestroyed()&&portalPage(contents.getURL())==='files'
  const finish=status=>{
   if(settled)return
   settled=true;clearTimeout(timer)
   port1.close()
   resolve(offset===body.length&&status==='offered'?'offered':offset===body.length?'unknown':'missing')
  }
  const timer=setTimeout(()=>finish('missing'),timeout)
  port1.once('close',()=>finish('missing'))
  port1.on('message',({data})=>{
   if(settled)return
   try{
    if(!allowed()||data!=='next'||offset>=body.length)return finish(allowed()&&data==='offered'?'offered':'missing')
    const end=Math.min(offset+uploadPart,body.length)
    port1.postMessage(Uint8Array.from(body.subarray(offset,end)))
    offset=end
   }catch{finish('missing')}
  })
  try{
   if(!allowed()||!body.length||body.length>uploadLimit){port2.close();return finish('missing')}
   port1.start()
   contents.postMessage('kite-ac-file',{filename,bytes:body.length},[port2])
  }catch{finish('missing')}
 })
}
module.exports={prepareCloudFile,handoff}

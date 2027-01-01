'use strict'
// A plate token belongs to this process, never to the saved document. Keep
// G-code and compressed packets on disk. A small preview or a comparison
// must not evict earlier plates from a batch export.
const fs=require('node:fs'),path=require('node:path')
const {createHash,randomUUID}=require('node:crypto')
const {Worker,workerData,parentPort}=require('node:worker_threads')
const {csv}=require('./table.mjs')
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const remove=file=>{try{fs.unlinkSync(file)}catch{}}
const broken=()=>Error('Lokale Druckdatei nicht mehr gültig. Bitte Platte neu slicen.')
const abort=()=>Error('Abgebrochen')
class PlateStore{
 constructor(folder){
  this.dir=path.join(folder,'plate-cache-v1')
  fs.mkdirSync(this.dir,{recursive:true})
  this.items=new Map()
  // The host holds the single-instance lock before initialising this cache.
  for(const name of fs.readdirSync(this.dir))if(/^[a-f0-9-]{36}\.(?:code|packet)$/.test(name))remove(path.join(this.dir,name))
 }
 async stage(data,{direct=false}={}){
  const token=randomUUID()
  const {code,packet,stats={},id,machine,process:profile}=data
  if(typeof code!=='string'||!code.length)throw broken()
  const row={id,machine,profile,slots:data.tools?.length??data.slots,hardware:data.hardware,total:stats.total,grams:stats.grams,seconds:stats.seconds,changes:stats.changes,layers:stats.layerCount}
  if(direct===true && Array.isArray(data.tools) && Array.isArray(stats.used)){
   row.direct=true
   row.used=stats.used.slice()
   row.tools=data.tools.map(t=>({color:t.color,material:t.material,type:t.type}))
   row.warnings=Array.isArray(data.warnings)?data.warnings.slice(0,40):[]
  }
  const files=[]
  const store=async(bytes,key)=>{
   const file=path.join(this.dir,token+'.'+key)
   files.push(file)
   await fs.promises.writeFile(file,bytes,{flag:'wx',mode:0o600})
   row[key]={file,sha:hash(bytes),bytes:bytes.length}
  }
  try{
   await store(Buffer.from(code),'code')
   if(packet){
    await store(packet,'packet')
    if(id?.startsWith('BBL/'))row.plateMD5=createHash('md5').update(code,'utf8').digest('hex')
   }
  }catch(e){
   for(const file of files)remove(file)
   throw Error('Speicherplatz für die Druckvorschau prüfen. '+(e.code||''))
  }
  this.items.set(token,row)
  const {packet:unused,...reply}=data
  return {...reply,token,hasPacket:!!packet,bytes:row.code.bytes,packetBytes:row.packet?.bytes||0}
 }
 get(token){
  const row=this.items.get(token)
  if(!row)throw broken()
  return row
 }
 async read(token,key='code'){
  const entry=this.get(token)[key]
  if(!entry||!['packet','code'].includes(key))throw broken()
  const buf=await fs.promises.readFile(entry.file).catch(()=>{throw broken()})
  if(buf.length!==entry.bytes||hash(buf)!==entry.sha)throw broken()
  return key==='code'?buf.toString('utf8'):buf
 }
 release(tokens){
  if(!Array.isArray(tokens))return
  for(const token of tokens){
   const row=this.items.get(token)
   if(row){this.items.delete(token);remove(row.code.file);if(row.packet)remove(row.packet.file)}
  }
 }
 clear(){this.release([...this.items.keys()])}
 close(){this.cancel();this.clear()}
 cancel(){if(this.flag)Atomics.store(this.flag,0,1)}
 plan(items,kind='code'){
  if(!Array.isArray(items)||!items.length||items.length>200||!['code','packet','both'].includes(kind))throw Error('Auswahl der Platten prüfen.')
  const names=new Set()
  const files=[],table=[['Nummer','Druckplatte','Druckerprofil','Prozess','Zeit [s]','Material [g]','Wechsel','Schichten','Datei','Paket','Start (lokal, geplant)','Ende (lokal, geplant)','Kosten','Notiz']]
  for(const {token,name,index,start,end,cost,note} of items){
   const row=this.get(token)
   if(!Number.isInteger(index)||index<1||index>200||names.has(index))throw Error('Doppelte oder ungültige Plattennummer.')
   names.add(index)
   const title=String(name||'Platte').slice(0,120)
   const base=String(index).padStart(3,'0')+'-'+title.normalize('NFKC').replace(/[^A-Za-z0-9ÄÖÜäöüß_-]+/g,'_').slice(0,52)
   const code=kind==='packet'?'':base+'.gcode',packet=kind!=='code'&&row.packet?base+'.gcode.3mf':''
   if(!code&&!packet)throw Error('Für Platte '+index+' fehlt das Druckpaket.')
   if(code)files.push({...row.code,name:code})
   if(packet)files.push({...row.packet,name:packet,stored:true})
   table.push([index,title,row.machine,row.profile,row.seconds,row.total,row.changes,row.layers,code,packet,String(start||'').slice(0,30),String(end||'').slice(0,30),Number.isFinite(cost)?+cost.toFixed(3):'',String(note||'').slice(0,1600)])
  }
  files.push({name:'Druckplan.csv',data:csv(table)})
  return files
 }
 async archive(target,items,kind,onProgress=()=>{}){
  if(this.flag)throw Error('Ein Archiv wird bereits erstellt.')
  const files=this.plan(items,kind)
  const flag=this.flag=new Int32Array(new SharedArrayBuffer(4))
  const tmp=target+'.'+randomUUID()+'.tmp'
  try{
   const bytes=await new Promise((resolve,reject)=>{
    const task=new Worker(__filename,{workerData:{op:'plate-archive',files,tmp,flag}})
    task.on('error',reject)
    task.on('message',m=>{
     if(m.error)reject(Error(m.error))
     else if(m.progress)onProgress(m.progress)
     else if(m.bytes)resolve(m.bytes)
    })
    task.on('exit',()=>reject(Error('ZIP-Erstellung unterbrochen.')))
   })
   if(Atomics.load(flag,0))throw abort()
   await fs.promises.rename(tmp,target)
   return bytes
  }finally{remove(tmp);this.flag=null}
 }
}
// Streaming compression runs outside Electron's main thread. The destination
// changes only when all entries have been verified and the archive was closed.
function writeArchive({tmp,files,flag}){
 const {Zip,ZipDeflate,ZipPassThrough}=require('../lib/fflate.js')
 const check=()=>{if(Atomics.load(flag,0))throw abort()}
 const dest=fs.openSync(tmp,'wx',0o600)
 let complete=false,bytes=0
 try{
  const zip=new Zip((error,chunk,final)=>{
   if(error)throw error
   if(bytes+chunk.length>0xff000000)throw Error('Das ZIP-Archiv überschreitet 4 GB. Bitte weniger Platten auswählen.')
   let off=0
   while(off<chunk.length)off+=fs.writeSync(dest,chunk,off,chunk.length-off)
   bytes+=chunk.length
   if(final)complete=true
  })
  const buffer=Buffer.allocUnsafe(512*1024)
  for(const [index,file] of files.entries()){
   check()
   parentPort.postMessage({progress:(index+1)+' / '+files.length+' · '+file.name})
   const item=file.stored?new ZipPassThrough(file.name):new ZipDeflate(file.name,{level:3})
   zip.add(item)
   if(file.data){item.push(Buffer.from(file.data),true);continue}
   const input=fs.openSync(file.file,'r')
   try{
    const digest=createHash('sha256')
    let length=0
    for(;;){
     check()
     let count=fs.readSync(input,buffer,0,buffer.length,null)
     if(!count)break
     length+=count
     if(length>file.bytes)throw broken()
     const block=buffer.subarray(0,count)
     digest.update(block)
     item.push(block,false)
    }
    if(length!==file.bytes||digest.digest('hex')!==file.sha)throw broken()
    item.push(new Uint8Array(),true)
   }finally{fs.closeSync(input)}
  }
  check()
  zip.end()
  if(!complete)throw Error('Archiv unvollständig.')
  fs.fsyncSync(dest)
  return bytes
 }finally{fs.closeSync(dest)}
}
if(workerData?.op==='plate-archive'&&parentPort){
 try{parentPort.postMessage({bytes:writeArchive(workerData)})}
 catch(e){parentPort.postMessage({error:e.message})}
}
module.exports={PlateStore}

'use strict'
// A local contact sheet and an append-only JPEG file per recording. A new
// offset is published only after the frame is durably written. Captures are
// independent of projects, workspace backups and printer connections.
const fs=require('node:fs')
const path=require('node:path')
const {randomUUID}=require('node:crypto')
const {Worker,workerData,parentPort}=require('node:worker_threads')
const {readJSON,writeJSON}=require('./storage.cjs')
const MB=1024**2
const LIMITS=Object.freeze({frame:2*MB,reel:400*MB,total:1536*MB,frames:1800,files:160,reserve:256*MB})
const MAX_INDEX=1024*1024
const keyword=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const text=(s,n)=>String(s||'').trim().replace(/[\x00-\x1f]/g,' ').slice(0,n)
const whole=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b
const fail=()=>Error('Diese Aufnahme ist unvollständig oder nicht verfügbar.')
const number=(n,max)=>n!=null&&Number.isFinite(+n)&&n>=0&&n<=max?+n:null
function jpegSize(b){
 if(!(b instanceof Uint8Array)||b.byteLength<20||b.byteLength>LIMITS.frame||b[0]!==255||b[1]!==216||b.at(-2)!==255||b.at(-1)!==217)throw fail()
 const u=i=>b[i]*256+b[i+1]
 for(let i=2;i+8<b.length;){
  if(b[i++]!==255)throw fail()
  while(b[i]===255)i++
  const tag=b[i++],len=u(i)
  if(!(len>1)||len+i>b.length||tag===218)throw fail()
  if([192,193,194].includes(tag)){
   const width=u(i+5),height=u(i+3)
   if(len<8||!whole(width,2,1920)||!whole(height,2,1920)||width*height>1920*1080)throw fail()
   return {width,height}
  }
  i+=len
 }
 throw fail()
}
function info(r){
 const {id,title,device,name,started,ended,reason,interval,mode,width,height,bytes}=r
 return {id,title,device,name,started,ended,reason,interval,mode,width,height,bytes,count:r.frames.length,last:r.frames.at(-1)?.at||started}
}
class ReelStore{
 constructor(folder){
  this.dir=path.join(folder,'timelapse-v1')
  this.live=null
  this.records=new Map()
  this.used=0
  this.scanned=false
 }
 path(id,ext){
  if(!keyword.test(id)||typeof id!=='string')throw fail()
  return path.join(this.dir,id+'.'+ext)
 }
 scan(){
  if(this.scanned)return
  fs.mkdirSync(this.dir,{recursive:true,mode:0o700})
  if(fs.lstatSync(this.dir).isSymbolicLink())throw fail()
  this.records.clear()
  this.used=0
  for(const name of fs.readdirSync(this.dir)){
   if(!name.endsWith('.frames')||!keyword.test(name.slice(0,-7)))continue
   const id=name.slice(0,-7)
   const file=this.path(id,'frames')
   try{
    const stat=fs.lstatSync(file),idx=this.path(id,'json')
    if(!stat.isFile())continue
    this.used+=stat.size
    const st=fs.lstatSync(idx)
    if(!st.isFile()||st.size>MAX_INDEX)continue
    const r=readJSON(idx,{})
    if(r?.id!==id||r.version!==1||!Array.isArray(r.frames)||!whole(r.frames.length,1,LIMITS.frames)||!whole(r.bytes,1,LIMITS.reel)||!Number.isSafeInteger(r.started))continue
    let size=0
    // Keep confirmed frames after an unexpected application exit. No camera
    // connection is restored and an interrupted recording is never resumed.
    const frames=[]
    for(const f of r.frames){
     if(!whole(f.bytes,20,LIMITS.frame)||f.offset!==size||f.offset+f.bytes>stat.size||!Number.isSafeInteger(f.at))break
     frames.push(f)
     size+=f.bytes
    }
    if(!frames.length)continue
    if(!r.ended||frames.length!==r.frames.length){r.reason='interrupted';r.ended=frames.at(-1).at}
    r.frames=frames;r.bytes=size
    this.records.set(id,r)
   }catch{}
  }
  this.scanned=true
 }
 list(){
  this.scan()
  return {limits:LIMITS,used:this.used,reels:[...this.records.values()].map(info).sort((a,b)=>b.started-a.started)}
 }
 get(id){
  const r=this.records.get(id)
  if(!r)throw fail()
  return r
 }
 start({title,name,device,interval,mode},image,details={}){
  this.scan()
  if(this.live)throw Error('Eine Aufnahme läuft bereits.')
  if(this.records.size>=LIMITS.files)throw Error('Das Aufnahmealbum ist voll. Bitte eine Aufnahme löschen.')
  if(!keyword.test(device)||!['layer','interval'].includes(mode)||!whole(interval,5,600))throw Error('Aufnahmeoptionen prüfen.')
  const r={version:1,id:randomUUID(),frames:[],bytes:0,started:Date.now(),ended:null,device,name:text(name,64),title:text(title,100)||'Zeitraffer',mode,interval,...jpegSize(image)}
  this.live=r
  try{
   const first=this.add(r.id,image,details)
   this.records.set(r.id,r)
   return first
  }catch(e){this.live=null;throw e}
 }
 add(id,data,details={}){
  const r=this.live
  if(!r||id!==r.id)throw Error('Aufnahme ist beendet.')
  const {width,height}=jpegSize(data)
  if(width!==r.width||height!==r.height)throw Error('Die Kamera hat die Auflösung gewechselt.')
  if(r.frames.length>=LIMITS.frames||r.bytes+data.byteLength>LIMITS.reel)throw Error('Maximale Aufnahmelänge erreicht.')
  const disk=fs.statfsSync(this.dir)
  if(this.used+data.byteLength>LIMITS.total||disk.bavail*disk.bsize<LIMITS.reserve+data.byteLength)throw Error('Speichergrenze für Aufnahmen erreicht. Bitte das Album prüfen.')
  const f={offset:r.bytes,bytes:data.byteLength,at:Date.now(),layer:number(details.layer,10000000),percent:number(details.percent,100)}
  const file=this.path(id,'frames')
  if(f.offset){const stat=fs.lstatSync(file);if(!stat.isFile()||stat.size!==f.offset)throw fail()}
  try{
   fs.appendFileSync(file,data,{flag:f.offset?'a':'wx',mode:0o600,flush:true})
   writeJSON(this.path(id,'json'),{...r,bytes:r.bytes+f.bytes,frames:[...r.frames,f]},MAX_INDEX,false)
  }catch(e){
   if(e.code!=='EEXIST')try{if(f.offset)fs.truncateSync(file,f.offset);else fs.unlinkSync(file)}catch{}
   throw Error('Aufnahme konnte nicht gespeichert werden. Speicherplatz prüfen.')
  }
  this.used+=f.bytes
  r.bytes+=f.bytes
  r.frames.push(f)
  return info(r)
 }
 stop(id,reason='manual'){
  const r=this.live
  if(!r||r.id!==id)return false
  this.live=null
  r.reason=['manual','finished','switched','limit','offline','closed','error','interrupted'].includes(reason)?reason:'manual'
  r.ended=Date.now()
  writeJSON(this.path(id,'json'),r,MAX_INDEX,false)
  return info(r)
 }
 frame(id,index){
  this.scan()
  const r=this.get(id)
  if(!whole(index,0,r.frames.length-1))throw fail()
  const f=r.frames[index],file=this.path(id,'frames')
  if(!fs.lstatSync(file).isFile())throw fail()
  const fd=fs.openSync(file,'r')
  try{
   const data=Buffer.alloc(f.bytes)
   if(fs.readSync(fd,data,0,data.length,f.offset)!==f.bytes)throw fail()
   jpegSize(data)
   return {data,layer:f.layer,at:f.at,percent:f.percent}
  }finally{fs.closeSync(fd)}
 }
 remove(id){
  this.scan()
  if(this.exporting===id)throw Error('Diese Aufnahme wird gerade exportiert.')
  if(!this.get(id).ended||id===this.live?.id)throw Error('Bitte die Aufnahme zuvor beenden.')
  const file=this.path(id,'frames'),stat=fs.lstatSync(file)
  if(!stat.isFile())throw fail()
  fs.unlinkSync(file)
  this.used=Math.max(0,this.used-stat.size)
  this.records.delete(id)
  try{fs.unlinkSync(this.path(id,'json'))}catch{}
  return true
 }
 async archive(id,from,to,target){
  if(this.exporting)throw Error('Bitte laufenden Export abwarten.')
  this.scan()
  const r=this.get(id)
  if(!r.ended||!whole(from,0,r.frames.length-1)||!whole(to,from,r.frames.length-1))throw Error('Bildausschnitt prüfen oder Aufnahme beenden.')
  this.exporting=id
  const tmp=target+'.'+randomUUID()+'.tmp'
  try{
   const bytes=await new Promise((resolve,reject)=>{
    const w=new Worker(__filename,{workerData:{op:'reel-archive',folder:path.dirname(this.dir),tmp,id,from,to}})
    w.on('error',reject)
    w.on('message',size=>resolve(size))
    w.on('exit',()=>reject(Error('Der Bilderexport wurde unterbrochen.')))
   })
   await fs.promises.rename(tmp,target)
   return bytes
  }finally{this.exporting=null;try{fs.unlinkSync(tmp)}catch{}}
 }
}
function writeArchive({folder,tmp,id,from,to}){
 const {Zip,ZipPassThrough}=require('../lib/fflate.js')
 const store=new ReelStore(folder)
 let offset=0,done=false
 const fd=fs.openSync(tmp,'wx',0o600)
 const zip=new Zip((error,chunk,final)=>{
  if(error)throw error
  let written=0
  while(written<chunk.length)written+=fs.writeSync(fd,chunk,written,chunk.length-written)
  offset+=written
  if(final)done=true
 })
 const push=(name,data)=>{
  const x=new ZipPassThrough(name)
  // Use a fixed ZIP date. Only elapsed time is included in the CSV.
  x.mtime=new Date(2000,0,1)
  zip.add(x);x.push(data,true)
 }
 try{
  let first=0
  const rows=['Bild;Millisekunden;Schicht;Prozent']
  for(let i=from;i<=to;i++){
   const {data,at,layer,percent}=store.frame(id,i)
   if(i===from)first=at
   const name=String(i-from+1).padStart(4,'0')+'.jpg'
   rows.push([name,at-first,number(layer,1e7)??'',number(percent,100)??''].join(';'))
   push(name,data)
  }
  push('Bildfolge.csv',Buffer.from(rows.join('\r\n')+'\r\n'))
  zip.end()
  if(!done)throw fail()
  return offset
 }finally{fs.closeSync(fd)}
}
if(workerData?.op==='reel-archive')parentPort.postMessage(writeArchive(workerData))
module.exports={ReelStore,LIMITS,jpegSize}

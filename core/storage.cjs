'use strict'
const fs=require('node:fs'),path=require('node:path')
const {randomUUID,createHash}=require('node:crypto')
function readJSON(file,fallback){
 for(let f of [file,file+'.previous']){
  if(!fs.existsSync(f))continue
  try{return JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''))}catch{}
 }
 return fallback
}
function replace(file,data,backup=false){
 fs.mkdirSync(path.dirname(file),{recursive:true})
 const tmp=file+'.'+randomUUID()+'.tmp'
 try{
  fs.writeFileSync(tmp,data,{flag:'wx',mode:0o600,flush:true})
  if(backup&&fs.existsSync(file))fs.copyFileSync(file,file+'.previous')
  fs.renameSync(tmp,file)
 }finally{
  try{fs.unlinkSync(tmp)}catch{}
 }
}
function writeJSON(file,object,limit=32*1024*1024,backup=true){
 const body=JSON.stringify(object)
 if(!body||Buffer.byteLength(body)>limit)throw Error('Lokaler Datensatz zu groß.')
 replace(file,body,backup)
}
const defaults={version:2,config:{},inventory:{},profiles:{},queue:[]}
function createStore(folder){
 const stateFile=path.join(folder,'workspace.json'),recovery=path.join(folder,'recovery.slicer')
 const queueDir=path.join(folder,'queue')
 const uid=/^[a-zA-Z0-9_-]{1,72}$/
 function queued(id){
  if(typeof id!=='string'||!uid.test(id))throw Error('Ungültiger Auftrag.')
  return path.join(queueDir,id+'.gcode')
 }
 return {
  read(){
   let item=readJSON(stateFile)
   return item&&item.config&&typeof item.config==='object'&&item.version===2&&Array.isArray(item.queue)&&item.inventory?item:structuredClone(defaults)
  },
  save(a){
   if(!a||a.version!==2||!a.config||!a.inventory||!Array.isArray(a.queue))throw Error('Unvollständige Einstellungen.')
   writeJSON(stateFile,a)
   return true
  },
  recoveryInfo(){if(fs.existsSync(recovery)){const s=fs.statSync(recovery);return {when:s.mtimeMs,bytes:s.size}}return null},
  recover(){return fs.existsSync(recovery)?fs.readFileSync(recovery):null},
  checkpoint(data){
   if(data===null){
    if(fs.existsSync(recovery))fs.unlinkSync(recovery)
    return true
   }
   if(!(data instanceof Uint8Array)||!data.length||data.length>500*1024**2)throw Error('Wiederherstellungsdatei ist zu groß.')
   replace(recovery,data);return true
  },
  enqueue(id,text,job){
   if(!text||typeof text!=='string'||text.length>500*1024**2)throw Error('Auftragsdatei prüfen.')
   const file=queued(id)
   replace(file,text)
   if(job?.id)writeJSON(file+'.meta',{id:job.id,machine:job.machine,hardware:job.hardware,sha256:createHash('sha256').update(text).digest('hex')},4096,false)
   return true
  },
  readCode(id){
   const f=queued(id)
   if(!fs.existsSync(f))throw Error('Die Druckdatei ist nicht mehr lokal verfügbar.')
   return fs.readFileSync(f,'utf8')
  },
  queueMeta(id,code){
   const info=readJSON(queued(id)+'.meta')
   if(!info)return null
   if(info.sha256!==createHash('sha256').update(code).digest('hex'))throw Error('Druckdatei hat sich seit der Berechnung geändert. Bitte neu slicen.')
   return {id:info.id,machine:info.machine,...(typeof info.hardware==='string'?{hardware:info.hardware}:{})}
  },
  forget(id){const f=queued(id);for(const file of [f,f+'.meta'])if(fs.existsSync(file))fs.unlinkSync(file);return true}
 }
}
module.exports={readJSON,writeJSON,replace,createStore}

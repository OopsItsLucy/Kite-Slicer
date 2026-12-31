'use strict'
// A short-lived destination is chosen in a native picker. The renderer never
// supplies a filesystem path. A prepared copy is tied to this directory and
// the exact verified slice tokens, format and file names shown in the UI.
const path=require('node:path')
const fs=require('node:fs/promises')
const {constants}=require('node:fs')
const {randomUUID,createHash}=require('node:crypto')
const chunkSize=512*1024
const signature=/^[a-f0-9]{64}$/
const displayError=error=>{
 const codes={
  ENOENT:'Datei oder Datenträger nicht mehr vorhanden.',
  ENOSPC:'Der freie Speicherplatz reicht nicht aus.',
  ENODEV:'Datenträger ist nicht mehr verfügbar.',
  ENXIO:'Datenträger nicht erreichbar.',
  EIO:'Lesen oder Schreiben fehlgeschlagen. Datenträger prüfen.',
  EACCES:'Schreib- oder Leserechte am Ziel prüfen.',
  EROFS:'Der Datenträger ist schreibgeschützt.',
  EPERM:'Zugriff nicht möglich. Schreibschutz und Zugriffsrechte prüfen.',
  ENAMETOOLONG:'Der Pfad ist zu lang. Einen Ordner näher am Laufwerksanfang wählen.',
  EEXIST:'Der Dateiname ist inzwischen belegt. Ziel erneut prüfen.',
  EBUSY:'Datei oder Datenträger ist belegt.',
 }
 return codes[error?.code]||(error?.code?'Datenträger prüfen. '+String(error.code).slice(0,20):String(error.message||'Kopieren fehlgeschlagen.').slice(0,260))
}
const checkFile=(s)=>{
 if(!s||!signature.test(s.sha||'')||!Number.isSafeInteger(s.bytes)||s.bytes<=0||s.bytes>0xffffffff)throw Error('Ungültige Dateigröße oder fehlende Prüfsumme.')
}
function simpleName(s,limit=24){
 const replacements={ä:'ae',ö:'oe',ü:'ue',Ä:'Ae',Ö:'Oe',Ü:'Ue',ß:'ss',ẞ:'SS'}
 return String(s||'').slice(0,500).trim().replace(/(?:\.gcode)?\.(gcode|3mf|stl|slicer)$/i,'')
  .replace(/[äöüÄÖÜßẞ]/g,v=>replacements[v]).normalize('NFKD').replace(/[^a-z0-9]/gi,'').slice(0,limit)
}
function shortFile(item,order,format,prefix='',copy=0){
 const head=String(order).padStart(item.digits||2,'0')
 const suffix=item.source.sha.slice(0,4).toUpperCase()+(copy?'V'+copy:'')
 const line=String(prefix??'').trim()
 const stem=simpleName(line||item.name,24-head.length-suffix.length)
 if(line&&!stem)throw Error('Der Kurzname benötigt mindestens einen Buchstaben von A bis Z oder eine Ziffer.')
 return head+(stem||'Teil')+suffix+(format==='code'?'.gcode':'.gcode.3mf')
}
function location(root,platform=process.platform){
 const win=platform==='win32'
 const p=win?path.win32:path.posix
 const prefix=p.parse(root).root
 let labels=root.slice(prefix.length).split(p.sep).filter(Boolean)
 let base=prefix
 if(platform==='darwin'&&labels[0]==='Volumes'&&labels.length>1){
  base=labels[1];labels=labels.slice(2)
 }
 const hidden=labels.length>2
 const name=[base,...(hidden?['…']:[]),...labels.slice(-2)].filter(Boolean).join(' › ')
 return {name,depth:labels.length}
}
function validProof(proof){
 if(!proof||typeof proof.filename!=='string'||!/^[a-z0-9]{1,28}\.gcode(?:\.3mf)?$/i.test(proof.filename))throw Error('Die gespeicherte Dateibezeichnung ist ungültig.')
 checkFile({bytes:proof.bytes,sha:proof.sha256})
}
async function inspectDir(chosen){
 if(!path.isAbsolute(chosen)||/^(?:\\\\|\/\/)/.test(chosen))throw Error('Bitte einen lokalen Datenträger wählen.')
 const root=await fs.realpath(chosen)
 if(/^(?:\\\\|\/\/)/.test(root))throw Error('Bitte einen lokalen Datenträger wählen.')
 const s=await fs.lstat(root,{bigint:true})
 if(!s.isDirectory())throw Error('Bitte einen Zielordner wählen.')
 return {root,ino:s.ino,dev:s.dev,birth:s.birthtimeNs}
}
async function sameTarget(target){
 const a=await inspectDir(target.root)
 if(a.root!==target.root||a.dev!==target.dev||a.ino!==target.ino||a.birth!==target.birth)throw Error('Das Ziel hat sich geändert. Ordner erneut auswählen.')
}
async function freeSpace(target){
 await sameTarget(target)
 const {bavail,bsize}=await fs.statfs(target.root,{bigint:true})
 return Number(bavail*bsize)
}
const cancelled=()=>Object.assign(Error('Kopie abgebrochen.'),{cancelled:true})
const active=signal=>{if(signal.aborted)throw cancelled()}
async function existing(file){
 try{return await fs.lstat(file,{bigint:true})}
 catch(e){if(e.code==='ENOENT')return null;throw e}
}
const original=(a,b)=>a&&b&&b.isFile()&&a.dev===b.dev&&a.ino===b.ino&&a.birthtimeNs===b.birthtimeNs
async function cleanOwned(file,identity){
 if(!identity)return
 const now=await existing(file)
 if(original(identity,now))await fs.unlink(file)
}
// Hash exactly the bytes from the open handle. When writing, use a unique
// scratch file. Failure, cancellation or a changed source cannot publish it.
async function transfer(source,expected,signal,progress,dest=null,identity=null){
 checkFile(expected)
 active(signal)
 const input=await fs.open(source,'r')
 try{
  const before=await input.stat({bigint:true})
  if(!before.isFile()||Number(before.size)!==expected.bytes||identity&&!original(identity,before))return false
  const hash=createHash('sha256')
  const buffer=Buffer.allocUnsafe(Math.min(chunkSize,expected.bytes))
  let total=0
  while(total<expected.bytes){
   active(signal)
   const {bytesRead}=await input.read(buffer,0,Math.min(buffer.length,expected.bytes-total),total)
   if(!bytesRead)return false
   hash.update(buffer.subarray(0,bytesRead))
   if(dest){
    let pos=0
    while(pos<bytesRead){
     const result=await dest.write(buffer,pos,bytesRead-pos,total+pos)
     if(!result.bytesWritten)throw Error('Datenträger nimmt keine Daten an.')
     pos+=result.bytesWritten
    }
   }
   total+=bytesRead
   progress(total)
  }
  active(signal)
  const after=await input.stat({bigint:true})
  return before.size===after.size&&before.mtimeNs===after.mtimeNs&&hash.digest('hex')===expected.sha
 }finally{await input.close()}
}
async function copyOne(target,row,signal,progress,options={}){
 const {filename,source}=row
 const scratch=path.join(target.root,'.slicer-'+randomUUID()+'.part')
 const to=path.join(target.root,filename)
 let tmp,own,done=false
 try{
  await sameTarget(target)
  const staged=await fs.open(scratch,'wx',0o600)
  try{
   tmp=await staged.stat({bigint:true})
   if(!await transfer(source.file,source,signal,n=>progress('write',n),staged))
    throw Error('Die berechnete Datei hat sich verändert. Bitte neu slicen.')
   await staged.sync()
  }finally{await staged.close()}
  await sameTarget(target)
  active(signal)
  if(!original(tmp,await existing(scratch)))throw Error('Die Zwischendatei wurde ausgetauscht.')
  // link() publishes a complete name without replacing an existing entry.
  // FAT media do not support hard links. Copy exclusively in that case.
  try{
   await (options.link??fs.link)(scratch,to)
   own=tmp
  }catch(e){
   if(!['ENOSYS','ENOTSUP','EOPNOTSUPP','EPERM','EINVAL','UNKNOWN','EACCES','EXDEV'].includes(e.code))throw e
   active(signal)
   await sameTarget(target)
   const final=await fs.open(to,'wx',0o600)
   try{
    own=await final.stat({bigint:true})
    if(!await transfer(scratch,source,signal,n=>progress('publish',n),final,tmp))throw Error('Die Zwischendatei stimmt nicht mehr überein.')
    await final.sync()
   }finally{await final.close()}
  }
  active(signal)
  await sameTarget(target)
  progress('read',0)
  if(!await transfer(to,source,signal,n=>progress('read',n),null,own))throw Error('Prüfsumme der geschriebenen Datei weicht ab. Datenträger prüfen.')
  active(signal)
  if(!original(own,await existing(to)))throw Error('Datei nach dem Kopieren nicht mehr vorhanden.')
  await sameTarget(target)
  done=true
 }finally{
  // Restrict cleanup to the entries created by this operation. Never remove
  // a pre-existing, replaced, or foreign file, even on a failed transfer.
  if(!done&&own)await cleanOwned(to,own).catch(()=>{})
  await cleanOwned(scratch,tmp).catch(()=>{})
 }
}
class MediaCopy{
 constructor({store,choose,confirm,progress=()=>{},options={}}){
  this.store=store;this.choose=choose;this.confirm=confirm;this.progress=progress;this.options=options
  this.session=null;this.busy=false;this.controller=null
 }
 async request(input={}){
  const {op}=input
  if(op==='stop'){
   if(this.controller&&this.controller.id===input.task)this.controller.abort()
   return null
  }
  if(this.busy)throw Error('Eine andere Datenträgerprüfung läuft noch.')
  this.busy=true
  try{
   if(op==='folder'){
    const selected=await this.choose('folder')
    if(!selected)return null
    const target=await inspectDir(selected)
    const free=await freeSpace(target)
    this.session={key:randomUUID(),target}
    return {key:this.session.key,free,...location(target.root)}
   }
   if(op==='proof')return await this.run(input.task,signal=>this.proof(input,signal))
   const session=this.session
   if(op==='forget'){
    if(session&&session.key===input.key)this.session=null
    return null
   }
   if(!session||session.key!==input.key)throw Error('Zielordner erneut auswählen.')
   if(op==='plan')return await this.plan(session,input)
   if(op==='copy')return await this.run(input.task,signal=>this.copy(session,input,signal))
   throw Error('Unbekannte Datenträgeraktion.')
  }catch(e){throw Error(displayError(e))}
  finally{this.busy=false}
 }
 async run(id,fn){
  if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,72}$/.test(id))throw Error('Unbekannte Kopie.')
  const ctrl=this.controller=new AbortController()
  ctrl.id=id
  try{return await fn(ctrl.signal)}finally{this.controller=null}
 }
 async proof({proof,task},signal){
  validProof(proof)
  const file=await this.choose('proof',proof.filename)
  if(!file||signal.aborted)return null
  if(!path.isAbsolute(file)||/^(?:\\\\|\/\/)/.test(file))throw Error('Bitte eine lokale Datei wählen.')
  const s=await existing(file)
  if(!s?.isFile())throw Error('Bitte eine Druckdatei auswählen.')
  if(Number(s.size)!==proof.bytes)return false
  try{
   const ok=await transfer(file,{sha:proof.sha256,bytes:proof.bytes},signal,bytes=>this.progress({task,index:1,total:1,step:'read',bytes,max:proof.bytes}),null,s)
   return !!(ok&&original(s,await existing(file)))
  }catch(e){if(signal.aborted)return null;throw e}
 }
 async plan(session,{items,prefix,format}){
  session.plan=null
  if(!['code','packet'].includes(format)||!Array.isArray(items)||items.length<1||items.length>200)throw Error('Druckplatten und Ausgabeformat prüfen.')
  if(typeof prefix!=='string'||prefix.length>120)throw Error('Kürzeren Namen wählen.')
  const target=session.target,free=await freeSpace(target)
  const used=new Set(),rows=[],distinct=new Set(),numbers=new Set()
  let bytes=0,required=0
  for(const entry of items){
   const {token,index,name}=entry||{}
   if(!Number.isInteger(index)||index<1||index>200||distinct.has(index)||typeof name!=='string')throw Error('Ungültige oder mehrfache Plattennummer.')
   distinct.add(index)
   const record=this.store.get(token)
   if(format==='packet'&&record.id?.startsWith('Anycubic/'))throw Error('Für diesen Datenträgerexport G-Code wählen.')
   const source=record[format]
   if(!source)throw Error('Für Platte '+index+' fehlt die ausgewählte Druckdatei.')
   checkFile(source)
   let copy=0,filename
   const seq=entry.order??rows.length+1
   if(!Number.isInteger(seq)||seq<1||seq>200||numbers.has(seq))throw Error('Ungültige Reihenfolge.')
   numbers.add(seq)
   const item={source,name,digits:items.length>=100||entry.digits===3?3:2}
   do{
    if(copy>499)throw Error('Zu viele gleichnamige Kopien. Anderen Kurznamen wählen.')
    filename=shortFile(item,seq,format,prefix,copy++)
   }while(used.has(filename.toLowerCase())||await existing(path.join(target.root,filename)))
   used.add(filename.toLowerCase())
   rows.push({index,filename,source,token,format,adjusted:copy>1,record})
   bytes+=source.bytes
   required=Math.max(required,bytes+source.bytes)
  }
  const id=randomUUID()
  session.plan={id,rows,required}
  return {id,free,bytes,required,rows:rows.map(r=>({index:r.index,filename:r.filename,bytes:r.source.bytes,adjusted:r.adjusted}))}
 }
 async copy(session,{id,task},signal){
  const batch=session.plan
  if(!batch||id!==batch.id)throw Error('Dateiliste erneut prüfen.')
  const {target}=session
  const files=[]
  const verify=async()=>{
   if(await freeSpace(target)<batch.required)throw Error('Zu wenig Platz für die Dateien und die temporäre Kopie.')
   for(const r of batch.rows){
    if(this.store.get(r.token)!==r.record)throw Error('Die Druckplatte wurde nachträglich geändert.')
    if(await existing(path.join(target.root,r.filename)))throw Error('Der Dateiname ist inzwischen belegt. Ziel erneut prüfen.')
   }
  }
  await verify()
  if(signal.aborted||!await this.confirm(batch.rows.map(r=>r.record)))return null
  await verify()
  session.plan=null
  let last=0,phase=''
  for(const [i,row] of batch.rows.entries()){
   const {index,filename,source,format}=row
   try{
    active(signal)
    await copyOne(target,row,signal,(step,bytes)=>{
     const now=Date.now()
     if(phase===step&&now-last<80&&bytes<source.bytes)return
     last=now;phase=step
     this.progress({task,index:i+1,total:batch.rows.length,filename,step,bytes,max:source.bytes})
    },this.options)
    files.push({index,filename,format,sha256:source.sha,bytes:source.bytes,at:Date.now()})
   }catch(error){
    return {files,error:displayError(error),failed:index,cancelled:signal.aborted}
   }
  }
  return {files}
 }
}
module.exports={MediaCopy,simpleName,shortFile,location,displayError,validProof}

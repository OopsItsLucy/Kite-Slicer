// A verified copy says nothing about whether, where or how often it was
// printed. Keep receipts outside the network transfer queue and job ledger.
// Explicit fields only. Never retain a path, device object, G-code or mesh.
import {receiptRelay} from './relay-use.mjs'
import {massFromLength} from './cost.mjs'
import {isActive} from './ledger.mjs'
import {distinctJobs} from './print-records.mjs'

const array=v=>Array.isArray(v)?v:[]
const safe=(value,n=160)=>typeof value==='string'?value.trim().replace(/[\u0000-\u001f]/g,' ').slice(0,n):''
const label=(v,n)=>typeof v==='string'&&!/(?:^[\\/~]|[a-z]:[\\/]|:\/\/|[\\]|\.\.[/])/i.test(v.trim())?safe(v,n):''
const profile=v=>typeof v==='string'&&/^[^\\/:]{1,180}(?:\/[^\\/:]{1,180})?$/.test(v)&&!v.includes('..')?safe(v,360):''
const validId=v=>typeof v==='string'&&/^[a-z0-9_-]{1,100}$/i.test(v)
const ok=(v,message)=>{if(!v)throw Error(message)}
const ms=v=>Number.isSafeInteger(v)&&v>=1e11&&v<8640000000000000
const range=(v,lo,hi)=>typeof v==='number'&&Number.isFinite(v)&&v>=lo&&v<=hi
const number=(v,lo=.000001,hi=1e9)=>range(v,lo,hi)?v:null
const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=1e9?v:null
const round=n=>Math.round(n*1e6)/1e6
const key=file=>JSON.stringify([file.filename.toLowerCase(),file.sha256,file.bytes,file.at,file.index,file.format])
const colour=v=>typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v)?v.toUpperCase():''
const basename=s=>String(s||'').trim().split(/[\\/]/).at(-1)

function verified(f){
 return f&&typeof f.filename==='string'&&/^[a-z0-9]{1,28}\.gcode(?:\.3mf)?$/i.test(f.filename)&&
  typeof f.sha256==='string'&&/^[a-f0-9]{64}$/.test(f.sha256)&&Number.isSafeInteger(f.bytes)&&f.bytes>0&&f.bytes<=0xffffffff&&
  f.format===(/\.3mf$/i.test(f.filename)?'packet':'code')&&Number.isSafeInteger(f.index)&&f.index>0&&f.index<=999&&ms(f.at)
}
export function offlineProofData(receipt){
 ok(verified(receipt),'Der Kopierbeleg ist unvollständig.')
 const {filename,sha256,bytes}=receipt
 return {filename,sha256,bytes}
}
export function recordProof(receipt,equal,now=Date.now()){
 ok(verified(receipt)&&typeof equal==='boolean'&&ms(now)&&now>=receipt.at-90000,'Ungültiges Prüfergebnis.')
 receipt.lastCheck={at:now,equal}
}
export function setCopyNote(receipt,note){
 ok(verified(receipt)&&typeof note==='string'&&note.length<=1200,'Notiz auf 1.200 Zeichen kürzen.')
 receipt.note=note.trim()
}

// File masses use grams, while filament paths use millimetres. If a single
// slot cannot be identified, never distribute the total over arbitrary tools.
function snapshot(inv,p){
 const stats=p.stats,tools=array(p.tools)
 const used=new Set(array(stats.used).filter(i=>Number.isInteger(i)&&i>=0&&i<64))
 const weights=array(stats.grams),lengths=array(stats.lengths)
 const size=Math.max(tools.length,weights.length,lengths.length,...Array.from(used,x=>x+1))
 const total=number(stats.total),usage=[]
 const spools=new Map(array(inv.spools).filter(s=>validId(s?.id)).map(s=>[s.id,s]))
 const invalidAmount=n=>n!=null&&!range(n,0,1e9)
 let incomplete=size>64||array(stats.used).some(i=>!used.has(i))||invalidAmount(stats.total)||
  weights.some(invalidAmount)||lengths.some(invalidAmount)
 for(let i=0;i<Math.min(64,size);i++){
  const t=tools[i]||{}
  const mm=number(lengths[i]),weight=number(weights[i])
  if(!weight&&!mm&&!used.has(i)&&!(total&&size===1))continue
  const diameter=number(stats.diameter?.[i]??t.diameter,.5,5)
  const density=number(stats.density?.[i]??t.overrides?.density??t.density,.1,10)
  const type=label(t.type||stats.types?.[i],40),color=colour(t.color||stats.colors?.[i])
  const s=validId(t.spool)?spools.get(t.spool):null
  const linked=s&&!s.archived&&type&&color&&label(s.type).toUpperCase()===type.toUpperCase()&&colour(s.color)===color&&
   diameter&&Math.abs(s.diameter-diameter)<.01
  const price=(linked?number(s.price,0,9999):null)??number(t.overrides?.price??t.price,0,9999)
  let grams=weight
  if(!grams&&mm&&density&&diameter)grams=number(round(massFromLength(mm,diameter,density)))
  if(!grams&&total&&(size===1||used.size===1&&used.has(i)&&!weights.some(x=>x>0)))grams=total
  // The path reader may substitute a generic feed and density if the
  // generated file lacks them. Those defaults do not prove a slot weight.
  if(stats.estimate&&!(number(stats.density?.[i],.1,10)&&number(stats.diameter?.[i],.5,5)))grams=null
  if(!grams)incomplete=true
  usage.push({slot:i+1,type,color,material:label(t.material||stats.slots?.[i],256),diameter,density,
   spool:s?.id||null,price,grams,mm,derived:!!stats.estimate||!weight})
 }
 const sum=round(usage.reduce((a,line)=>a+(line.grams||0),0))
 if(!usage.length||total&&Math.abs(total-sum)>Math.max(.05,.01*usage.length))incomplete=true
 return {
  title:safe(basename(p.name),180),printer:label(p.profile||p.machine,160),profile:profile(p.id),process:label(p.process,256),
  nozzle:number(stats.nozzle,.05,5),seconds:number(stats.seconds,1,1e8),layers:count(stats.layerCount)||null,changes:count(stats.changes),
  tandem:['copy','mirror'].includes(stats.tandem)?stats.tandem:null,
  grams:stats.estimate&&incomplete?null:total||(!incomplete&&sum)||null,...(stats.pellet?{pellet:true,usage:[],incomplete:true}:{usage,incomplete})
 }
}
function validLine(l){
 return l&&Number.isInteger(l.slot)&&l.slot>=1&&l.slot<=64&&typeof l.type==='string'&&typeof l.material==='string'&&
  (l.color===''||colour(l.color))&&(l.spool==null||validId(l.spool))&&
  (l.diameter==null||range(l.diameter,.5,5))&&(l.density==null||range(l.density,.1,10))&&
  (l.price==null||range(l.price,0,9999))&&(l.grams==null||number(l.grams))&&(l.mm==null||number(l.mm))
}
export function validOfflineReceipt(v){
 return !!(v?.version===1&&validId(v.id)&&verified(v)&&['title','printer','profile','process','note'].every(k=>typeof v[k]==='string')&&
  (v.grams==null||number(v.grams))&&(v.seconds==null||number(v.seconds,1,1e8))&&typeof v.incomplete==='boolean'&&
  Array.isArray(v.usage)&&v.usage.length<=64&&v.usage.every(validLine)&&new Set(v.usage.map(l=>l.slot)).size===v.usage.length&&
  Array.isArray(v.links)&&v.links.every(l=>validId(l?.job)&&ms(l.at))&&(!v.ignoredAt||ms(v.ignoredAt)))
}
export function offlineReceipts(inv){
 const found=new Map(),proofs=new Map()
 for(const r of array(inv?.offline))if(validOfflineReceipt(r)){
  found.set(r.id,found.has(r.id)?null:r)
  const k=key(r)
  proofs.set(k,proofs.has(k)?null:r)
 }
 return [...found.values()].filter(r=>r&&proofs.get(key(r))===r)
}
export function offlineReceipt(inv,id){
 const r=offlineReceipts(inv).find(r=>r.id===id)
 ok(r,'Der Offline-Beleg fehlt oder ist nicht eindeutig.')
 return r
}
export function addOfflineCopies(inv,records,now=Date.now()){
 ok(inv&&Array.isArray(records)&&ms(now),'Liste der geprüften Kopien prüfen.')
 ok(inv.offline==null||Array.isArray(inv.offline),'Das lokale Belegarchiv ist beschädigt.')
 const found=new Map(offlineReceipts(inv).map(r=>[key(r),r]))
 const occupied=new Set(array(inv.offline).filter(verified).map(key))
 const result={added:0,duplicates:0,skipped:0,ids:[]}
 const ids=new Set(),pending=[]
 for(const row of records){
  const {file:f,p}=row||{}
  if(!verified(f)||f.at>now+120000||!p?.stats||typeof p.stats!=='object'||Array.isArray(p.stats)||p.external){result.skipped++;continue}
  const fingerprint=key(f),known=found.get(fingerprint)
  if(known){ids.add(known.id);result.duplicates++;continue}
  if(occupied.has(fingerprint)){result.skipped++;continue}
  const r={version:1,id:crypto.randomUUID(),...offlineProofData(f),at:f.at,index:f.index,format:f.format,
   ...snapshot(inv,p),links:[],note:'',ignoredAt:null}
  const relay=receiptRelay(row.relay,r,inv)
  if(relay){
   r.relay=relay
   // The tool itself has no single physical spool during a relay.
   r.usage[0].spool=null
   r.usage[0].price=null
  }else if(p.refillUnclear||p.refillCount||p.stats?.events?.some?.(ev=>ev?.type==='pause')){
   r.checkChanges=true
  }
  if(!validOfflineReceipt(r)){result.skipped++;continue}
  pending.push(r);found.set(fingerprint,r);ids.add(r.id)
 }
 if(pending.length)(inv.offline??=[]).push(...pending)
 result.ids=[...ids];result.added=pending.length
 return result
}

// Book an existing printer history entry by reference only. Shared receipts
// never add a second job or touch its previous assignments or review.
export function offlineIndex(inv){
 const receipts=offlineReceipts(inv)
 const known=new Map(receipts.map(r=>[r.id,r]))
 const jobs=new Map(distinctJobs(inv).map(j=>[j.id,j]))
 const seen=new Set(),duplicates=new Set()
 for(const j of inv.jobs)if(j?.id){
  if(seen.has(j.id))duplicates.add(j.id)
  seen.add(j.id)
 }
 const owners=new Map(),groups=new Map(receipts.map(r=>[r.id,[]]))
 const broken=new Set(),linked=(receipt,id)=>{
  const prior=owners.get(id)
  if(owners.has(id)){
   owners.set(id,null)
   if(prior)broken.add(prior)
   broken.add(receipt.id)
  }else owners.set(id,receipt.id)
  if(!jobs.has(id)||duplicates.has(id)){
   owners.set(id,null)
   broken.add(receipt.id)
  }
 }
 for(const j of jobs.values())if(j.offline){
  if(known.has(j.offline)&&j.local)linked(known.get(j.offline),j.id)
  else owners.set(j.id,null)
 }
 for(const r of receipts)for(const l of r.links)linked(r,l.job)
 for(const [id,owner] of owners){
  const j=jobs.get(id)
  if(j&&owner)groups.get(owner).push(j)
 }
 for(const group of groups.values())group.sort((a,b)=>b.start-a.start)
 const copies=receipts.map(r=>{
  const runs=groups.get(r.id)
  const status=broken.has(r.id)?'check':runs.length?'printed':r.ignoredAt?'ignored':'open'
  return {r,runs,status}
 }).sort((a,b)=>b.r.at-a.r.at)
 return {copies,groups,jobs,owners,broken,duplicates}
}
export function unresolvedCopies(inv){
 return inv?offlineIndex(inv).copies.filter(c=>['open','check'].includes(c.status)).length:0
}
export function copyForJob(inv,id){
 if(!inv||!id)return null
 const {jobs,owners}=offlineIndex(inv)
 return jobs.has(id)?owners.get(id)||null:null
}
export function ignoreCopy(inv,id,ignore=true,now=Date.now()){
 const {r,runs,status}=offlineIndex(inv).copies.find(c=>c.r.id===id)||{}
 ok(r&&status!=='check'&&!runs.length&&ms(now),'Nur unbelegte Kopien können zurückgestellt werden.')
 r.ignoredAt=ignore?now:null
}

const filename=v=>basename(v).toLowerCase().replace(/\.gcode\.3mf$/,'.gcode')
export function offlineCandidates(inv,r,index=offlineIndex(inv)){
 const matches=[]
 for(const j of index.jobs.values()){
  if(!j.file||filename(j.file)!==filename(r.filename)||j.start<r.at-90000)continue
  const owner=index.owners.get(j.id)
  if(owner===r.id)continue
  const reason=index.duplicates.has(j.id)?'Eintrag nicht eindeutig':
   index.owners.has(j.id)?'Schon einem Beleg zugeordnet':isActive(j)?'Druck läuft':
   !['finished','failed','cancelled','unfinished'].includes(j.state)?'Ergebnis offen':
   r.profile&&j.profile&&j.profile!==r.profile?'Anderes Druckerprofil':''
  matches.push({job:j,reason})
 }
 return matches.sort((a,b)=>b.job.start-a.job.start)
}
export function linkOfflineJob(inv,id,jobId,now=Date.now()){
 const index=offlineIndex(inv),r=offlineReceipt(inv,id)
 ok(!index.broken.has(id)&&!r.ignoredAt&&ms(now),'Kopierbeleg zuerst prüfen.')
 const choice=offlineCandidates(inv,r,index).find(x=>x.job.id===jobId)
 ok(choice&&!choice.reason,choice?.reason||'Für diese Datei ist kein passender Druck frei.')
 ok(validId(jobId),'Auftragskennung prüfen.')
 r.links.push({job:jobId,at:now})
}
export function unlinkOfflineJob(inv,id,jobId){
 const r=offlineReceipt(inv,id)
 ok(r.links.some(l=>l.job===jobId),'Nur nachträgliche Verknüpfungen lassen sich aufheben.')
 r.links=r.links.filter(l=>l.job!==jobId)
}

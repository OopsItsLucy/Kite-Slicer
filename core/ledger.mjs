import {pelletProfile} from './feed-units.mjs'
// The printer reports cumulative length for the entire print. Debit only
// consecutive, confirmed readings from the same material source. Ambiguous
// intervals are left for explicit reconciliation in the print log.
import {massFromLength,lengthFromMass} from './cost.mjs'
const id=()=>crypto.randomUUID()
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x))
const round=x=>Math.round(x*1e6)/1e6
const finite=(x,lo=0,hi=Number.MAX_SAFE_INTEGER)=>Number.isFinite(+x)&&x!=null&&x!==''&&+x>=lo&&+x<=hi
const scalar=(x,max=120)=>String(x??'').trim().slice(0,max)
const ensure=(x,msg)=>{if(!x)throw Error(msg)}
export const materialDensities={PLA:1.24,'PLA+':1.24,PETG:1.27,PET:1.38,ABS:1.04,ASA:1.07,TPU:1.2,TPE:1.2,PA:1.14,PC:1.2,HIPS:1.04,PVA:1.19,PVB:1.08,PP:.9,'PA-CF':1.15,'PETG-CF':1.30,'PLA-CF':1.27}
export const isActive=job=>['printing','paused'].includes(job?.state)
const finalStatus=j=>['finished','failed','cancelled','unfinished','unknown'].includes(j?.state)
export const jobStates={printing:'Druckt',paused:'Pausiert',finished:'Erfolgreich',unfinished:'Unvollständig',failed:'Fehlgeschlagen',cancelled:'Abgebrochen',unknown:'Ungeklärt'}
export const channel=(device,key)=>device+'|'+key
export const signature=slot=>slot?[String(slot.type||'').trim(),slot.color||''].join('/').toUpperCase():''
export const atMS=value=>finite(value,1,8640000000000000)?Number(value)*(+value<100000000000?1000:1):0
export function normalize(inv={}){
 for(let key of ['spools','jobs','entries','plans'])if(!Array.isArray(inv[key]))inv[key]=[]
 if(!inv.assignments||Array.isArray(inv.assignments)||typeof inv.assignments!=='object')inv.assignments={}
 return inv
}
export function normalizeSpool(input,old=null,now=Date.now()){
 const base=old||{}
 const v={...base,...input}
 const total=+v.total
 ensure(scalar(v.name),'Gib der Spule einen Namen.')
 ensure(scalar(v.type),'Material angeben.')
 ensure(/^#[0-9a-f]{6}$/i.test(v.color),'Farbe prüfen.')
 for(let [k,min,max,label] of [['total',1,200000,'Nenngewicht'],['remaining',0,200000,'Restmenge'],['diameter',.5,5,'Durchmesser'],['density',.1,10,'Dichte'],['price',0,9999,'Preis'],['tare',0,30000,'Leergewicht'],['threshold',0,200000,'Warnschwelle']]){
  ensure(finite(v[k],min,max),label+' · Zahl zwischen '+min+' und '+max+' erforderlich.')
 }
 return {
  id:base.id||id(),created:base.created||now,updated:now,archived:!!base.archived,
  name:scalar(v.name,90),brand:scalar(v.brand,80),type:scalar(v.type,32),color:v.color.toUpperCase(),
  total,remaining:round(+v.remaining),diameter:+v.diameter,density:+v.density,price:+v.price,tare:+v.tare,threshold:+v.threshold,
  location:scalar(v.location,90),lot:scalar(v.lot,80),code:scalar(v.code,100),bought:scalar(v.bought,12),opened:scalar(v.opened,12),dried:scalar(v.dried,12),notes:scalar(v.notes,1200),profile:scalar(v.profile,256)
 }
}
export function spoolBy(inv,spool){return inv.spools.find(s=>s.id===spool)}
export function binding(inv,device,key){
 const item=inv.assignments[channel(device,key)]
 const spool=item&&spoolBy(inv,item.spool)
 return spool&&!spool.archived?{...item,item,spool}:null
}
export function unbind(inv,spool){
 for(let [key,item] of Object.entries(inv.assignments))if(item.spool===spool)delete inv.assignments[key]
}
export function assign(inv,device,slot,spool,auto=true,now=Date.now()){
 const key=channel(device,slot.key)
 if(!spool){delete inv.assignments[key];return}
 const s=spoolBy(inv,spool)
 ensure(s&&!s.archived,'Spule nicht verfügbar.')
 ensure(!slot.type||slot.type.toUpperCase()===s.type.toUpperCase(),'Materialtyp stimmt nicht mit dem Platz überein.')
 unbind(inv,spool)
 inv.assignments[key]={spool,device,key:slot.key,slot:slot.slot||0,signature:signature(slot),auto:!!auto,since:now,link:id()}
}
export const assignedTo=(inv,spool)=>Object.values(inv.assignments).find(x=>x.spool===spool)
export const jobsFor=(inv,spool)=>new Set(inv.entries.filter(x=>x.spool===spool&&x.job&&!x.void).map(x=>x.job))
export function putSpool(inv,data,oldId,now=Date.now()){
 normalize(inv)
 const old=oldId&&spoolBy(inv,oldId)
 if(oldId&&!old)throw Error('Spule nicht gefunden.')
 const s=normalizeSpool(data,old||null,now)
 if(s.code&&inv.spools.some(x=>x.id!==s.id&&x.code===s.code))throw Error('Dieser eigene Code ist schon vergeben.')
 if(!old){
  inv.spools.push(s)
  inv.entries.push({id:id(),spool:s.id,at:now,delta:s.remaining,method:'initial',balance:s.remaining})
 }else{
  const diff=s.remaining-old.remaining
  if(old.type!==s.type)unbind(inv,s.id)
  Object.assign(old,s)
  if(Math.abs(diff)>1e-6)inv.entries.push({id:id(),spool:s.id,at:now,delta:round(diff),method:'correction',balance:s.remaining})
 }
 return old||s
}
export function adjust(inv,spool,delta,method,fields={},now=Date.now()){
 let s=spoolBy(inv,spool)
 ensure(s&&!s.archived,'Spule nicht verfügbar.')
 ensure(finite(delta,-200000,200000),'Menge prüfen.')
 const next=round(clamp(s.remaining+delta,0,200000))
 const effective=round(next-s.remaining)
 let entry={id:id(),spool,method,at:now,delta:effective,balance:next,...fields}
 // Keep the material identity at the time of use. Later edits to the spool
 // must not recolour a finished print or move it to another material group.
 if(['auto','manual','plan','use'].includes(method)){
  entry.type=s.type;entry.color=s.color;entry.diameter=s.diameter
 }
 if(delta<-s.remaining)entry.uncovered=round(-delta-s.remaining)
 s.remaining=next;s.updated=now
 inv.entries.push(entry)
 return entry
}
export function assignUsage(inv,job,spool,mm,method='manual',now=Date.now()){
 const s=spoolBy(inv,spool)
 ensure(s&&!s.archived,'Spule nicht verfügbar.')
 ensure(finite(mm,.000001,1e9),'Filamentlänge prüfen.')
 const grams=round(massFromLength(mm,s.diameter,s.density))
 const price=round(grams*s.price/1000)
 const prev=method==='auto'&&inv.entries.findLast(e=>e.spool===spool)
 if(prev&&prev.job===job.id&&prev.method===method&&!prev.void&&prev.price===s.price&&prev.diameter===s.diameter&&prev.density===s.density&&
  prev.type===s.type&&prev.color===s.color&&new Date(prev.at).toDateString()===new Date(now).toDateString()){
  const next=round(Math.max(0,s.remaining-grams))
  prev.uncovered=round((prev.uncovered||0)+Math.max(0,grams-s.remaining))
  prev.delta=round(prev.delta+next-s.remaining);prev.grams=round(prev.grams+grams)
  prev.cost=round(prev.cost+price);prev.mm=round(prev.mm+mm);prev.at=now;prev.balance=next
  s.updated=now;s.remaining=next
  return prev
 }
 return adjust(inv,spool,-grams,method,{job:job.id,mm:round(mm),grams,cost:price,price:s.price,diameter:s.diameter,density:s.density},now)
}
export function reverse(inv,entry,now=Date.now()){
 ensure(entry&&!entry.void&&['auto','plan','manual','use','weight','correction'].includes(entry.method),'Buchung kann nicht zurückgenommen werden.')
 const res=adjust(inv,entry.spool,-entry.delta,'reversal',{reverts:entry.id},now)
 entry.void=res.id
 return res
}
export function usageFor(inv,job){
 const entries=inv.entries.filter(e=>e.job===job.id&&!e.void)
 const total=k=>round(entries.reduce((s,x)=>s+Number(x[k]||0),0))
 const mm=total('mm'),grams=total('grams'),cost=total('cost'),uncovered=total('uncovered')
 let pending=Math.max(0,(job.mm||0)-mm)
 // Ignore sub-millimetre jitter in firmware totals and presentation.
 if(pending<.5)pending=0
 return {entries,mm,grams,cost,pending,uncovered,extra:Math.max(0,mm-(job.mm||0))}
}
export function reconcile(inv,job,rows,now=Date.now()){
 ensure(!isActive(job),'Erst nach Druckende manuell zuordnen.')
 ensure(rows.length,'Mindestens eine Menge eintragen.')
 const before=usageFor(inv,job)
 let sum=0
 for(const x of rows){
  const s=spoolBy(inv,x.spool)
  ensure(s&&!s.archived,'Eine verfügbare Spule auswählen.')
  ensure(finite(x.mm,.000001,1e9),'Menge prüfen.')
  sum+=x.mm
 }
 if(job.mm>0)ensure(sum<=before.pending+.5,'Die Mengen überschreiten den noch offenen Verbrauch.')
 for(let x of rows)assignUsage(inv,job,x.spool,x.mm,'manual',now)
 if(!job.mm)job.mm=round(sum)
 job.reconciledAt=now
 return usageFor(inv,job)
}
function findJob(inv,d,ref,at,file){
 let j=inv.jobs.find(j=>j.device===d.id&&j.ref===String(ref))
 if(!j&&d.type==='moonraker'&&file)j=inv.jobs.find(j=>j.device===d.id&&j.file===file&&Math.abs(j.start-at)<4000)
 return j
}
function createJob(inv,d,ref,start,file,state,now){
 const j={id:id(),device:d.id,deviceName:d.name,profile:d.profile,ref:String(ref),start,file:scalar(file,340),state,seconds:0,mm:0,seen:now}
 inv.jobs.push(j);return j
}
export function importHistory(inv,d,history,now=Date.now()){
 normalize(inv)
 let count=0
 for(let x of history){
  if(!x.id||!atMS(x.start)||!Object.hasOwn(jobStates,x.state))continue
  let j=findJob(inv,d,x.id,atMS(x.start),x.file)
  if(!j){j=createJob(inv,d,x.id,atMS(x.start),x.file,x.state,now);count++}
  j.imported=true
  if(x.file)j.file=scalar(x.file,340)
  j.multi||=!!x.multi
  if(finite(x.seconds))j.seconds=Math.max(j.seconds||0,+x.seconds)
  if(finite(x.mm)&&+x.mm>0&&!j.manualMM){
   j.mm=round(+x.mm)
   delete j.estimatedMM
   j.cursor=Math.max(j.cursor||0,j.mm)
  }
  const live=d.status?.online&&d.status?.active&&String(d.status.jobId)===String(x.id)
  if(!live&&(!isActive(x)||!finalStatus(j)))j.state=x.state
  if(live)j.state=d.status.state
 }
 return count
}
export function readSource(inv,d,status){
 if(pelletProfile(d.profile))return null
 const requiresBox=d.type==='creality'&&(status.cfs||status.slots?.some(t=>t.loaded))||
  d.type==='anycubic'&&status.ace||d.type==='bambu'&&(status.ams||status.slotKey==='external')
 let slot=requiresBox?status.slots?.find(t=>t.key===status.slotKey&&t.loaded):{key:'direct',slot:0}
 if(!slot)return null
 const v=binding(inv,d.id,slot.key)
 if(!v||!v.auto||v.signature!==signature(slot))return null
 const seen=requiresBox?status.boxSeen:status.seen
 if(!finite(seen,1))return null
 if(d.type==='creality'&&(!status.lengthSeen||Math.abs(seen-status.lengthSeen)>9500))return null
 return {spool:v.spool.id,link:v.link,seen,since:v.since,slot:slot.key}
}
// A confirmed tool slot can still contain several manually changed rolls.
// Suppress automatic attribution even when a file name is ambiguous.
const baseFile=f=>String(f||'').trim().split(/[\\/]/).at(-1).toLowerCase()
function manualFeed(inv,job,now){
 if(job.manualChanges)return true
 const filename=baseFile(job.file)
 return inv.plans?.some(p=>p.device===job.device&&p.profile===job.profile&&(p.manualChanges||p.pellet||p.relay)&&
  p.at<=now&&p.at<=job.start+90000&&(!filename||baseFile(p.filename)===filename))
}
export class Monitor{
 constructor(){this.last=new Map()}
 forget(device){this.last.delete(device)}
 apply(inv,d,status,now=Date.now()){
  normalize(inv)
  const prior=this.last.get(d.id)
  if(!status.online||!status.jobId||!status.start||!Number.isFinite(+status.start)){
   this.forget(d.id)
   return {}
  }
  const ref=String(status.jobId)
  let job=findJob(inv,d,ref,atMS(status.start),status.file)
  if(!status.active&&!job){this.forget(d.id);return {}}
  if(!job)job=createJob(inv,d,ref,atMS(status.start),status.file,status.state,now)
  const prevState=job.state
  if(status.active&&finalStatus(job)&&job.imported&&job.state==='finished')return {}
  let changed=prevState!==status.state
  for(const other of inv.jobs)if(other.device===d.id&&other!==job&&isActive(other)&&other.start<job.start){other.state='unknown';changed=true}
  if(status.file)job.file=scalar(status.file,340)
  job.seconds=Math.max(job.seconds||0,finite(status.elapsed)?+status.elapsed:0)
  job.state=Object.hasOwn(jobStates,status.state)?status.state:prevState==='finished'?'finished':status.percent>=99.95?'finished':'unknown'
  if(status.active)job.progress=clamp(+status.percent||0,0,100)
  if(status.slotKey)job.slotKey=status.slotKey
  job.seen=now
  const fresh=finite(status.mm,0,1e9)
  if(fresh&&!job.manualMM)job.mm=Math.max(job.mm,+status.mm)
  const reading=status.active&&fresh&&!manualFeed(inv,job,now)?readSource(inv,d,status):null
  let entry
  if(reading&&reading.seen>=reading.since&&now-reading.seen<15000){
   const current={...reading,job:job.id,mm:+status.mm}
   if(prior&&prior.job===job.id&&current.link===prior.link&&prior.seen===current.seen)return {job,changed}
   if(prior&&prior.job===job.id&&current.spool===prior.spool&&current.link===prior.link&&current.seen>prior.seen&&current.seen-prior.seen<16000){
    const from=Math.max(prior.mm,job.cursor||0)
    const delta=current.mm-from
    const elapsed=(current.seen-prior.seen)/1000
    if(delta>=.000001&&delta<Math.max(200,elapsed*125)){
     entry=assignUsage(inv,job,current.spool,delta,'auto',now)
     job.tracked=true
    }
   }
   job.cursor=Math.max(job.cursor||0,current.mm)
   this.last.set(d.id,current)
  }else{
   this.forget(d.id)
   if(fresh)job.cursor=Math.max(job.cursor||0,+status.mm)
  }
  return {job,entry,changed}
 }
}

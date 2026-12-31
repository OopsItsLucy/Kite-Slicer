// An explicit local print event is independent of the copy time. Preview
// against immutable values, revalidate at confirmation, then use the regular
// ledger for the entire batch. No printer connection or network receipt.
import {assignUsage,binding} from './ledger.mjs'
import {massFromLength,lengthFromMass} from './cost.mjs'
import {lockedSpools} from './stocktake.mjs'
import {offlineReceipt,offlineIndex,offlineCandidates} from './offline-records.mjs'

const round=v=>Math.round(v*1e6)/1e6
const finite=Number.isFinite
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):''
const requireValue=(ok,msg)=>{if(!ok)throw Error(msg)}
const label=s=>String(s||'').trim().toUpperCase()
const amount=(raw,name,min=.001,max=200000)=>{
 const s=typeof raw==='number'||typeof raw==='string'?String(raw).trim():''
 const v=/^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(s)?Number(s.replace(',','.')):NaN
 requireValue(finite(v)&&v>=min&&v<=max,name+' prüfen.')
 return round(v)
}
const selected=(r,id)=>r.usage.find(item=>item.slot===id)
const copyStates=new Set(['finished','failed','cancelled','unfinished'])
export const offlineMethods={g:'Gramm',m:'Meter',weigh:'Vorher und nachher wiegen',plan:'Planmenge schätzen',skip:'Nicht verwendet'}
export const identifiable=l=>!!(l?.type&&l?.color&&l.diameter)
export const sameStock=(s,l)=>!!(s&&identifiable(l)&&label(s.type)===label(l.type)&&
 label(s.color)===label(l.color)&&Math.abs(s.diameter-l.diameter)<.01)
export function mayUsePlan(r){
 if(r.incomplete||!r.grams||!r.usage.length||r.usage.some(l=>!l.grams))return false
 return Math.abs(r.usage.reduce((a,l)=>a+l.grams,0)-r.grams)<=Math.max(.05,r.usage.length*.01)
}

// Storage-only printers have their own local IDs and manual slot links. A
// network printer name is a label, separate from the live monitor's jobs.
export function offlinePrinters(inv,r,devices=[]){
 const names=new Set()
 const result=[]
 function add(value,name,from){
  const n=clean(name,120)
  if(!n||names.has(label(n)))return
  names.add(label(n));result.push({value,name:n,from})
 }
 add('profile',r.printer||r.profile||'Offline-Drucker','Profil')
 for(const j of inv.jobs)if(j?.local&&j.offline&&j.profile===r.profile&&typeof j.deviceName==='string'&&typeof j.device==='string'&&j.device.startsWith('offline-'))
  add('history@'+j.device,j.deviceName.replace(/^Offline · /,''),'Verlauf')
 for(const d of devices)if(d?.id&&r.profile&&d.profile===r.profile){
  if(d.type==='storage')result.push({value:'storage@'+d.id,name:clean(d.name,120),from:'Datenträger'})
  else add('known@'+d.id,d.name,'Gerätename')
 }
 return result
}
export function storageLink(inv,r,device,slot,devices=[]){
 if(!slot||!devices.some(d=>d?.type==='storage'&&d.id===device&&d.profile===r.profile&&Number.isInteger(d.places)&&slot<=d.places))return null
 const a=binding(inv,device,'slot'+slot)
 if(!a||a.auto!==false||a.slot!==slot||a.device!==device)return null
 return {spool:a.spool.id,name:a.spool.name,link:a.link,since:a.since}
}
function machine(inv,r,request,devices){
 const choices=offlinePrinters(inv,r,devices)
 const name=request.printer==='custom'?clean(request.custom,120):choices.find(x=>x.value===request.printer)?.name
 requireValue(name&&!/[\r\n]/.test(name),'Einen Drucker oder einen eigenen Namen wählen.')
 if(request.printer.startsWith('storage@'))return {device:request.printer.slice(8),deviceName:name}
 const deviceName='Offline · '+name
 const known=inv.jobs.find(j=>j?.local&&j.offline&&j.profile===r.profile&&label(j.deviceName)===label(deviceName)&&typeof j.device==='string'&&j.device.startsWith('offline-'))
 return {device:known?.device||'offline-'+request.key,deviceName}
}

export function offlineAmount(s,row,line,{plan=false,state}={}){
 const {mode}=row
 requireValue(s&&!s.archived,'Eine verfügbare Spule auswählen.')
 requireValue(finite(s.diameter)&&s.diameter>=.5&&s.diameter<=5&&finite(s.density)&&s.density>=.1&&s.density<=10,
  'Durchmesser und Dichte der Spule prüfen.')
 requireValue(finite(s.remaining)&&s.remaining>=0&&s.remaining<=200000&&finite(s.price)&&s.price>=0&&s.price<=9999,
  'Restmenge und Preis der Spule prüfen.')
 requireValue(finite(s.tare)&&s.tare>=0&&s.tare<=30000,'Leergewicht der Spule prüfen.')
 let grams,mm,before=null,after=null
 if(mode==='g')grams=amount(row.amount,'Gewicht in Gramm')
 else if(mode==='m')mm=round(amount(row.amount,'Länge in Metern',.0001,1e6)*1000)
 else if(mode==='weigh'){
  before=amount(row.before,'Bruttogewicht vor dem Druck',0,230000)
  after=amount(row.after,'Bruttogewicht nach dem Druck',0,230000)
  requireValue(before>after,'Das Gewicht nach dem Druck muss kleiner sein.')
  requireValue(!(s.tare>0)||after>=s.tare,'Das Endgewicht liegt unter dem Leergewicht der Spule.')
  grams=round(before-after)
 }else if(mode==='plan'){
  requireValue(state==='finished','Planmengen nur für vollständig abgeschlossene Drucke verwenden.')
  requireValue(plan&&line?.grams>0,'Für diesen Platz fehlt eine eindeutige Plangewichtsangabe.')
  requireValue(sameStock(s,line),'Für eine Schätzung müssen Materialart, Farbe und Durchmesser zur Planung passen.')
  grams=line.grams
 }else throw Error('Eine Messart auswählen.')
 if(mm==null)mm=round(lengthFromMass(grams,s.diameter,s.density)*1000)
 const charged=round(massFromLength(mm,s.diameter,s.density))
 requireValue(finite(mm)&&mm>0&&mm<=1e9&&charged>=.001&&charged<=200000,'Menge außerhalb des Buchungsbereichs.')
 requireValue(charged<=s.remaining,'Die Restmenge dieser Spule reicht nicht aus.')
 const balance=round(s.remaining-charged)
 return {mode,slot:row.slot,spool:s.id,name:s.name,type:s.type,color:s.color,diameter:s.diameter,density:s.density,
  remaining:s.remaining,tare:s.tare,price:s.price,updated:s.updated,before,after,mm,grams:charged,balance,
  cost:round(charged*s.price/1000),estimated:mode==='plan',
  mismatch:!!line&&(!sameStock(s,line)||!!line.spool&&s.id!==line.spool),
  densityGap:!!line?.density&&Math.abs(line.density-s.density)>.0005?line.density:null,
  scaleGap:after!=null&&s.tare>0?round(after-s.tare-balance):null}
}
// A later stocktake can already include the material of an earlier print.
// Only flag it. Never alter a count or a booking retroactively.
export function countedSince(inv,start){
 const after=new Map()
 const reversed=new Set(inv.entries.filter(e=>e?.reverts).map(e=>e.reverts))
 for(const e of inv.entries){
  if(!e||e.void||reversed.has(e.id)||!['initial','correction','weight'].includes(e.method))continue
  if(e.at>=start&&e.at>(after.get(e.spool)||0))after.set(e.spool,e.at)
 }
 return after
}
function allocations(inv,r,request,draft,devices){
 const rows=request.rows
 requireValue(Array.isArray(rows)&&rows.length>0&&rows.length<=96,'Mindestens eine und höchstens 96 Spulen wählen.')
 const spools=new Map(),locked=lockedSpools(inv,devices),counts=countedSince(inv,draft.start)
 for(const s of inv.spools)if(s?.id)spools.set(s.id,spools.has(s.id)?null:s)
 const seen=new Set(),slots=new Set(),plan=mayUsePlan(r)
 const charges=[],skipped=[]
 for(const [index,row] of rows.entries()){
  const l=selected(r,row?.slot)
  const title=l?'Platz '+l.slot:'Spule '+(index+1)
  requireValue(row&&(l||row.slot===0),title+' · Platz prüfen.')
  if(l){
   requireValue(!slots.has(row.slot),title+' kommt mehrfach vor.')
   slots.add(row.slot)
  }
  if(row.mode==='skip'){
   requireValue(l,'Eine überzählige Spule bitte entfernen.')
   skipped.push(row.slot)
   continue
  }
  requireValue(!seen.has(row.spool),'Dieselbe Spule nur einmal eintragen. Mengen gegebenenfalls zusammenfassen.')
  requireValue(!locked.has(row.spool),title+' · Die Spule ist durch einen laufenden Druck belegt.')
  seen.add(row.spool)
  try{
   const c=offlineAmount(spools.get(row.spool),row,l,{plan,state:draft.state})
   const assigned=storageLink(inv,r,draft.device,row.slot,devices)
   if(assigned){
    c.link=assigned
    c.changedLink=assigned.spool!==row.spool||!(assigned.since<=draft.start)
   }
   if(counts.has(row.spool))c.counted=counts.get(row.spool)
   charges.push(c)
  }
  catch(e){throw Error(title+' · '+e.message)}
 }
 requireValue(slots.size===r.usage.length,'Alle geplanten Plätze prüfen, auch unbenutzte.')
 requireValue(charges.length,'Mindestens eine Menge eintragen oder den Druck ohne Verbrauch speichern.')
 return {charges,skipped}
}

export function canCompleteOffline(inv,job,r){
 return !!(job?.local&&job.offline===r.id&&copyStates.has(job.state)&&!job.mm&&!job.offlineBatch&&
  !inv.entries.some(e=>e.job===job.id))
}
function newRun(inv,r,request,devices,now,index){
 const {key,start,state,seconds}=request
 requireValue(typeof key==='string'&&/^[a-z0-9_-]{1,72}$/i.test(key),'Druckkennung prüfen.')
 requireValue(!inv.jobs.some(j=>j.id===key)&&!inv.entries.some(e=>e.job===key),'Der Druck ist bereits gespeichert.')
 requireValue(copyStates.has(state),'Tatsächliches Druckergebnis auswählen.')
 requireValue(Number.isSafeInteger(start)&&start>=1e11&&start>=r.at-90000&&start<=now+90000,'Beginn nach dem Kopieren und spätestens jetzt angeben.')
 requireValue(Number.isSafeInteger(seconds)&&seconds>=0&&seconds<=5000*3600,'Die Druckdauer muss zwischen 0 und 5.000 Stunden liegen.')
 requireValue(start+seconds*1000<=now+90000,'Das errechnete Druckende liegt noch in der Zukunft. Beginn und Dauer prüfen.')
 const {device,deviceName}=machine(inv,r,request,devices)
 for(const j of index.jobs.values()){
  if(j.device!==device)continue
  const other=+j.start+Math.max(0,+j.seconds||0)*1000
  const intersects=start<other&&j.start<start+seconds*1000
  const identical=Math.floor(+j.start/1000)===Math.floor(start/1000)
  requireValue(!identical&&!intersects,'Für diesen Drucker ist zu dieser Zeit bereits ein Druck eingetragen. Verlauf und Beginn prüfen.')
 }
 return {id:key,local:true,manualMM:true,offline:r.id,device,deviceName,profile:r.profile,file:r.filename,
  alias:clean(request.alias,160),note:clean(request.note,1500),start,seconds,state}
}

export function previewOfflinePrint(inv,id,input,{devices=[],now=Date.now()}={}){
 const r=offlineReceipt(inv,id),index=offlineIndex(inv)
 requireValue(input&&typeof input==='object'&&Number.isSafeInteger(now)&&now>=1e11,'Druckangaben oder Datum prüfen.')
 requireValue(!r.ignoredAt&&!index.broken.has(id),'Kopierbeleg zuerst prüfen oder wieder öffnen.')
 const edit=!!input.job
 const old=edit&&index.jobs.get(input.job)
 if(edit){
  requireValue(canCompleteOffline(inv,old,r),'Der Verbrauch ist bereits erfasst oder wird über den Verlauf verwaltet.')
  requireValue(input.stock===true,'Für den Nachtrag zuerst Verbrauch angeben.')
 }
 const draft=edit?{id:old.id,device:old.device,deviceName:old.deviceName,file:old.file,start:old.start,
  state:old.state,seconds:old.seconds,alias:old.alias,note:old.note}:newRun(inv,r,input,devices,now,index)
 const {charges,skipped}=input.stock===true?allocations(inv,r,input,draft,devices):{charges:[],skipped:[]}
 const total=field=>round(charges.reduce((a,l)=>a+l[field],0))
 const measured=round(charges.filter(l=>!l.estimated).reduce((a,l)=>a+l.grams,0))
 const estimated=round(charges.filter(l=>l.estimated).reduce((a,l)=>a+l.grams,0))
 const info=j=>({id:j.id,start:j.start,state:j.state,deviceName:clean(j.deviceName,160)})
 const previous=index.groups.get(id).filter(j=>j.id!==draft.id).map(info)
 const hits=new Map(offlineCandidates(inv,r,index).map(({job:j})=>[j.id,info(j)]))
 for(const c of index.copies)if(c.r.id!==id&&c.r.sha256===r.sha256)
  for(const j of c.runs)if(j.start>=r.at-90000)hits.set(j.id,info(j))
 const matches=[...hits.values()].sort((a,b)=>b.start-a.start)
 const confirm={
  plan:estimated>0,
  separate:!!matches.length||!edit&&!!previous.length,
  proof:r.lastCheck?.equal===false,
  different:charges.some(c=>c.mismatch||c.changedLink||c.densityGap||Math.abs(c.scaleGap||0)>.1),
  counted:charges.some(c=>c.counted)
 }
 const signature=structuredClone([r.filename,r.sha256,r.bytes,r.at,r.format,r.index,r.profile,r.process,r.grams,r.incomplete,r.usage,r.lastCheck])
 return {receipt:id,signature,input:structuredClone(input),edit,draft,charges,skipped,confirm,
  previous,matches,measured,estimated,grams:total('grams'),cost:total('cost'),mm:total('mm')}
}

// A stable job ID doubles as an idempotency key. A repeat print starts with
// a new ID and a fresh review. Reversed rows are not reusable booking tokens.
export function postOfflinePrint(inv,review,accepted={},opts={}){
 const {now=Date.now(),devices=[]}=opts
 const next=previewOfflinePrint(inv,review.receipt,review.input,{now,devices})
 requireValue(JSON.stringify(review)===JSON.stringify(next),'Der Bestand oder Verlauf hat sich geändert. Angaben erneut prüfen.')
 requireValue(accepted.actual===true,'Den tatsächlichen Druck bestätigen.')
 requireValue(!next.confirm.plan||accepted.plan===true,'Die ausdrücklich geschätzten Mengen bestätigen.')
 requireValue(!next.confirm.separate||accepted.separate===true,'Vorhandene Drucke prüfen und Doppelerfassung ausschließen.')
 requireValue(!next.confirm.different||accepted.different===true,'Abweichende Spulendaten oder Wiegewerte prüfen.')
 requireValue(!next.confirm.counted||accepted.counted===true,'Spätere Bestandsänderung prüfen und Doppelerfassung ausschließen.')
 requireValue(!next.confirm.proof||accepted.proof===true,'Die zuletzt verglichene Datei wich ab. Richtigen Kopierbeleg bestätigen.')
 const {draft,charges,skipped,edit}=next
 const targets=new Set(charges.map(c=>c.spool))
 const source=new Map(inv.spools.filter(s=>targets.has(s.id)).map(s=>[s.id,s]))
 const working={spools:Array.from(source.values(),s=>({...s})),entries:[]}
 const batch=charges.length?crypto.randomUUID():null
 for(const c of charges){
  const e=assignUsage(working,draft,c.spool,c.mm,c.estimated?'plan':'manual',now)
  requireValue(e.grams===c.grams&&e.delta===-c.grams&&e.balance===c.balance&&e.cost===c.cost&&!e.uncovered,
   'Die berechnete Menge weicht von der vorgesehenen Buchung ab.')
  Object.assign(e,{offline:next.receipt,batch,slot:c.slot,input:c.mode})
  if(c.mode==='weigh'){e.before=c.before;e.after=c.after}
 }
 const job=edit?inv.jobs.find(j=>j.id===draft.id):draft
 for(const s of working.spools)Object.assign(source.get(s.id),s)
 inv.entries.push(...working.entries)
 job.mm=next.mm
 if(batch){
  job.offlineBatch=batch;job.offlineSkipped=skipped;job.reconciledAt=now
  job.multi=charges.length>1
 }
 if(!edit)inv.jobs.push(job)
 return {job,entries:working.entries}
}

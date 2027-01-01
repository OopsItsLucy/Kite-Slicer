// A care round observes actual conditions. It never writes temperatures to
// a printer or dryer. Only opening dates, drying dates and locations can be
// mirrored into the existing physical record. Balances are never touched.
import {ensure,instant,identifier,text,decimal,localDay,dayNumber,baseEvent,assertMaterialBook,groupKey,sameReview} from './material-book.mjs'
import {careIndex,eventNotes} from './storage-care.mjs'
import {lockedSpools} from './stocktake.mjs'

const eligible=['air','check','dry','move','open','seal']
const blocked=['move','open','seal','dry']
const reading=(n,required=false)=>decimal(n,'Relative Luftfeuchte',0,100,required)
const presentDay=d=>dayNumber(d)!=null
const snapshot=r=>[r.s.name,r.s.color,r.s.code,r.s.updated,r.s.opened,r.s.dried,r.s.remaining,r.s.total,r.s.archived,r.location,
 r.state,r.grade?.id,r.grade?.revision,r.history.length,r.valid.length,r.valid[0]?.id]
const change=(s,field,after)=>({field,before:text(s[field],90),after})
function cycle(e,input,r){
 const {s,grade}=r
 const limits=grade?.rules||{}
 for(const k of ['dryMaxC','bodyMaxC','dryMinMinutes','dryMaxMinutes'])e[k]=limits[k]??null
 e.minutes=decimal(input.minutes,'Tatsächliche Dauer in Minuten',1,525600,true,true)
 e.temperature=decimal(input.temperature,'Erfasste Temperatur',0,1000)
 e.beforeRH=reading(input.beforeRH)
 e.afterRH=reading(input.afterRH)
 const begin=e.at-e.minutes*60000
 ensure(instant(begin)&&(!presentDay(s.bought)||localDay(begin)>=s.bought),'Beginn vor Kaufdatum. Dauer prüfen.')
 ensure(r.state!=='sealed','Für eine original verschlossene Spule zuerst die Öffnung erfassen.')
 ensure(!presentDay(s.opened)||localDay(begin)>=s.opened,'Der Zyklus beginnt vor dem Öffnungsdatum.')
 const opening=r.valid.find(v=>v.kind==='open'&&v.day===s.opened)
 ensure(!opening||begin>=opening.at,'Der Zyklus beginnt vor der erfassten Öffnung.')
 for(const prior of r.valid)if(prior.kind==='dry'){
  const priorStart=prior.at-prior.minutes*60000
  ensure(begin>=prior.at||e.at<=priorStart,'Ein anderer Trocknungszyklus überschneidet sich mit dieser Zeit.')
 }
 // Preserve a date that predates the event log. Backfilled older cycles do
 // not replace a more recent date manually recorded on the physical spool.
 const current=text(s.dried,12)
 ensure(!current||presentDay(current),'Vorhandenes Trocknungsdatum auf der Spule prüfen.')
 const tracked=r.valid.find(v=>v.kind==='dry'&&v.day===current)
 e.baseline=tracked?.baseline??current
 if(!current||e.day>current)e.change=change(s,'dried',e.day)
}
function item(input,r){
 const {kind,key,at}=input,{s,grade}=r
 ensure(r.active,'Nur aktive Spulen mit Restbestand auswählen.')
 const e={...baseEvent(kind,s,grade,key,at,at),id:null,logged:null,note:text(input.note,600),source:text(input.source,120)}
 ensure(!presentDay(s.bought)||e.day>=s.bought,'Datum liegt vor dem Kauf.')
 ensure(!r.valid.some(p=>p.kind===kind&&p.at===at),'Ein solcher Eintrag existiert schon für diese Zeit.')
 if(kind==='air'){
  ensure(!r.move||at>=r.move.at,'Der Messzeitpunkt liegt vor dem letzten Ortswechsel.')
  e.rh=reading(input.rh,true)
  e.ambient=decimal(input.ambient,'Lufttemperatur',-150,400)
  e.maxRH=grade?.rules.maxRH??null
 }else if(kind==='check'){
  ensure(['ok','attention'].includes(input.outcome),'Ergebnis der Sichtprüfung wählen.')
  e.outcome=input.outcome
 }else if(kind==='move'){
  const dest=text(input.destination,90)
  ensure(dest&&dest!==r.location,'Einen anderen Lagerort angeben.')
  ensure(!r.valid.some(p=>p.at>at&&['air','move'].includes(p.kind)),'Es gibt bereits einen späteren Orts- oder Messeintrag.')
  e.change=change(s,'location',dest)
 }else if(kind==='open'){
  ensure(!s.opened,'Für diese Spule ist schon ein Öffnungsdatum hinterlegt.')
  ensure(!r.valid.some(v=>v.kind==='seal'&&v.at>at),'Eine spätere Bestätigung nennt die Spule noch original verschlossen.')
  ensure(!Number.isFinite(r.firstUse)||at<=r.firstUse,'Die erste erfasste Nutzung liegt vor diesem Zeitpunkt.')
  ensure(!presentDay(s.dried)||e.day<=s.dried,'Eine Trocknung liegt vor diesem Datum.')
  ensure(!r.valid.some(p=>p.kind==='dry'&&p.at-p.minutes*60000<at),'Eine Trocknung beginnt vor dieser Öffnung.')
  e.change=change(s,'opened',e.day)
 }else if(kind==='seal'){
  ensure(r.state==='unknown'&&s.remaining===s.total&&!s.opened&&!s.dried,'Nur volle, bisher nicht als geöffnet erfasste Spulen bestätigen.')
 }else if(kind==='dry')cycle(e,input,r)
 const warnings=eventNotes(e)
 if(r.match?.problem)warnings.push('Zuordnung prüfen. Für diesen Eintrag gelten keine Sortengrenzen.')
 return {name:s.name,color:s.color,code:s.code,signature:snapshot(r),event:e,warnings}
}
export function reviewCare(inv,input,{now=Date.now(),devices=[]}={}){
 ensure(eligible.includes(input?.kind),'Art des Eintrags auswählen.')
 ensure(instant(now)&&instant(input.at)&&input.at<=now,'Einen tatsächlichen Zeitpunkt bis jetzt angeben.')
 const index=careIndex(inv,now)
 groupKey(index.book,input.key)
 const ids=input.spools
 ensure(Array.isArray(ids)&&ids.length&&new Set(ids).size===ids.length,'Jede gewählte Spule genau einmal angeben.')
 const busy=blocked.includes(input.kind)?lockedSpools(inv,devices):new Set()
 const rows=ids.map(id=>{
  const r=index.byId.get(id)
  ensure(r,'Eine gewählte Spule fehlt.')
  ensure(!busy.has(id),r.s.name+' · Spule in einem laufenden Druck.')
  try{return item(input,r)}catch(e){throw Error(r.s.name+' · '+e.message)}
 })
 if(input.kind==='air'&&rows.length>1){
  const at=rows[0].event.location
  ensure(at&&rows.every(v=>v.event.location===at),'Eine gemeinsame Messung braucht denselben eingetragenen Lagerort.')
 }
 return {input:structuredClone(input),rows,alerts:rows.filter(v=>v.warnings.length).length,changes:rows.filter(v=>v.event.change).length}
}
export function applyCare(inv,review,approved={},options={}){
 const {now=Date.now(),devices=[]}=options
 const fresh=reviewCare(inv,review.input,{now,devices})
 sameReview(review,fresh)
 ensure(approved.actual===true,'Die erfassten Angaben bestätigen.')
 ensure(!fresh.alerts||approved.alerts===true,'Auffälligkeiten prüfen und als solche bestätigen.')
 const b=inv.materialBook||{version:1,templates:[],links:[],events:[]}
 const events=fresh.rows.map(r=>({...r.event,id:crypto.randomUUID(),logged:now}))
 const next={...b,events:b.events.concat(events)}
 assertMaterialBook({...inv,materialBook:next})
 const spools=new Map(inv.spools.map(s=>[s.id,s]))
 for(const e of events)if(e.change){
  const s=spools.get(e.spool)
  s[e.change.field]=e.change.after
  s.updated=now
 }
 inv.materialBook=next
 return events
}

function correction(r,e){
 const s=r.s
 if(e.kind==='dry'){
  const current=text(s.dried,12)
  if(current!==e.day)return null
  let target=e.baseline||''
  for(const other of r.valid)if(other.kind==='dry'&&other.id!==e.id&&other.day>target)target=other.day
  return current!==target?change(s,'dried',target):null
 }
 if(e.kind==='move')ensure(!r.valid.some(v=>v.id!==e.id&&['move','air'].includes(v.kind)&&v.at>=e.at),
  'Ein späterer Ortswechsel oder eine Messung baut darauf auf. Prüfe den neueren Eintrag zuerst.')
 if(!e.change||s[e.change.field]!==e.change.after)return null
 return change(s,e.change.field,e.change.before)
}
export function reviewCorrection(inv,id,{now=Date.now(),devices=[]}={}){
 const index=careIndex(inv,now),e=index.events.find(v=>v.id===id)
 ensure(e&&!e.cancel&&identifier(id)&&eligible.includes(e.kind),'Nur aktive Pflegeeinträge können berichtigt werden.')
 ensure(instant(now)&&now>=e.logged,'Datum der Berichtigung prüfen.')
 const r=index.byId.get(e.spool)
 ensure(r&&!r.s.archived,'Die Spule im Filamentlager zuerst wieder aktivieren.')
 const delta=correction(r,e)
 if(delta)ensure(!lockedSpools(inv,devices).has(e.spool),'Spule in einem laufenden Druck.')
 return {event:structuredClone(e),name:r.s.name,signature:snapshot(r),delta}
}
export function cancelCare(inv,review,reason,options={}){
 const {now=Date.now(),devices=[]}=options
 const fresh=reviewCorrection(inv,review.event.id,{now,devices})
 sameReview(review,fresh)
 const note=text(reason,240)
 ensure(note&&instant(now),'Einen kurzen Grund für die Berichtigung angeben.')
 const {delta,event}=fresh
 const b=inv.materialBook
 const corrected={...event,cancel:{at:now,note}}
 const next={...b,events:b.events.map(e=>e.id===event.id?corrected:e)}
 assertMaterialBook({...inv,materialBook:next})
 if(delta){
  const s=inv.spools.find(s=>s.id===event.spool)
  s[delta.field]=delta.after
  s.updated=now
 }
 inv.materialBook=next
 return corrected
}

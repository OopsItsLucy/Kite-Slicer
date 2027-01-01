// Read-only stock and care index. A nearly full spool does not prove a sealed
// package. Ambient relative humidity is never a moisture reading of filament.
import {bookOf,dayNumber,addDays,localDay,dayLabel,label,text,templateName,careKinds} from './material-book.mjs'
import {matchTemplate} from './material-book-stock.mjs'
import {effectiveEntries} from './print-records.mjs'

const round=v=>Math.round(v*1e6)/1e6
const num=n=>n.toLocaleString('de-DE',{maximumFractionDigits:4})
export const packagingNames={open:'Geöffnet',used:'Angebrochen',sealed:'Original verschlossen',unknown:'Status unbekannt',empty:'Leer'}
export function cycleNotes(e){
 const warnings=[]
 if(e.temperature==null){
  if(e.dryMaxC!=null||e.bodyMaxC!=null)warnings.push('Temperatur nicht erfasst. Kein Vergleich mit der Obergrenze möglich.')
 }else{
  if(e.dryMaxC!=null&&e.temperature>e.dryMaxC)warnings.push('Filamentgrenze von '+num(e.dryMaxC)+' °C überschritten.')
  if(e.bodyMaxC!=null&&e.temperature>e.bodyMaxC)warnings.push('Grenze des Spulenkörpers von '+num(e.bodyMaxC)+' °C überschritten.')
 }
 if(e.dryMinMinutes!=null&&e.minutes<e.dryMinMinutes)warnings.push('Kürzer als die hinterlegten '+num(e.dryMinMinutes)+' min.')
 if(e.dryMaxMinutes!=null&&e.minutes>e.dryMaxMinutes)warnings.push('Länger als die hinterlegten '+num(e.dryMaxMinutes)+' min.')
 return warnings
}
export function eventNotes(e){
 if(e.kind==='dry')return cycleNotes(e)
 if(e.kind==='check'&&e.outcome==='attention')return ['Bei der Sichtprüfung wurde eine Auffälligkeit gemeldet.']
 if(e.kind==='air'&&e.maxRH!=null&&e.rh>e.maxRH)return ['Messwert über dem eingetragenen Luftfeuchtelimit von '+num(e.maxRH)+' % rF.']
 return []
}
export function eventSummary(e){
 switch(e.kind){
  case 'air':return num(e.rh)+' % rF'+(e.ambient!=null?' · '+num(e.ambient)+' °C':'')
  case 'dry':return num(e.minutes)+' min · '+(e.temperature==null?'Temperatur offen':num(e.temperature)+' °C')
  case 'check':return e.outcome==='attention'?'Auffällig':'Unauffällig'
  case 'move':return (e.change.before||'Ohne Ort')+' → '+e.change.after
  case 'open':return dayLabel(e.day)
  case 'seal':return 'Verpackung bestätigt'
  case 'link':
  case 'unlink':return e.product||'Vorlage · Version '+e.revision
  default:return careKinds[e.kind]
 }
}
function stockState(s,valid,consumed,today){
 if(!(s.remaining>0))return 'empty'
 if(dayNumber(s.opened)!=null&&s.opened<=today)return 'open'
 if(consumed||s.remaining<s.total||s.dried||valid.some(e=>e.kind==='open'||e.kind==='dry'))return 'used'
 if(s.opened||s.remaining!==s.total)return 'unknown'
 return valid.some(e=>e.kind==='seal')?'sealed':'unknown'
}
function assess(s,t,link,history,firstUse,today){
 const valid=history.filter(e=>!e.cancel)
 const last=kind=>valid.find(e=>e.kind===kind)
 const state=stockState(s,valid,firstUse,today)
 const opened=state==='open'||state==='used'
 const active=!s.archived&&state!=='empty'
 const match=t&&matchTemplate(t,s),grade=match&&!match.problem?t:null
 const limits=grade?.rules||{}
 const check=last('check'),dry=last('dry'),move=last('move'),latest=last('air')
 const location=text(s.location,90)
 const air=latest&&latest.location===location&&(!move||latest.at>=move.at)?latest:null
 const reasons=[]
 const issue=(code,message)=>{if(active)reasons.push({code,message})}
 if(match?.problem)issue('link','Zuordnung prüfen · '+match.problem)
 if(s.bought&&(dayNumber(s.bought)==null||s.bought>today))issue('date','Kaufdatum prüfen.')
 if(s.opened&&(dayNumber(s.opened)==null||s.opened>today))issue('date','Öffnungsdatum prüfen.')
 if(s.dried&&(dayNumber(s.dried)==null||s.dried>today))issue('date','Trocknungsdatum prüfen.')
 if(dayNumber(s.opened)!=null&&dayNumber(s.bought)!=null&&s.opened<s.bought)issue('date','Öffnungsdatum liegt vor dem Kauf.')
 if(dayNumber(s.dried)!=null&&(dayNumber(s.bought)!=null&&s.dried<s.bought||dayNumber(s.opened)!=null&&s.dried<s.opened))
  issue('date','Trocknungsdatum liegt vor dem Kauf oder der Öffnung.')
 if(check?.outcome==='attention')issue('check','Auffälligkeit vom '+dayLabel(check.day)+' erneut prüfen.')
 if(limits.maxRH!=null){
  if(!air&&opened)issue('missingAir','Messung am aktuellen Lagerort fehlt.')
  if(air&&air.rh>limits.maxRH)issue('highAir','Am '+dayLabel(air.day)+' wurden '+num(air.rh)+' % rF gemessen. Eingetragenes Limit '+num(limits.maxRH)+' % rF.')
 }
 const concern=valid.find(e=>e.kind==='dry'&&(!check||check.outcome!=='ok'||check.at<=e.at)&&cycleNotes(e).length)
 if(concern)issue('cycle','Zyklus vom '+dayLabel(concern.day)+' prüfen · '+cycleNotes(concern)[0])
 let dueDate=null,days=null,basis=null
 if(active&&opened&&limits.checkDays!=null){
  const open=state==='open'?s.opened:null
  basis=check&&(!open||check.day>=open)?check.day:open
  if(!basis)issue('first','Erste Sichtprüfung offen. Das Öffnungsdatum fehlt.')
  else{
   dueDate=addDays(basis,limits.checkDays)
   days=dayNumber(dueDate)-dayNumber(today)
   if(days<=0)issue('interval','Sichtprüfung seit '+dayLabel(dueDate)+' fällig · '+limits.checkDays+' Tage ab '+dayLabel(basis)+'.')
  }
 }
 const words=[s.name,s.type,s.code,s.lot,s.brand,s.location,s.color,t?.name,t?.brand,t?.article].map(label).join(' ')
 return {s,t,link,grade,match,state,opened,active,history,valid,firstUse,check,dry,move,air,latest,location,
  reasons,due:reasons.length>0,soon:days!==null&&days>0&&days<=7,days,basis,dueDate,words}
}
export function careTotals(rows){
 const live=rows.filter(v=>v.active)
 const count=fn=>live.filter(fn).length
 const grams=round(live.reduce((sum,v)=>sum+v.s.remaining,0))
 const value=round(live.reduce((sum,v)=>sum+v.s.remaining*v.s.price/1000,0))
 return {count:live.length,grams,value,open:count(v=>v.opened),sealed:count(v=>v.state==='sealed'),unknown:count(v=>v.state==='unknown'),
  due:count(v=>v.due),soon:count(v=>!v.due&&v.soon),unlinked:count(v=>!v.grade),empty:rows.filter(v=>!v.s.archived&&!v.active).length}
}
export function careIndex(inv,now=Date.now()){
 const book=bookOf(inv),today=localDay(now)
 const links=new Map(book.links.map(l=>[l.spool,l])),templates=new Map(book.templates.map(t=>[t.id,t]))
 const history=new Map(),first=new Map(),byId=new Map(),groups=new Map(),locations=new Map()
 const events=[...book.events].reverse().sort((a,b)=>b.at-a.at||b.logged-a.logged)
 for(const e of events){
  if(!history.has(e.spool))history.set(e.spool,[])
  history.get(e.spool).push(e)
 }
 for(const e of effectiveEntries(inv)){
  if(!e.spool||!(e.grams>0||e.delta<0))continue
  const at=Number.isFinite(e.at)&&e.at>0?e.at:Infinity
  first.set(e.spool,Math.min(first.get(e.spool)||Infinity,at))
 }
 for(const t of book.templates)groups.set(t.id,[])
 for(const s of inv.spools){
  const link=links.get(s.id),t=templates.get(link?.template)
  const row=assess(s,t,link,history.get(s.id)||[],first.get(s.id),today)
  byId.set(s.id,row)
  if(t)groups.get(t.id).push(row)
  if(row.active){
   if(!locations.has(row.location))locations.set(row.location,[])
   locations.get(row.location).push(row)
  }
 }
 const rows=[...byId.values()].sort((a,b)=>+b.due-+a.due||+b.active-+a.active||(a.days??Infinity)-(b.days??Infinity)||a.s.name.localeCompare(b.s.name,'de'))
 const grades=book.templates.map(t=>{
  const members=groups.get(t.id)
  const assigned=members.filter(v=>v.grade)
  const words=[t.name,t.type,t.brand,t.article,t.source,t.notes,t.profile].map(label).join(' ')+' '+members.map(v=>v.words).join(' ')
  return {t,members,assigned,stale:members.length-assigned.length,totals:careTotals(assigned),words}
 }).sort((a,b)=>+a.t.archived-+b.t.archived||b.totals.due-a.totals.due||templateName(a.t).localeCompare(templateName(b.t),'de'))
 return {today,book,byId,rows,groups,grades,locations,templates,events,totals:careTotals(rows)}
}

const matches=(words,q)=>label(q).split(/\s+/).every(term=>words.includes(term))
export function careRows(index,{query='',filter='',location,template}={}){
 return index.rows.filter(v=>{
  if(location!=null&&location!==v.location||template&&v.t?.id!==template||!matches(v.words,query))return false
  if(filter==='archive')return !!v.s.archived
  if(filter==='empty')return !v.s.archived&&v.state==='empty'
  if(!v.active)return false
  if(filter==='due')return v.due
  if(filter==='soon')return !v.due&&v.soon
  if(filter==='open')return v.opened
  if(filter==='unlinked')return !v.grade
  if(filter==='humidity')return v.reasons.some(v=>v.code==='highAir'||v.code==='missingAir')
  return !filter||v.state===filter
 })
}
export function gradeRows(index,{query='',filter=''}={}){
 return index.grades.filter(v=>matches(v.words,query)&&(filter==='archive'?v.t.archived:!v.t.archived&&
  (!filter||filter==='stock'&&v.totals.count||filter==='empty'&&!v.totals.count||filter==='due'&&(v.totals.due||v.stale))))
}
export function careEvents(index,{query='',filter='',location,spool,template}={}){
 return index.events.filter(e=>{
  if(spool&&e.spool!==spool||template&&e.template!==template||location!=null&&e.location!==location)return false
  const membership=e.kind==='link'||e.kind==='unlink'
  switch(filter){
   case 'all':break
   case 'cancelled':if(!e.cancel)return false;break
   case 'alerts':if(e.cancel||!eventNotes(e).length)return false;break
   case 'membership':if(!membership)return false;break
   case '':if(membership)return false;break
   default:if(e.kind!==filter)return false
  }
  if(!query)return true
  return matches([index.byId.get(e.spool)?.words,index.templates.get(e.template)?.name,e.location,e.lot,e.source,e.note,e.day,
   e.cancel?.note,e.product,careKinds[e.kind],eventSummary(e)].map(v=>label(v)).join(' '),query)
 })
}

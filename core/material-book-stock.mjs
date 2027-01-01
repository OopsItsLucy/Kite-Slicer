// Producers, products and physical spools are separate. A bulk assignment
// changes references only. The existing inventory owns all physical amounts.
import {spoolSeries,addSpools} from './stocktake.mjs'
import {label,ensure,instant,text,decimal,dayNumber,localDay,templateName,bookOf,product,baseEvent,groupKey,
 sameReview,assertMaterialBook,templateFields} from './material-book.mjs'

const round=n=>Math.round(n*1e6)/1e6
const sum=(list,fn)=>round(list.reduce((acc,v)=>acc+fn(v),0))

export function matchTemplate(t,s){
 if(!t||!s||!label(s.type)||label(t.type)!==label(s.type))return {problem:'Andere Materialart'}
 if(!Number.isFinite(s.diameter)||Math.abs(t.diameter-s.diameter)>.0005)return {problem:'Anderer Durchmesser'}
 const a=label(t.brand),b=label(s.brand)
 if(a&&b&&a!==b)return {problem:'Anderer Hersteller'}
 const warnings=[]
 if(!a||!b)warnings.push('Hersteller fehlt')
 if(t.density!=null&&Math.abs(t.density-s.density)>.0005)warnings.push('Dichte weicht ab')
 return {problem:'',warnings}
}
export function candidates(inv,t){
 const b=bookOf(inv),assigned=new Map(b.links.map(l=>[l.spool,l.template]))
 const templates=new Map(b.templates.map(v=>[v.id,v]))
 return inv.spools.filter(s=>!s.archived).map(s=>{
  const match=matchTemplate(t,s),prior=templates.get(assigned.get(s.id))
  return {s,prior,current:prior?.id===t.id,...match}
 }).filter(v=>!v.problem).sort((a,b)=>+!!a.prior-+!!b.prior||a.warnings.length-b.warnings.length||a.s.name.localeCompare(b.s.name,'de'))
}
const signature=s=>[s.id,s.name,s.type,s.brand,s.color,s.diameter,s.density,s.remaining,s.updated,s.lot,s.code,s.location]
export function reviewLinks(inv,input){
 const b=bookOf(inv),t=input.template==null?null:product(b,input.template)
 ensure(!t?.archived,'Diese Sorte zuerst wieder aktivieren.')
 groupKey(b,input.key)
 const ids=input.spools
 ensure(Array.isArray(ids)&&ids.length&&new Set(ids).size===ids.length,'Jede gewählte Spule genau einmal angeben.')
 const spools=new Map(inv.spools.map(s=>[s.id,s]))
 const existing=new Map(b.links.map(l=>[l.spool,l]))
 const templates=new Map(b.templates.map(v=>[v.id,v]))
 const rows=ids.map(id=>{
  const s=spools.get(id),l=existing.get(id),old=templates.get(l?.template)
  ensure(s&&!s.archived,'Spule fehlt oder wurde archiviert.')
  ensure(t?old?.id!==t.id:old,'Die Zuordnung hat sich bereits geändert.')
  const match=t?matchTemplate(t,s):{warnings:[]}
  ensure(!match.problem,s.name+' · '+match.problem)
  return {id,name:s.name,color:s.color,code:s.code,remaining:s.remaining,old:old?templateName(old):null,
   warnings:match.warnings,signature:[...signature(s),l?.template||null,l?.at||null,old?.revision||null]}
 })
 return {input:structuredClone(input),template:t?templateName(t):null,revision:t?.revision||null,rows,
  grams:sum(rows,r=>r.remaining),different:rows.some(v=>v.warnings.length),replace:!!t&&rows.some(v=>v.old)}
}
export function applyLinks(inv,review,approved={},now=Date.now()){
 const fresh=reviewLinks(inv,review.input)
 sameReview(review,fresh)
 ensure(approved.actual===true,'Zuordnung ausdrücklich bestätigen.')
 ensure(!fresh.different||approved.different===true,'Abweichende Hersteller- oder Dichteangaben prüfen.')
 ensure(!fresh.replace||approved.replace===true,'Den Wechsel der Sorte bestätigen.')
 ensure(instant(now),'Datum prüfen.')
 const b=bookOf(inv),{spools,template,key}=fresh.input,ids=new Set(spools)
 const prior=new Map(b.links.map(l=>[l.spool,l.template]))
 const grades=new Map(b.templates.map(t=>[t.id,t]))
 const links=b.links.filter(l=>!ids.has(l.spool))
 const events=[]
 for(const s of inv.spools)if(ids.has(s.id)){
  const t=grades.get(template??prior.get(s.id))
  if(template)links.push({spool:s.id,template,revision:t.revision,at:now})
  events.push(baseEvent(template?'link':'unlink',s,t,key,now,now))
 }
 const next={...b,links,events:b.events.concat(events)}
 assertMaterialBook({...inv,materialBook:next})
 inv.materialBook=next
 return events
}

const seedValue=(input,t,k)=>input[k]===undefined?t[k]:input[k]
export function reviewSeries(inv,input,now=Date.now()){
 const b=bookOf(inv),t=product(b,input.template)
 groupKey(b,input.key)
 ensure(!t.archived&&instant(now),'Vorlage und Datum prüfen.')
 const packaging=input.packaging
 ensure(['sealed','open','unknown'].includes(packaging),'Verpackungsstatus prüfen.')
 const draft={brand:t.brand,type:t.type,diameter:t.diameter,profile:t.profile}
 for(const [k,[caption,lo,hi]] of Object.entries(templateFields)){
  if(k!=='diameter')draft[k]=decimal(seedValue(input,t,k),caption,lo,hi,!['tare','threshold'].includes(k))??0
 }
 const name=text(input.name,90),color=text(seedValue(input,t,'color'),30).toUpperCase()
 ensure(name&&/^#[a-f0-9]{6}$/i.test(color),'Name und tatsächliche Farbe der Spule angeben.')
 const remaining=decimal(input.remaining,'Restgewicht',0,200000,true)
 ensure(packaging!=='sealed'||remaining===draft.total,'Eine original verschlossene Spule mit vollem Nenngewicht erfassen.')
 const bought=text(input.bought,12),opened=packaging==='open'?text(input.opened,12):''
 const today=localDay(now)
 ensure(!bought||dayNumber(bought)!=null&&bought<=today,'Kaufdatum prüfen.')
 ensure(packaging!=='open'||dayNumber(opened)!=null&&opened<=today&&(!bought||opened>=bought),'Öffnungsdatum prüfen.')
 const seed={...draft,name,color,remaining,bought,opened,lot:text(input.lot,80),location:text(input.location,90),code:text(input.code,100)}
 const rows=spoolSeries(seed,input.count??1,input.first??1)
 const taken=new Set(inv.spools.map(s=>s.code).filter(Boolean))
 ensure(!rows.some(s=>s.code&&taken.has(s.code)),'Ein vorgesehener Spulencode ist schon vergeben.')
 return {input:structuredClone(input),revision:t.revision,template:templateName(t),rows,grams:sum(rows,s=>s.remaining),
  cost:sum(rows,s=>s.remaining*s.price/1000)}
}
export function createSeries(inv,review,confirmed=false,now=Date.now()){
 const fresh=reviewSeries(inv,review.input,now)
 sameReview(review,fresh)
 ensure(confirmed===true,'Neue Spulen ausdrücklich bestätigen.')
 const b=bookOf(inv),{template,key,packaging}=fresh.input,t=product(b,template)
 const work={spools:[...inv.spools],entries:[]}
 const rolls=addSpools(work,fresh.rows,now)
 const links=[...b.links],events=[...b.events]
 for(const s of rolls){
  links.push({spool:s.id,template,revision:t.revision,at:now})
  events.push(baseEvent('link',s,t,key,now,now))
  if(packaging==='sealed')events.push(baseEvent('seal',s,t,key,now,now))
 }
 const next={...b,links,events}
 assertMaterialBook({...work,materialBook:next})
 inv.spools.push(...rolls)
 inv.entries.push(...work.entries)
 inv.materialBook=next
 return rolls
}

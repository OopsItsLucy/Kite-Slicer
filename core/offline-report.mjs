// Read-only views. A copy, a linked history entry and a new local run are
// different entities. Sum only effective ledger entries, once per print.
import {offlineIndex} from './offline-records.mjs'
import {usageLines} from './relay-use.mjs'
import {mayUsePlan} from './offline-usage.mjs'
import {effectiveEntries} from './print-records.mjs'
import {jobStates} from './ledger.mjs'
import {csv} from './table.mjs'

const round=v=>Math.round(v*1e6)/1e6
const sum=(items,key)=>round(items.reduce((a,x)=>a+(Number.isFinite(x[key])?x[key]:0),0))
const text=v=>String(v||'').trim().toLocaleLowerCase('de-DE')
const stamp=v=>Number.isFinite(v)&&v>0&&v<8640000000000000?new Date(v).toISOString():''
const nonnegative=x=>Number.isFinite(x)&&x>=0
const validMass=x=>Number.isFinite(x)&&x>0
export const copyStates={open:'Offen',printed:'Erfasst',ignored:'Zurückgestellt',check:'Bitte prüfen'}
export function plannedCost(r){
 const lines=usageLines(r)
 return mayUsePlan(r)&&lines.every(l=>nonnegative(l.price))?round(lines.reduce((a,l)=>a+l.grams*l.price/1000,0)):null
}

function usage(job,entries,wasBooked){
 const lines=entries.map(e=>({entry:e,estimated:e.method==='plan'||!!job.estimatedMM}))
 const measured=sum(lines.filter(v=>!v.estimated).map(v=>v.entry),'grams')
 const estimated=sum(lines.filter(v=>v.estimated).map(v=>v.entry),'grams')
 const grams=round(measured+estimated)
 const known=entries.length>0&&entries.every(e=>validMass(e.grams)&&validMass(e.mm)&&!e.uncovered)
 const partial=!known||!validMass(job.mm)||Math.abs(job.mm-sum(entries,'mm'))>=.5
 const cost=entries.length&&entries.every(e=>nonnegative(e.cost))?sum(entries,'cost'):null
 return {job,lines,measured,estimated,grams,cost,partial,voided:!entries.length&&wasBooked,linked:!job.offline}
}

export function offlineReport(inv){
 const index=offlineIndex(inv),entries=new Map(),ever=new Set()
 const counts=new Map()
 for(const e of effectiveEntries(inv)){
  if(!e.job||e.method==='use'||!index.owners.get(e.job))continue
  if(!entries.has(e.job))entries.set(e.job,[])
  entries.get(e.job).push(e)
 }
 for(const e of inv.entries)if(e?.job)ever.add(e.job)
 for(const {r} of index.copies)counts.set(r.sha256,(counts.get(r.sha256)||0)+1)
 const items=index.copies.map(({r,status,runs})=>{
  const prints=runs.map(j=>usage(j,entries.get(j.id)||[],ever.has(j.id)))
  const hasOpen=prints.some(t=>t.partial)
  const booked=sum(prints,'grams')
  const estimate=sum(prints,'estimated')
  const cost=prints.some(p=>p.cost==null)?null:prints.length?sum(prints,'cost'):null
  const words=[r.filename,r.title,r.sha256,r.note,r.printer,r.process,r.profile,r.format==='packet'?'3mf Druckpaket':'G-Code',
   ...usageLines(r).flatMap(x=>[x.type,x.color,x.material]),...runs.flatMap(j=>[j.alias,j.note,j.deviceName])].map(text).join(' ')
  return {r,status,prints,hasOpen,booked,estimate,cost,words,similar:counts.get(r.sha256)-1}
 })
 const unreadable=Array.isArray(inv.offline)?inv.offline.length-items.length:inv.offline==null?0:1
 return {index,items,unreadable}
}
export function filterOffline(items,{query='',filter='',format='',from=0,to=Infinity}={}){
 const words=text(query).split(/\s+/).filter(Boolean)
 return items.filter(t=>(!format||t.r.format===format)&&t.r.at>=from&&t.r.at<to&&
  (!filter||filter===t.status||filter==='open'&&t.status==='check'||filter==='unbooked'&&t.hasOpen||
   filter==='estimated'&&t.estimate>0||filter==='linked'&&t.prints.some(p=>p.linked))&&words.every(w=>t.words.includes(w)))
}
export function offlineTotals(items){
 const prints=items.flatMap(t=>t.prints)
 return {copies:items.length,open:items.filter(i=>['open','check'].includes(i.status)).length,prints:prints.length,
  done:prints.filter(t=>t.job.state==='finished').length,partial:prints.filter(t=>t.partial).length,
  measured:sum(prints,'measured'),estimated:sum(prints,'estimated'),grams:sum(prints,'grams'),
  costs:sum(prints,'cost'),withCost:prints.filter(t=>t.cost!=null).length}
}

// Ordinals provide local grouping within this export. Avoid filenames, proof
// hashes, spool IDs, free text, machine identifiers and connection metadata.
export function offlineCSV(items){
 const head=['Beleg in Auswahl','Kopie UTC','Platte','Format','Kopierstatus','Zeit je Platte geplant s','Material je Platte geplant g',
  'Materialkosten je Platte geplant EUR','Druck im Beleg','Zuordnung','Beginn UTC','Ergebnis','Dauer s',
  'Manuell oder live gebucht g','Als Schätzung gebucht g','Materialkosten gebucht EUR','Verbrauch offen','Buchungen']
 const rows=[head]
 for(const [i,t] of items.entries()){
  const {r,prints}=t
  const fixed=[i+1,stamp(r.at),r.index,r.format==='packet'?'Druckpaket':'G-Code',copyStates[t.status],r.seconds,r.grams,plannedCost(r)]
  if(!prints.length)rows.push([...fixed,...Array(head.length-fixed.length).fill(null)])
  for(const [k,p] of prints.entries()){
   const j=p.job
   rows.push([...(k?[i+1,...Array(fixed.length-1).fill(null)]:fixed),k+1,p.linked?'Verknüpft':'Offline erfasst',
    stamp(+j.start),Object.hasOwn(jobStates,j.state)?jobStates[j.state]:jobStates.unknown,
    +j.seconds>0?+j.seconds:null,p.lines.length?p.measured:null,p.lines.length?p.estimated:null,p.cost,p.partial?'Ja':'Nein',p.lines.length])
  }
 }
 return csv(rows)
}

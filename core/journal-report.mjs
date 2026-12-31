// Aggregates are per job. A two-material job has one row in the comparison,
// while its individual ledger entries feed the separate mass breakdown.
import {selectJournal,priorPeriod,issues} from './journal.mjs'
import {localISO} from './stats.mjs'
import {csv} from './table.mjs'

const round=n=>Math.round(n*1e6)/1e6
const sum=(list,fn)=>round(list.reduce((s,r)=>s+fn(r),0))
const pct=(n,total)=>total?round(100*n/total):null
const median=values=>{
 if(!values.length)return null
 const sorted=[...values].sort((a,b)=>a-b),mid=Math.floor(values.length/2)
 return round(sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2)
}
const count=(rows,predicate)=>rows.reduce((s,r)=>s+(predicate(r)?1:0),0)

export function summarize(rows){
 const ended=rows.filter(r=>r.closed)
 const successful=ended.filter(r=>r.finished)
 const lost=ended.filter(r=>!r.finished)
 const rated=ended.filter(r=>r.review?.rating),judged=ended.filter(r=>r.review?.verdict)
 const timeRows=ended.filter(r=>r.seconds>0),deviations=ended.filter(r=>r.deviation!=null)
 const recounted=ended.filter(r=>r.review?.scrap!=null)
 const work=ended.filter(r=>r.review?.minutes!=null)
 const quantities=key=>sum(ended,r=>r.usage[key])
 const status=key=>count(ended,r=>r.state===key)
 const verdict=key=>count(judged,r=>r.review.verdict===key)
 return {
  total:rows.length,closed:ended.length,active:count(rows,r=>r.active),unknown:count(rows,r=>!r.active&&!r.closed),
  finished:successful.length,failed:status('failed'),cancelled:status('cancelled'),unfinished:status('unfinished'),
  success:pct(successful.length,ended.length),unsuccessful:lost.length,
  unexplained:count(lost,r=>!r.review?.issue),reviewed:count(ended,r=>r.review),
  rated:rated.length,quality:rated.length?round(sum(rated,r=>r.review.rating)/rated.length):null,
  histogram:[1,2,3,4,5].map(n=>count(rated,r=>r.review.rating===n)),
  judged:judged.length,ready:verdict('ready'),scrapped:verdict('scrap'),rework:verdict('rework'),
  readyRate:pct(verdict('ready'),judged.length),
  timed:timeRows.length,seconds:sum(timeRows,r=>r.seconds),medianSeconds:median(timeRows.map(r=>r.seconds)),
  lostSeconds:sum(lost,r=>r.seconds),lostTimed:count(lost,r=>r.seconds>0),
  comparable:deviations.length,deviation:median(deviations.map(r=>r.deviation)),
  actual:quantities('actual'),measured:quantities('measured'),manual:quantities('manual'),
  estimated:quantities('estimated'),cost:quantities('cost'),unpriced:quantities('unpriced'),untyped:quantities('untyped'),
  uncovered:quantities('uncovered'),openMM:quantities('pending'),withUsage:count(ended,r=>r.usage.actual>0),
  complete:count(ended,r=>r.usage.status==='complete'),open:count(ended,r=>r.usage.pending>0),
  withoutLength:count(ended,r=>!(+r.job.mm>0)),over:count(ended,r=>r.usage.extra>=.5),
  reportedScrap:recounted.length,scrap:sum(recounted,r=>r.review.scrap),
  reportedWork:work.length,minutes:sum(work,r=>r.review.minutes)
 }
}
export const dimensions={device:'Drucker',material:'Material',process:'Druckprofil'}
export function bucketFor(row,dimension){
 if(dimension==='material')return {key:row.usage.key||'unclassified',label:row.usage.name||'Nicht eindeutig zugeordnet',unclassified:!row.usage.key}
 if(dimension==='process')return {key:row.process?JSON.stringify([row.job.profile,row.process]):'unclassified',
  label:row.process||'Kein zugeordnetes Profil',profile:row.process?row.job.profile:'',unclassified:!row.process}
 return {key:row.deviceId||'unclassified',label:row.device,unclassified:!row.deviceId||row.deviceId==='manual'}
}
function grouped(rows,dimension){
 const map=new Map()
 for(const r of rows){
  const b=bucketFor(r,dimension)
  if(!map.has(b.key))map.set(b.key,{...b,rows:[]})
  map.get(b.key).rows.push(r)
 }
 return map
}
function rankings(rows){
 const grouped=new Map()
 for(const r of rows){
  const key=r.review?.issue
  if(!r.closed||!key)continue
  if(!grouped.has(key))grouped.set(key,{key,label:issues[key],rows:[],count:0,lost:0})
  const entry=grouped.get(key)
  entry.rows.push(r)
  entry.count++
  if(!r.finished)entry.lost++
 }
 return [...grouped.values()].sort((a,b)=>b.count-a.count||b.lost-a.lost||a.label.localeCompare(b.label,'de'))
}
function materials(rows){
 const groups=new Map()
 for(const r of rows){
  if(!r.closed)continue
  for(const item of r.usage.materials){
   const group=groups.get(item.type)||{name:item.type,grams:0,colours:new Set(),rows:[]}
   for(const hex of item.colours)group.colours.add(hex)
   group.grams+=item.grams
   group.rows.push(r)
   groups.set(item.type,group)
  }
 }
 return [...groups.values()].sort((a,b)=>b.grams-a.grams||a.name.localeCompare(b.name,'de'))
}
function attempts(rows,all){
 const byId=new Map(all.map(r=>[r.id,r]))
 const pairs=[]
 for(const row of rows){
  const before=byId.get(row.previousId)
  if(!row.closed||!before?.closed)continue
  const bothRated=row.review?.rating&&before.review?.rating
  const bothTimed=row.seconds&&before.seconds
  const comparableUsage=row.usage.status==='complete'&&before.usage.status==='complete'
  pairs.push({row,before,ratingDelta:bothRated?row.review.rating-before.review.rating:null,
   timeDelta:bothTimed?row.seconds-before.seconds:null,
   gramsDelta:comparableUsage?round(row.usage.actual-before.usage.actual):null})
 }
 return pairs
}
// Calendar boundaries are local. Each print occupies a single interval by
// start time, including on days with 23 or 25 hours. Empty bins remain
// explicit so a missing observation can never masquerade as zero quality.
function timeSeries(rows,from,to){
 if(!rows.length||from>=to)return {bins:[],unit:'day',step:1}
 const start=new Date(from||rows.reduce((n,r)=>Math.min(n,r.start),to))
 start.setHours(0,0,0,0)
 const end=new Date(to-1)
 const ordinal=d=>Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000
 const days=1+ordinal(end)-ordinal(start)
 const months=(end.getFullYear()-start.getFullYear())*12+end.getMonth()-start.getMonth()+1
 const unit=days<=31?'day':days<=168?'week':'month'
 const step=unit==='month'?Math.ceil(months/24):1
 const bins=[]
 let lo=from||+start
 for(const d=new Date(start);lo<to;lo=+d){
  if(unit==='month')d.setMonth(d.getMonth()+step,1)
  else d.setDate(d.getDate()+(unit==='week'?7:1))
  bins.push({from:lo,to:Math.min(+d,to),rows:[]})
 }
 for(const r of rows){
  let low=0,high=bins.length
  while(low<high){
   const mid=(low+high)>>>1
   if(bins[mid].to<=r.start)low=mid+1
   else high=mid
  }
  if(low<bins.length&&r.start>=bins[low].from)bins[low].rows.push(r)
 }
 for(const bin of bins)bin.summary=summarize(bin.rows)
 return {bins,unit,step}
}
export function comparePrints(rows,options={}){
 const {from=0,to=Date.now()+1,now=Date.now(),device='',material='',dimension='device'}=options
 const period={from,to:Math.min(to,now+1)}
 const previous=priorPeriod(from,to,now)
 const current=selectJournal(rows,{...period,device,material})
 const prior=previous?selectJournal(rows,{...previous,device,material}):[]
 const older=grouped(prior,dimension)
 const groups=[...grouped(current,dimension).values()].map(g=>({
  ...g,summary:summarize(g.rows),prior:older.has(g.key)?summarize(older.get(g.key).rows):null
 })).sort((a,b)=>+a.unclassified- +b.unclassified||b.summary.closed-a.summary.closed||a.label.localeCompare(b.label,'de'))
 return {dimension,period,previous,rows:current,groups,prior:prior.length?summarize(prior):null,summary:summarize(current),
  issues:rankings(current),materials:materials(current),attempts:attempts(current,rows),
  trend:timeSeries(current,period.from,period.to)}
}

const columns={
  total:'Aufträge',closed:'Mit_Ergebnis',active:'Aktiv',unknown:'Ungeklärt',finished:'Fertig',failed:'Fehlgeschlagen',
  cancelled:'Abgebrochen',unfinished:'Unvollständig',success:'Abschlussquote_Prozent',reviewed:'Tagebucheinträge',rated:'Bewertungen',
  quality:'Qualität_1_5',judged:'Nutzbarkeit_bewertet',ready:'Direkt_nutzbar',rework:'Nacharbeit',scrapped:'Ausschuss',
  timed:'Drucke_mit_Dauer',seconds:'Dauer_s',medianSeconds:'Median_Dauer_s',lostSeconds:'Nicht_fertig_Dauer_s',
  comparable:'Mit_Zeitvergleich',deviation:'Median_Abweichung_Prozent',withUsage:'Mit_zugeordnetem_Verbrauch',
  actual:'Zugeordnet_g',measured:'Live_g',manual:'Manuell_g',estimated:'Dateischätzung_g',untyped:'Ohne_Materialdaten_g',
  openMM:'Offen_mm',withoutLength:'Ohne_Länge',cost:'Zugeordnet_ohne_Schätzung_EUR',unpriced:'Ohne_Preis_g',uncovered:'Über_Bestand_g',
  reportedScrap:'Angaben_zum_Ausschuss',scrap:'Verworfen_g',reportedWork:'Angaben_zur_Nacharbeit',minutes:'Nacharbeit_min'
}
function values(s){
 const includes=k=>{
  if(['seconds','lostSeconds'].includes(k))return k==='seconds'?s.timed:s.lostTimed
  if(['actual','manual','measured','untyped','unpriced'].includes(k))return s.withUsage
  if(k==='estimated')return s.estimated>0
  if(k==='uncovered')return s.uncovered>0
  if(k==='openMM')return s.closed>s.withoutLength
  if(k==='cost')return s.actual>s.unpriced
  if(k==='scrap')return s.reportedScrap
  if(k==='minutes')return s.reportedWork
  return true
 }
 return Object.keys(columns).map(k=>includes(k)?s[k]:null)
}
export function trendCSV(result){
 return csv([
  ['Von','Bis',...Object.values(columns)],
  ...result.trend.bins.map(b=>[localISO(b.from),localISO(b.to-1),...values(b.summary)])
 ])
}
export function comparisonCSV(result){
 const start=result.period.from?localISO(result.period.from):'Gesamt'
 return csv([
  ['Von','Bis',dimensions[result.dimension],'Druckerprofil',...Object.values(columns),'Häufigster_Hinweis','Hinweis_Anzahl',
   'Vorperiode_Drucke_mit_Ergebnis','Vorperiode_Abschlussquote_Prozent','Vorperiode_Qualität_1_5'],
  ...result.groups.map(g=>{
   const issue=rankings(g.rows)[0]
   return [start,localISO(result.period.to-1),g.label,g.profile,
     ...values(g.summary),
    issue?.label,issue?.count,g.prior?.closed,g.prior?.success,g.prior?.quality]
  })
 ])
}

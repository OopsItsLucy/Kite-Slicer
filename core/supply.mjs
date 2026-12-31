// Demand planning is a simulation. None of these functions mutate stock,
// reservations on the device, the preview cache, or the user's queue.
import {supplyOrders,variant} from './supply-orders.mjs'
import {effectiveEntries} from './print-records.mjs'
import {csv} from './table.mjs'

export const horizons=[7,14,30,60,90]
export const historyWindows=[7,14,30,60,90,180]
const day=ms=>new Date(ms).setHours(0,0,0,0)
const shift=(at,n)=>{const d=new Date(at);d.setDate(d.getDate()+n);return d.getTime()}
const round=n=>Math.round(n*1e6)/1e6
const sum=(list,fn)=>round(list.reduce((n,r)=>n+fn(r),0))
const text=v=>String(v??'').trim()
const num=(v,min,max)=>text(v)!==''&&Number.isFinite(+v)&&+v>=min&&+v<=max
const amount=v=>num(v,0,Number.MAX_SAFE_INTEGER)?+v:0
const check=(valid,message)=>{if(!valid)throw Error(message)}
export function stockGoal(input){
 const id=variant(input)
 check(id&&id.type.length<=32,'Material, Farbe und Durchmesser prüfen.')
 check(num(input.minimum,0,10000000),'Zielbestand zwischen 0 und 10.000.000 g eingeben.')
 check(num(input.pack,1,200000),'Spulengewicht zwischen 1 und 200.000 g eingeben.')
 check(!text(input.price)||num(input.price,0,9999),'Preis pro kg prüfen.')
 const days=input.days??0
 check(num(days,0,365)&&Number.isInteger(+days),'Lieferzeit in ganzen Tagen eingeben.')
 return {...id,minimum:+input.minimum,pack:+input.pack,days:+days,
  price:text(input.price)?+input.price:null,note:text(input.note).slice(0,160)}
}
export function supplyPrefs(raw={},reserve=0){
 const goals=new Map()
 for(const item of Array.isArray(raw?.goals)?raw.goals:[]){
  try{const goal=stockGoal(item);goals.set(goal.key,goal)}catch{/* Ignore malformed optional targets in older backups. */}
 }
 return {
  horizon:horizons.includes(+raw?.horizon)?+raw.horizon:14,
  history:historyWindows.includes(+raw?.history)?+raw.history:30,
  buffer:num(raw?.buffer,0,100)?+raw.buffer:null,
  reserve:num(raw?.buffer,0,100)?+raw.buffer:num(reserve,0,100)?+reserve:0,
  project:raw?.project!==false,undated:raw?.undated!==false,goals:[...goals.values()]
 }
}

// Full local calendar days. Neither an unobserved day nor today's partial
// consumption is allowed to lower the daily run rate.
function calendar(today,n){
 const days=Array.from({length:2*n},(_,i)=>shift(today,i-2*n))
 return {days,slot:new Map(days.map((at,i)=>[at,i-n])),today,n}
}
const fields=['grams','cost','estimated','repriced','unpriced','legacy']
const freshUsage=()=>({grams:0,cost:0,estimated:0,repriced:0,unpriced:0,legacy:0,days:0})
function meter(){
 return {since:Infinity,today:0,log:new Map()}
}
function entryAmount(e,s,estimated){
 const grams=amount(e.grams)||amount(-e.delta)+amount(e.uncovered)
 if(!grams)return null
 const saved=num(e.cost,0,1e12)||num(e.price,0,9999)
 const price=saved?amount(e.price):amount(s?.price)
 const cost=num(e.cost,0,1e12)?+e.cost:grams*price/1000
 const priced=saved||num(s?.price,0,9999)
 return {grams,cost,estimated:e.method==='plan'||estimated?grams:0,repriced:!saved&&priced?grams:0,unpriced:priced?0:grams,legacy:0}
}
function record(m,at,index,values,cal){
 m.since=Math.min(m.since,at)
 if(index===undefined){if(day(at)===cal.today)m.today+=values.grams;return}
 const row=m.log.get(index)||freshUsage()
 for(const key of fields)row[key]+=values[key]
 m.log.set(index,row)
}
function history(m,cal,withDays=false){
 const all=freshUsage(),prior=freshUsage(),daily=[]
 // Most variants are used on a handful of days. Traverse just those
 // bookings and expand the daily chart once for the overall history.
 let sample=0,usedDays=0
 const first=cal.days.findIndex(at=>at>=m.since)
 all.days=first<0?0:Math.min(cal.n,2*cal.n-first)
 prior.days=first<0?0:Math.max(0,cal.n-first)
 for(const [idx,row] of m.log){
  const target=idx<0?prior:all
  for(const key of fields)target[key]+=row[key]
  if(idx<0||cal.days[cal.n+idx]<m.since)continue
  sample+=row.grams
  if(row.grams>0)usedDays++
 }
 if(withDays)for(let i=0;i<cal.n;i++){
  const at=cal.days[cal.n+i]
  daily.push({at,...(m.log.get(i)||freshUsage()),full:at>=m.since})
 }
 const rate=all.days>=7&&usedDays>=2?sample/all.days:null
 return {...all,prior:prior.days===cal.n?prior:null,rate,usedDays,daily,today:m.today,
  start:cal.days[cal.n],end:cal.today-1}
}

function concurrent(a,b){
 if(a.key===b.key||a.active&&b.active)return true
 if(!a.planned&&!a.active||!b.planned&&!b.active)return false
 const end=j=>j.paused||!j.seconds?Infinity:j.when+1000*Math.max(0,j.seconds-(j.elapsed||0))
 return a.when<end(b)&&b.when<end(a)
}
function rateFor(r,s){
 // A slice gives the mass at the profile's density. Changing spools cannot
 // change the length of the path. Only adjust if both densities are known.
 return r.density>0&&s.density>0?s.density/r.density:1
}
function allocate(g,held){
 const stock=g.rolls.map(s=>({spool:s,left:s.remaining,uses:[],held:held.has(s.id)}))
 g.held=sum(stock,s=>s.held?s.left:0)
 const sorted=[...g.lines].sort((a,b)=>+b.order.active- +a.order.active||
  +!!b.spool- +!!a.spool||b.padded-a.padded||a.order.when-b.order.when)
 for(const r of sorted){
  const candidates=stock.filter(v=>v.left>0&&!v.held&&!v.uses.some(order=>concurrent(order,r.order)))
  const room=c=>c.left/rateFor(r,c.spool)
  let remaining=r.padded
  r.pieces=[]
  const use=c=>{
   const factor=rateFor(r,c.spool),take=Math.min(remaining,room(c)),grams=round(Math.min(c.left,take*factor))
   c.left=round(Math.max(0,c.left-grams));c.uses.push(r.order)
   remaining=Math.max(0,remaining-take)
   r.pieces.push({spool:c.spool,grams,factor})
  }
  // Prefer confirmed/current choices, then the smallest sufficient roll.
  // If a roll change is unavoidable, use large rolls first to limit swaps.
  const preferred=candidates.find(v=>v.spool.id===r.spool)
  const best=candidates.filter(v=>room(v)+1e-6>=remaining).sort((a,b)=>room(a)-room(b))[0]
  if(preferred&&(r.order.active||room(preferred)+1e-6>=remaining||!best))use(preferred)
  else if(best)use(best)
  if(remaining>1e-6){
   for(const v of candidates.filter(v=>v.left>0).sort((a,b)=>room(b)-room(a))){
    use(v)
    if(remaining<=1e-6)break
   }
  }
  r.gap=round(remaining)
  r.alternative=!!r.spool&&r.pieces[0]?.spool.id!==r.spool
  r.swap=r.pieces.length>1
  r.densityChanged=r.pieces.some(p=>Math.abs(p.factor-1)>.0001)
  r.required=round(sum(r.pieces,p=>p.grams)+r.gap)
 }
 g.stock=stock
 const free=new Map(stock.map(v=>[v.spool.id,v.left]))
 for(const r of g.lines)for(const p of r.pieces)p.left=free.get(p.spool.id)
 g.swaps=g.lines.filter(r=>r.swap).length
 g.unplaced=sum(g.lines,r=>r.gap)
 g.review=g.lines.some(r=>r.swap||r.alternative||r.conflict||r.gap>0||r.densityChanged)
}
function predict(g,config,future){
 const goal=g.goal,last=[...g.rolls].sort((a,b)=>b.created-a.created)
 g.price=goal?.price??last.find(s=>s.price>0)?.price??null
 g.pack=goal?.pack??last[0]?.total??1000
 g.minimum=goal?.minimum||0
 g.balance=sum(g.rolls,s=>s.remaining)
 g.nominal=sum(g.lines,r=>r.left)
 g.required=sum(g.lines,r=>r.required)
 g.short=round(Math.max(0,g.required-g.balance))
 const rate=config.project?g.history.rate:null
 const due=new Map()
 for(const r of g.lines){
  const at=day(r.order.when)
  due.set(at,(due.get(at)||0)+r.required)
 }
 let scheduled=0
 g.days=future.map((at,i)=>{
  scheduled+=due.get(at)||0
  // Typical consumption and the print schedule describe the same period.
  // Use the higher cumulative figure rather than summing both.
  const typical=rate===null?0:Math.max(0,rate*(i+1)-g.history.today)
  const demand=round(Math.max(typical,scheduled))
  return {at,scheduled:round(scheduled),demand,balance:round(g.balance-demand)}
 })
 g.demand=g.days.at(-1).demand
 g.extra=round(g.demand-g.required)
 g.after=round(g.balance-g.required)
 g.forecast=g.days.at(-1).balance
 g.missing=round(Math.max(0,g.minimum-g.forecast))
 g.packs=Math.ceil(g.missing/g.pack-1e-12)||0
 g.cost=g.price===null?null:round(g.packs*g.pack*g.price/1000)
 g.cross=g.days.find(d=>d.balance<g.minimum)?.at||null
 g.orderBy=g.cross===null?null:shift(g.cross,-(goal?.days||0))
 g.rank=g.short>0?0:g.unplaced>0?1:g.missing>0?2:g.review?3:g.lines.length?4:5
}

export function supplyReport(inv,options={}){
 const now=options.now??Date.now(),today=day(now)
 const config=supplyPrefs(options.config??inv.supply,options.reserve)
 const end=shift(today,config.horizon)
 const entries=effectiveEntries(inv)
 const {jobs,sent,later}=supplyOrders(inv,{...options,now,end,entries,undated:config.undated})
 const orders=jobs.filter(j=>j.selected)
 const blocked=new Set(orders.filter(j=>j.active&&j.incomplete).map(j=>j.device))
 const held=new Set(Object.values(inv.assignments).filter(a=>blocked.has(a.device)).map(a=>a.spool))
 const map=new Map(),byId=new Map(),cal=calendar(today,config.history),total=meter()
 function get(id){
  if(!map.has(id.key))map.set(id.key,{
   type:id.type,color:id.color,diameter:id.diameter,key:id.key,rolls:[],lines:[],goal:null,meter:meter()
  })
  return map.get(id.key)
 }
 for(const s of inv.spools){
  const id=variant(s)
  if(!id)continue
  const g=get(id)
  if(!s.archived)g.rolls.push(s)
  if(amount(s.created)){
   total.since=Math.min(total.since,+s.created)
   g.meter.since=Math.min(g.meter.since,+s.created)
  }
  byId.set(s.id,{s,g})
 }
 const estimated=new Set(inv.jobs.filter(j=>j.estimatedMM).map(j=>j.id))
 for(const e of entries){
  const found=byId.get(e.spool),at=amount(e.at)
  if(!at||at>now)continue
  const value=entryAmount(e,found?.s,estimated.has(e.job))
  if(!value)continue
  const index=cal.slot.get(day(at))
  const identity=variant(e)
  // Old entries still count in the total. The current label on a spool
  // cannot establish which colour or material was used in the past.
  if(!identity)value.legacy=value.grams
  record(total,at,index,value,cal)
  if(identity)record(get(identity).meter,at,index,value,cal)
 }
 for(const goal of config.goals)get(goal).goal=goal
 let unknown=0
 for(const j of orders){
  const order={key:j.key,active:j.active,planned:j.planned,when:j.when,name:j.name,source:j.source,
   device:j.device,elapsed:j.elapsed,seconds:j.seconds,paused:j.paused}
  for(const r of j.lines){
   if(!r.key){unknown+=r.left;continue}
   if(!r.left)continue
   r.order=order
   r.padded=round(r.left*(1+config.reserve/100))
   get(r).lines.push(r)
  }
 }
 const groups=[...map.values()].filter(g=>g.rolls.length||g.lines.length||g.goal)
 const future=Array.from({length:config.horizon},(_,i)=>shift(today,i))
 for(const g of groups){
  g.history=history(g.meter,cal)
  delete g.meter
  allocate(g,held)
  predict(g,config,future)
 }
 groups.sort((a,b)=>a.rank-b.rank||b.missing-a.missing||a.type.localeCompare(b.type,'de')||a.color.localeCompare(b.color))
 const shopping=groups.filter(g=>g.missing>0).sort((a,b)=>a.orderBy-b.orderBy||b.missing-a.missing)
 return {
  config,today,now,end,jobs,orders,sent,later,groups,shopping,history:history(total,cal,true),
  unknown:round(unknown),incomplete:orders.filter(j=>j.incomplete).length,
  nominal:sum(groups,g=>g.nominal),required:sum(groups,g=>g.required),short:sum(groups,g=>g.short),
  extra:sum(groups,g=>g.extra),missing:sum(groups,g=>g.missing),
  packs:sum(shopping,g=>g.packs),unpriced:shopping.filter(g=>g.price===null).length,
  cost:sum(shopping,g=>g.cost??0)
 }
}

function stamp(ms){
 if(ms==null)return ''
 const d=new Date(ms),pad=n=>String(n).padStart(2,'0')
 return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())
}
export function shoppingCSV(report){
 return csv([
  ['Variante','Material','Farbe','Durchmesser_mm','Bestand_g','Aufträge_g','Verbrauch_zusätzlich_g','Zielbestand_g','Fehlen_g',
   'Spule_g','Anzahl','Preis_EUR_kg','Kosten_EUR','Unter_Ziel_ab','Lieferzeit_Tage','Bestellen_bis','Plan_bis','Artikel_Notiz'],
  ...report.shopping.map(g=>[g.rolls[0]?.name||g.goal?.note||g.type,g.type,g.color,g.diameter,g.balance,g.required,g.extra,g.minimum,g.missing,
   g.pack,g.packs,g.price,g.cost,stamp(g.cross),g.goal?.days||0,stamp(g.orderBy),stamp(report.end-1),g.goal?.note])
 ])
}
const sources={active:'Laufend',queue:'Vorgemerkt',receipt:'Übertragen',preview:'Druckplatte'}
export function allocationCSV(report){
 const table=[['Auftrag','Quelle','Geplant_am','Platz','Material','Farbe','Durchmesser_mm','Spule','Code','Ort','Charge','Bedarf_g','Nicht_zugeteilt_g','Hinweise']]
 for(const j of report.orders){
  for(const r of j.lines.length?j.lines:[{}]){
   const notes=[...j.warnings]
   if(r.alternative)notes.push('Andere Spule')
   if(r.swap)notes.push('Rollenwechsel erforderlich')
   if(r.densityChanged)notes.push('Dichte berücksichtigt')
   const first=[j.name,sources[j.source],stamp(j.planned||null),r.slot,r.type,r.color,r.diameter]
   for(const part of r.pieces||[]){
    const s=part.spool
    table.push([...first,s.name,s.code,s.location,s.lot,part.grams,0,notes.join(' · ')])
   }
   if(!r.pieces?.length||r.gap>0){
    const missing=r.gap??r.left
    table.push([...first,'','','','',missing,missing,notes.join(' · ')])
   }
  }
 }
 return csv(table)
}

// Counts are reviewed against a snapshot. A printer reading between weighing
// and confirmation invalidates the batch instead of overwriting live usage.
import {adjust,isActive,putSpool} from './ledger.mjs'
import {csv,readCSV} from './table.mjs'

const round=value=>Math.round(value*1e6)/1e6
const ensure=(test,message)=>{if(!test)throw Error(message)}
const number=value=>{
 const s=String(value??'').trim()
 return /^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(s)?Number(s.replace(',','.')):NaN
}
export function lockedSpools(inv,devices=[]){
 const jobs=inv.jobs.filter(isActive)
 const busy=new Set(jobs.map(j=>j.device))
 for(const d of devices)if(d.status?.active)busy.add(d.id)
 const ids=new Set()
 for(const a of Object.values(inv.assignments))if(busy.has(a.device))ids.add(a.spool)
 const plans=new Set(jobs.map(j=>j.plan).filter(Boolean))
 for(const p of inv.plans)if(plans.has(p.id))for(const item of p.usage||[])if(item.spool)ids.add(item.spool)
 const active=new Set(jobs.map(j=>j.id))
 for(const e of inv.entries)if(e.job&&active.has(e.job)&&!e.void)ids.add(e.spool)
 return ids
}
export function countRows(inv,spools=inv.spools,devices=[]){
 const last=new Map(),locked=lockedSpools(inv,devices)
 for(const e of inv.entries){
  if(e.method!=='weight'||e.void)continue
  last.set(e.spool,Math.max(last.get(e.spool)||0,e.at))
 }
 return spools.filter(s=>!s.archived).map(s=>({
  id:s.id,name:s.name,code:s.code,location:s.location,lot:s.lot,type:s.type,color:s.color,
  remaining:s.remaining,total:s.total,tare:s.tare,updated:s.updated,measured:last.get(s.id)||0,
  locked:locked.has(s.id),mode:s.tare>0?'gross':'net',value:''
 }))
}
export function countValue(row){
 const observed=number(row.value)
 ensure(row.mode==='gross'||row.mode==='net','Gewichtsart prüfen.')
 ensure(Number.isFinite(observed)&&observed>=0,'Gewicht in Gramm eingeben.')
 ensure(row.mode==='net'||row.tare>0,'Leergewicht fehlt. Bitte Nettogewicht wählen.')
 const net=round(observed-(row.mode==='gross'?row.tare:0))
 ensure(net>=0,'Brutto ist kleiner als die Leerspule.')
 ensure(net<=200000,'Höchstens 200.000 g netto eingeben.')
 return {net,observed:round(observed),delta:round(net-row.remaining),over:net>row.total}
}
export function reviewCounts(inv,rows,devices=[]){
 const locked=lockedSpools(inv,devices)
 const existing=new Map(inv.spools.map(s=>[s.id,s])),seen=new Set(),review=[]
 for(const row of rows){
  if(!String(row.value??'').trim())continue
  const s=existing.get(row.id)
  const label=(s?.name||row.name)+' · '
  ensure(s&&!s.archived,label+'Spule ist nicht mehr verfügbar.')
  ensure(!seen.has(s.id),label+'Gewicht ist doppelt eingetragen.')
  ensure(!locked.has(s.id),label+'Laufender Druck. Bitte nach dem Druck wiegen.')
  ensure(row.updated===s.updated&&row.remaining===s.remaining&&row.tare===s.tare&&row.total===s.total,
   label+'Bestand wurde aktualisiert. Bitte erneut wiegen.')
  seen.add(s.id)
  try{review.push({...row,...countValue(row)})}catch(e){throw Error(label+e.message)}
 }
 ensure(review.length,'Mindestens ein Gewicht eingeben.')
 return review
}
export function postCounts(inv,rows,{devices=[],note='',now=Date.now()}={}){
 const review=reviewCounts(inv,rows,devices)
 const batch=crypto.randomUUID(),selected=new Set(review.map(r=>r.id))
 const originals=new Map(inv.spools.filter(s=>selected.has(s.id)).map(s=>[s.id,s]))
 const draft={spools:Array.from(originals.values(),s=>({...s})),entries:[]}
 const label=['Inventur',String(note).trim().slice(0,120)].filter(Boolean).join(' · ')
 for(const r of review){
  adjust(draft,r.id,r.delta,'weight',{
   note:label,batch,mode:r.mode,observed:r.observed,tare:r.tare
  },now)
 }
 for(const s of draft.spools)Object.assign(originals.get(s.id),s)
 inv.entries.push(...draft.entries)
 return draft.entries
}

// Blank measurements leave the stock untouched. An exported sheet carries
// its original balance and revision so it cannot silently replace newer data.
const titles=['Spulen_ID','Stand_ms','Name','Code','Material','Farbe','Ort','Charge','Rest_g','Tara_g','Brutto_g','Netto_g']
export function countSheet(rows){
 const available=rows.filter(r=>!r.locked)
 ensure(available.length,'Keine verfügbaren Spulen in dieser Auswahl.')
 return csv([titles,...available.map(r=>[
  r.id,r.updated,r.name,r.code,r.type,r.color,r.location,r.lot,r.remaining,r.tare,
  r.mode==='gross'&&String(r.value).trim()?countValue(r).observed:'',
  r.mode==='net'&&String(r.value).trim()?countValue(r).observed:''
 ])])
}
export function readCounts(text,rows){
 const [head,...lines]=readCSV(text)
 const columns=head.map(s=>s.trim().toLowerCase())
 const required=['Spulen_ID','Stand_ms','Rest_g','Tara_g','Brutto_g','Netto_g']
 for(const name of required)ensure(columns.filter(k=>k===name.toLowerCase()).length===1,'Inventurliste prüfen. Spalte „'+name+'“ muss genau einmal vorkommen.')
 const current=new Map(rows.map(r=>[r.id,r])),parsed=[],seen=new Set()
 for(const [i,line] of lines.entries()){
  const get=key=>String(line[columns.indexOf(key.toLowerCase())]??'').trim()
  const gross=get('Brutto_g'),net=get('Netto_g')
  if(!gross&&!net)continue
  const prefix='Zeile '+(i+2)+' · ',row=current.get(get('Spulen_ID'))
  ensure(!gross||!net,prefix+'Nur Brutto oder Netto ausfüllen.')
  ensure(row,prefix+'Spule ist nicht in dieser Inventur enthalten.')
  ensure(!seen.has(row.id),prefix+'Doppeltes Messergebnis für '+row.name+'.')
  ensure(!row.locked,prefix+'Spule ist für einen laufenden Druck belegt.')
  ensure(number(get('Stand_ms'))===row.updated&&number(get('Rest_g'))===row.remaining&&number(get('Tara_g'))===row.tare,
   prefix+'Inventurliste ist veraltet oder wurde verändert. Neu exportieren.')
  const record={...row,mode:gross?'gross':'net',value:gross||net}
  try{countValue(record)}catch(e){throw Error(prefix+e.message)}
  seen.add(row.id)
  parsed.push(record)
 }
 ensure(parsed.length,'In der Inventurliste stehen keine Messwerte.')
 return parsed
}

export function spoolSeries(seed,count=1,start=1){
 const n=number(count),first=number(start)
 ensure(Number.isInteger(n)&&n>=1&&n<=100,'Anzahl zwischen 1 und 100 eingeben.')
 if(n===1)return [{...seed}]
 ensure(Number.isInteger(first)&&first>=1&&first+n-1<=999999,'Nummerierung zwischen 1 und 999999 wählen.')
 const prefix=String(seed.code||'').trim(),name=String(seed.name||'').trim()
 ensure(name,'Gib der Serie einen Namen.')
 const size=Math.max(2,String(first+n-1).length)
 ensure(!prefix||prefix.length+size+1<=100,'Code für die Nummerierung kürzen.')
 ensure(name.length+size+3<=90,'Namen für die Nummerierung kürzen.')
 return Array.from({length:n},(_,i)=>{
  const suffix=String(first+i).padStart(size,'0')
  return {...seed,name:name+' · '+suffix,code:prefix?prefix+'-'+suffix:''}
 })
}
export function addSpools(inv,values,now=Date.now()){
 const draft={spools:[...inv.spools],entries:[]}
 const result=values.map(value=>putSpool(draft,value,null,now))
 inv.spools.push(...result)
 inv.entries.push(...draft.entries)
 return result
}

// Read-only stock forecast inputs. Measurements belong to the job that
// produced them. Copies of the same G-code may be legitimate separate jobs.
import {isActive} from './ledger.mjs'
import {massFromLength} from './cost.mjs'
import {effectiveEntries,receiptLookup} from './print-records.mjs'

const number=v=>Number.isFinite(+v)&&+v>0?+v:0
const round=n=>Math.round(n*1e6)/1e6
const filename=s=>String(s||'').trim().split(/[\\/]/).at(-1).toLowerCase()
const string=s=>String(s||'').trim()
const rows=v=>Array.isArray(v)?v:[]
const date=v=>number(v)<8640000000000000?number(v):0
export function variant(item){
 const type=string(item?.type).toUpperCase(),color=string(item?.color).toUpperCase(),diameter=number(item?.diameter)
 if(!type||!/^#[0-9A-F]{6}$/.test(color)||diameter<.5||diameter>5)return null
 return {type,color,diameter,key:JSON.stringify([type,color,diameter])}
}

function line(raw,slot){
 const density=number(raw.density),diameter=number(raw.diameter),mm=number(raw.mm)
 const grams=number(raw.grams)||(mm&&diameter&&density?massFromLength(mm,diameter,density):0)
 return {
  key:null,slot,diameter,type:string(raw.type),color:string(raw.color),...variant(raw),
  density,material:string(raw.material),spool:raw.spool||null,link:raw.link||null,conflict:!!raw.conflict,
  mm,grams,left:grams,booked:0
 }
}
function lines(input,receipt){
 const list=[]
 if(receipt){
  for(const item of rows(input.usage))if(item)list.push(line(item,number(item.slot)||list.length+1))
 }else{
  const s=input.stats||{},tools=rows(input.tools)
  const count=Math.max(tools.length,s.grams?.length||0,s.lengths?.length||0)
  for(let i=0;i<Math.min(64,count);i++){
   const t=tools[i]||{}
   list.push(line({...t,grams:s.grams?.[i],mm:s.lengths?.[i],
    density:s.density?.[i]??t.overrides?.density??t.density,
    diameter:s.diameter?.[i]??t.diameter},i+1))
  }
 }
 const total=number(receipt?input.grams:input.stats?.total)
 const usable=list.filter(r=>r.grams>0||r.mm>0)
 const gap=total-usable.reduce((s,r)=>s+r.grams,0)
 if(gap>Math.max(.05,.01*usable.length)||!usable.length&&gap>0)usable.push(line({grams:gap},0))
 return usable
}
function deduct(job,entries){
 for(const e of entries){
  // Length is the printer's measurement. Compare it to the slice's length
  // before turning the remaining fraction into nominal grams for that slot.
  const key=variant(e)?.key
  const pinned=job.lines.filter(r=>r.spool===e.spool)
  let same=pinned.length?pinned:key?job.lines.filter(r=>r.key===key):[]
  if(!same.length&&job.lines.length===1){
   same=job.lines
   job.warnings.push('Gebuchte Spule weicht vom Druckplan ab.')
  }
  if(!same.length)return false
  let amount=number(e.mm),hasLength=amount>0&&same.every(r=>r.mm>0)
  if(!hasLength)amount=number(e.grams)||number(-e.delta)
  if(!amount)return false
  for(const r of same){
   if(!r.grams)continue
   const ratio=hasLength?r.mm/r.grams:1
   const taken=Math.min(amount,r.left*ratio)
   amount-=taken
   r.left=Math.max(0,r.left-taken/ratio)
   r.booked=r.grams-r.left
   if(amount<=.000001)break
  }
  if(amount>(hasLength ? .5 : .005))job.warnings.push('Messung übersteigt den Planwert.')
 }
 return true
}
function fingerprint(job){
 return JSON.stringify([job.profile,job.process,job.seconds,job.lines.map(r=>[r.slot,r.key,round(r.grams)])])
}

export function supplyOrders(inv,{now=Date.now(),end=Infinity,undated=true,queue=[],previews=[],devices=[],included=new Set(),excluded=new Set(),entries=effectiveEntries(inv)}={}){
 const jobs=[],active=inv.jobs.filter(isActive)
 const history=new Set(inv.jobs.map(j=>j.plan).filter(Boolean))
 const files=new Set(inv.jobs.filter(j=>j.file).map(j=>JSON.stringify([j.device,filename(j.file)])))
 const current=new Map(active.map(j=>[j.id,[]]))
 if(active.length)for(const e of entries)if(e.job&&e.method!=='use')current.get(e.job)?.push(e)
 const prints=new Map(),previewsUsed=new Set(),seen=new Set()
 const links=new Map(Object.values(inv.assignments).map(a=>[a.link,a]))
 let sent=0,later=0
 function add(source,item,raw,{selected=false,enabled=true,reason='',planned=0}={}){
  if(raw?.pellet||raw?.stats?.pellet)return
  const key=source+'|'+item.id
  if(seen.has(key))return
  seen.add(key)
  const active=source==='active',receipt=active||source==='receipt'
  const job={
   key,source,active,planned,reason,enabled,
   name:string(item.name||item.file||item.title||item.filename)||'Ohne Titel',
   device:item.device||'',printer:item.printer||item.deviceName||'',
   profile:raw?.profile||item.profile||'',process:raw?.process||'',
   seconds:number(receipt?raw?.seconds:raw?.stats?.seconds),
   warnings:[],lines:raw?lines(raw,receipt):[],selected:false,defaultSelected:selected
  }
  if(active){
   if(!raw)job.warnings.push('Kein eindeutiger Übertragungsbeleg. Bedarf offen.')
   else if(!deduct(job,current.get(item.id))){
    job.lines=[]
    job.warnings.push('Bereits gebuchte Messungen lassen sich nicht sicher aufteilen.')
   }
   if(item.state==='paused')job.paused=true
   job.elapsed=number(item.seconds)
   job.start=date(item.start)
   for(const r of job.lines)if(r.link){
    const assigned=links.get(r.link)
    if(!assigned||assigned.device!==job.device||assigned.spool!==r.spool)r.conflict=true
   }
  }
  if(!job.lines.length&&!job.warnings.length)job.warnings.push('Materialmenge fehlt.')
  for(const r of job.lines){
   r.left=round(r.left)
   r.booked=round(r.booked)
   if(!r.key||!r.grams)job.warnings.push('Material, Farbe, Durchmesser oder Gewicht fehlen.')
   if(r.conflict)job.warnings.push('Platzbelegung am Drucker prüfen.')
  }
  job.warnings=[...new Set(job.warnings)]
  job.incomplete=!job.lines.length||job.lines.some(r=>!r.key||!r.grams)
  const signature=fingerprint(job)
  // Identification by statistics is only a warning, never grounds for
  // silently merging separate orders. Optional simulations start disabled.
  if(source==='preview'){
   job.duplicate=prints.has(signature)||previewsUsed.has(signature)
   previewsUsed.add(signature)
  }else if(source==='receipt')job.duplicate=prints.has(signature)
  // Re-slicing or moving a copy to the queue invalidates old simulations.
  job.choice=source==='preview'?JSON.stringify([key,date(item.when),signature,prints.get(signature)]):key
  if(source!=='preview'){
   if(!prints.has(signature))prints.set(signature,[])
   prints.get(signature).push(key)
  }
  job.selected=enabled&&(active||(included.has(job.choice)||selected&&!excluded.has(job.choice)))
  job.when=planned>now?planned:now
  job.grams=round(job.lines.reduce((a,r)=>a+r.left,0))
  jobs.push(job)
 }
 const receiptFor=active.length&&receiptLookup(inv)
 for(const j of active)add('active',j,receiptFor(j),{selected:true})
 for(const d of devices)if(d.status?.active&&d.status?.online&&!active.some(j=>j.device===d.id)){
  add('active',{id:'status|'+d.id,device:d.id,deviceName:d.name,
   file:d.status.file||d.name,state:d.status.state},null,{selected:true})
 }
 for(const item of queue){
  if(item?.sent){sent++;continue}
  if(!item)continue
  const planned=date(item.planned),outside=planned>=end
  if(outside)later++
  add('queue',item,item,{selected:!outside&&(!!planned||undated),enabled:!outside,planned,
   reason:outside?'Nach dem Planungszeitraum':''})
 }
 for(const p of [...inv.plans].reverse()){
  if(history.has(p.id)||date(p.at)>now||files.has(JSON.stringify([p.device,filename(p.filename)])))continue
  add('receipt',p,p)
 }
 for(const p of previews)if(p?.stats&&!p.external)add('preview',p,p)
 return {jobs,sent,later}
}

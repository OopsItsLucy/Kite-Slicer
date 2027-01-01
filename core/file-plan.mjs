// Resolve the last known routing separately from today's nominal colors.
// This is an estimate on a read-only file. It can never debit a spool.
import {matchPalette,difference,mismatch} from './palette.mjs'
import {binding,signature} from './ledger.mjs'
import {massFromLength} from './cost.mjs'
const positive=x=>Number.isFinite(x)&&x>0?x:0
const rgb=x=>typeof x==='string'&&/^#[a-f0-9]{6}$/i.test(x)?x.toUpperCase():null
const sum=arr=>arr.reduce((s,n)=>s+positive(n),0)
export function inspectFile(entry,stats,layers){
 if(stats?.pellet)throw Error('Granulat kann keinem Filamentplatz zugeordnet werden.')
 if(!stats?.firstPrint||!stats.used?.length)throw Error('Keine extrudierten Bahnen in der Datei erkannt.')
 const used=[...new Set(stats.used.filter(i=>i>=0&&i<64&&Number.isInteger(i)))].sort((a,b)=>a-b)
 const channels=used.map(i=>{
  const known=entry.channels.find(x=>x.slot===i+1)
  const type=stats.types?.[i]||''
  const color=rgb(stats.colors?.[i])
  const conflict=!!known&&(mismatch(known,{type})||color&&known.color&&color!==known.color)
  const mm=positive(stats.lengths?.[i])||positive(stats.extruded?.[i])
  return {slot:i+1,type:type||known?.type||'',color:color||known?.color||null,old:known?.old||0,mm,conflict:!!conflict,
          grams:positive(stats.grams?.[i]),diameter:positive(stats.diameter?.[i])}
 })
 return {...entry,channels,layers,read:true,estimate:!!stats.estimate,changes:stats.changes,
  mm:sum(channels.map(x=>x.mm))||entry.mm,grams:positive(stats.total)||entry.grams,seconds:positive(stats.seconds)||entry.seconds}
}
function spoolAt(inv,d,t){
 if(!inv?.assignments||!t)return null
 const link=binding(inv,d.id,t.key)
 return link&&link.signature===signature(t)?link.spool:null
}
export function filePlan(entry,d,inv,reserve=0,now=Date.now()){
 const status=d?.status
 const fresh=!!(status?.online&&status?.boxSeen&&now>=status.boxSeen&&now-status.boxSeen<36000)
 const targets=fresh?(status.slots||[]).filter(s=>!s.external&&s.loaded&&s.slot>0).slice(0,32):[]
 const src=entry.channels
 if(!src.length||!targets.length)return {fresh,rows:src.map(source=>({source})),matching:false}
 const match=matchPalette(src,targets)
 const rows=src.map((source,i)=>{
  const t=targets.find(s=>s.slot===match[i])
  const previous=targets.find(s=>s.slot===source.old)
  const delta=difference(source.color,t?.color)
  const oldDelta=difference(source.color,previous?.color)
  const previousFits=!!(previous&&previous.type&&source.type&&!mismatch(previous,source)&&oldDelta!=null&&oldDelta<=.05)
  const differentMaterial=mismatch(source,t)
  const merged=match.some((j,k)=>j===t?.slot&&i!==k)
  const stock=spoolAt(inv,d,t)
  const mm=source.mm||(src.length===1?entry.mm:0)
  const quantity=stock&&mm?massFromLength(mm,stock.diameter,stock.density):source.grams||(src.length===1?entry.grams:0)
  const needed=quantity*(1+Math.min(200,positive(+reserve))/100)
  const low=!!(needed&&stock&&needed>stock.remaining+.0001)
  const wrongDiameter=!!(stock&&source.diameter&&Math.abs(source.diameter-stock.diameter)>.1)
  const wrongStock=!!(stock&&(mismatch(stock,source)||wrongDiameter))
  const reason=source.conflict?'Abweichende Dateiangaben':differentMaterial?'Anderer Kunststoff':wrongStock?'Spule prüfen':merged?'Platz doppelt':low?'Rest zu klein':!source.type||!t?.type?'Material unbekannt':delta==null?'Farbe unbekannt':delta>.05?'Farbe weicht ab':'Farbe ähnlich'
  const fits=reason==='Farbe ähnlich'
  return {source,oldDelta,previous,previousFits,target:t,delta,stock,needed,low,reason,fits,quantity,wrongStock}
 })
 return {fresh,rows,matching:rows.every(r=>r.fits)}
}
export function relatedJobs(entry,device,inv){
 const lower=s=>String(s||'').trim().normalize('NFC').toLowerCase()
 const title=lower(entry.name)
 return inv.jobs.filter(j=>j.device===device&&lower(j.file)===title).sort((a,b)=>b.start-a.start)
}

// A plan is an estimate on a single printer. It neither schedules commands
// nor marks stock as consumed. Durations use real elapsed time. Start
// windows use local wall time so that changes of daylight saving are kept.
import {totalFor} from './production.mjs'
import {cost} from './cost.mjs'
export function nextStart(ms,window){
 if(!window)return ms
 const [from,to]=window
 if(![from,to].every(n=>Number.isInteger(n)&&n>=0&&n<1440)||from===to)throw Error('Zwei unterschiedliche Startzeiten wählen.')
 const date=new Date(ms),minute=60*date.getHours()+date.getMinutes()
 if(from<to?minute>=from&&minute<to:minute>=from||minute<to)return ms
 if(minute>=to&&from<to)date.setDate(date.getDate()+1)
 date.setHours(Math.floor(from/60),from%60,0,0)
 return date.getTime()
}
const types=x=>(x.stats.used||[]).slice().sort((a,b)=>a-b).map(i=>String(i).padStart(2,'0')).join('_')
export function orderEntries(entries,order){
 if(order==='plate')return entries.slice()
 const list=entries.filter(row=>row.stats)
 if(order==='short')list.sort((a,b)=>a.stats.seconds-b.stats.seconds)
 if(order==='long')list.sort((a,b)=>b.stats.seconds-a.stats.seconds)
 if(order==='slots')list.sort((a,b)=>types(a).localeCompare(types(b)))
 return list.concat(entries.filter(row=>!row.stats))
}
export function schedule(entries,opts={}){
 const {start=Date.now(),gap=0,window,order='plate',tools=[],rates={},spools=[]}=opts
 if(!Number.isFinite(start)||!Number.isFinite(new Date(start).getTime()))throw Error('Startzeit prüfen.')
 if(!Number.isFinite(gap)||gap<0||gap>1440)throw Error('Zeit für den Bettwechsel zwischen 0 und 1.440 Minuten wählen.')
 const list=orderEntries(entries,order)
 const totals=totalFor(list.map(x=>x.stats),1,tools,rates,spools)
 let end=start,waiting=0
 const rows=list.map((entry,i)=>{
  const at=nextStart(end+(i?gap*60000:0),window)
  const {seconds}=entry.stats
  if(!Number.isFinite(seconds)||seconds<=0||seconds>365*86400)throw Error('Keine gültige Druckzeit · '+entry.name)
  const pause=(at-end)/1000
  waiting+=pause
  end=at+seconds*1000
  const charge=cost(entry.stats,tools,rates,spools)
  return {...entry,at,end,pause,cost:charge.base}
 })
 return {...totals,start,rows,end,waiting,elapsed:(end-start)/1000}
}
export function localStamp(ms,onlyMinute=false){
 const d=new Date(ms)
 const pad=n=>String(n).padStart(2,'0')
 return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+(onlyMinute?'T':' ')+pad(d.getHours())+':'+pad(d.getMinutes())+(onlyMinute?'':':'+pad(d.getSeconds()))
}
export function windowMinute(text){
 if(!/^\d\d:\d\d$/.test(text))throw Error('Uhrzeit prüfen.')
 const [h,m]=text.split(':').map(Number)
 if(h>23||m>59)throw Error('Uhrzeit prüfen.')
 return h*60+m
}

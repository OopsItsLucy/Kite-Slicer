import {isActive,usageFor} from './ledger.mjs'
import {massFromLength,cost} from './cost.mjs'
export function interval(days=30,now=Date.now()){
 const to=new Date(now)
 to.setHours(24,0,0,0)
 let from=new Date(to)
 if(days)from.setDate(from.getDate()-days)
 else from=new Date(0)
 return [+from,+to]
}
export function localISO(ms){
 let d=new Date(ms)
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
export function describeJob(j,inv,rate={}){
 const usage=usageFor(inv,j)
 const unknown=usage.pending
 const estimate=massFromLength(unknown)
 const total=usage.grams+estimate
 const planned=usage.entries.filter(e=>e.method==='plan').reduce((s,e)=>s+(+e.grams||0),0)
 const estimatedGrams=j.estimatedMM?total:Math.min(total,estimate+planned)
 const c=cost({seconds:j.seconds,grams:[estimate]},[],rate)
 return {job:j,usage,estimate,estimatedGrams,total,material:usage.cost+c.material,energy:c.energy,kWh:c.kWh,operating:usage.cost+c.material+c.energy+c.machine}
}
export function series(items,from,to,measure='seconds'){
 if(!from&&items.length)from=Math.min(...items.map(j=>j.job.start))
 if(!from||from>=to)from=to-30*86400000
 const start=new Date(from),end=new Date(to-1)
 start.setHours(0,0,0,0)
 const days=Math.max(1,Math.round((to- +start)/86400000))
 const months=(end.getFullYear()-start.getFullYear())*12+end.getMonth()-start.getMonth()+1
 let groups=days>160?'month':days>32?'week':'day'
 const step=groups==='month'?Math.ceil(months/32):groups==='week'?7:1
 let list=[]
 const date=new Date(start)
 if(groups==='month')date.setDate(1)
 for(let count=0;count<64&&+date<to;count++){
  const at=+date
  if(groups==='month')date.setMonth(date.getMonth()+step)
  else date.setDate(date.getDate()+step)
  const next=+date
  let chunk=items.filter(x=>x.job.start>=at&&x.job.start<next)
  const value=chunk.reduce((s,j)=>s+(measure==='seconds'?j.job.seconds:measure==='grams'?j.total:measure==='cost'?j.operating:1),0)
  list.push({start:at,to:Math.min(next,to),value,count:chunk.length})
 }
 return {items:list,unit:groups}
}
export function aggregate(items){
 const completed=items.filter(j=>!isActive(j.job)&&j.job.state!=='unknown')
 const successful=completed.filter(j=>j.job.state==='finished')
 const totals={jobs:items.length,finished:successful.length,unfinished:completed.length-successful.length,other:items.filter(i=>i.job.state==='unknown').length,active:items.filter(i=>isActive(i.job)).length,ratio:completed.length?100*successful.length/completed.length:null}
 for(let key of ['total','estimate','material','energy','kWh','operating'])totals[key]=items.reduce((s,x)=>s+x[key],0)
 for(let key of ['mm','seconds'])totals[key]=items.reduce((s,x)=>s+(x.job[key]||0),0)
 totals.estimatedGrams=items.reduce((s,x)=>s+(x.estimatedGrams??x.estimate??0),0)
 totals.unassigned=items.reduce((s,x)=>s+x.usage.pending,0)
 totals.charged=items.reduce((s,x)=>s+x.usage.grams,0)
 totals.wasted=items.filter(x=>['failed','cancelled','unfinished'].includes(x.job.state)).reduce((s,x)=>s+x.total,0)
 return totals
}

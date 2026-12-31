// Weight on an individual path is inferred from extruder travel. The total
// shown to the user always comes from the slicer's own material summary.
// Differences include startup, automatic priming, purging and rounding.
// They cannot be treated as a measured purge or as a guaranteed saving.
import {massFromLength,cost} from './cost.mjs'
import {tandemTools} from './tandem.mjs'
import {difference} from './palette.mjs'
const sum=(list,read=v=>v)=>list.reduce((acc,row)=>acc+read(row),0)
const typeFor=kind=>kind===13?'tower':[10,11,12].includes(kind)?'auxiliary':kind===15?'misc':'model'
export const stages=[['model','Bauteil'],['auxiliary','Stützen und Haftung'],['tower','Spülturm'],['other','Übriger Verbrauch']]
export function breakdown(s){
 const rows=Array.from({length:Math.max(s.grams?.length||0,s.materialMM?.length||0)},(_,i)=>{
  const diameter=s.diameter?.[i]||1.75,density=s.density?.[i]||1.24
  const amounts={model:0,auxiliary:0,tower:0,other:0,misc:0}
  const mm=s.materialMM?.[i]||[]
  for(let k=0;k<mm.length;k++)if(mm[k]>0)amounts[typeFor(k)]+=massFromLength(mm[k],diameter,density)
  const total=s.grams?.[i]||0
  const identified=amounts.model+amounts.auxiliary+amounts.tower
  const residual=total-identified
  amounts.other=Math.max(0,residual)
  return {tool:i,...amounts,total,uncertain:residual< -Math.max(.05,total*.03)}
 })
 const result={rows,total:s.total,uncertain:rows.some(r=>r.uncertain)||Boolean(s.estimate)}
 for(let [key] of stages)result[key]=sum(rows,r=>r[key])
 if(Math.abs(sum(rows,r=>r.total)-s.total)>.03*rows.length)result.uncertain=true
 return result
}
export function transitions(stats){
 const entries=new Map()
 const counts=new Map()
 for(let ev of stats.events||[]){
  if(ev.type!=='tool'||ev.from==null||ev.from===ev.tool)continue
  const k=ev.from+'-'+ev.tool
  if(!entries.has(k))entries.set(k,{from:ev.from,to:ev.tool,id:k,first:ev,events:[]})
  const entry=entries.get(k)
  entry.events.push(ev)
  counts.set(ev.layer,(counts.get(ev.layer)||0)+1)
 }
 const pairs=[...entries.values()].sort((a,b)=>b.events.length-a.events.length||a.first.line-b.first.line)
 return {pairs,changes:sum(pairs,r=>r.events.length),layers:counts.size,busiest:[...counts].sort((a,b)=>b[1]-a[1]||a[0]-b[0])[0]||null}
}
export function nearestPair(slots,tools){
 let best=null
 for(let [i,slot] of slots.entries())for(let j of slots.slice(i+1)){
  const a=tools[slot-1],b=tools[j-1]
  if(!a||!b||a.material!==b.material)continue
  const delta=difference(a.color,b.color)
  if(delta==null||best&&best.delta<=delta)continue
  best={from:j,to:slot,delta}
 }
 return best
}
export function totalFor(runs,copies,tools,rates,spools){
 tools=tandemTools(tools,runs[0]?.tandem,spools)
 const grams=tools.map((_,i)=>sum(runs,m=>m.grams?.[i]||0))
 const total=sum(runs,r=>r.total),seconds=sum(runs,r=>r.seconds),changes=sum(runs,r=>r.changes)
 const details=cost({grams,total,seconds},tools,rates,spools)
 // Fixed handling and accessory costs apply once per independent plate.
 const base=runs.length?details.base+(runs.length-1)*(details.labor+details.other):0
 return {total,seconds,changes,cost:base,grams,needs:details.needs,plates:runs.length,copies,
  unit:{total:total/copies,seconds:seconds/copies,changes:changes/copies,cost:base/copies}}
}
export function splitBatches(groups,toolList){
 const map=new Map(),aside=[]
 for(let group of groups){
  const slots=[...toolList(group)].sort((a,b)=>a-b)
  if(!slots.length){aside.push(...group);continue}
  const k=slots.join('+')
  if(!map.has(k))map.set(k,{slots,items:[]})
  map.get(k).items.push(...group)
 }
 const output=[...map.values()]
 if(output.length)output[0].items.push(...aside)
 return output
}

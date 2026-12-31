import {tandemTools} from './tandem.mjs'
export const rates={electricity:.35,watts:110,machine:0,labor:0,minutes:0,reserve:0,markup:0,other:0,price:22}
const number=(n,otherwise=0)=>n!==''&&n!=null&&Number.isFinite(+n)&&n>=0?+n:otherwise
export function cost(stats,tools=[],ratesIn={},spools=[]){
 const r=Object.fromEntries(Object.entries(rates).map(([k,v])=>[k,number(ratesIn[k],v)]))
 tools=tandemTools(tools,stats.tandem,spools)
 const hours=number(stats.seconds)/3600
 const usage=stats.grams?.length?Array.from(stats.grams):[stats.total]
 const totals={}
 const rows=usage.map((used,i)=>{
  const t=tools[i]||{},spool=spools.find(s=>t.spool&&s.id===t.spool&&!s.archived)
  const price=number(spool?.price,number(t.overrides?.price,number(t.price,r.price)))
  const grams=number(used)
  if(spool)totals[spool.id]=(totals[spool.id]||0)+grams
  return {i,grams,price,cost:price/1000*grams,spool:spool?.id,estimated:spool?.price==null&&t.overrides?.price==null&&t.price==null}
 })
 const needs=Object.entries(totals).map(([id,grams])=>{
  const s=spools.find(x=>x.id===id)
  const needed=grams*(1+r.reserve/100)
  return {id,name:s.name,remaining:s.remaining,grams,needed,short:Math.max(0,needed-s.remaining)}
 })
 const material=rows.reduce((s,v)=>s+v.cost,0)
 const reserve=material*r.reserve/100
 const kWh=hours*r.watts/1000,energy=kWh*r.electricity,machine=hours*r.machine,labor=r.minutes/60*r.labor
 const base=material+reserve+energy+machine+labor+r.other
 const quote=base*(1+r.markup/100)
 return {rates:r,hours,rows,needs,material,reserve,kWh,energy,machine,labor,other:r.other,base,quote}
}
export const massFromLength=(mm,diameter=1.75,density=1.24)=>number(mm)*Math.PI*number(diameter)**2/4*number(density)/1000
export const lengthFromMass=(grams,diameter=1.75,density=1.24)=>number(grams)/Math.max(.0000001,massFromLength(1000,diameter,density))

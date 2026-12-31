// Distances between the nominal sRGB swatches, not colorimeter readings.
// OKLab transform by Björn Ottosson (public domain).
// https://bottosson.github.io/posts/oklab/  https://www.w3.org/TR/css-color-4/
import {remapSlots} from './annotations.mjs'
import {slotFields} from './interchange.mjs'

const linear=val=>val<=.04045?val/12.92:((val+.055)/1.055)**2.4
export function okLab(hex){
 if(typeof hex!=='string'||!/^#[0-9a-f]{6}$/i.test(hex))return null
 const [r,g,b]=hex.slice(1).match(/../g).map(x=>linear(Number.parseInt(x,16)/255))
 const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b)
 const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b)
 const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b)
 return [.2104542553*l+.793617785*m-.0040720468*s,
         1.9779984951*l-2.428592205*m+.4505937099*s,
         .0259040371*l+.7827717662*m-.808675766*s]
}
export function difference(a,b){
 const src=okLab(a),dest=okLab(b)
 return src&&dest?Math.hypot(src[0]-dest[0],src[1]-dest[1],src[2]-dest[2]):null
}
const family=s=>String(s||'').trim().toUpperCase().replace(/[\s_-]/g,'').replace(/^(PLA|PETG)\+$/,'$1')
export function mismatch(a,b){
 const x=family(a?.type),y=family(b?.type)
 return Boolean(x&&y&&x!==y)
}
// Rectangular minimum-cost assignment using successive augmenting paths.
export function assignment(costs){
 const n=costs.length,m=costs[0]?.length||0
 if(n>m||costs.some(r=>r.length!==m||!r.every(Number.isFinite)))throw Error('Ungültige Farbkosten.')
 const u=Array(n+1).fill(0),v=Array(m+1).fill(0),row=Array(m+1).fill(0),via=Array(m+1).fill(0)
 for(let i=1;i<=n;i++){
  row[0]=i
  let col=0
  const best=Array(m+1).fill(Infinity),used=Array(m+1).fill(false)
  do{
   used[col]=true
   let next=0,delta=Infinity,active=row[col]
   for(let j=1;j<=m;j++)if(!used[j]){
    const cost=costs[active-1][j-1]-u[active]-v[j]
    if(cost<best[j]){best[j]=cost;via[j]=col}
    if(best[j]<delta){delta=best[j];next=j}
   }
   for(let j=0;j<=m;j++){
    if(used[j]){u[row[j]]+=delta;v[j]-=delta}
    else best[j]-=delta
   }
   col=next
  }while(row[col])
  while(col){row[col]=row[via[col]];col=via[col]}
 }
 const selected=[]
 for(let j=1;j<=m;j++)if(row[j])selected[row[j]-1]=j-1
 return selected
}
// Distinct slots are preferred whenever possible. A different known material
// family is worse than sharing an existing spool of the requested type.
export function matchPalette(source,target,{combine=false}={}){
 if(!target.length||source.length>1024||target.length>32)throw Error('Anzahl der Filamentplätze prüfen.')
 const price=(a,b)=>{
  const d=difference(a.color,b.color)
  const base=(d??.33)+(b.slot===a.slot?0:.0008)
  return base+(mismatch(a,b)?100:0)
 }
 if(combine||source.length>64)return source.map(s=>target.reduce((x,y)=>price(s,x)<=price(s,y)?x:y).slot)
 // Offer each source its own fallback slot with a penalty for reusing a color.
 const cheapest=source.map(s=>target.reduce((x,y)=>price(s,x)<=price(s,y)?x:y))
 const costs=source.map((s,i)=>[...target.map(t=>price(s,t)),...source.map((_,j)=>i===j?price(s,cheapest[i])+2:1e6)])
 return assignment(costs).map((j,i)=>(target[j]||cheapest[i]).slot)
}
export function remapModel(m,fn){
 m.slot=fn(m.slot)
 if(m.paint)remapSlots(m.paint,fn)
 slotFields(m.settings,fn)
 slotFields(m.volumeSettings,fn)
 for(let range of m.ranges||[])slotFields(range.settings,fn)
}
export function remapPlate(plate,fn){
 for(let model of plate.models)remapModel(model,fn)
 for(let event of plate.events||[])if(event.type==='tool')event.tool=fn(event.tool)
 slotFields(plate.processProfile?.settings,fn)
}
export function mappingSummary(sources,targets,choice){
 const ids=new Map(targets.map(t=>[t.slot,t]))
 let changed=0,unlike=0,different=0,unknown=0,total=0
 for(let [index,s] of sources.entries()){
  const t=ids.get(choice[index])
  if(!t)throw Error('Bitte jeden Farbplatz zuordnen.')
  if(t.slot!==s.slot)changed++
  if(mismatch(s,t))unlike++
  let distance=difference(s.color,t.color)
  if(distance==null)unknown++
  else if(distance>.1)different++
  total+=distance||0
 }
 const used=new Set(choice).size
 return {changed,unlike,different,unknown,total,used,merged:choice.length-used}
}

// Plan a variable layer-height curve to limit outward displacement between
// successive walls. Assumes well-oriented solids and locally straight facets.
import {facets} from './inspect.mjs'
import {normalizePreset} from './options.mjs'
const clip=(v,l,h)=>Math.max(l,Math.min(v,h))
const round=v=>Math.round(v*100000)/100000
export function lineWidth(settings,nozzle){
 const width=x=>x==null?0:String(x).endsWith('%')?parseFloat(x)*nozzle/100:parseFloat(x)
 return clip(width(settings.outer_wall_line_width)||width(settings.line_width)||nozzle*1.05,nozzle*.55,nozzle*1.8)
}
export function slopePlan(points,{low=.08,normal=.2,first=.2,max=.3,width=.42,overlap=.45}={}){
 if(![low,normal,first,max,width,overlap].every(Number.isFinite)||low<.01||max<low||normal<low||normal>max||width<.01||overlap<.05||overlap>.9)throw Error('Profilgrenzen für die adaptive Höhe prüfen.')
 const {normals,area,b,n,volume}=facets(points)
 if(b.h<=0||b.h<=first+.0001)return {heights:[],min:normal,modified:0,critical:0,flat:0}
 const steps=clip(Math.ceil(b.h/Math.max(.06,low)),16,9000)
 // Apply interval minima with a segment tree. Large sloping triangles do not
 // require one update for every height covered by the triangle.
 const m=1<<Math.ceil(Math.log2(steps))
 const tree=new Float64Array(m*2).fill(normal)
 const bin=z=>clip(Math.floor((z-b.minZ)/b.h*steps),0,steps-1)
 let critical=0,flat=0,adapted=0
 const sign=volume<0?-1:1
 for(let j=0;j<n;j++){
  const nz=-normals[j*3+2]*sign
  if(nz<=.015||area[j]<.00001)continue
  const i=j*9,lo=Math.min(points[i+2],points[i+5],points[i+8]),hi=Math.max(points[i+2],points[i+5],points[i+8])
  if(hi<=b.minZ+first*.95)continue
  const radial=Math.sqrt(Math.max(0,1-nz*nz))
  if(radial<.015||hi-lo<.005){flat+=area[j];continue}
  // For a wall angled a from vertical, lateral offset = h*tan(a).
  const desired=width*(1-overlap)*radial/nz
  if(desired>=normal)continue
  if(desired<low-.001)critical+=area[j]
  const target=clip(Math.floor(desired*1000)/1000,low,normal)
  adapted+=area[j]
  let l=bin(lo-normal)+m,r=bin(hi+normal)+m
  while(l<=r){
   if(l&1){tree[l]=Math.min(tree[l],target);l++}
   if(!(r&1)){tree[r]=Math.min(tree[r],target);r--}
   l>>=1;r>>=1
  }
 }
 if(!adapted)return {heights:[],min:normal,modified:0,critical:round(critical),flat:round(flat)}
 for(let i=1;i<m;i++){
  const v=tree[i]
  tree[2*i]=Math.min(tree[2*i],v);tree[2*i+1]=Math.min(tree[2*i+1],v)
 }
 const bins=tree.subarray(m,m+steps)
 const rate=clip(.2*b.h/steps,.002,.04)
 for(let i=1;i<steps;i++)bins[i]=Math.min(bins[i],bins[i-1]+rate)
 for(let i=steps-2;i>=0;i--)bins[i]=Math.min(bins[i],bins[i+1]+rate)
 const initial=clip(first,low,max),heights=[0,initial,round(first),initial]
 let min=normal,modified=0
 for(let i=0;i<steps;i++){
  const z=round((i+1)*b.h/steps),h=clip(Math.floor((bins[i]+1e-8)*1000)/1000,low,normal)
  if(z<=heights.at(-2))continue
  min=Math.min(min,h)
  if(h<normal-.0001)modified+=b.h/steps
  if(i<steps-1&&heights.length>=6&&heights.at(-3)===h&&heights.at(-1)===h)heights[heights.length-2]=z
  else heights.push(z,h)
 }
 return {heights:modified>.001?heights:[],min:round(min),modified:round(modified),critical:round(critical),flat:round(flat)}
}
export function wallStrategy(meta,current,mode='free',n=1){
 const s={detect_overhang_wall:1,enable_overhang_speed:1,extra_perimeters_on_overhangs:1,overhang_reverse:1,bridge_no_support:1,enable_support:mode==='light'?1:0,make_overhang_printable:mode==='change'?1:0}
 if(mode==='light')Object.assign(s,{support_type:'tree(auto)',support_style:'default',support_critical_regions_only:0,support_on_build_plate_only:1,support_threshold_angle:45})
 for(let [k,max] of [['overhang_3_4_speed',25],['overhang_4_4_speed',15],['bridge_speed',35]]){
  if(String(current[k]).includes('%'))continue
  s[k]=Math.min(max,parseFloat(current[k])||max)
 }
 return normalizePreset(s,meta,n).settings
}
export function adaptJob(models,opts){
 const parts=new Map(),reports=[],curves={},sizes=new Map()
 for(let [i,m] of models.entries())if(m.role==='part'||!m.role){
  const key=m.group||'item'+i
  if(!parts.has(key))parts.set(key,[])
  parts.get(key).push(i)
 }
 for(let indices of parts.values()){
  const idx=indices[0],primary=models[idx]
  if(primary.ranges?.some(r=>r.settings?.layer_height))throw Error('Objekt „'+primary.name+'“ hat bereits feste Schichthöhen für Teilbereiche.')
  const points=new Float32Array(indices.reduce((a,i)=>a+models[i].points.length,0))
  let p=0
  for(let i of indices){points.set(models[i].points,p);p+=models[i].points.length}
  const prior=Number(primary.settings?.layer_height)||opts.normal
  let low=Infinity,high=-Infinity
  for(let i=2;i<points.length;i+=3){low=Math.min(low,points[i]);high=Math.max(high,points[i])}
  sizes.set(idx,high-low)
  const {heights,...review}=slopePlan(points,{...opts,normal:prior})
  if(heights.length)curves[idx]=heights
  reports.push({...review,index:idx,title:primary.name})
 }
 // Independent Z increments on one bed would cause repeated, nearly coincident
 // passes at adjacent models. Use the tightest requested local height across
 // the plate at each Z and trim a copy to the height of every part.
 if(sizes.size>1&&Object.keys(curves).length&&opts.sync!==false){
  const profile=commonProfile(Object.values(curves),Math.max(...sizes.values()),opts)
  for(const [idx,total] of sizes){
   if(total<=opts.first)continue
   const next=[]
   for(let j=0;j<profile.length;j+=2){
    if(profile[j]>=total-.00001){
     const last=profile[j]===total?profile[j+1]:Math.min(profile[j+1],profile[j-1]??profile[j+1])
     next.push(round(total),last);break
    }
    next.push(profile[j],profile[j+1])
   }
   curves[idx]=next
  }
 }
 return {curves,reports}
}
function commonProfile(sets,total,{normal,first,low,max}){
 const steps=clip(Math.ceil(total/Math.max(.06,low)),8,9000)
 const global=new Float64Array(steps).fill(normal)
 for(let g of sets){
  let j=2
  for(let i=0;i<steps;i++){
   const z=total*(i+1)/steps
   if(z>g.at(-2)+.0001)break
   while(j<g.length-2&&g[j]<z)j+=2
   const h=g[j-1]+(g[j+1]-g[j-1])*clip((z-g[j-2])/Math.max(.00001,g[j]-g[j-2]),0,1)
   global[i]=Math.min(global[i],h)
  }
 }
 const v=clip(first,low,max),out=[0,v,first,v]
 for(let i=0;i<steps;i++){
  const z=round(total*(i+1)/steps),h=clip(Math.floor((global[i]+1e-8)*1000)/1000,low,normal)
  if(z<=out.at(-2))continue
  if(i<steps-1&&out.length>4&&out.at(-1)===h&&out.at(-3)===h)out[out.length-2]=z
  else out.push(z,h)
 }
 return out
}
export function strategySummary(report){
 const {scanned,contact,totals,longest,longestLoose,rows}=report
 const affected=rows.filter(r=>r.amounts[4]>0||r.amounts[7]>0)
 return {scanned,contact,totals,longest,longestLoose,layers:affected.length,unanchored:report.unanchored,
  ratio:scanned?report.unanchored/scanned:0,area:report.looseArea,weakArea:report.partialArea}
}

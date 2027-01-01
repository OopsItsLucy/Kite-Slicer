import {motionInput,readLayer,lineDistance,lineSegment,segmentDistance} from './braces-motion.mjs'
import {supportMap,isSolid} from './support.mjs'
import {latticeSettings,rotateLattice} from './lattice-profile.mjs'
import {fromFrame} from './lattice-surfaces.mjs'
import {latticeContains} from './lattice-layout.mjs'

const wall=role=>role===1||role===2||role===3
const deposit=role=>isSolid(role)||role===14
const trim=n=>Math.round(n*10000)/10000

export function latticeMotion(code,values){
 const settings=latticeSettings(values)
 const motion=motionInput(code,settings)
 const {levels,report}=supportMap({...motion,opts:{
  maxSpan:8,precise:false,supportGap:0,alignedSupport:true,includeUnknown:false
 }})
 if(!report.scanned||report.passes!==1||report.skipped)throw Error('Für den Vergleich eine durchgehende Schichtfolge wählen.')
 const {stats,layers}=motion
 if(!(stats.total>0&&stats.seconds>0))throw Error('Materialbedarf oder Zeit konnten nicht ermittelt werden.')
 const summary={grams:stats.total,seconds:stats.seconds,layers:layers.length,filament:stats.used,
  bridges:trim(report.totals[3]+report.totals[7]),longest:report.longest,
  loose:report.unanchored,longestLoose:report.longestLoose,unsupported:report.looseArea,
  partial:report.partialArea,grid:report.grid,maxSpan:report.maxSpan,worst:report.worst}
 return {...motion,settings,levels,summary}
}

// Return the polygon occupied by the intended opening at the slice plane.
// A standing wall has a different chord on every layer. The very tip is
// smaller than the print resolution and is deliberately not certified.
export function apertureAt(frame,grid,cell,z,line){
 const {x,y}=cell,{a,b,tan,kind}=grid
 const {depth,origin,n}=frame
 const at=(u,v,t)=>fromFrame(frame,u,v,t).slice(0,2)
 const inset=line*.8
 if(frame.standing){
  const v=z-origin[2],dy=v-y
  if(kind==='house'&&dy<=-b+.00001)return null
  const half=a-Math.max(0,Math.abs(dy)-b)/tan
  if(half<line*1.6)return null
  const left=x-half,right=x+half
  const points=(d)=>[at(left+d,v,-d),at(right-d,v,-d),at(right-d,v,-depth+d),at(left+d,v,-depth+d)]
  return {id:cell.id,width:2*half,loop:points(0),inside:points(inset),
   left:at(left,v,-depth/2),right:at(right,v,-depth/2)}
 }
 const t=(z-origin[2])*n[2]
 if(t<=-depth+.00001||t>=-.00001)return null
 const flat=(u,v)=>{
  const [du,dv]=rotateLattice(u,v,grid.turn)
  return at(x+du,y+dv,t)
 }
 const inside=grid.outline.map(([u,v])=>{
  const yShift=inset*(Math.sqrt(1+tan*tan)-(u?tan:0))
  const du=u-Math.sign(u)*inset
  const dv=v+(kind==='house'&&v<0?inset:-Math.sign(v)*yShift)
  return flat(du,dv)
 })
 return {id:cell.id,width:2*a,loop:cell.loop.map(([u,v])=>at(u,v,t)),inside,
  left:flat(-a,0),right:flat(a,0)}
}
function bounds(points){
 let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity
 for(const [a,b] of points){x=Math.min(x,a);y=Math.min(y,b);X=Math.max(X,a);Y=Math.max(Y,b)}
 return {x,y,X,Y}
}
function binLines(lines,n){
 const bin=8,boxes=new Map(),big=[]
 const floor=x=>Math.floor(x/bin)
 if(n>8&&lines.length>100)for(const s of lines){
  const x=floor(Math.min(s.x,s.X)),y=floor(Math.min(s.y,s.Y))
  const X=floor(Math.max(s.x,s.X)),Y=floor(Math.max(s.y,s.Y))
  if((X-x+1)*(Y-y+1)>70){big.push(s);continue}
  for(let i=x;i<=X;i++)for(let j=y;j<=Y;j++){
   const k=i*20000+j
   if(!boxes.has(k))boxes.set(k,[])
   boxes.get(k).push(s)
  }
 }
 const margin=lines.reduce((m,s)=>Math.max(m,s.width*1.1),1)
 return box=>{
  const {x,y,X,Y}=box
  let src=lines
  if(boxes.size){
   const set=new Set(big)
   for(let i=floor(x-margin);i<=floor(X+margin);i++)for(let j=floor(y-margin);j<=floor(Y+margin);j++){
    const row=boxes.get(i*20000+j)
    if(row)for(const item of row)set.add(item)
   }
   src=Array.from(set)
  }
  return src.filter(s=>Math.min(s.x,s.X)<=X+margin&&Math.max(s.x,s.X)>=x-margin&&
   Math.min(s.y,s.Y)<=Y+margin&&Math.max(s.y,s.Y)>=y-margin)
 }
}
export function checkAperture(area,lines){
 const edges=area.inside.map((p,i)=>lineSegment(...p,...area.inside[(i+1)%area.inside.length]))
 const intersects=s=>latticeContains(area.inside,s.x,s.y)||edges.some(e=>segmentDistance(s,e)<s.width/2+.001)
 const clear=!lines.some(intersects)
 const printed=([x,y])=>lines.some(s=>wall(s.role)&&lineDistance({x,y},s)<s.width*.91)
 const left=printed(area.left),right=printed(area.right)
 const failed=!clear||!left||!right
 return {id:area.id,left,right,clear,failed}
}
function section(motion,field,layout,layer,view=false){
 const l=motion.layers[layer]
 if(!l)throw Error('Schicht außerhalb der Bahndaten.')
 const z=l.z-l.height/2
 const holes=[]
 for(const cell of layout.cells)if(cell.active){
  const area=apertureAt(field.frame,layout.grid,cell,z,field.settings.line)
  if(area)holes.push(area)
 }
 if(!holes.length&&!view)return {holes,checked:[]}
 const lines=readLayer(motion,layer,deposit)
 const near=binLines(lines,holes.length)
 const checked=holes.map(area=>checkAperture(area,near(bounds(area.loop))))
 return {lines,holes,checked}
}
export function latticeProof(motion,field,layout){
 if(!layout?.count||layout.issue)throw Error('Für die Prüfung mindestens eine vollständige Zelle wählen.')
 const rows=new Map(layout.cells.filter(c=>c.active).map(c=>[c.id,{id:c.id,checked:0,failures:0,blocked:0,missing:0}]))
 let checked=0,failures=0,blocked=0,missing=0
 const layers=[]
 for(const [k,l] of motion.layers.entries()){
  const data=section(motion,field,layout,k)
  let bad=0
  for(const test of data.checked){
   const r=rows.get(test.id)
   if(!r.checked)r.first=k
   r.last=k;r.checked++;checked++
   if(test.failed){
    if(!r.failures)r.issue=k
    bad++;r.failures++;failures++
    if(!test.clear){blocked++;r.blocked++}
    if(!test.left||!test.right){missing++;r.missing++}
   }
  }
  layers.push({layer:k,z:l.z,checked:data.checked.length,bad})
 }
 const cells=[...rows.values()]
 const valid=cells.filter(c=>c.checked>=2&&!c.failures).length
 const issue=layers.find(l=>l.bad)?.layer
 const peak=layers.reduce((a,b)=>a.checked>b.checked?a:b)
 const max=peak.checked
 const best=layers.filter(l=>l.checked===max)
 const initial=issue??best[Math.floor(best.length/2)].layer
 return {cells,checked,failures,blocked,missing,valid,layers,initial,ok:valid===cells.length&&valid>0}
}
export function latticeCompare(reference,candidate,field,layout){
 const a=reference.summary,b=candidate.summary
 if(a.layers!==b.layers||reference.layers.some((l,i)=>Math.abs(l.z-candidate.layers[i].z)>.002))
  throw Error('Ausgangsmodell und Leichtbau haben unterschiedliche Schichten. Druckprofil prüfen.')
 const proof=latticeProof(candidate,field,layout)
 return {proof,before:a,after:b,grams:trim(b.grams-a.grams),seconds:b.seconds-a.seconds,
  percent:trim(100*(b.grams-a.grams)/a.grams),risk:trim(b.unsupported-a.unsupported)}
}
export function latticeLayer(motion,field,layout,layer){
 const {lines,holes,checked}=section(motion,field,layout,layer,true)
 const strokes=new Float32Array(7*lines.length)
 for(const [i,s] of lines.entries())strokes.set([s.x,s.y,s.X,s.Y,s.width,s.role,s.level],i*7)
 return {layer,z:motion.layers[layer].z,strokes,holes:holes.map((h,i)=>({...h,a:h.left,b:h.right,...checked[i]}))}
}

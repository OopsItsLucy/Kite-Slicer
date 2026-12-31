// Support-free modifications for round horizontal holes and downward-facing
// cylindrical screw recesses. All input and output coordinates are world mm.
import {backend,create,asPoints} from './solid.mjs'
import {scan,topology} from './inspect.mjs'
import {findCylinders} from './precision-cylinders.mjs'
import {sub,cross,dot,unit,along,rad,distance} from './precision-math.mjs'
const check=(condition,text)=>{if(!condition)throw Error(text)}
const valid=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max
const positive=pts=>signedArea(pts)>0?pts:pts.slice().reverse()
function signedArea(points){
 let sum=0
 for(let i=0,k=points.length-1;i<points.length;k=i++)sum+=points[k][0]*points[i][1]-points[i][0]*points[k][1]
 return sum*.5
}
const round=v=>Math.round(v*1e5)/1e5
export const suggestedAngle=(height,width,overlap=.55)=>Math.min(70,Math.max(40,Math.ceil(Math.atan(height/Math.max(.02,width*(1-overlap)))/rad)))
export function boreOptions(input={}){
 const {angle=48,bridge=0,wall=1.2,layer=.2,first=.2,line=.42,turn=0,step=true}=input
 check(valid(angle,30,70),'Die Dachneigung muss zwischen 30 und 70° liegen.')
 check(valid(bridge,0,20),'Die Breite der kurzen Brücke muss zwischen 0 und 20 mm liegen.')
 check(valid(wall,.2,25),'Zwischen 0,2 und 25 mm Restwand wählen.')
 check(valid(layer,.025,2.2)&&valid(first,.025,2.2)&&valid(line,.05,4),'Druckprofil und Schichthöhe prüfen.')
 check(valid(turn,-180,180),'Drehwinkel der Brücke prüfen.')
 return {angle,bridge,wall,layer,first,line,turn,step:!!step}
}
const up=[0,0,1]
const xy=(point,origin,u,v)=>[dot(sub(point,origin),u),dot(sub(point,origin),v)]
function rimFace(points,k){
 const i=9*k
 const a=[points[i],points[i+1],points[i+2]]
 const b=[points[i+3],points[i+4],points[i+5]]
 const c=[points[i+6],points[i+7],points[i+8]]
 return unit(cross(sub(b,a),sub(c,a)))
}
function rimTypes(points,cylinder){
 const ends=cylinder.rings.map((ring,i)=>{
  const cos=Array.from(ring.neighbors,id=>dot(rimFace(points,id),cylinder.axis)*(i?1:-1))
  if(cos.every(c=>c>.99999))return 'open'
  if(cos.every(c=>c<-.99999))return 'flat'
  return 'transition'
 })
 return ends
}
function axialFrame(bore){
 const n=bore.axis,u=unit(cross(up,n)),v=unit(cross(n,u))
 return {u,v,n,origin:bore.start}
}
function matrix({u,v,n,origin},offset=0){
 return [...u,0,...v,0,...n,0,...along(origin,n,offset),1]
}
function ringData(c){
 return {axis:c.axis,start:c.start,end:c.end,center:c.center,length:c.length,radius:c.radius,
 minRadius:c.minRadius,maxError:c.maxError,segments:c.segments}
}
// Only closed, complete belts are eligible. Vertically adjacent bores must
// meet at a coplanar annulus with the underside facing the build plate.
export function locateBores(points){
 check(points instanceof Float32Array&&points.length>=36&&points.length<=9e6&&points.length%9===0,'Ein geschlossenes Bauteil mit höchstens einer Million Dreiecken wählen.')
 check(points.every(Number.isFinite),'Das Modell enthält ungültige Koordinaten.')
 const cylinders=findCylinders(points,{minSegments:12})
 const holes=cylinders.filter(c=>c.inner&&c.closed&&c.complete&&c.perpendicularEnds&&c.radius>.25&&c.length>.12)
 check(holes.length<=600,'Dieses Bauteil hat über 600 Bohrungen. Bitte zuerst eine kleinere Baugruppe wählen.')
 const candidates=[]
 for(let c of holes){
  if(Math.abs(c.axis[2])*c.length<.002&&Math.abs(c.axis[2])<.0002){
   const f=axialFrame(c)
   const profile=positive(c.rings[0].points.map(p=>xy(p,c.start,f.u,f.v)))
   const endShape=positive(c.rings[1].points.map(p=>xy(p,c.end,f.u,f.v)))
   const radiusMax=[profile,endShape].reduce((r,poly)=>poly.reduce((n,p)=>Math.max(n,Math.hypot(...p)),r),c.radius)
   candidates.push({...ringData(c),kind:'roof',ends:rimTypes(points,c),profile,radiusMax})
  }
 }
 const vertical=holes.filter(c=>Math.hypot(c.axis[0],c.axis[1])*c.length<.001&&c.axis[2]>.9999999)
 for(let c of vertical){
  const next=vertical.filter(x=>x!==c&&x.radius<c.radius-.2&&distance(x.start,c.end)<.001)
  if(next.length!==1)continue
  const bore=next[0]
  if(rimTypes(points,c)[1]!=='flat'||rimTypes(points,bore)[0]!=='open')continue
  const profile=positive(c.rings[1].points.map(p=>[p[0]-c.end[0],p[1]-c.end[1]]))
  const top=bore.rings[0].points.map(p=>[p[0]-c.end[0],p[1]-c.end[1]])
  const innerMax=top.reduce((r,p)=>Math.max(r,Math.hypot(...p)),bore.radius)
  candidates.push({...ringData(c),kind:'step',inner:bore.radius,innerMax,depth:bore.length,profile})
 }
 candidates.sort((a,b)=>a.kind.localeCompare(b.kind)||round(a.center[0])-round(b.center[0])||round(a.center[1])-round(b.center[1])||a.center[2]-b.center[2])
 return {count:cylinders.length,holes:holes.length,items:candidates.map((c,i)=>({...c,id:i+1}))}
}
export function planRoof(c,settings={}){
 const o=boreOptions(settings)
 const alpha=o.angle*rad,scale=Math.tan(alpha)
 // Each straight edge is tangent to a circle enclosing every original rim
 // vertex. Clip the peak only as far as the original circular clearance.
 const r=c.radiusMax+.0007
 const half=r*Math.sin(alpha),y=r*Math.cos(alpha),tip=r/Math.cos(alpha)
 const maxBridge=2*(tip-r)/scale
 const bridge=Math.min(maxBridge,o.bridge)
 const peak=tip-bridge*.5*scale
 const edge=bridge>.00001?[[bridge/2,peak],[-bridge/2,peak]]:[[0,peak]]
 const section=[[-half,0],[half,0],[half,y],...edge,[-half,y]]
 return {kind:'roof',section,frame:axialFrame(c),tip,scale,half,y,peak,rise:peak-c.radius,bridge,maxBridge,
  offset:o.layer/scale,overlap:Math.max(0,1-o.layer/(o.line*scale)),nominal:c.radius,wall:o.wall}
}
export function planRecess(c,settings={}){
 const o=boreOptions(settings)
 check(o.step,'Für die zweistufige Decke ist ein fester Schichtrhythmus erforderlich.')
 const z=c.end[2],r=c.innerMax+Math.min(.08,o.line/8)
 check(z>o.first+o.layer*.5,'Die Decke liegt zu nah an der ersten Schicht.')
 check(r*Math.SQRT2+o.line*.5<c.minRadius,'Zu wenig Breite für die beiden versetzten Brücken.')
 // The sampling plane for a regular layer is at its mid-height. Preserve
 // the full pocket below z while matching the next two layer midpoints.
 const count=Math.floor((z-o.first)/o.layer+.5+1e-5)+1
 const firstTop=o.first+count*o.layer
 const h1=firstTop-z,h2=h1+o.layer
 check(h1>=o.layer*.45&&h1<=o.layer*1.55,'Schichtmitte konnte nicht bestimmt werden.')
 check(h2+o.wall<=c.depth+.0001,'Zu wenig Material über der Stufe für zwei Schichten und die Restwand.')
 const a=o.turn*rad,u=[Math.cos(a),Math.sin(a),0],v=[-Math.sin(a),Math.cos(a),0]
 return {kind:'step',r,h1,h2,firstTop,secondTop:firstTop+o.layer,firstLayer:count+1,
  turn:o.turn,frame:{origin:c.end,u,v,n:up},wall:o.wall,profile:c.profile.map(([x,y])=>[x*u[0]+y*u[1],x*v[0]+y*v[1]])}
}

const circle=r=>Array.from({length:128},(_,i)=>[Math.cos(i*Math.PI/64)*r,Math.sin(i*Math.PI/64)*r])
const square=(x,y)=>[[-x,-y],[x,-y],[x,y],[-x,y]]
function modifiers(m,keep,c,o){
 const section=pts=>keep(new m.CrossSection([positive(pts)]))
 const extrude=(frame,region,lo,hi)=>{
  const raw=keep(region.extrude(hi-lo))
  return keep(raw.transform(matrix(frame,lo)))
 }
 const expand=(polygon,wall)=>keep(polygon.offset((wall+.001)/Math.cos(Math.PI/96),'Round',2,96))
 const disk=r=>section(circle((r+.0003)/Math.cos(Math.PI/128)))
 if(c.kind==='roof'){
  const plan=planRoof(c,o)
  const cutter=section(plan.section)
  const guard=keep(expand(cutter,o.wall).subtract(disk(c.radiusMax)))
  const inset=Math.min(.002,c.length*.025)
  const test=extrude(plan.frame,guard,inset,c.length-inset)
  // End the cut at a blind bottom, never beyond it. At a verified opening
  // a tiny overlap removes the last coplanar sliver of the entry face.
  const pad=i=>c.ends[i]==='open'?.0008:0
  const blade=extrude(plan.frame,cutter,-pad(0),c.length+pad(1))
  return {plan,blade,test}
 }
 const plan=planRecess(c,o)
 const {frame,h1,h2,r}=plan
 const profile=section(plan.profile)
 const slot=keep(profile.intersect(section(square(c.radius+1,r))))
 const hole=section(square(r,r))
 const guard=keep(expand(slot,o.wall).subtract(disk(c.innerMax)))
 const test=extrude(frame,guard,.0008,h2+o.wall-.0003)
 const part1=extrude(frame,slot,-.001,h1)
 const part2=extrude(frame,hole,h1*.5,h2)
 const blade=keep(part1.add(part2))
 const annulus=profile.area()-Math.PI*c.inner**2
 plan.contact=Math.max(0,Math.min(1,(profile.area()-slot.area())/annulus))
 return {plan,blade,test}
}
const statusOK=x=>x.status()==='NoError'&&!x.isEmpty()&&x.volume()>.000001
function checkedBody(m,source){
 const obj=create(m,source)
 if(!statusOK(obj)){obj.delete();throw Error('Das Ausgangsvolumen ist nicht geschlossen.')}
 return obj
}
function deleteAll(list){
 for(let item of new Set(list))try{item.delete()}catch{}
}
export async function modifyBores(source,detected,selection,values={},progress=()=>{}){
 const settings=boreOptions(values)
 check(Array.isArray(selection)&&selection.length>0&&selection.length<=60,'Zwischen einer und 60 Änderungen auswählen.')
 const ids=new Set(selection)
 const active=detected.items.filter(c=>ids.has(c.id))
 check(active.length===selection.length,'Die Auswahl ist nicht mehr aktuell.')
 const m=await backend()
 const before=scan(source,48)
 let current=checkedBody(m,source)
 const results=[]
 try{
  for(const [index,c] of active.entries()){
   progress({done:index,total:active.length})
   const owned=[]
   const keep=x=>{owned.push(x);return x}
   const item={id:c.id}
   results.push(item)
   try{
    const {plan,blade,test}=modifiers(m,keep,c,settings)
    item.plan=plan
    check(statusOK(test)&&statusOK(blade),'Die Geometrie der Aussparung ist nicht gültig.')
    const gap=keep(test.subtract(current))
    const deficit=gap.volume()
    check(gap.status()==='NoError'&&Number.isFinite(deficit),'Die Restwand konnte nicht geprüft werden.')
    // The entire clearance envelope above and to the sides must be solid
    // through its full depth. This also catches hidden cavities and adjacent
    // openings created earlier in this very transaction.
    item.deficit=Math.max(0,deficit)
    check(deficit<=Math.max(.00002,Math.min(.0008,test.volume()*2e-7)),'Die Restwand reicht nicht aus oder der Schnitt trifft einen weiteren Hohlraum.')
    let modified=keep(current.subtract(blade))
    check(statusOK(modified),'Der Schnitt ergab kein geschlossenes Volumen.')
    item.removed=current.volume()-modified.volume()
    check(item.removed>1e-5,'Es wurde kein Material freigelegt.')
    const maxVolume=blade.volume()
    check(item.removed<maxVolume+.001,'Das Volumen nach dem Schnitt ist nicht plausibel.')
    owned.pop()
    current.delete()
    current=modified
    item.ok=true
   }catch(error){item.error=error.message;item.ok=false}
   finally{deleteAll(owned)}
  }
  const done=results.filter(item=>item.ok).length
  if(!done)return {results,before,after:before,removed:0,done}
  // Manifold keeps double coordinates internally. Verify the actual Float32
  // triangles that will be sent to the slicer, not just the intermediate B-rep.
  let points
  for(const epsilon of [.000001,.00003,.0002,.001]){
   const cleaned=current.simplify(epsilon)
   try{
    const output=asPoints(cleaned)
    if(!output||output.length>9900000||!output.every(Number.isFinite))continue
    const {open,nonmanifold,reverse}=topology(output)
    if(open||nonmanifold||reverse)continue
    const verify=checkedBody(m,output)
    const good=Math.abs(verify.volume()-current.volume())<Math.max(.003,before.volume*1e-5)
    verify.delete()
    if(good){points=output;break}
   }catch{}
   finally{cleaned.delete()}
  }
  check(points,'Der Schnitt würde offene oder zu feine Kanten erzeugen. Einen anderen Winkel oder eine andere Brückenbreite wählen.')
  const after=scan(points,48)
  const removed=before.volume-after.volume
  check(removed>0&&after.volume>1e-6&&after.broken===0,'Das geänderte Netz hat keine saubere, geschlossene Kontur.')
  return {points,results,before,after,removed,done}
 }finally{current.delete()}
}
// Small, printable test part. It has two transverse bores and one screw
// recess in the underside. No external model or file is needed.
export async function boreCoupon({shape='mixed',width=22,angle=0,roof=11,diameter=14}={}){
 check(valid(width,4,50)&&valid(angle,-180,180)&&valid(roof,.2,60)&&valid(diameter,1,18),'Maße des Testteils prüfen.')
 const m=await backend()
 const owned=[]
 const keep=x=>{owned.push(x);return x}
 const move=(item,pos)=>keep(item.translate(pos))
 const turn=(item,deg)=>keep(item.rotate(deg))
 try{
  const c=(length,r)=>keep(m.Manifold.cylinder(length,r,r,64))
  const isMixed=shape==='mixed'
  const w=isMixed?80:shape==='step'?30:2*diameter+10
  const z=shape==='step'?10:10+diameter/2+roof
  const stock=move(keep(m.Manifold.cube([w,width,z])),[-w/2,-width/2,0])
  const tools=[]
  if(shape!=='step'){
   const holes=isMixed?[[-24,4],[0,diameter/2]]:[[0,diameter/2]]
   for(const [x,r] of holes)tools.push(move(turn(c(width+2,r),[-90,0,0]),[x,-width/2-1,10]))
  }
  if(shape!=='roof'){
   const x=isMixed?25:0
   tools.push(move(c(5.4,6),[x,0,-1]))
   tools.push(move(c(z+2,2.4),[x,0,-1]))
  }
  let body=stock
  for(const tool of tools)body=keep(body.subtract(tool))
  if(angle)body=turn(body,[0,0,angle])
  return asPoints(body)
 }finally{deleteAll(owned)}
}

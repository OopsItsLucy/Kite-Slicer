// Plan a section and test full-depth connector envelopes against the solid.
// Valid centre locations come from the complement of the projected void of
// the whole slab, not just a single cross section at the join.
import {backend,create,asPoints} from './solid.mjs'
import {cutFrame,toLocal,fromLocal,faceDown} from './parting.mjs'
import {scan} from './inspect.mjs'
const positive=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b
const ensure=(value,message)=>{if(!value)throw Error(message)}
const squareDist=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2
const indexName=i=>'Verbinder '+(i+1)
const edges={round:64,hex:6,square:4}
export function normalizeJoint(o={}){
 const {mode='none',profile='round',diameter=4,depth=5,play=.3,space=.2,tip=.35,wall=1.2,count=2}=o
 ensure(['none','pin','peg','socket','magnet'].includes(mode),'Verbindungstyp prüfen.')
 if(mode==='none')return {mode,count:0,depth:0,profile:'round',wall:0,diameter:0,play:0,tip:0,space:0}
 ensure(Object.hasOwn(edges,profile),'Querschnitt prüfen.')
 ensure(positive(diameter,.5,90)&&positive(depth,.3,140),'Breite oder Tiefe prüfen.')
 ensure(positive(wall,.15,18)&&positive(play,0,Math.min(5,diameter*.85))&&positive(space,0,6),'Wandstärke, Spiel und Tiefenzugabe prüfen.')
 ensure(positive(count,1,16)&&Number.isInteger(count),'Eine bis 16 Verbindungen wählen.')
 const bevel=['pin','peg'].includes(mode)?tip:0
 ensure(positive(bevel,0,Math.min(diameter*.4,depth*.46)),'Fase für die gewählte Verbindung verkleinern.')
 const kind=mode==='magnet'?'round':profile
 const radius=(diameter+play)/2/Math.cos(Math.PI/edges[kind])
 const z=depth+space
 return {mode,profile:kind,diameter,depth,play,space,tip:bevel,wall,count,radius,z,gap:radius*2+wall,keep:(radius+wall)/Math.cos(Math.PI/64)+.001,guard:radius+wall,neg:mode==='peg'?wall:z+wall,pos:z+wall}
}
export function inside(loops,[x,y]){
 let hit=false
 for(const loop of loops){
  for(let i=0,j=loop.length-1;i<loop.length;j=i++){
   const [ax,ay]=loop[i],[bx,by]=loop[j]
   if(ay>y!==by>y&&x<(bx-ax)*(y-ay)/(by-ay)+ax)hit=!hit
  }
 }
 return hit
}
function candidates(loops){
 if(!loops?.length)return []
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity,n=0
 for(const line of loops)for(const [x,y] of line){
  x0=Math.min(x,x0);x1=Math.max(x,x1)
  y0=Math.min(y,y0);y1=Math.max(y,y1);n++
 }
 if(n>200000)throw Error('Zu viele Konturen im Schnitt. Modell vorher vereinfachen.')
 const w=x1-x0,d=y1-y0
 const rows=Math.max(24,Math.min(112,Math.floor(4e6/n),Math.round(92*Math.sqrt(d/w))))
 const step=Math.max(d/rows,w/135)
 const list=[]
 for(let j=0;j<rows;j++){
  const y=y0+d*(j+.5)/rows
  const ends=[]
  for(const loop of loops){
   for(let i=0,k=loop.length-1;i<loop.length;k=i++){
    const [ax,ay]=loop[i],[bx,by]=loop[k]
    if(ay>y!==by>y)ends.push((bx-ax)*(y-ay)/(by-ay)+ax)
   }
  }
  ends.sort((a,b)=>a-b)
  for(let i=0;i<ends.length-1;i+=2){
   const a=ends[i],len=ends[i+1]-a
   if(len<.001)continue
   const steps=Math.max(1,Math.ceil(len/step))
   for(let k=0;k<steps;k++)list.push([a+len*(k+.5)/steps,y])
   if(list.length>45000)throw Error('Zu viele Inseln für die Verteilung. Einfacheren Schnitt wählen.')
  }
 }
 return list
}
// Deterministic farthest-point seeding, followed by restrained Lloyd steps.
// A narrow annulus or disconnected region can have its centroid in empty
// space. In those cases use the nearest sampled interior location.
export function distribute(loops,count,gap){
 const pool=candidates(loops)
 if(!pool.length||!count)return []
 const centre=pool.reduce((a,p)=>[a[0]+p[0]/pool.length,a[1]+p[1]/pool.length],[0,0])
 const chosen=[]
 const distances=pool.map(p=>squareDist(p,centre))
 for(let i=0;i<count;i++){
  let best=-1,k=-1
  for(let j=0;j<pool.length;j++){
   const value=distances[j]
   if(i>0&&value<gap*gap)continue
   if(value>best){best=value;k=j}
  }
  if(k<0)return chosen
  const target=pool[k]
  chosen.push(target)
  for(let j=0;j<pool.length;j++)distances[j]=Math.min(i?distances[j]:Infinity,squareDist(pool[j],target))
 }
 for(let step=0;step<6;step++){
  const sets=chosen.map(()=>({x:0,y:0,n:0,group:[]}))
  for(const p of pool){
   let best=Infinity,k=0
   for(let i=0;i<chosen.length;i++){
    const v=squareDist(p,chosen[i])
    if(v<best){best=v;k=i}
   }
   const cell=sets[k]
   cell.x+=p[0];cell.y+=p[1];cell.n++;cell.group.push(p)
  }
  for(const [i,t] of sets.entries()){
   if(!t.n)continue
   const ideal=[t.x/t.n,t.y/t.n]
   const fits=p=>chosen.every((other,j)=>i===j||squareDist(p,other)>=(gap+.02)**2)
   let pick=chosen[i]
   if(inside(loops,ideal)&&fits(ideal))pick=ideal
   else{
    let best=Infinity
    for(const p of t.group){
     const d=squareDist(p,ideal)
     if(d<best&&fits(p)){best=d;pick=p}
    }
   }
   chosen[i]=pick
  }
 }
 return chosen.map(p=>{
  const rounded=p.map(n=>Math.round(n*100)/100)
  return inside(loops,rounded)&&chosen.every(q=>q===p||squareDist(rounded,q)>=gap**2)?rounded:p
 }).sort((a,b)=>b[1]-a[1]||a[0]-b[0])
}
function safeSection(m,keep,body,section,joint){
 const {neg,pos,keep:r}=joint
 const {min,max}=section.bounds()
 const margin=r+.5
 const slab=keep(m.Manifold.cube([max[0]-min[0]+2*margin,max[1]-min[1]+2*margin,neg+pos]))
 const box=keep(slab.translate([min[0]-margin,min[1]-margin,-neg]))
 const empty=keep(box.subtract(body))
 const voids=keep(empty.project())
 const full=keep(section.subtract(voids))
 const inner=keep(full.offset(-r,'Round',2,64))
 return keep(inner.simplify(.0002))
}
function connector(m,keep,joint,center,role='hole'){
 const {mode,profile,depth,diameter,play,tip,z,neg,pos,guard}=joint
 const N=edges[profile],ap=Math.cos(Math.PI/N)
 const [x,y]=center
 const cylinder=(bottom,top,r0,r1=r0)=>{
  const raw=keep(m.Manifold.cylinder(top-bottom,r0/ap,r1/ap,N))
  const spun=N===64?raw:keep(raw.rotate([0,0,180/N]))
  return keep(spun.translate([x,y,bottom]))
 }
 if(role==='guard'){
  const tube=keep(m.Manifold.cylinder(neg+pos,guard/Math.cos(Math.PI/64),guard/Math.cos(Math.PI/64),64))
  return keep(tube.translate([x,y,-neg]))
 }
 if(role==='hole')return cylinder(mode==='peg'?-.08:-z,z,(diameter+play)/2)
 const r=diameter/2,lo=mode==='peg'?-Math.min(.3,joint.wall*.65):-depth
 if(!tip)return cylinder(lo,depth,r)
 const mid=cylinder(lo+(mode==='peg'?0:tip),depth-tip,r)
 const last=cylinder(depth-tip,depth,r,r-tip)
 const items=mode==='peg'?[mid,last]:[mid,last,cylinder(lo,lo+tip,r-tip,r)]
 return keep(m.Manifold.union(items))
}
function testCenters(centers,joint,allowed){
 const errors=[],bad=new Set()
 if(centers.length<joint.count)errors.push('Nur '+centers.length+' von '+joint.count+' Positionen möglich. Anzahl, Tiefe oder Breite verringern.')
 if(!allowed.length)errors.push('Keine durchgehend massive Fläche für diese Tiefe und Randstärke.')
 for(const [i,p] of centers.entries()){
  ensure(Array.isArray(p)&&p.length===2&&p.every(q=>positive(q,-10000,10000)),'Position eines Verbinders ist ungültig.')
  if(!inside(allowed,p)){
   bad.add(i)
   errors.push(indexName(i)+' liegt zu nah am Rand oder über einem Hohlraum.')
  }
  for(let j=0;j<i;j++)if(squareDist(p,centers[j])<joint.gap**2){
   bad.add(i);bad.add(j)
   errors.push(indexName(j)+' und '+(i+1)+' haben zu wenig Abstand.')
  }
 }
 return {bad:[...bad],errors}
}
export function manufacturing(pieces,frame,joint,layout='faces'){
 return pieces.map((points,i)=>{
  if(i>=2)return points.slice()
  if(layout==='keep')return fromLocal(points,frame)
  // Half A has its cap facing upward if it has integral pins. The other
  // socket-bearing pieces sit on their respective cut face.
  return faceDown(points,i===0&&joint.mode!=='peg')
 })
}
const describe=(p,angle)=>{
 const {critical,contact,volume,b}=scan(p,angle)
 return {critical,contact,volume,b}
}
export async function cutJoint({source,plane={},connect={},positions=null,angle=48,layout='faces'}){
 ensure(source instanceof Float32Array&&source.length>=36&&source.length%9===0&&source.length<=18000000,'Ein einzelnes geschlossenes Bauteil auswählen.')
 ensure(positive(angle,0,90),'Überhangwinkel prüfen.')
 const joint=normalizeJoint(connect)
 const frame=cutFrame(source,plane)
 const m=await backend()
 const all=[]
 const keep=x=>{all.push(x);return x}
 try{
  const original=keep(create(m,source))
  const body=keep(original.transform(toLocal(frame)))
  const section=keep(body.slice(0))
  ensure(!section.isEmpty()&&section.area()>.01,'Der Schnitt trifft kein Material. Position ändern.')
  const [positiveSide,negativeSide]=body.splitByPlane([0,0,1],0).map(keep)
  const volume=body.volume()
  ensure([positiveSide,negativeSide].every(v=>v.volume()>1e-5),'Der Schnitt verläuft nicht durch beide Hälften.')
  ensure(Math.abs(positiveSide.volume()+negativeSide.volume()-volume)<Math.max(.003,volume*.00002),'Der Schnitt konnte nicht geschlossen werden.')
  const outline=section.toPolygons()
  const allowed=joint.count?safeSection(m,keep,body,section,joint).toPolygons():[]
  if(positions!=null)ensure(Array.isArray(positions)&&positions.length===joint.count,'Zahl und Positionen der Verbinder stimmen nicht überein.')
  const centers=!joint.count?[]:positions??distribute(allowed,joint.count,joint.gap)
  const {bad,errors}=joint.count?testCenters(centers,joint,allowed):{bad:[],errors:[]}
  const notices=[]
  const results=[negativeSide,positiveSide]
  const holes=[],pegs=[]
  if(joint.count&&!errors.length){
   for(const [i,p] of centers.entries()){
    const guard=connector(m,keep,joint,p,'guard')
    const missing=keep(guard.subtract(body))
    if(missing.volume()>Math.max(.00005,guard.volume()*.000002)){
     bad.push(i);errors.push(indexName(i)+' hat zu wenig Wandstärke. Position anpassen.')
     continue
    }
    holes.push(connector(m,keep,joint,p))
    if(['pin','peg'].includes(joint.mode))pegs.push(connector(m,keep,joint,p,'key'))
   }
   if(!errors.length){
    const negative=keep(m.Manifold.union(holes))
    if(joint.mode==='peg'){
     const positive=keep(m.Manifold.union(pegs))
     results[0]=keep(negativeSide.add(positive))
     if(layout==='faces')notices.push('A steht mit den Zapfen nach oben. Die Auflage der Außenseite und die Stützflächen prüfen.')
    }else results[0]=keep(negativeSide.subtract(negative))
    results[1]=keep(positiveSide.subtract(negative))
    if(joint.mode==='pin')results.push(...pegs)
    const area=Math.PI*((joint.diameter+joint.play)/2)**2
    ensure(positiveSide.volume()-results[1].volume()>area*joint.z*joint.count*.97,'Eine Bohrung ist nicht vollständig. Position oder Abmessungen prüfen.')
    if(joint.mode==='magnet')notices.push('Beide Taschen sind zur Trennfläche offen. Einbaurichtung und tatsächliches Maß vor der Montage prüfen.')
    if(!joint.play||!joint.space)notices.push('Ohne Spiel oder Tiefenzugabe kann die Verbindung klemmen. Zuerst eine Probe anfertigen.')
   }
  }
  ensure(results.every(r=>r.status()==='NoError'&&!r.isEmpty()&&r.volume()>1e-6),'Der Schnitt ergibt ungültige Körper.')
  if(results.slice(0,2).some(r=>r.decompose().map(keep).length>1))notices.push('Mindestens eine Hälfte enthält getrennte Inseln. Anordnung und Bodenkontakt prüfen.')
  const pieces=results.map(asPoints)
  ensure(pieces.every(p=>p&&p.length<=18e6&&p.every(Number.isFinite)),'Ergebnis ist zu komplex oder unvollständig.')
  const views=manufacturing(pieces,frame,joint,layout)
  const before=describe(source,angle)
  const stats=views.map(p=>describe(p,angle))
  if(stats.slice(0,2).some(t=>t.contact<.01))notices.push('Sehr wenig Kontakt mit der Druckplatte. Andere Drucklage wählen.')
  return {pieces,frame,joint,layout,outline,allowed,centers,bad,errors,notices,before,stats,area:section.area(),volume}
 }finally{
  for(const item of new Set(all))try{item.delete()}catch{}
 }
}

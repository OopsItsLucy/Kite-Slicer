import {grid,ink,flood} from './ears-raster.mjs'
import {cut,earBox,earShape,inEar} from './ears-shape.mjs'
import {earCollision,pointDistance} from './ears-safety.mjs'
import {segmentDistance,deposition} from './braces-motion.mjs'

const before=1,after=2,brim=4,connected=8,aboveBefore=16,aboveAfter=32

// Avoid bridging a narrow air gap merely because two raster cells share an
// edge. A point lying d mm inside a stroke may advance at least d mm in any
// direction without leaving that capsule. Resolve boundary cases to 0.001 mm.
function continuous(x,y,nx,ny,line,paths){
 const lo=-.32*line,hi=.33*line
 let t=lo
 while(t<=hi){
  const u=x+t*nx,v=y+t*ny
  let free=-Infinity
  for(const p of paths){
   const r=p.width*.5
   if(u<Math.min(p.x,p.X)-r||u>Math.max(p.x,p.X)+r||
      v<Math.min(p.y,p.Y)-r||v>Math.max(p.y,p.Y)+r)continue
   free=Math.max(free,r-pointDistance(u,v,p.x,p.y,p.X,p.Y))
  }
  if(free<-.00001)return false
  if(t===hi)return true
  t=Math.min(hi,t+Math.max(.001,free))
 }
 return false
}
function contactLength(mask,outer,s,line,paths){
 const {cells,index,step}=mask
 const native=s.kind==='ear'
 let contact=0
 for(let i=0,j=outer.length-1;i<outer.length;j=i++){
  const [x,y]=outer[j],[X,Y]=outer[i]
  if(!earCollision(s,x,y,X,Y,line))continue
  const dx=X-x,dy=Y-y,length=Math.hypot(dx,dy)
  const n=Math.max(1,Math.ceil(length/step))
  const nx=dy/length,ny=-dx/length
  for(let k=0;k<n;k++){
   const t=(k+.5)/n,u=x+t*dx,v=y+t*dy
   if(!inEar(u,v,s,line*.1))continue
   const at=f=>cells[index(u+nx*f*line,v+ny*f*line)]||0
   const inner=at(-.32),outer=at(.33)
   if(!(inner&before)||!(inner&connected)||outer&before||!(outer&connected)||native&&!(outer&brim))continue
   if((at(-.18)&connected)&&(at(0)&connected)&&(at(.18)&connected)&&continuous(u,v,nx,ny,line,paths))contact+=length/n
  }
 }
 return contact
}
function nearLines(paths,s,gap){
 return paths.filter(q=>earCollision(s,q.x,q.y,q.X,q.Y,q.width*.5+gap))
}
// Compare the locations a person chose, not just the total area generated
// by an automatic brim. Both a model path and a genuine adhesion path must
// meet along a short slice of the actual contour near the marked anchor.
export function automaticContacts(motion,layout,design){
 const line=motion.settings.line,reach=line*2
 const touches=(paths,x,y)=>paths.some(q=>pointDistance(x,y,q.x,q.y,q.X,q.Y)<=q.width*.5)
 const points=design.items.map(({point:p})=>{
  const {outer}=layout.islands[p.island]
  const near=q=>pointDistance(p.x,p.y,q.x,q.y,q.X,q.Y)<=reach+line+q.width*.5
  const body=motion.body.filter(near),pads=motion.pads.filter(near)
  const paths=body.concat(pads)
  let length=0
  if(pads.length)for(let i=0,j=outer.length-1;i<outer.length;j=i++){
   const [x,y]=outer[j],[X,Y]=outer[i]
   if(pointDistance(p.x,p.y,x,y,X,Y)>reach)continue
   const dx=X-x,dy=Y-y,d=Math.hypot(dx,dy)
   const nx=dy/d,ny=-dx/d
   const center=(p.x-x)*-ny+(p.y-y)*nx
   const start=Math.max(0,center-reach),end=Math.min(d,center+reach)
   const count=Math.max(1,Math.ceil((end-start)/Math.max(.012,line/12)))
   const ds=(end-start)/count
   for(let k=0;k<count;k++){
    const t=start+ds*(k+.5),u=x-t*ny,v=y+t*nx
    if((u-p.x)**2+(v-p.y)**2>reach*reach)continue
    if(touches(body,u-nx*line*.32,v-ny*line*.32)&&touches(pads,u+nx*line*.33,v+ny*line*.33)&&
       continuous(u,v,nx,ny,line,paths))length+=ds
   }
  }
  return {id:p.id,contact:cut(length),hit:length>=line*.55}
 })
 return {points,reach:cut(reach),hits:points.filter(p=>p.hit).length}
}
function hasContact(walls,pads){
 for(const a of pads)for(const b of walls)
  if(segmentDistance(a,b)<=(a.width+b.width)*.5+.002)return true
 return false
}

function proofPoint(reference,candidate,item,island){
 const {line}=reference.settings
 const s=earShape(item.point),native=s.kind==='ear'
 const base=nearLines(reference.body,s,line*2)
 const current=nearLines(candidate.body,s,line*2)
 const adhesion=nearLines(candidate.pads,s,line*.12)
 const added=native?adhesion:current
 if(!added.length)throw Error(native?'Der Kern hat kein Haftohr erzeugt. Als Scheibe prüfen.':'Die Geometrie wurde nicht gedruckt.')
 if(native&&!hasContact(nearLines(candidate.walls,s,line),adhesion))
  throw Error('Zwischen Rand und Außenwand ist eine Lücke. Position ändern oder Scheibe wählen.')
 const obstacles=nearLines(candidate.obstacles.filter(q=>q.role!==12),s,line*.35)
 if(obstacles.length)throw Error('Eine Stütze oder der Spülturm liegt im tatsächlichen Druckweg.')
 const mask=grid(earBox(s,line*1.5),Math.max(.018,line/13),1000000)
 ink(mask,base,before);ink(mask,current,after);ink(mask,adhesion,after|brim)
 ink(mask,nearLines(reference.next.filter(q=>deposition(q.role)),s,line*.4),aboveBefore)
 ink(mask,nearLines(candidate.next.filter(q=>deposition(q.role)||q.role===12),s,line*.4),aboveAfter)
 const {cells,x,y,width,step}=mask
 let seed=-1,best=Infinity
 for(let j=0;j<mask.height;j++){
  const v=y+j*step-s.y
  if(Math.abs(v)>line*1.2)continue
  for(let i=0;i<width;i++){
   const k=j*width+i,flags=cells[k]
   if(!(flags&before)||!(flags&after)||flags&brim)continue
   const u=x+i*step-s.x,d=u*u+v*v
   if(d<best){best=d;seed=k}
  }
 }
 if(seed<0||best>line*line*1.44)throw Error('Am Kontakt fehlt die erste Modellbahn.')
 flood(mask,seed,after,connected)
 let gain=0,loose=0,lost=0,above=0,inside=0
 for(let j=0,k=0;j<mask.height;j++)for(let i=0;i<width;i++,k++){
  const flags=cells[k]
  if(!flags||!inEar(x+i*step,y+j*step,s,line*.20))continue
  if(flags&before){
   inside++
   if(!(flags&after))lost++
   continue
  }
  if(flags&aboveAfter&&!(flags&aboveBefore))above++
  if(!(flags&after)||native&&!(flags&brim))continue
  if(flags&connected)gain++
  else loose++
 }
 const area=gain*step*step,detached=loose*step*step
 const extra=above*step*step
 const contact=contactLength(mask,island.outer,s,line,current.concat(adhesion))
 if(detached>Math.max(.12,.006*item.area))throw Error('Ein Teil der Haftfläche ist von der Außenwand getrennt.')
 if(lost*step*step>Math.max(.5,inside*step*step*.05))throw Error('Ein Teil des Modells fehlt im Vergleich der ersten Schicht.')
 if(extra>Math.max(.5,item.area*.025))throw Error('Die zusätzliche Fläche reicht in eine zweite Schicht.')
 if(area<Math.max(6*line*line,item.area*(native?.22:.57)))throw Error('Zu wenig zusammenhängende Auflage. Radius, Lage oder Form ändern.')
 if(contact<Math.max(.35,line*1.15))throw Error('Der Steg berührt das Teil auf zu kurzer Strecke. Kontakt verbreitern oder versetzen.')
 const active=added.filter(q=>earCollision(s,q.x,q.y,q.X,q.Y,.02))
 const values=Float64Array.of(cut(area),cut(contact),cut(detached),cut(step),active.length,cut(extra))
 return {values,tools:[...new Set(active.map(q=>q.tool))]}
}

function confirmPoints(reference,candidate,items){
 const native=items.filter(o=>o.point.kind==='ear').map(o=>earShape(o.point))
 const line=reference.settings.line
 for(const q of candidate.pads){
  // Detect wrong 3MF object ordinals and unexpected automatic brims. Some
  // printers emit a separate tower brim already in the baseline.
  const steps=Math.max(1,Math.ceil(q.length/line))
  for(let i=0;i<=steps;i++){
   const x=q.x+q.dx*i/steps,y=q.y+q.dy*i/steps
   if(native.some(s=>inEar(x,y,s,line*.7)))continue
   if(reference.pads.some(b=>pointDistance(x,y,b.x,b.y,b.X,b.Y)<line*.65))continue
   throw Error('Zusätzliche Randbahn außerhalb der gewählten Ohren. Spülturm und Automatik prüfen.')
  }
 }
}

export function proveEars(reference,candidate,layout,design){
 const a=reference.summary,b=candidate.summary
 if(a.layers!==b.layers||Math.abs(a.first-b.first)>.002)throw Error('Das Modell hat nach dem Vergleich eine andere Schichtfolge.')
 confirmPoints(reference,candidate,design.items)
 // Keep an independent numeric snapshot for each location. A proof must
 // retain its own raster measurements even after processing the next pad.
 const rows=design.items.map(item=>{
  try{return proofPoint(reference,candidate,item,layout.islands[item.point.island])}
  catch(error){throw Error('Haftohr '+item.point.id+' · '+error.message)}
 })
 const checks=rows.map(({values,tools},i)=>{
  const {point,area:expected}=design.items[i]
  const [area,contact,detached,step,paths,second]=values
  return {id:point.id,kind:point.kind,area,contact,expected,detached,step,paths,tools,second}
 })
 const area=checks.reduce((n,x)=>n+x.area,0)
 const contact=checks.reduce((n,x)=>n+x.contact,0)
 const total=b.footprint-a.footprint
 if(!checks.length||total<area*.65||Math.abs(total-area)>Math.max(area*.24,3,a.footprint*.004))
  throw Error('Die Änderung der gesamten Bodenfläche passt nicht zu den gewählten Kontakten.')
 return {checks,area:cut(area),contact:cut(contact),step:Math.max(...checks.map(x=>x.step)),
  deltaLength:cut(b.length-a.length),summary:b}
}

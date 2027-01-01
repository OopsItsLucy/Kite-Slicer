import {within,box} from './bed.mjs'
import {cut,earShape,earStyle,normalizeEar,earLimit} from './ears-shape.mjs'
import {crossesBorder,earOnBed,earCollision,mutualCollision,pointDistance} from './ears-safety.mjs'

const length=(x,y)=>Math.hypot(x,y)
export const signedArea=loop=>loop.reduce((sum,[x,y],i)=>{
 const [X,Y]=loop[(i+1)%loop.length]
 return sum+x*Y-X*y
},0)*.5
export const contains=(i,x,y)=>within(x,y,i.outer)&&!i.holes.some(h=>within(x,y,h))
function knot(loop,i){
 const n=loop.length,[x,y]=loop[i],[a,b]=loop[(i+n-1)%n],[c,d]=loop[(i+1)%n]
 const left=length(x-a,y-b),right=length(c-x,d-y)
 if(left<.00001||right<.00001)throw Error('Eine Kante im Bodenumriss ist zu kurz. Netz vereinfachen.')
 const ux=(x-a)/left,uy=(y-b)/left,vx=(c-x)/right,vy=(d-y)/right
 const div=length(ux+vx,uy+vy)
 if(div<.0001)throw Error('Offene Spitze im Umriss. Bodenfläche des Netzes prüfen.')
 const angle=180-Math.atan2(ux*vy-vx*uy,ux*vx+uy*vy)*180/Math.PI
 return {x,y,nx:(uy+vy)/div,ny:-(ux+vx)/div,angle,left,right}
}
export function identifyIsland(loops,id,group,line){
 const positive=loops.filter(p=>signedArea(p)>0)
 if(positive.length!==1)throw Error('Die Bodenflächen lassen sich nicht eindeutig trennen.')
 const outer=positive[0],holes=loops.filter(p=>p!==outer)
 const area=loops.reduce((sum,p)=>sum+signedArea(p),0),bounds=box(outer)
 const small=area<=Math.max(80,line**2*360)
 const knots=outer.map((_,i)=>knot(outer,i))
 const corners=knots.filter(k=>k.angle<=148&&Math.min(k.left,k.right)>=line*1.35)
 if(!corners.length&&small)corners.push(knots.reduce((a,b)=>a.x>b.x?a:b))
 return {id,group:group.id,name:group.name,slot:group.slot,outer,holes,bounds,
  small,area:cut(area),knots,corners}
}
export function nearestEar(layout,pos,snap=0,limit=Infinity,only=null){
 let best,corner
 for(const island of layout.islands){
  if(only!=null&&island.id!==only)continue
  const {minX,minY,maxX,maxY}=island.bounds
  if(pos.x<minX-limit||pos.x>maxX+limit||pos.y<minY-limit||pos.y>maxY+limit)continue
  if(snap>0)for(const k of island.corners){
   const distance=length(pos.x-k.x,pos.y-k.y)
   if(distance<=snap&&distance<=limit&&(!corner||distance<corner.distance))corner={...k,distance,island:island.id,corner:true}
  }
  for(let i=0;i<island.knots.length;i++){
   const k=island.knots[i],q=island.knots[(i+1)%island.knots.length]
   const ux=(q.x-k.x)/k.right,uy=(q.y-k.y)/k.right
   const u=Math.max(0,Math.min(k.right,(pos.x-k.x)*ux+(pos.y-k.y)*uy))
   const x=k.x+u*ux,y=k.y+u*uy,distance=length(x-pos.x,y-pos.y)
   if(distance>limit||best&&best.distance<=distance)continue
   const vertex=u<.0001?k:k.right-u<.0001?q:null
   best={...(vertex||{x,y,nx:uy,ny:-ux}),island:island.id,distance,corner:!!vertex&&vertex.angle<149}
  }
 }
 if(!best&&!corner)return null
 if(only==null&&layout.islands.some(i=>i.holes.some(h=>within(pos.x,pos.y,h)))&&
    !layout.islands.some(i=>contains(i,pos.x,pos.y)))return null
 const {x,y,nx,ny,island,distance,corner:special,angle}=corner||best
 return {x:cut(x),y:cut(y),nx:cut(nx),ny:cut(ny),island,distance,corner:!!special,angle}
}

function conflict(s,poly,margin){
 return within(s.cx,s.cy,poly)||crossesBorder(s,poly,margin)
}
export function advanceEar(layout,p,delta){
 const knots=layout.islands[p.island]?.knots
 if(!knots||!Number.isFinite(delta))throw Error('Kante für den Versatz prüfen.')
 let at=0,length=0,best=Infinity
 for(const [i,k] of knots.entries()){
  const q=knots[(i+1)%knots.length]
  const u=(q.x-k.x)/k.right,v=(q.y-k.y)/k.right
  const t=Math.max(0,Math.min(k.right,(p.x-k.x)*u+(p.y-k.y)*v))
  const d=Math.hypot(p.x-k.x-t*u,p.y-k.y-t*v)
  if(d<best){best=d;at=length+t}
  length+=k.right
 }
 let distance=((at+delta)%length+length)%length
 for(const [i,k] of knots.entries()){
  if(distance<=k.right+.000001){
   const q=knots[(i+1)%knots.length],f=distance/k.right
   const pos={x:k.x+(q.x-k.x)*f,y:k.y+(q.y-k.y)*f}
   return {...p,...nearestEar(layout,pos,0,.001,p.island)}
  }
  distance-=k.right
 }
 return p
}
function pathClearance(s,paths,gap){
 if(!paths)return
 for(let k=0;k<paths.length;k+=7){
  const [x,y,X,Y,w,role]=paths.subarray(k,k+6)
  if(earCollision(s,x,y,X,Y,w*.5+gap))
   throw Error(role===13?'Zu nah am Spülturm. Eine andere Ecke wählen.':
    role===10||role===11?'Der Kontakt träfe auf eine Stütze. Mehr Abstand lassen.':'An dieser Stelle verläuft bereits eine Zusatzbahn.')
 }
}
export function checkEar(layout,point,others=[]){
 const settings=layout.settings
 const p=normalizeEar(point,settings)
 const rim=nearestEar(layout,p,0,.012,point.island)
 if(!rim||rim.nx*p.nx+rim.ny*p.ny<.99)throw Error('Den Kontakt direkt auf die äußere Bodenkante setzen.')
 const item={...p,island:rim.island}
 const s=earShape(item)
 const target=layout.islands.find(i=>i.id===s.island)
 const clearance=settings.line*.6
 earOnBed(s,layout.bed,layout.tools,clearance,layout.tower)
 for(const other of others)if(mutualCollision(s,earShape(other),clearance))
  throw Error('Zu nah an Haftohr '+other.id+'. Abstand vergrößern.')
 for(const island of layout.islands){
  if(island.id!==target.id&&conflict(s,island.outer,clearance))
   throw Error('Das Haftohr käme an eine weitere Bodenfläche. Abstand vergrößern.')
  if(island.holes.some(h=>conflict(s,h,clearance)))
   throw Error('Die Bohrung oder Aussparung freihalten. Ohr versetzen oder Radius verkleinern.')
 }
 for(const group of layout.groups){
  if(group.openings?.some(h=>conflict(s,h,clearance)))
   throw Error('Die Bohrung ist am Rand der ersten Schicht breiter. Radius verringern oder Kontakt versetzen.')
  if(group.id!==target.group&&group.shadow.some(h=>conflict(s,h,clearance)))
   throw Error('Ein anderes Teil reicht in die erste Schicht. Mehr Abstand lassen.')
 }
 if(p.kind==='tab'&&conflict({...s,kind:'disc'},target.outer,clearance))
  throw Error('Der Kreis der Lasche würde das Teil berühren. Steg verlängern oder Winkel ändern.')
 pathClearance(s,layout.obstacles,clearance)
 if(layout.walls){
  let near=false
  for(let k=0;k<layout.walls.length;k+=7){
   const [x,y,X,Y,w]=layout.walls.subarray(k,k+5)
   if(pointDistance(p.x,p.y,x,y,X,Y)<=w*.99+.1){near=true;break}
  }
  if(!near)throw Error('Hier fehlt eine gedruckte Außenwand. Andere Stelle wählen.')
 }
 return item
}
export function suggestions(layout,style,current=[],count=8){
 const opts=earStyle(style,layout.settings)
 const ranked=layout.islands.flatMap(g=>g.corners.map(k=>({k,g,
  score:(g.small?160:0)+180-k.angle+Math.min(45,(k.left+k.right)/3)})))
 ranked.sort((a,b)=>b.score-a.score||a.g.id-b.g.id||a.k.x-b.k.x||a.k.y-b.k.y)
 const out=[]
 let next=Math.max(0,...current.map(p=>p.id))+1
 for(const {k,g} of ranked.slice(0,300)){
  if(out.length>=count||out.length+current.length>=earLimit)break
  try{
   const p={...k,...opts,id:next,island:g.id}
   out.push(checkEar(layout,p,current.concat(out)))
   next++
  }catch{ /* Keep candidates with free space and an actual first-layer wall. */ }
 }
 return out
}

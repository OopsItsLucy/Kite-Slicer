import {backend} from './solid.mjs'
import {latticeLimit,latticeGrid,rotateLattice} from './lattice-profile.mjs'
import {lineDistance} from './ears-safety.mjs'

const sides=96
const over=n=>(n+.005)/Math.cos(Math.PI/sides)
const good=n=>Number.isFinite(n)&&Math.abs(n)<100000

export function latticeBox(a,b,c,d){
 return {x:Math.min(a,c),y:Math.min(b,d),X:Math.max(a,c),Y:Math.max(b,d)}
}
export function latticeGuard(g){
 if(g?.circle){
  if(![g.x,g.y,g.r].every(good)||g.r<.1)throw Error('Mittelpunkt und Radius der Schutzzone prüfen.')
  const r=g.r/Math.cos(Math.PI/sides)
  return Array.from({length:sides},(_,i)=>[g.x+r*Math.cos(i*2*Math.PI/sides),g.y+r*Math.sin(i*2*Math.PI/sides)])
 }
 if(!g||![g.x,g.y,g.X,g.Y].every(good)||g.X-g.x<.1||g.Y-g.y<.1)
  throw Error('Ein Rechteck mit mindestens 0,1 mm Kantenlänge aufziehen.')
 return [[g.x,g.y],[g.X,g.y],[g.X,g.Y],[g.x,g.Y]]
}
export function latticeContains(loop,x,y){
 let inside=false
 for(let j=loop.length-1,i=0;i<loop.length;j=i++){
  const [a,b]=loop[j],[c,d]=loop[i]
  if((b>y)!==(d>y)&&a+(y-b)*(c-a)/(d-b)>x)inside=!inside
 }
 return inside
}
function workArea(m,keep,field,request,grid){
 const {guards=[],window}=request
 if(!Array.isArray(guards)||guards.length>48)throw Error('Höchstens 48 Schutzzonen einzeichnen.')
 const safe=keep(m.CrossSection.nonZero(field.free))
 let area=keep(safe.offset(-over(grid.rim),'Round',2,sides))
 if(window){
  if(window.circle)throw Error('Ein rechteckiges Arbeitsfenster wählen.')
  area=keep(area.intersect(keep(new m.CrossSection(latticeGuard(window)))))
 }
 if(guards.length){
  const guard=keep(m.CrossSection.nonZero(guards.map(latticeGuard)))
  area=keep(area.subtract(keep(guard.offset(.003,'Round',2,48))))
 }
 return area
}

// For a convex cell to lie entirely in the allowed region its centre must
// be inside and no boundary, including the boundary of an enclosed hole,
// may enter its interior. Intersect each edge with the open half-planes of
// the cell. This cheap prefilter is independently checked by a polygon
// difference of the whole pattern before any geometry is committed.
function edgeEnters(edge,x,y,planes){
 let low=0,high=1
 const ax=edge.x-x,ay=edge.y-y
 for(const p of planes){
  const v=p.a*ax+p.b*ay+p.c
  const d=p.a*edge.dx+p.b*edge.dy
  if(Math.abs(d)<1e-14){
   if(v<=0)return false
  }else if(d>0)low=Math.max(low,-v/d)
  else high=Math.min(high,-v/d)
  if(high<=low)return false
 }
 return true
}
function placement(loops,grid){
 const edges=[]
 const {a,outline,high,low}=grid
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity
 for(const ring of loops)for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const [x,y]=ring[j],[X,Y]=ring[i]
  minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y)
  edges.push({x,y,X,Y,dx:X-x,dy:Y-y,minX:Math.min(x,X),minY:Math.min(y,Y),maxX:Math.max(x,X),maxY:Math.max(y,Y)})
 }
 const planes=outline.map(([x,y],i)=>{
  const [X,Y]=outline[(i+1)%outline.length]
  return {a:y-Y,b:X-x,c:x*Y-y*X-1e-10}
 })
 const candidates=(shiftX,shiftY)=>{
  const ox=grid.dx*shiftX*.01,oy=grid.dy*shiftY*.01
  const rows=[]
  const j0=Math.ceil((minY-oy-low-.000001)/grid.dy),j1=Math.floor((maxY-oy-high+.000001)/grid.dy)
  const estimate=Math.max(0,j1-j0+1)*Math.max(0,Math.ceil((maxX-minX)/grid.dx)+1)
  if(estimate>7500||estimate*edges.length>30000000)
   throw Error('Sehr großes Raster. Ein kleineres Arbeitsfenster aufziehen oder größere Zellen wählen.')
  for(let j=j0;j<=j1;j++){
   const x0=ox+(j%2?grid.dx/2:0),y=oy+j*grid.dy
   const near=edges.filter(e=>e.minY<=y+high&&e.maxY>=y+low)
   const left=Math.ceil((minX+a-x0-.000001)/grid.dx),right=Math.floor((maxX-a-x0+.000001)/grid.dx)
   const spans=[]
   for(const e of near)if((e.y>y)!==(e.Y>y))spans.push(e.x+(y-e.y)*e.dx/e.dy)
   spans.sort((a,b)=>a-b)
   for(let i=left;i<=right;i++){
    const x=x0+i*grid.dx
    let at=0
    while(at<spans.length&&spans[at]<x)at++
    if(!(at%2)||near.some(e=>e.minX<=x+a&&e.maxX>=x-a&&edgeEnters(e,x,y,planes)))continue
    rows.push({id:i+'_'+j,x,y})
   }
  }
  return rows
 }
 return candidates
}
function gap(a,b){
 let best=Infinity
 for(let i=0,j=a.length-1;i<a.length;j=i++)for(let k=0,l=b.length-1;k<b.length;l=k++)
  best=Math.min(best,lineDistance(...a[j],...a[i],...b[l],...b[k]))
 return best
}
export function latticeSpacing(cells,grid){
 if(cells.length<2)return null
 let min=Infinity
 for(let i=0;i<cells.length;i++)for(let j=i+1;j<cells.length;j++){
  const a=cells[i],b=cells[j]
  const [dx,dy]=rotateLattice(a.x-b.x,a.y-b.y,-grid.turn)
  if(Math.abs(dx)-grid.width>=min||Math.abs(dy)-grid.high+grid.low>=min)continue
  min=Math.min(min,gap(a.loop,b.loop))
 }
 return min
}
function optimum(grid,search,initial){
 const best={x:grid.shiftX,y:grid.shiftY,chosen:initial,offset:Math.hypot(grid.shiftX,grid.shiftY)}
 const steps=[0,-12.5,12.5,-25,25,-37.5,37.5,50]
 for(const x of steps)for(const y of steps){
  const chosen=search(x,y)
  const offset=Math.hypot(x,y)
  if(chosen.length>best.chosen.length||chosen.length===best.chosen.length&&offset<best.offset)
   Object.assign(best,{x,y,chosen,offset})
 }
 return best
}

export async function latticeLayout(field,request,optimize=false){
 let grid=latticeGrid(request.params,field.settings,field.frame.standing)
 const m=await backend()
 const refs=[],keep=r=>{refs.push(r);return r}
 try{
  const area=workArea(m,keep,field,request,grid)
  const allowed=area.toPolygons()
  const search=placement(allowed.map(loop=>loop.map(([x,y])=>rotateLattice(x,y,-grid.turn))),grid)
  let rows=search(grid.shiftX,grid.shiftY)
  const count=rows.length
  if(optimize){
   if(request.omitted?.length)throw Error('Vor der Versatzsuche die ausgeschalteten Zellen wieder einblenden.')
   const {chosen,x,y}=optimum(grid,search,rows)
   rows=chosen;grid={...grid,shiftX:x,shiftY:y}
  }
  const omitted=new Set(request.omitted||[])
  const cells=rows.map(({id,x:a,y:b})=>{
   const [x,y]=rotateLattice(a,b,grid.turn)
   return {id,x,y,active:!omitted.has(id),loop:grid.outline.map(([u,v])=>rotateLattice(a+u,b+v,grid.turn))}
  })
  const active=cells.filter(c=>c.active)
  const result={grid,allowed,cells,count:active.length,area:area.area(),gained:rows.length-count,removed:0}
  if(!active.length)return {...result,issue:cells.length?'Mindestens eine Zelle einschalten.':'Keine vollständige Zelle passt. Versatz suchen oder das Raster verkleinern.'}
  if(active.length>latticeLimit)return {...result,issue:'Höchstens '+latticeLimit+' Öffnungen. Arbeitsfenster begrenzen oder Zellbreite erhöhen.'}
  const spacing=latticeSpacing(active,grid)
  if(spacing!==null&&spacing<grid.web-.00001)throw Error('Die Stege wären zu schmal. Raster ändern.')
  const shape=keep(m.CrossSection.nonZero(active.map(c=>c.loop)))
  const expected=grid.area*active.length
  if(Math.abs(shape.area()-expected)>.00002||keep(shape.subtract(area)).area()>.000001)
   throw Error('Zellen überschneiden sich oder verletzen die Schutzzone. Raster versetzen.')
  return {...result,spacing,open:shape.area(),removed:shape.area()*field.frame.depth}
 }finally{for(const r of refs.reverse())r.delete()}
}

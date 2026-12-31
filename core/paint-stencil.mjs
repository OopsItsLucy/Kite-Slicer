// Orthographic decals for native painted surfaces. Project both the artwork
// and the selected meshes into the same metric frame. Occlusion compares
// actual face planes, so two shells can be very close without paint bleeding.
import { vertexTriplet } from './annotations.mjs'
import { planarBounds } from './artwork.mjs'
import { KEEP, SPLIT } from './paint-masks.mjs'
import { rasterStencil } from './paint-raster.mjs'

const frames={
 front:[[1,0,0],[0,0,1],[0,-1,0]],back:[[-1,0,0],[0,0,1],[0,1,0]],
 left:[[0,-1,0],[0,0,1],[-1,0,0]],right:[[0,1,0],[0,0,1],[1,0,0]],
 top:[[1,0,0],[0,1,0],[0,0,1]],bottom:[[1,0,0],[0,-1,0],[0,0,-1]]
}
export function stencilFrame(side){
 const frame=frames[side]
 if(!frame)throw Error('Ansicht für die Schablone prüfen.')
 const [u,v,n]=frame
 return {u,v,n}
}
export function projectPoints(points,{u,v,n}){
 const projected=new Float32Array(points.length)
 for(let i=0;i<points.length;i+=3){
  const x=points[i],y=points[i+1],z=points[i+2]
  projected[i]=x*u[0]+y*u[1]+z*u[2]
  projected[i+1]=x*v[0]+y*v[1]+z*v[2]
  projected[i+2]=x*n[0]+y*n[1]+z*n[2]
 }
 return projected
}
function radial(count,formula){
 return Array.from({length:count},(_,i)=>formula(2*Math.PI*i/count,i))
}
export function stencilLoops({shape='ellipse',x,y,width,height,rotation=0,loops}){
 if(![x,y,width,height,rotation].every(Number.isFinite)||width<=0||height<=0)throw Error('Größe und Position des Motivs prüfen.')
 if(shape==='ellipse')loops=[radial(160,t=>[Math.cos(t),Math.sin(t)])]
 else if(shape==='rect'||shape==='image')loops=[[[-1,-1],[1,-1],[1,1],[-1,1]]]
 else if(shape==='star')loops=[radial(10,(t,i)=>[-Math.sin(t)*(i%2?.42:1),Math.cos(t)*(i%2?.42:1)])]
 else if(shape==='heart')loops=[radial(160,t=>[16*Math.sin(t)**3,13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t)])]
 else if(!Array.isArray(loops)||!loops.length)throw Error('Zuerst eine geschlossene Kontur zeichnen oder ein Motiv wählen.')
 const box=planarBounds(loops)
 if(box.n>24000)throw Error('Sehr viele Konturpunkte. Text kürzen oder Motiv vereinfachen.')
 const angle=rotation*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle)
 return loops.map(ring=>ring.map(([a,b])=>{
  const u=(a-box.x)*width/box.w,v=(b-box.y)*height/box.h
  return [x+u*c-v*s,y+u*s+v*c]
 }))
}

function bounds([a,b,c=a]){
 return {x0:Math.min(a[0],b[0],c[0]),x1:Math.max(a[0],b[0],c[0]),y0:Math.min(a[1],b[1],c[1]),y1:Math.max(a[1],b[1],c[1])}
}
function overlaps(a,b){return a.x0<=b.x1&&a.y0<=b.y1&&a.x1>=b.x0&&a.y1>=b.y0}
function index(items){
 if(!items.length)return null
 const root={x0:Infinity,x1:-Infinity,y0:Infinity,y1:-Infinity}
 for(const item of items){
  root.x0=Math.min(root.x0,item.x0);root.y0=Math.min(root.y0,item.y0)
  root.x1=Math.max(root.x1,item.x1);root.y1=Math.max(root.y1,item.y1)
 }
 if(items.length<=8){root.items=items;return root}
 const mid=items.length>>1
 items.sort(root.x1-root.x0>root.y1-root.y0?(a,b)=>a.x0+a.x1-b.x0-b.x1:(a,b)=>a.y0+a.y1-b.y0-b.y1)
 root.a=index(items.slice(0,mid));root.b=index(items.slice(mid))
 return root
}
function scan(root,box,visit){
 if(!root||!overlaps(root,box))return false
 if(!root.items)return scan(root.a,box,visit)||scan(root.b,box,visit)
 for(const item of root.items)if(overlaps(item,box)&&visit(item))return true
 return false
}
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
const eps=1e-10
// Strict separating axes: an edge sitting on a triangle boundary requires no
// further subdivision. For an edge-on face use a conservative projected box.
function cuts(v,a,b,sign){
 if(!sign)return true
 for(let i=0;i<3;i++){
  const p=v[i],q=v[(i+1)%3]
  if(sign*cross(p,q,a)<=eps&&sign*cross(p,q,b)<=eps)return false
 }
 const x=cross(a,b,v[0]),y=cross(a,b,v[1]),z=cross(a,b,v[2])
 return Math.min(x,y,z)<-eps&&Math.max(x,y,z)>eps
}
function contourIndex(loops){
 const edges=[]
 for(const loop of loops){
  for(let i=0;i<loop.length;i++){
   const a=loop[i],b=loop[(i+1)%loop.length]
   if(a[0]!==b[0]||a[1]!==b[1])edges.push({...bounds([a,b]),a,b})
  }
 }
 const root=index(edges)
 if(!root)throw Error('Das Motiv ist leer.')
 function contains(p){
  let winding=0
  scan(root,{x0:p[0],x1:Infinity,y0:p[1],y1:p[1]},({a,b})=>{
   if(a[1]<=p[1]&&b[1]>p[1]&&cross(a,b,p)>0)winding++
   if(a[1]>p[1]&&b[1]<=p[1]&&cross(a,b,p)<0)winding--
  })
  return winding!==0
 }
 function boundary(v,box){
  const sign=Math.sign(cross(...v))
  return scan(root,box,({a,b})=>cuts(v,a,b,sign))
 }
 return {root,contains,boundary}
}

function occlusionIndex(meshes,clip){
 const items=[]
 for(const points of meshes){
  for(let i=0;i<points.length;i+=9){
   const x=points[i],y=points[i+1],z=points[i+2]
   const u=points[i+3]-x,v=points[i+4]-y,a=points[i+6]-x,b=points[i+7]-y
   const det=u*b-v*a
   if(det<=eps)continue
   const box={x0:x+Math.min(0,u,a),x1:x+Math.max(0,u,a),y0:y+Math.min(0,v,b),y1:y+Math.max(0,v,b)}
   if(!overlaps(box,clip))continue
   const w=points[i+5]-z,c=points[i+8]-z
   items.push({...box,points,i,dx:(w*b-v*c)/det,dy:(u*c-w*a)/det,top:z+Math.max(0,w,c)})
  }
 }
 return index(items)
}
const inFront=(b,p)=>b.points[b.i+2]+b.dx*(p[0]-b.points[b.i])+b.dy*(p[1]-b.points[b.i+1])-p[2]>1e-6
function coverage(v,occluder){
 const [a,b,c]=occluder.triangle
 const x=inFront(occluder,v[0]),y=inFront(occluder,v[1]),z=inFront(occluder,v[2])
 if(!(x||y||z))return 0
 let inside=x&&y&&z
 for(let j=0;j<3;j++){
  const p=occluder.triangle[j],q=occluder.triangle[(j+1)%3]
  const r=cross(p,q,v[0]),s=cross(p,q,v[1]),t=cross(p,q,v[2])
  if(Math.max(r,s,t)<=eps)return 0
  if(Math.min(r,s,t)<-eps)inside=false
 }
 if(inside)return 1
 for(let j=0;j<3;j++){
  const p=v[j],q=v[(j+1)%3]
  if(Math.max(cross(p,q,a),cross(p,q,b),cross(p,q,c))<=eps)return 0
 }
 return 2
}
function occludesPoint(blocker,p){
 const [a,b,c]=blocker.triangle
 return inFront(blocker,p)&&cross(a,b,p)>=-eps&&cross(b,c,p)>=-eps&&cross(c,a,p)>=-eps
}

// v is a projected triangle, with z increasing towards the observer. Depth
// tests include other selected parts, and retain every hole in the stencil.
export function stencilScene(meshes,{loops,exposure='visible',value,image}){
 const shape=image?rasterStencil(image):contourIndex(loops)
 const front=exposure==='visible'?occlusionIndex(meshes,shape.root):null
 return function forFace(points,face){
  const original=vertexTriplet(points,face),box=bounds(original)
  if(!overlaps(box,shape.root)||exposure!=='through'&&cross(...original)<=eps)return null
  const blockers=[]
  const bottom=Math.min(original[0][2],original[1][2],original[2][2])
  const hidden=scan(front,box,item=>{
   if(item.points===points&&item.i===face*9||item.top<=bottom+1e-6)return false
   const blocker={...item,triangle:vertexTriplet(item.points,item.i/9)}
   const mask=coverage(original,blocker)
   if(mask===2)blockers.push(blocker)
   return mask===1
  })
  if(hidden)return null
  return {
   target:image?undefined:value,
   small(v,r){
    const b=bounds(v)
    return Math.max(b.x1-b.x0,b.y1-b.y0)<=r
   },
   sample:p=>blockers.some(b=>occludesPoint(b,p))?KEEP:image?shape.sample(p):shape.contains(p)?value:KEEP,
   classify(v){
    const b=bounds(v)
    if(!overlaps(b,shape.root))return KEEP
    let partial=false
    for(const blocker of blockers){
     if(!overlaps(blocker,b))continue
     const mask=coverage(v,blocker)
     if(mask===1)return KEEP
     if(mask===2)partial=true
    }
    if(image){
     const mark=shape.classify(v)
     return partial&&mark!==KEEP?SPLIT:mark
    }
    if(shape.boundary(v,b))return SPLIT
    const center=[(v[0][0]+v[1][0]+v[2][0])/3,(v[0][1]+v[1][1]+v[2][1])/3]
    if(!shape.contains(center))return KEEP
    return partial?SPLIT:value
   }
  }
 }
}

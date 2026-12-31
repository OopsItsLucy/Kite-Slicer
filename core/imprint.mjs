// Orthographic inspection of the deposited paths from a single G-code layer.
// Keep only the geometry needed to zoom, measure and re-render the same layer.
import {STRIDE,attr} from './motion.mjs'
export const stride=10
const omitted=new Set([0,16,17,18])
const auxiliary=new Set([10,11,12,13])
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi))
export function inferWidth(width,speed,rate,height,role){
 // Cross section A = h(w - h(1 - pi/4)), or circular for bridges.
 if(!(speed>=.5&&rate>0&&height>0)||role===14)return width
 const area=rate/speed
 const estimate=role===8||role===19?Math.sqrt(4*area/Math.PI):area/height+height*(1-Math.PI/4)
 return Number.isFinite(estimate)&&estimate>=width*.26&&estimate<=width*2.7?estimate:width
}
export function footprint(p,layerIndex,{includeAuxiliary=false,byFlow=false,crop=null}={}){
 const layer=p?.layers?.[layerIndex]
 if(!layer||layer.end-layer.start>1500000)throw Error('Diese Schicht ist nicht verfügbar oder zu groß.')
 const paths=new Float32Array(stride*(layer.end-layer.start))
 const filaments=new Map()
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity,n=0,total=0,minWidth=Infinity,maxWidth=0
 for(let k=layer.start;k<layer.end;k++){
  const chunk=p.chunks[Math.floor(k/p.chunkSize)],i=(k%p.chunkSize)*STRIDE
  const role=chunk[i+attr.role],tool=chunk[i+attr.tool]
  if(omitted.has(role)||!includeAuxiliary&&auxiliary.has(role))continue
  const x=chunk[i],y=chunk[i+1],X=chunk[i+3],Y=chunk[i+4]
  if(crop&&((Math.min(x,X)>crop.maxX+.1||Math.max(x,X)<crop.minX-.1)||(Math.min(y,Y)>crop.maxY+.1||Math.max(y,Y)<crop.minY-.1)))continue
  const length=Math.hypot(X-x,Y-y),speed=chunk[i+attr.speed],flow=chunk[i+attr.flow]
  if(!Number.isFinite(length)||length<1e-6)continue
  const nominal=clamp(chunk[i+attr.width]||p.stats?.nozzle||.4,.02,8)
  const width=byFlow?inferWidth(nominal,speed,flow,chunk[i+attr.height],role):nominal
  const r=width*.5
  minX=Math.min(minX,x-r,X-r);minY=Math.min(minY,y-r,Y-r)
  maxX=Math.max(maxX,x+r,X+r);maxY=Math.max(maxY,y+r,Y+r)
  minWidth=Math.min(minWidth,width);maxWidth=Math.max(maxWidth,width)
  filaments.set(tool,(filaments.get(tool)||0)+length);total+=length
  paths[n++]=x;paths[n++]=y;paths[n++]=X;paths[n++]=Y
  paths[n++]=width;paths[n++]=tool;paths[n++]=role;paths[n++]=k;paths[n++]=speed;paths[n++]=flow
 }
 if(!n)return null
 const bounds={minX,minY,maxX,maxY,x:(minX+maxX)/2,y:(minY+maxY)/2,w:maxX-minX,h:maxY-minY}
 return {paths:paths.subarray(0,n),count:n/stride,filaments,total,minWidth,maxWidth,bounds,layer,layerIndex}
}
export function project(bounds,{w,h,zoom=1,x=bounds.x,y=bounds.y,bottom=false}={}){
 const fit=Math.min(w/(bounds.w*1.1+1),h/(bounds.h*1.1+1))
 const s=fit*zoom,sy=bottom?s:-s
 const screen=(a,b)=>[w/2+(a-x)*s,h/2+(b-y)*sy]
 const world=(i,j)=>[x+(i-w/2)/s,y+(j-h/2)/sy]
 const a=world(0,0),b=world(w,h)
 const range={minX:a[0],maxX:b[0],minY:Math.min(a[1],b[1]),maxY:Math.max(a[1],b[1])}
 return {w,h,x,y,zoom,bottom,s,sy,screen,world,range,fit}
}
export function nearestPath(view,x,y,tolerance=0){
 const {paths}=view
 let best=null,dist=Infinity
 for(let i=0;i<paths.length;i+=stride){
  const a=paths[i],b=paths[i+1],c=paths[i+2],d=paths[i+3]
  const radius=tolerance+paths[i+4]/2
  if(x>Math.max(a,c)+radius||x<Math.min(a,c)-radius||y>Math.max(b,d)+radius||y<Math.min(b,d)-radius)continue
  const u=c-a,v=d-b
  const t=clamp(((x-a)*u+(y-b)*v)/(u*u+v*v),0,1)
  const px=a+u*t,py=b+v*t,away=(px-x)**2+(py-y)**2
  if(away>dist||away>radius*radius)continue
  dist=away
  best={x:px,y:py,width:paths[i+4],tool:paths[i+5],role:paths[i+6],step:paths[i+7]-view.layer.start+1,speed:paths[i+8],flow:paths[i+9]}
 }
 return best
}
// Group adjacent segments of a single colour/width into strokes. The
// underlying order is preserved for the real overlapping walls at interfaces.
export function paint(ctx,data,map,{widthDelta=0,palette,background='#fff',edges=false}={}){
 ctx.save()
 ctx.setTransform(1,0,0,1,0,0)
 ctx.fillStyle=background
 ctx.fillRect(0,0,map.w,map.h)
 if(!data){ctx.restore();return}
 ctx.lineCap=ctx.lineJoin='round'
 const {s,sy,x,y,range:r}=map,{paths:p}=data
 const ox=map.w/2,oy=map.h/2
 let color,weight=0,n=0,px,py
 const flush=()=>{if(n){ctx.stroke();n=0}}
 for(let i=0;i<p.length;i+=stride){
  const x0=p[i],y0=p[i+1],x1=p[i+2],y1=p[i+3]
  const width=Math.max(.015,p[i+4]+widthDelta),radius=width*.5
  if(Math.max(x0,x1)<r.minX-radius||Math.min(x0,x1)>r.maxX+radius||Math.max(y0,y1)<r.minY-radius||Math.min(y0,y1)>r.maxY+radius)continue
  const ink=palette(p[i+5],p[i+6],p[i+8])
  if(n>2048||ink!==color||width!==weight)flush()
  if(!n){
   ctx.beginPath();ctx.strokeStyle=color=ink
   ctx.lineWidth=s*(weight=width)*(edges?.86:1)
  }
  if(!n||px!==x0||py!==y0)ctx.moveTo(ox+s*(x0-x),oy+sy*(y0-y))
  ctx.lineTo(ox+s*(x1-x),oy+sy*(y1-y))
  px=x1;py=y1;n++
 }
 flush();ctx.restore()
}
export function scaleTick(target){
 if(!(target>0)||!Number.isFinite(target))return 1
 const a=10**Math.floor(Math.log10(target))
 return a*([1,2,5,10].find(f=>a*f>=target)||10)
}

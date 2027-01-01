// Small, local depth buffer for the build plate and part previews. All input
// coordinates are in the same Three.js clip space used by the picking ray.
const channels=new Uint8Array(4096)
for(let i=0;i<channels.length;i++){
 const v=i/4095
 channels[i]=Math.round(255*(v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055))
}
const toByte=v=>channels[Math.max(0,Math.min(4095,Math.round(v*4095)))]
// ImageData is RGBA on the little-endian Intel and ARM desktop targets.
export const rgb=(r,g,b,a=1)=>toByte(r)|toByte(g)<<8|toByte(b)<<16|Math.round(a*255)<<24
function over(dst,src,opacity){
 if(opacity>=1)return src
 const remaining=(dst>>>24)/255*(1-opacity),alpha=opacity+remaining
 if(!remaining)return (src&0xffffff)|Math.round(opacity*255)<<24
 const weight=opacity/alpha,old=1-weight
 return Math.round((src&255)*weight+(dst&255)*old)|
  Math.round(((src>>8)&255)*weight+((dst>>8)&255)*old)<<8|
  Math.round(((src>>16)&255)*weight+((dst>>16)&255)*old)<<16|Math.round(255*alpha)<<24
}
const distance=(p,x,y,z)=>p[0]*x+p[1]*y+p[2]*z+p[3]
export function project(out,m,x,y,z,planes,u=0,v=0){
 out.x=m[0]*x+m[4]*y+m[8]*z+m[12]
 out.y=m[1]*x+m[5]*y+m[9]*z+m[13]
 out.z=m[2]*x+m[6]*y+m[10]*z+m[14]
 out.w=m[3]*x+m[7]*y+m[11]*z+m[15]
 out.near=out.z+out.w
 out.cut=planes?.[0]?distance(planes[0],x,y,z):1
 out.other=planes?.[1]?distance(planes[1],x,y,z):1
 out.u=u;out.v=v
 return out
}
// Only primitives crossing the near plane or a section plane allocate extra
// vertices. Clip before division to keep close-up views finite.
function crossing(a,b,key){
 const t=a[key]/(a[key]-b[key]),s=1-t
 return {x:a.x*s+b.x*t,y:a.y*s+b.y*t,z:a.z*s+b.z*t,w:a.w*s+b.w*t,
  near:a.near*s+b.near*t,cut:a.cut*s+b.cut*t,other:a.other*s+b.other*t,
  u:a.u*s+b.u*t,v:a.v*s+b.v*t}
}
function clip(points,key){
 const result=[]
 let prev=points.at(-1)
 for(const p of points){
  if((prev[key]<0)!==(p[key]<0))result.push(crossing(prev,p,key))
  if(p[key]>=0)result.push(p)
  prev=p
 }
 return result
}
function screen(p,w,h){
 const inv=p.q=1/p.w
 p.sx=(1+p.x*inv)*w*.5
 p.sy=(1-p.y*inv)*h*.5
 p.depth=1-p.z*inv
}
const outside=(a,b,c)=>
 a.x < -a.w&&b.x < -b.w&&c.x < -c.w||a.x>a.w&&b.x>b.w&&c.x>c.w||
 a.y < -a.w&&b.y < -b.w&&c.y < -c.w||a.y>a.w&&b.y>b.w&&c.y>c.w||
 a.z>a.w&&b.z>b.w&&c.z>c.w
// Interpolate paired channels with 8-bit weights. Sampling only the nearest
// texel makes the fine grid flicker when the plate is seen at an angle.
function mix(a,b,t){
 const s=256-t
 return ((((a&0xff00ff)*s+(b&0xff00ff)*t)>>>8)&0xff00ff)|
  ((((a>>>8)&0xff00ff)*s+((b>>>8)&0xff00ff)*t)&0xff00ff00)
}
function halfSize(map){
 const w=Math.ceil(map.w/2),h=Math.ceil(map.h/2),data=new Uint32Array(w*h)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const a=2*(y*map.w+x),b=2*x+1<map.w?a+1:a,d=2*y+1<map.h?map.w:0
  data[y*w+x]=mix(mix(map.data[a],map.data[b],128),mix(map.data[a+d],map.data[b+d],128),128)
 }
 return {w,h,data,flip:map.flip}
}
// Choose one resolution for the whole plate to keep grid lines continuous
// across triangle boundaries. Smaller levels are generated only on demand.
export function bedLevel(map,area){
 while(map.w>=64&&map.h>=64&&map.w*map.h>2.25*area){
  map.smaller??=halfSize(map)
  map=map.smaller
 }
 return map
}
function texel(map,u,v){
 const {w,h,data}=map
 const x=Math.min(w-1,Math.max(0,w*u-.5)),y=Math.min(h-1,Math.max(0,h*(map.flip?1-v:v)-.5))
 const i=Math.floor(x),j=Math.floor(y),a=j*w+i,b=i+1<w?a+1:a,d=j+1<h?w:0
 const tx=Math.round((x-i)*256),ty=Math.round((y-j)*256)
 return mix(mix(data[a],data[b],tx),mix(data[a+d],data[b+d],tx),ty)
}
export class Raster{
 constructor(image){
  this.image=image
  this.width=image.width
  this.height=image.height
  this.pixels=new Uint32Array(image.data.buffer,image.data.byteOffset,image.width*image.height)
  this.depth=new Float32Array(this.pixels.length)
 }
 clear(color){
  this.pixels.fill(color)
  this.depth.fill(0)
 }
 pen(material,side,texture,alpha){
  this.test=material.depthTest!==false
  this.write=this.test&&material.depthWrite!==false
  this.alpha=alpha
  this.side=side
  this.texture=texture
  this.wire=material.wireframe
  this.offset=material.polygonOffset?-(material.polygonOffsetUnits||material.polygonOffsetFactor||0)*1e-7:0
 }
 triangle(a,b,c,color){
  if(outside(a,b,c))return
  if(a.near>=0&&b.near>=0&&c.near>=0&&a.cut>=0&&b.cut>=0&&c.cut>=0&&a.other>=0&&b.other>=0&&c.other>=0){
   this.fill(a,b,c,color)
   return
  }
  if(a.near<0&&b.near<0&&c.near<0||a.cut<0&&b.cut<0&&c.cut<0||a.other<0&&b.other<0&&c.other<0)return
  let points=[a,b,c]
  for(const key of ['near','cut','other'])if(points.some(p=>p[key]<0))points=clip(points,key)
  for(let i=2;i<points.length;i++)this.fill(points[0],points[i-1],points[i],color)
 }
 fill(a,b,c,color){
  const {width:w,height:h,pixels,depth,alpha,texture,test,write,offset}=this
  screen(a,w,h);screen(b,w,h);screen(c,w,h)
  const area=(b.sx-a.sx)*(c.sy-a.sy)-(c.sx-a.sx)*(b.sy-a.sy)
  if(!Number.isFinite(area)||Math.abs(area)<1e-9||area*this.side>0)return
  if(this.wire){
   this.line(a,b,1,color);this.line(b,c,1,color);this.line(c,a,1,color)
   return
  }
  // Walk only the horizontal span covered by each row. Shared edges use a
  // half-open pixel-centre convention to avoid cracks or double blending.
  let tmp
  if(a.sy>b.sy){tmp=a;a=b;b=tmp}
  if(b.sy>c.sy){tmp=b;b=c;c=tmp}
  if(a.sy>b.sy){tmp=a;a=b;b=tmp}
  const y0=Math.max(0,Math.ceil(a.sy-.5)),y1=Math.min(h,Math.ceil(c.sy-.5))
  if(y1<=y0)return
  const abx=b.sx-a.sx,aby=b.sy-a.sy,acx=c.sx-a.sx,acy=c.sy-a.sy
  const ac=acx/acy,ab=aby?abx/aby:0,bc=c.sy>b.sy?(c.sx-b.sx)/(c.sy-b.sy):0
  const den=1/(abx*acy-acx*aby)
  const bx=acy*den,by=-acx*den,cx=-aby*den,cy=abx*den
  const dz=(b.depth-a.depth)*bx+(c.depth-a.depth)*cx
  const dq=(b.q-a.q)*bx+(c.q-a.q)*cx
  const u=a.u*a.q,v=a.v*a.q,bu=b.u*b.q-u,bv=b.v*b.q-v,cu=c.u*c.q-u,cv=c.v*c.q-v
  const du=bu*bx+cu*cx,dv=bv*bx+cv*cx
  for(let y=y0;y<y1;y++){
   const py=y+.5,dy=py-a.sy
   const left=a.sx+dy*ac,right=py<b.sy?a.sx+dy*ab:b.sx+(py-b.sy)*bc
   const x0=Math.max(0,Math.ceil(Math.min(left,right)-.5)),x1=Math.min(w,Math.ceil(Math.max(left,right)-.5))
   if(x1<=x0)continue
   const dx=x0+.5-a.sx,s=dx*bx+dy*by,t=dx*cx+dy*cy
   let z=a.depth+(b.depth-a.depth)*s+(c.depth-a.depth)*t+offset
   const end=y*w+x1
   if(texture){
    // Interpolate UV / w and 1 / w for the perspective print-bed texture.
    let uq=u+bu*s+cu*t,vq=v+bv*s+cv*t,q=a.q+(b.q-a.q)*s+(c.q-a.q)*t
    for(let i=y*w+x0;i<end;i++,z+=dz,uq+=du,vq+=dv,q+=dq){
     if(z<0||test&&z<depth[i])continue
     const shade=texel(texture,uq/q,vq/q)
     pixels[i]=alpha===1?shade:over(pixels[i],shade,alpha)
     if(write)depth[i]=z
    }
   }else{
    for(let i=y*w+x0;i<end;i++,z+=dz){
     if(z<0||test&&z<depth[i])continue
     pixels[i]=alpha===1?color:over(pixels[i],color,alpha)
     if(write)depth[i]=z
    }
   }
  }
 }
 segment(a,b,size,color,world=false,fast=false){
  if(a.near<0||b.near<0||a.cut<0||b.cut<0||a.other<0||b.other<0){
   for(const key of ['near','cut','other']){
    if(a[key]<0&&b[key]<0)return
    if(a[key]<0)a=crossing(a,b,key)
    if(b[key]<0)b=crossing(a,b,key)
   }
  }
  screen(a,this.width,this.height);screen(b,this.width,this.height)
  this.line(a,b,world?size*(a.q+b.q)*.5:size,color,fast)
 }
 line(a,b,size,color,fast=false){
  const {width:w,height:h,pixels,depth,alpha,test,write}=this
  const swap=Math.abs(b.sy-a.sy)>Math.abs(b.sx-a.sx)
  const x0=swap?a.sy:a.sx,y0=swap?a.sx:a.sy,x1=swap?b.sy:b.sx,y1=swap?b.sx:b.sy
  if(!Number.isFinite(x0+y0+x1+y1+size))return
  const first=Math.max(0,Math.floor(Math.min(x0,x1))),last=Math.min((swap?h:w)-1,Math.floor(Math.max(x0,x1)))
  const bound=swap?w:h
  if(last<first)return
  const dx=x1-x0,dy=y1-y0,slope=dx?dy/dx:0
  const r=Math.min(36,Math.max(.5,size*.5)*Math.sqrt(1+slope*slope))
  if(Math.max(y0,y1)<-r||Math.min(y0,y1)>bound+r)return
  for(let x=first;x<=last;x++){
   const t=dx?Math.max(0,Math.min(1,(x+.5-x0)/dx)):0
   const y=y0+dy*t,z=a.depth+(b.depth-a.depth)*t+1e-7
   if(z<0)continue
   if(fast&&r<1){
    const yy=Math.floor(y),i=swap?x*w+yy:yy*w+x
    if(yy<0||yy>=bound||test&&z<depth[i])continue
    pixels[i]=color
    if(write)depth[i]=z
    continue
   }
   const low=Math.max(0,Math.floor(y-r)),high=Math.min(bound-1,Math.floor(y+r))
   for(let j=low;j<=high;j++){
    const i=swap?x*w+j:j*w+x
    if(test&&z<depth[i])continue
    const coverage=Math.min(1,r+.5-Math.abs(j+.5-y))
    if(coverage<=0)continue
    const opacity=coverage*alpha
    pixels[i]=opacity===1?color:over(pixels[i],color,opacity)
    if(write&&coverage>.3)depth[i]=z
   }
  }
 }
}

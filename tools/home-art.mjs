// Run with Node 24. Uses the same surface as the model gallery and no third-party assets.
import { writeFileSync } from 'node:fs'
import { deflateSync, crc32 } from 'node:zlib'
import { knotRings, knotCenter } from '../core/knot.mjs'
const {sin,cos,PI,max,min,exp,round,floor,ceil}=Math
const os=3,width=1024,height=736,W=width*os,H=height*os
const depth=new Float32Array(W*H).fill(-Infinity),pixels=new Uint8ClampedArray(W*H*3)
const pitch=.58,yaw=1.1
const camera=([x,y,z])=>{
  const u=x*cos(yaw)-y*sin(yaw),v=x*sin(yaw)+y*cos(yaw)
  return [u,-z*cos(pitch)-v*sin(pitch),z*sin(pitch)-v*cos(pitch)]
}
const rings=knotRings(552,112),centers=Array.from({length:112},(_,i)=>knotCenter(2*PI*i/112))
let x1=1e3,x2=-1e3,y1=1e3,y2=-1e3
for(const row of rings)for(const v of row){
  const [x,y,z]=camera(v.point)
  v.x=x;v.y=y;v.z=z;v.n=camera(v.normal)
  x1=min(x1,x);x2=max(x2,x);y1=min(y1,y);y2=max(y2,y)
  const [px,py,pz]=v.point,[nx,ny,nz]=v.normal
  let ao=0,shadow=0
  for(const [cx,cy,cz] of centers){
    const dx=cx-px,dy=cy-py,dz=cz-pz,ds=dx*dx+dy*dy+dz*dz
    const front=(nx*dx+ny*dy+nz*dz)/Math.sqrt(ds)
    if(front<=0)continue
    ao+=front*exp(-.30*ds)/(ds+.4)
    const dot=-dx*.58+dy*.48+dz*.66
    if(dot>0)shadow+=exp(-2.2*(ds-dot*dot)) / (ds+.7)
  }
  v.ao=.26+.74*exp(-ao*.45-shadow*.28)
}
const scale=.96*min(W/(x2-x1),H/(y2-y1))
for(const row of rings)for(const p of row){
  p.x=W*.5+(p.x-(x1+x2)*.5)*scale
  p.y=H*.5+(p.y-(y1+y2)*.5)*scale
}
function triangle(a,b,c){
  const area=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)
  if(area>=-.000001)return
  const left=max(0,floor(min(a.x,b.x,c.x))),right=min(W-1,ceil(max(a.x,b.x,c.x)))
  const top=max(0,floor(min(a.y,b.y,c.y))),bottom=min(H-1,ceil(max(a.y,b.y,c.y)))
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
    const u=((x-a.x)*(c.y-a.y)-(y-a.y)*(c.x-a.x))/area
    const v=((y-a.y)*(b.x-a.x)-(x-a.x)*(b.y-a.y))/area
    const w=1-u-v
    if(min(u,v,w)<-1e-8)continue
    const i=y*W+x,z=a.z*w+b.z*u+c.z*v
    if(depth[i]>=z)continue
    depth[i]=z
    const h=(a.point[2]*w+b.point[2]*u+c.point[2]*v)
    const ao=a.ao*w+b.ao*u+c.ao*v
    const nx=a.n[0]*w+b.n[0]*u+c.n[0]*v,ny=a.n[1]*w+b.n[1]*u+c.n[1]*v,nz=a.n[2]*w+b.n[2]*u+c.n[2]*v
    const lines=2*PI*h/.039
    const threads=1-.16*max(0,cos(lines))**3+.044*sin(lines)
    const key=max(0,-nx*.54-ny*.75+nz*.38)
    const rim=max(0,nx*.76-ny*.64+nz*.08)**2
    const spec=max(0,-nx*.32-ny*.47+nz*.825)**14
    const edge=max(0,1-nz)**3
    const shine=(.37*spec+.29*rim+.17*edge)*ao
    const diffuse=(.18+.63*key+.35*rim+.19*nz)*threads*ao
    const noise=1+(((Math.imul(i,1597334677)>>>15)%117)/116-.5)*.045
    const k=3*i
    pixels[k]=8+(diffuse*72+shine*259)*noise
    pixels[k+1]=29+(diffuse*216+shine*150)*noise
    pixels[k+2]=37+(diffuse*(184-12*h)+shine*163)*noise
  }
}
rings.forEach((row,i)=>{
  const next=rings[(i+1)%rings.length]
  row.forEach((v,j)=>{
    const k=(j+1)%row.length
    triangle(v,row[k],next[k]);triangle(v,next[k],next[j])
  })
})
const raw=Buffer.alloc(height*(1+4*width))
for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  let valid=0,r=0,g=0,b=0
  for(let v=0;v<os;v++)for(let u=0;u<os;u++){
    const j=(y*os+v)*W+x*os+u
    if(depth[j]===-Infinity)continue
    valid++;r+=pixels[3*j];g+=pixels[3*j+1];b+=pixels[3*j+2]
  }
  if(valid)raw.set([round(r/valid),round(g/valid),round(b/valid),round(255*valid/(os*os))],y*(4*width+1)+1+4*x)
}
const word=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
function chunk(type,data=Buffer.alloc(0)){
  const body=Buffer.concat([Buffer.from(type),data])
  return Buffer.concat([word(data.length),body,word(crc32(body))])
}
writeFileSync(new URL('../assets/knot.png',import.meta.url),Buffer.concat([
  Buffer.from([137,80,78,71,13,10,26,10]),
  chunk('IHDR',Buffer.concat([word(width),word(height),Buffer.from([8,6,0,0,0])])),
  chunk('IDAT',deflateSync(raw,{level:9})),chunk('IEND')
]))

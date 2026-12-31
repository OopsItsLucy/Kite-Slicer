// Geometry-only routines. Distances are in millimetres. Angles are measured
// from the vertical unless indicated otherwise.
const RAD=Math.PI/180
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit=a=>{const len=Math.hypot(...a);return len>1e-10?a.map(v=>v/len):[0,0,0]}
const clamp=(v,l,h)=>Math.max(l,Math.min(v,h))
export function extent(p){
 let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity
 for(let i=0;i<p.length;i+=3){
  const x=p[i],y=p[i+1],z=p[i+2]
  if(x<minX)minX=x;if(x>maxX)maxX=x
  if(y<minY)minY=y;if(y>maxY)maxY=y
  if(z<minZ)minZ=z;if(z>maxZ)maxZ=z
 }
 return {minX,minY,minZ,maxX,maxY,maxZ,w:maxX-minX,d:maxY-minY,h:maxZ-minZ,x:(minX+maxX)/2,y:(minY+maxY)/2,z:(minZ+maxZ)/2}
}
export function facets(p){
 const n=p.length/9
 const normals=new Float32Array(3*n),area=new Float64Array(n)
 let volume=0,surface=0,broken=0
 const b=extent(p)
 for(let i=0,j=0;i<p.length;i+=9,j++){
  const ax=p[i+3]-p[i],ay=p[i+4]-p[i+1],az=p[i+5]-p[i+2]
  const bx=p[i+6]-p[i],by=p[i+7]-p[i+1],bz=p[i+8]-p[i+2]
  const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx
  const length=Math.hypot(nx,ny,nz)
  if(length<1e-10){broken++;continue}
  normals[j*3]=nx/length;normals[j*3+1]=ny/length;normals[j*3+2]=nz/length
  area[j]=.5*length;surface+=area[j]
  volume+=((p[i]-b.x)*nx+(p[i+1]-b.y)*ny+(p[i+2]-b.z)*nz)/6
 }
 return {n,normals,area,surface,volume,broken,b}
}
export function topology(p,neighbors=false){
 const verts=new Map(),edges=new Map()
 const idx=new Uint32Array(p.length/3)
 let open=0,nonmanifold=0,reverse=0
 for(let i=0;i<p.length;i+=3){
  const key=Math.round(p[i]*1e5)+','+Math.round(p[i+1]*1e5)+','+Math.round(p[i+2]*1e5)
  let id=verts.get(key)
  if(id==null){id=verts.size;verts.set(key,id)}
  idx[i/3]=id
 }
 const adj=neighbors?new Int32Array(idx.length).fill(-1):null
 const scale=verts.size+1
 for(let i=0;i<idx.length;i++){
  const a=idx[i],b=idx[i%3===2?i-2:i+1]
  if(a===b)continue
  const key=Math.min(a,b)*scale+Math.max(a,b)
  const value=edges.get(key)
  if(value==null){edges.set(key,i);open++}
  else if(value>=0){
   if(idx[value]===a)reverse++
   if(adj){
    adj[i]=Math.floor(value/3)
    adj[value]=Math.floor(i/3)
   }
   edges.set(key,-1);open--
  }else if(value===-1){edges.set(key,-2);nonmanifold++}
 }
 return {vertices:verts.size,open,nonmanifold,reverse,adj,idx}
}
export function scan(p,angle=48,quality=false){
 const {area,normals,n,b,surface,volume,broken}=facets(p)
 let critical=0,hot=0,contact=0,wall=0
 const threshold=-Math.sin(RAD*angle)
 for(let j=0;j<n;j++){
  const i=j*9,nz=normals[j*3+2]
  if(nz>-.000001)continue
  if(Math.max(p[i+2],p[i+5],p[i+8])<b.minZ+.018){contact+=area[j]*-nz;continue}
  if(nz<threshold){critical+=area[j];hot++}
  else wall+=area[j]
 }
 let t={}
 if(quality&&n<=600000){let {vertices,open,nonmanifold,reverse}=topology(p);t={vertices,open,nonmanifold,reverse}}
 return {triangles:n,b,surface,volume:Math.abs(volume),inverted:volume<-.001,broken,critical,hot,contact,wall,...t}
}
// Vertex normal clusters are used to find flat base candidates. Spherical
// samples are included for organic parts without well-defined planar faces.
function candidates(f,exhaustive){
 let dirs=[[0,0,1],[0,0,-1],[0,1,0],[0,-1,0],[1,0,0],[-1,0,0]]
 let planes=new Map(),step=Math.max(1,Math.floor(f.n/200000))
 for(let i=0;i<f.n;i+=step){
  const d=i*3,axis=[-f.normals[d],-f.normals[d+1],-f.normals[d+2]]
  if(f.area[i]<.000001)continue
  const k=axis.map(v=>Math.round(v*180)).join('.')
  const t=planes.get(k)||{axis,sum:0};t.sum+=f.area[i]
  planes.set(k,t)
 }
 const add=x=>{let v=unit(x);if(!dirs.some(d=>dot(d,v)>.99996))dirs.push(v)}
 for(let t of [...planes.values()].sort((a,b)=>b.sum-a.sum).slice(0,exhaustive?42:16))add(t.axis)
 const count=exhaustive?72:22
 for(let i=0;i<count;i++){
  const z=(1-2*(i+.5)/count),r=Math.sqrt(1-z*z),az=i*Math.PI*(3-Math.sqrt(5))
  add([r*Math.cos(az),r*Math.sin(az),z])
 }
 return dirs
}
function coordinateFrame(up){
 const x=unit(cross(Math.abs(up[1])<.98?[0,1,0]:[1,0,0],up))
 return [x,cross(up,x),up]
}
export function orient(p,{angle=48,exhaustive=false,W=Infinity,D=Infinity,H=Infinity,prefer='balanced'}={},progress){
 const f=facets(p),dirs=candidates(f,exhaustive),results=[]
 const threshold=-Math.sin(RAD*angle),scale=Math.max(1,Math.cbrt(Math.abs(f.volume)))
 const projected=new Float32Array(p.length)
 for(let index=0;index<dirs.length;index++){
  const up=dirs[index],basis=coordinateFrame(up)
  for(let i=0;i<p.length;i+=3){
   for(let j=0;j<3;j++){
    const b=basis[j];projected[i+j]=p[i]*b[0]+p[i+1]*b[1]+p[i+2]*b[2]
   }
  }
  const b=extent(projected)
  let critical=0,projection=0,sum=0,base=0
  for(let j=0,i=0;j<f.n;j++,i+=9){
   const nz=f.normals[j*3]*up[0]+f.normals[j*3+1]*up[1]+f.normals[j*3+2]*up[2]
   if(nz>=-.001)continue
   const high=Math.max(projected[i+2],projected[i+5],projected[i+8])-b.minZ
   if(high<.026){base+=f.area[j]*-nz;continue}
   if(nz>=threshold)continue
   const height=(projected[i+2]+projected[i+5]+projected[i+8])/3-b.minZ
   const a=f.area[j]*-nz
   critical+=f.area[j];projection+=a;sum+=a*height
  }
  // Estimate the distance under unsupported patches. Penalize narrow or
  // point-like contact surfaces so a perfectly balanced tip does not win.
  const unstable=Math.max(0,1-base/Math.max(1,.17*b.w*b.d))
  const span=projection/Math.max(1,scale**2)
  const support=span*.85+sum/Math.max(1,scale**3)*.65
  const stability=unstable**2+(base<.001?.85:0)
  const height=b.h/scale
  const fits=b.w<=W+.01&&b.d<=D+.01&&b.h<=H+.01
  const score=support*(prefer==='support'?2.4:1)+stability*(prefer==='stable'?2.5:.65)+height*(prefer==='flat'?.9:.1)+(fits?0:10000)
  results.push({up,frame:basis,base,critical,projection,score,width:b.w,depth:b.d,height:b.h,fits,original:index===0})
  if(index%6===0)progress?.(index/dirs.length)
 }
 const original=results[0],sorted=results.sort((a,b)=>a.score-b.score)
 return {count:dirs.length,original,best:sorted[0],ranked:sorted.slice(0,12)}
}
// Adaptive layers based on the vertical component of the surface normal
// (cusp height criterion). A sliding minimum avoids sudden changes near a ledge.
export function adaptive(p,{low=.08,high=.28,quality=.6,first=.2}={}){
 const {normals,area,n,b}=facets(p)
 if(!(low>0&&high>=low&&b.h>0))throw Error('Schichtbereich und Modellhöhe prüfen.')
 const steps=clamp(Math.ceil(b.h/(low*2)),8,9000),bins=new Float32Array(steps).fill(high)
 const bin=z=>clamp(Math.floor((z-b.minZ)/b.h*steps),0,steps-1)
 for(let j=0;j<n;j++){
  const nz=Math.abs(normals[j*3+2])
  if(nz<.03||area[j]<.00001)continue
  let k=j*9
  const l=bin(Math.min(p[k+2],p[k+5],p[k+8])),r=bin(Math.max(p[k+2],p[k+5],p[k+8]))
  const target=low+(high-low)*Math.pow(1-Math.min(1,nz),.52+quality*2.7)
  if(nz>.9999&&(r<=1||l>=steps-2))continue
  for(let i=l;i<=r;i++)bins[i]=Math.min(bins[i],target)
 }
 const change=(high-low)*.22
 for(let j=1;j<steps;j++)bins[j]=Math.min(bins[j],bins[j-1]+change)
 for(let j=steps-2;j>=0;j--)bins[j]=Math.min(bins[j],bins[j+1]+change)
 const round=t=>Math.round(t*10000)/10000
 const t0=clamp(first,low,high),profile=[0,t0]
 if(first>0&&first<b.h)profile.push(round(first),t0)
 for(let i=0;i<steps;i++){
  const z=round(b.h*(i+1)/steps),h=clamp(Math.round(bins[i]*1000)/1000,low,high)
  if(z<=profile.at(-2))continue
  if(i<steps-1&&h===profile.at(-1)&&h===profile.at(-3))profile[profile.length-2]=z
  else profile.push(z,h)
 }
 if(profile.length<4)profile.push(round(b.h),t0)
 return profile
}
export function selectFaces(p,facetsData,adj,start,angle=23,limit=1e6){
 const {n,normals}=facetsData,cos=Math.cos(angle*RAD)
 const chosen=[start],seen=new Uint8Array(n)
 seen[start]=1
 for(let i=0;i<chosen.length&&i<limit;i++){
  const tri=chosen[i]
  for(let j=0;j<3;j++){
   const k=adj[3*tri+j]
   if(k<0||seen[k])continue
   const dot=normals[3*tri]*normals[3*k]+normals[3*tri+1]*normals[3*k+1]+normals[3*tri+2]*normals[3*k+2]
   if(dot+1e-6<cos)continue
   chosen.push(k);seen[k]=1
  }
 }
 return chosen
}

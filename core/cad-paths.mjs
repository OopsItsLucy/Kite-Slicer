// Planar outlines shared by the sketch editor and the solid builder.
const {PI,cos,sin,abs}=Math
const TAU=2*PI
export const frames={
 top:{tilt:0,turn:0,uv:'XY'},bottom:{tilt:180,turn:0,uv:'XY'},
 front:{tilt:90,turn:0,uv:'XZ'},right:{tilt:90,turn:90,uv:'YZ'},
 back:{tilt:90,turn:180,uv:'XZ'},left:{tilt:90,turn:-90,uv:'YZ'}
}
export const segmentCount=r=>4*Math.max(8,Math.min(96,Math.ceil(PI/4*Math.sqrt(r/.02))))
export function regular(r,n=segmentCount(r),phase=0){
 return Array.from({length:n},(_,i)=>[r*cos(phase+i*TAU/n),r*sin(phase+i*TAU/n)])
}
export function rounded(w,d,r){
 if(!(w>0&&d>0&&r>=0&&2*r<=Math.min(w,d)+.000001))throw Error('Eckenradius zu groß. Höchstens die Hälfte der kürzeren Seite wählen.')
 if(!r)return [[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]]
 const n=segmentCount(r)/4,loop=[]
 for(let k=0;k<4;k++){
  const x=(k===0||k===3?1:-1)*(w/2-r),y=(k<2?1:-1)*(d/2-r)
  for(let i=0;i<=n;i++){
   const a=(k+i/n)*PI/2
   if(i===n&&(k%2?d:w)<=2*r+.000001)continue
   loop.push([x+r*cos(a),y+r*sin(a)])
  }
 }
 return loop
}
function cross(a,b,c){return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])}
const between=(a,b,c)=>c>=Math.min(a,b)-1e-8&&c<=Math.max(a,b)+1e-8
const onSegment=(a,b,c)=>abs(cross(a,b,c))<1e-8&&between(a[0],b[0],c[0])&&between(a[1],b[1],c[1])
export function closedSketch(points){
 const n=points.length
 let area=0
 for(let i=0;i<n;i++){
  const a=points[i],b=points[(i+1)%n]
  if(Math.hypot(a[0]-b[0],a[1]-b[1])<.001)throw Error('Zwei Skizzenpunkte liegen aufeinander.')
  area+=a[0]*b[1]-a[1]*b[0]
  for(let j=i+1;j<n;j++){
   if(j===i+1||!i&&j===n-1)continue
   const c=points[j],d=points[(j+1)%n]
   if(onSegment(a,b,c)||onSegment(a,b,d)||onSegment(c,d,a)||onSegment(c,d,b)||
    (cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0))throw Error('Die Skizze schneidet sich selbst.')
  }
 }
 if(abs(area)<.001)throw Error('Die Skizze umschließt keine Fläche.')
 return area>0?points:points.slice().reverse()
}
export function outline(step,inset=0){
 const {kind,values:v}=step
 if(kind==='sketch'||kind==='turn')return closedSketch(step.points)
 if(kind==='rect'||kind==='slot'){
  if(kind==='slot'&&v.width<v.depth)throw Error('Ein Langloch muss mindestens so lang wie breit sein.')
  const r=kind==='slot'?v.depth/2:v.radius
  return rounded(v.width-inset*2,v.depth-inset*2,Math.max(0,r-inset))
 }
 if(kind==='polygon')return regular(v.diameter/2,v.sides)
 if(kind==='text')return []
 return regular(v.diameter/2-inset)
}
export function planarCopy(points,{x,y,a,flip}){
 const c=cos(a*PI/180),s=sin(a*PI/180)
 return points.map(([u,v])=>{
  if(flip===0)u=-u
  if(flip===1)v=-v
  return [x+u*c-v*s,y+u*s+v*c]
 })
}
export function localPoint([u,v],copy){
 const {x,y,a,flip}=copy,c=cos(a*PI/180),s=sin(a*PI/180)
 return [((u-x)*c+(v-y)*s)*(flip===0?-1:1),((v-y)*c-(u-x)*s)*(flip===1?-1:1)]
}
export function planeBox(box,plane){
 if(!box)return {min:[0,0,0],max:[0,0,0]}
 const axes={top:[1,2,3],bottom:[1,-2,-3],front:[1,3,-2],right:[2,3,1],back:[-1,3,2],left:[-2,3,-1]}[plane]
 const uv=high=>axes.map(i=>box[(i>0)===high?'max':'min'][abs(i)-1]*Math.sign(i))
 return {min:uv(false),max:uv(true)}
}

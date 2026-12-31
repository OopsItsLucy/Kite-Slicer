// Read-only geometry derived from G-code line centres, never CAD dimensions.
// A line can have multiple XY projections. End contacts at shared vertices and
// collinear overlaps do not count as a crossing of a wall.
import {STRIDE,attr} from './motion.mjs'

const length=(x,y)=>Math.hypot(x,y)
const finite=Number.isFinite
const step=5

function intersects(a,x,y,X,Y){
 const dx=X-x,dy=Y-y
 const d=dx*a.dy-dy*a.dx
 if(Math.abs(d)<1e-8)return false
 const vx=a.x-x,vy=a.y-y
 const t=(vx*a.dy-vy*a.dx)/d
 const s=(vx*dy-vy*dx)/d
 return t>.0001&&t<.9999&&s>.0001&&s<.9999
}

// Index the same layer's outside wall strokes in narrow horizontal strips.
// Exceeding a work limit makes the figure unavailable, never a partial count.
export function crossingCount(walls,moves,budget){
 if(!moves.length||!walls.length)return 0
 if(budget.remaining<=0)return null
 const lanes=new Map()
 let seen=0,indexed=0,count=0
 for(const [x,y,X,Y] of walls){
  if(!finite(x)||!finite(X))return null
  const first=Math.floor(Math.min(y,Y)/step),last=Math.floor(Math.max(y,Y)/step)
  if(!finite(first)||!finite(last)||Math.abs(first)>1e6||Math.abs(last)>1e6||last-first>2048)return null
  const seg={x,y,dx:X-x,dy:Y-y,min:Math.min(x,X),max:Math.max(x,X),seen:-1}
  for(let n=first;n<=last;n++){
   if(++indexed>250000)return null
   const lane=lanes.get(n)
   if(lane)lane.push(seg)
   else lanes.set(n,[seg])
  }
 }
 for(const [x,y,X,Y] of moves){
  if(!finite(x)||!finite(X))return null
  const lo=Math.min(x,X),hi=Math.max(x,X)
  const first=Math.floor(Math.min(y,Y)/step),last=Math.floor(Math.max(y,Y)/step)
  if(!finite(first)||!finite(last)||Math.abs(first)>1e6||Math.abs(last)>1e6||last-first>2048)return null
  seen++
  scan:for(let n=first;n<=last;n++){
   for(const a of lanes.get(n)||[]){
    if(--budget.remaining<0)return null
    if(a.seen===seen||a.max<=lo||a.min>=hi)continue
    a.seen=seen
    if(intersects(a,x,y,X,Y)){count++;break scan}
   }
  }
 }
 return count
}

function contour(points,width){
 const first=points[0],last=points.at(-1),connection=length(first[0]-last[0],first[1]-last[1])
 if(!finite(width)||width<=0||width>5||connection>Math.max(.15,width*.65)||points.length<4)return null
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity,L=connection
 for(let i=0;i<points.length;i++){
  const [x,y]=points[i]
  minX=Math.min(minX,x);maxX=Math.max(maxX,x)
  minY=Math.min(minY,y);maxY=Math.max(maxY,y)
  if(i)L+=length(x-points[i-1][0],y-points[i-1][1])
 }
 const dx=maxX-minX,dy=maxY-minY
 if(![minX,maxX,minY,maxY,L].every(finite)||Math.min(dx,dy)<.5||L<3)return null
 const cx=(minX+maxX)/2,cy=(minY+maxY)/2
 const mean=(dx+dy)/2
 const circular=points.length>=10&&Math.abs(dx-dy)<Math.max(.12,.025*mean)&&
  Math.abs(L-Math.PI*mean)<Math.max(.3,.03*L)&&
  points.every(([x,y])=>Math.abs(length(x-cx,y-cy)-mean/2)<Math.max(.1,.018*mean))
 return {points,x:first[0],y:first[1],cx,cy,dx,dy,width,L,circular}
}

// A near-complete circular external wall can describe either a post or a bore.
// Require containment by another closed outside wall to keep a post from
// justifying a hole correction. Use the same rule for each half of a comparison.
function contained(candidate,other,budget){
 const {cx:x,cy:y}=candidate
 if(other.dx<=candidate.dx||other.dy<=candidate.dy||
  Math.abs(other.cx-x)*2+candidate.dx>=other.dx||Math.abs(other.cy-y)*2+candidate.dy>=other.dy)return false
 let inside=false
 const p=other.points
 for(let i=0,j=p.length-1;i<p.length;j=i++){
  if(--budget.remaining<0)return false
  const [a,b]=p[i],[c,d]=p[j]
  if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside
 }
 return inside
}
function compact(c){
 const {points,circular,...fields}=c
 return fields
}

// Largest nearly closed external wall per layer. Its first point can serve as
// a start-position witness. It cannot prove the appearance of a printed seam.
export function layerContours(packet,index,slot,holes=false){
 const {chunks,layers,chunkSize}=packet,layer=layers[index]
 if(!layer)return null
 const lines=[]
 let width=0,points=[],work=0,largest=null
 function flush(){
  if(!points.length)return
  const c=contour(points,width/(points.length-1))
  if(c&&(!largest||c.dx*c.dy>largest.dx*largest.dy))largest=c
  if(c&&holes)lines.push(c)
  points=[];width=0
 }
 for(let i=layer.start;i<layer.end;i++){
  const j=Math.floor(i/chunkSize),a=chunks[j],k=(i-j*chunkSize)*STRIDE
  if(a[k+attr.role]!==1||a[k+attr.tool]!==slot-1){flush();continue}
  const x=a[k],y=a[k+1],X=a[k+attr.X],Y=a[k+attr.Y]
  if(![x,y,X,Y].every(finite))return null
  if(points.length&&length(x-points.at(-1)[0],y-points.at(-1)[1])>.03)flush()
  if(!points.length)points.push([x,y])
  points.push([X,Y]);width+=a[k+attr.width]
  if(++work>100000||lines.length>700)return null
 }
 flush()
 if(!largest)return null
 const result=compact(largest)
 if(holes){
  const budget={remaining:2000000}
  result.holes=[]
  for(const item of lines){
   if(!item.circular||item===largest)continue
   const depth=lines.reduce((n,other)=>n+Number(contained(item,other,budget)),0)
   if(depth%2)result.holes.push({...compact(item),diameter:item.L/Math.PI})
   if(budget.remaining<0)return null
  }
 }
 return result
}

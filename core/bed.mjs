// Bed coordinates are in millimetres. Polygon tests include the boundary.
export function within(x,y,poly,tol=.0002){
 let inside=false
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const [ax,ay]=poly[j],[bx,by]=poly[i],dx=bx-ax,dy=by-ay
  if(x>=Math.min(ax,bx)-tol&&x<=Math.max(ax,bx)+tol&&y>=Math.min(ay,by)-tol&&y<=Math.max(ay,by)+tol&&Math.abs((x-ax)*dy-(y-ay)*dx)<=tol*Math.hypot(dx,dy))return true
  if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside
 }
 return inside
}
export function exclusions(e,n){
 let r=[]
 for(const zones of [e.exclusion||[],n>1?e.multiExclusion||[]:[]]){
  if(zones.length<3)continue
  if(zones.length%4===0)for(let i=0;i<zones.length;i+=4)r.push(zones.slice(i,i+4))
  else r.push(zones)
 }
 return r
}
export const corners=({minX:x,minY:y,maxX:X,maxY:Y})=>[[x,y],[X,y],[X,Y],[x,Y]]
export function rect(x,y,w,d){return {minX:x,minY:y,maxX:x+w,maxY:y+d,w,d}}
export function expanded(b,by){
 return rect(b.minX-by,b.minY-by,b.maxX-b.minX+2*by,b.maxY-b.minY+2*by)
}
export const touches=(a,b,tol=0)=>a.minX<=b.maxX+tol&&a.minY<=b.maxY+tol&&a.maxX>=b.minX-tol&&a.maxY>=b.minY-tol
export function box(poly){
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity
 for(let [x,y] of poly){
  minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y)
 }
 return rect(minX,minY,maxX-minX,maxY-minY)
}
function cross(a,b,c){return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])}
export function overlaps(poly,other){
 if(poly.some(([x,y])=>within(x,y,other))||other.some(([x,y])=>within(x,y,poly)))return true
 for(let i=0;i<poly.length;i++)for(let j=0;j<other.length;j++){
  const a=poly[i],b=poly[(i+1)%poly.length],c=other[j],d=other[(j+1)%other.length]
  if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)return true
 }
 return false
}
export function bedCheck(e,n=1){
 const zones=exclusions(e,n).map(poly=>({b:box(poly),poly}))
 function point(x,y,z=0){
  if(x<e.minX-.0002||x>e.maxX+.0002||y<e.minY-.0002||y>e.maxY+.0002||z<-.0002||z>e.H+.0002||(!e.rectangle&&!within(x,y,e.area)))return 'Außerhalb des Bauraums'
  for(let {b,poly} of zones)if(x>=b.minX&&x<=b.maxX&&y>=b.minY&&y<=b.maxY&&within(x,y,poly))return 'Gesperrter Bereich der Druckplatte'
  return ''
 }
 function triangle(p,i){
  for(let {b,poly} of zones){
   if(Math.min(p[i],p[i+3],p[i+6])>b.maxX||Math.max(p[i],p[i+3],p[i+6])<b.minX||Math.min(p[i+1],p[i+4],p[i+7])>b.maxY||Math.max(p[i+1],p[i+4],p[i+7])<b.minY)continue
   if(overlaps([[p[i],p[i+1]],[p[i+3],p[i+4]],[p[i+6],p[i+7]]],poly))return 'Gesperrter Bereich der Druckplatte'
  }
  return ''
 }
 function bounds(b){
  if(b.minX<e.minX-.0002||b.maxX>e.maxX+.0002||b.minY<e.minY-.0002||b.maxY>e.maxY+.0002)return false
  if(!e.rectangle&&corners(b).some(([x,y])=>!within(x,y,e.area)))return false
  return !zones.some(z=>touches(b,z.b)&&overlaps(corners(b),z.poly))
 }
 return {point,triangle,bounds,zones}
}
// Reserve space for side ribs and the brim. MMU type-2 towers can be nearly
// square even when the profile specifies a smaller nominal width.
export function towerSize(e,count,settings={}){
 const width=parseFloat(settings.prime_tower_width)||35
 const mmu=e.system==='MMU'
 const d=mmu?25+14*count:count>4?48+(count-4)*5:47
 return {w:mmu?Math.max(width+9,d):width+8,d}
}
export function towerFits(e,count,t,occupied=[],gap=1){
 if(!t||t[3]<=t[0]||t[4]<=t[1])return true
 const b=rect(t[0],t[1],t[3]-t[0],t[4]-t[1])
 return bedCheck(e,count).bounds(expanded(b,Math.max(.15,e.nozzle*.5||0)))&&!occupied.some(o=>touches(b,o,gap))
}
// Only an explicit manual location is fixed. Prefer a back corner and keep
// clear of reserved strips. A second attempt can exclude an unsuitable site.
export function towerPosition(e,count,{w,d},occupied=[],skip=[]){
 const check=bedCheck(e,count)
 const preferred={x:e.minX+12,y:Math.max(e.minY+12,e.maxY-Math.max(e.multi?65:62,d+15))}
 const free=(x,y)=>{
  if(skip.some(a=>Math.abs(a.x-x)<w*.5&&Math.abs(a.y-y)<d*.5))return false
  const area=rect(x-4,y-4,w,d)
  return check.bounds(expanded(area,1.5))&&!occupied.some(o=>touches(area,o,3))
 }
 if(free(preferred.x,preferred.y))return preferred
 const xs=[e.minX+10,e.maxX-w-2,e.cx-w/2+4]
 const ys=[e.maxY-d-3,e.minY+10,e.cy-d/2+4]
 for(let i=1;i<12;i++){
  xs.push(e.minX+6+(e.W-w-4)*i/12)
  ys.push(e.minY+6+(e.D-d-4)*i/12)
 }
 for(let y of ys)for(let x of xs)if(free(x,y))return {x:+x.toFixed(2),y:+y.toFixed(2)}
 return skip.length?null:preferred
}
export function customBed(e,overrides){
 const size=overrides?.size
 if(!size)return e
 const W=+size.width,D=+size.depth,H=+size.height
 return {...e,W,D,H,minX:0,minY:0,maxX:W,maxY:D,cx:W/2,cy:D/2,area:[[0,0],[W,0],[W,D],[0,D]]}
}
// Bottom-left packing with alternate orientations and a final collision-checked centring step.
// Fixed placements (locked parts, previously reserved tower) are never moved.
export function planBed(e,items,{n=1,gap=5,rotate=true,reserved=[],margin=2}={}){
 const check=bedCheck(e,n)
 const fixed=reserved.map(x=>expanded(x,gap/2))
 const area=check.zones.map(z=>expanded(z.b,margin))
 const arranged=[],remaining=[]
 let rest=items.slice().sort((a,b)=>Math.max(b.w,b.d)-Math.max(a.w,a.d)||b.w*b.d-a.w*a.d)
 const fits=part=>{
  const padded=expanded(part,gap/2)
  return check.bounds(expanded(part,margin))&&!fixed.some(b=>touches(b,padded,-.0001))
 }
 for(let row of rest){
  const blocks=fixed.concat(arranged.map(t=>expanded(t,gap/2)))
  const all=blocks.concat(area)
  const xs=new Set([e.minX+margin]),ys=new Set([e.minY+margin])
  for(let b of all){xs.add(b.maxX+gap/2);ys.add(b.maxY+gap/2)}
  let best=null,score=Infinity
  function evaluate(w,d,turn,x,y){
   if(y+d>e.maxY-margin+.0001||x+w>e.maxX-margin+.0001)return
   const value=Math.max(y+d-e.minY,(x+w-e.minX)*.72)+.15*(x-e.minX)+.22*(y-e.minY)+turn*.1
   if(value>=score)return
   const part=rect(x,y,w,d)
   if(!fits(part)||arranged.some(b=>touches(b,part,gap-.0001)))return
   score=value;best={...part,id:row.id,turn}
  }
  for(const turn of rotate&&Math.abs(row.w-row.d)>.001?[0,1]:[0]){
   const w=turn?row.d:row.w,d=turn?row.w:row.d
   const xx=[...xs,e.cx-w/2],yy=[...ys,e.cy-d/2]
   if(!e.rectangle){
    for(let i=1;i<14;i++){xx.push(e.minX+i*(e.W-w)/14);yy.push(e.minY+i*(e.D-d)/14)}
   }
   for(let y of yy)for(let x of xx)evaluate(w,d,turn,x,y)
   if(!best&&!e.rectangle){
    const step=Math.max(2,Math.min(w,d)/5)
    for(let y=e.minY+margin;y<=e.maxY-margin-d;y+=step)for(let x=e.minX+margin;x<=e.maxX-margin-w;x+=step)evaluate(w,d,turn,x,y)
   }
  }
  if(best)arranged.push(best)
  else remaining.push(row.id)
 }
 if(arranged.length){
  const b=box(arranged.flatMap(corners)),dx=e.cx-(b.minX+b.maxX)/2,dy=e.cy-(b.minY+b.maxY)/2
  for(let [x,y] of [[dx,dy],[dx,0],[0,dy],[dx*.5,dy*.5]]){
   const centered=arranged.map(p=>({...p,...rect(p.minX+x,p.minY+y,p.w,p.d)}))
   if(centered.every(fits))return {arranged:centered,remaining}
  }
 }
 return {arranged,remaining}
}

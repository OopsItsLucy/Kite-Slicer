// Bed coordinates are in millimetres. Polygon tests include the boundary.
import {feedClearance} from './feeds.mjs'
import {cfsClearance} from './tower-clearance.mjs'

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
 for(const zones of [e.exclusion||[],n>1?e.multiExclusion||[]:[],e.keepOut||[]]){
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
 function segment(x,y,X,Y){
  if(point(x,y)||point(X,Y))return true
  for(const z of zones){
   if(Math.min(x,X)>z.b.maxX||Math.max(x,X)<z.b.minX||Math.min(y,Y)>z.b.maxY||Math.max(y,Y)<z.b.minY)continue
   if(overlaps([[x,y],[X,Y]],z.poly))return true
  }
  return false
 }
 return {point,triangle,bounds,segment,zones}
}
// Reserve space for side ribs and the brim. MMU type-2 towers can be nearly
// square even when the profile specifies a smaller nominal width.
export function towerSize(e,count,settings={},activity={}){
 const profile=e.processes?.find(p=>p.name===e.proc)
 const width=parseFloat(settings.prime_tower_width??profile?.prime_tower_width)||35
 const mmu=e.system==='MMU'
 const extra=Math.max(0,(parseFloat(settings.prime_tower_brim_width??profile?.prime_tower_brim_width)||3)-3)
 const edge=count>4?Math.ceil(20.25*Math.sqrt(count))+2:47
 let d=(mmu?25+14*count:edge)+2*extra
 let w=(mmu||count>4?Math.max(width+9,mmu?25+14*count:edge):width+8)+2*extra
 // Fine layers need a larger cross-section for the same purge volume.
 // Expand both axes of a ribbed tower before applying rotation. Keep the
 // normal-layer minimum and still check the actual paths after slicing.
 if(count>1&&(mmu||e.system==='Toolchanger')&&(settings.wipe_tower_wall_type??profile?.wipe_tower_wall_type)!=='rectangle'){
  const h=parseFloat(settings.layer_height??profile?.layer_height)||.2
  const factor=Math.sqrt((mmu ? .16 : .2)/Math.max(.04,Math.min(h,activity.minHeight||Infinity)))
  if(factor>1){
   const side=Math.ceil((mmu?25+14*count:edge)*factor)+2*extra
   w=Math.max(w,side)
   d=Math.max(d,side)
  }
 }
 if(e.v==='Anycubic'&&count>1){
  // The straight-sided tower grows in depth, whereas a ribbed tower
  // distributes the required cross-section along both axes. With thin
  // layers the area consumed by a given purge volume can more than double.
  const h=Math.max(.04,parseFloat(settings.layer_height??profile?.layer_height)||.2)
  const spacing=Math.max(1,(parseFloat(settings.wipe_tower_extra_spacing??profile?.wipe_tower_extra_spacing)||120)/100)
  const minPurge=settings.filament_minimal_purge_on_wipe_tower
  const volume=Math.max(42,parseFloat(settings.prime_volume??profile?.prime_volume)||0,...(Array.isArray(minPurge)?minPurge.map(x=>+x||0):[]))
  const area=volume*count*spacing/h
  const border=12+2*extra
  if((settings.wipe_tower_wall_type??profile?.wipe_tower_wall_type)==='rectangle'){
   d=Math.max(d,Math.ceil(area/Math.max(1,width-1))+border)
  }else{
   const side=Math.ceil(Math.sqrt(area))+border
   w=Math.max(w,side)
   d=Math.max(d,side)
  }
 }
 const r=(parseFloat(settings.wipe_tower_rotation_angle??profile?.wipe_tower_rotation_angle)||0)*Math.PI/180
 const sized=cfsClearance(e,count,settings,profile,activity)??feedClearance(e,count,settings,profile,activity)
 const brim=sized?.brim??4+extra
 if(sized){w=sized.w;d=sized.d}
 if(!r)return {w,d,dx:-brim,dy:-brim}
 // Rotation is about the commanded anchor, not about the centre. This is
 // significant e.g. for the stock Creality Hi's 90 degree tower.
 const s=Math.sin(r),c=Math.cos(r)
 const b=box(corners(rect(-brim,-brim,w,d)).map(([x,y])=>[x*c-y*s,x*s+y*c]))
 return {w:b.w,d:b.d,dx:b.minX,dy:b.minY}
}
export function towerFits(e,count,t,occupied=[],gap=1){
 if(!t||t[3]<=t[0]||t[4]<=t[1])return true
 const b=rect(t[0],t[1],t[3]-t[0],t[4]-t[1])
 return bedCheck(e,count).bounds(expanded(b,Math.max(.15,e.nozzle*.5||0)))&&!occupied.some(o=>touches(b,o,gap))
}
// Only an explicit manual location is fixed. Prefer a back corner and keep
// clear of reserved strips. A second attempt can exclude an unsuitable site.
export function towerPosition(e,count,{w,d,dx=-4,dy=-4},occupied=[],skip=[]){
 const check=bedCheck(e,count)
 const front=e.v==='Snapmaker'&&e.exclusion?.length>=4&&e.exclusion.every(p=>p[1]>e.cy)
 const preferred={x:e.minX+12,y:front?e.minY+22:Math.max(e.minY+12,e.maxY-Math.max(e.multi?65:62,d+15))}
 const command=(x,y)=>({x:+(x-4-dx).toFixed(2),y:+(y-4-dy).toFixed(2)})
 const free=(x,y)=>{
  const pt=command(x,y)
  if(skip.some(a=>Math.abs(a.x-pt.x)<w*.5&&Math.abs(a.y-pt.y)<d*.5))return false
  const area=rect(pt.x+dx,pt.y+dy,w,d)
  return check.bounds(expanded(area,1.5))&&!occupied.some(o=>touches(area,o,3))
 }
 if(free(preferred.x,preferred.y))return command(preferred.x,preferred.y)
 const xs=[e.minX+10,e.maxX-w-2,e.cx-w/2+4,e.minX+6,e.maxX-w+2]
 const ys=[e.maxY-d-3,e.minY+10,e.cy-d/2+4,e.maxY-d+2,e.minY+6]
 for(let i=1;i<12;i++){
  xs.push(e.minX+6+(e.W-w-4)*i/12)
  ys.push(e.minY+6+(e.D-d-4)*i/12)
 }
 for(let y of ys)for(let x of xs)if(free(x,y))return command(x,y)
 if(skip.length)return null
 const pt=command(preferred.x,preferred.y)
 return {...pt,x:Math.min(e.maxX,Math.max(e.minX,pt.x)),y:Math.min(e.maxY,Math.max(e.minY,pt.y))}
}
export function customBed(e,overrides){
 const size=overrides?.size
 const zones=overrides?.keepOut
 if(!size&&!zones?.length&&!overrides?.operation&&overrides?.zOffset==null)return e
 let output={...e}
 const r=v=>Math.round(v*100000)/100000
 if(size){
  const W=+size.width,D=+size.depth,H=+size.height,circle=size.kind==='circle',middle=size.origin==='center'
  const minX=middle?-W/2:0,minY=middle?-D/2:0,maxX=minX+W,maxY=minY+D,cx=minX+W/2,cy=minY+D/2
  const area=circle?Array.from({length:96},(_,i)=>[r(cx+W/2*Math.cos(i*Math.PI/48)),r(cy+D/2*Math.sin(i*Math.PI/48))]):[[minX,minY],[maxX,minY],[maxX,maxY],[minX,maxY]]
  Object.assign(output,{W,D,H,minX,minY,maxX,maxY,cx,cy,area,circle,rectangle:!circle})
 }
 if(zones?.length)output.keepOut=zones.flatMap(z=>corners(rect(z.x,z.y,z.w,z.d)))
 if(overrides?.zOffset!=null)output.offset=overrides.zOffset
 if(overrides?.operation){
  output.operation={...e.operation,...overrides.operation}
  if(overrides.operation.maxTemp)output.maxTemp=overrides.operation.maxTemp
 }
 return output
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

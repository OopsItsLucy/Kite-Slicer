// Planning allowances are independent from the final toolpath. Automatic
// brims, branch supports and minimum skirt length can change during slicing.
import {area,bounds,hull,rotate,translate} from './nest-geometry.mjs'
import {corners,within} from './bed.mjs'

const positive=value=>Math.max(0,parseFloat(value)||0)
const line=(value,nozzle)=>String(value??'').endsWith('%')?positive(value)*nozzle/100:positive(value)
export function allowances(settings={},nozzle=.4,machine={},autoBrim=5){
 const width=Math.max(nozzle,line(settings.initial_layer_line_width,nozzle),line(settings.line_width,nozzle))
 const type=settings.brim_type||'no_brim'
 const automatic=type==='auto_brim'
 const brim=type==='no_brim'?0:(automatic?autoBrim:positive(settings.brim_width))+positive(settings.brim_object_gap)
 const raft=positive(settings.raft_layers)?positive(settings.raft_first_layer_expansion)+positive(settings.raft_expansion):0
 const support=settings.enable_support==='1'
 const supportBase=support&&String(settings.support_type).includes('tree')?positive(settings.tree_support_brim_width):0
 const loops=positive(settings.skirt_loops)
 const skirt=loops?positive(settings.skirt_distance)+loops*width:0
 const sequential=settings.print_sequence==='by object'
 const perItem=settings.skirt_type==='perobject'||sequential
 const pad=Math.max(brim,raft,supportBase)+(perItem?skirt:0)
 const rim=perItem?0:skirt
 const head=sequential?positive(machine.clearanceRadius):0
 const headroom=sequential?Math.min(positive(machine.clearanceRod),positive(machine.clearanceLid)):0
 return {brim,raft,skirt,perItem,automatic,support,variableSkirt:loops>0&&positive(settings.min_skirt_length)>0,pad,rim,sequential,head,headroom}
}
export const edgeGap=(item,options)=>options.margin+item.pad+item.rim
export const itemGap=(a,b,options)=>Math.max(options.gap,a.head||0,b.head||0)+a.pad+b.pad
export const towerGap=(item,options)=>Math.max(2,options.gap,item.head||0)+item.pad
export const separate=(a,b,d)=>a.maxX+d<=b.minX||b.maxX+d<=a.minX||a.maxY+d<=b.minY||b.maxY+d<=a.minY

function pointDistance(ax,ay,p){
 const dx=ax-p.x,dy=ay-p.y
 const t=Math.max(0,Math.min(1,(dx*p.dx+dy*p.dy)/p.length2))
 return (dx-t*p.dx)**2+(dy-t*p.dy)**2
}
function segments(paths){
 const out=[]
 for(const path of paths)for(let i=0,j=path.length-1;i<path.length;j=i++){
  const [x,y]=path[j],[u,v]=path[i],dx=u-x,dy=v-y
  if(dx||dy)out.push({x,y,u,v,dx,dy,length2:dx*dx+dy*dy,minX:Math.min(x,u),maxX:Math.max(x,u),minY:Math.min(y,v),maxY:Math.max(y,v)})
 }
 return out.sort((a,b)=>a.minX-b.minX)
}
function tooClose(a,b,clearance){
 const d=clearance-.00015
 if(d<=0)return false
 const p=a.segments??=segments(a.paths),q=b.segments??=segments(b.paths)
 const r=d*d
 let first=0
 for(const x of p){
  while(first<q.length&&q[first].maxX+d<x.minX)first++
  for(let i=first;i<q.length&&q[i].minX<x.maxX+d;i++){
   const y=q[i]
   if(separate(x,y,d))continue
   if(pointDistance(x.x,x.y,y)<r||pointDistance(x.u,x.v,y)<r||pointDistance(y.x,y.y,x)<r||pointDistance(y.u,y.v,x)<r)return true
  }
 }
 return false
}
const footprint=paths=>({paths,b:bounds(paths)})
export function conflict(kernel,a,b,gap){
 if(separate(a.b,b.b,Math.max(0,gap-.00015)))return false
 // Area catches containment and crossing edges. Check distances independently
 // on the unmodified contour, including the edges of through-holes.
 return area(kernel.intersection(a.paths,b.paths))>1e-6||tooClose(a,b,gap)
}
function contained(kernel,surface,shape,edgeGap,border,zones){
 if(shape.paths.some(p=>p.some(([x,y])=>!within(x,y,surface.border,.00016))))return false
 if(!surface.convex&&area(kernel.difference(shape.paths,[surface.border]))>1e-5)return false
 if(tooClose(shape,border,edgeGap))return false
 return !zones.some(z=>conflict(kernel,shape,z,edgeGap))
}
export function geometryAt(placed){
 const {item,x,y,angle}=placed
 const source=rotate(item.source.paths,angle)
 const paths=translate(source,x,y)
 const exact=footprint(paths)
 const required=item.sequential?footprint([hull(paths.flat())]):exact
 return {exact,required}
}
// A second pass checks the proposed placements against original contours,
// independent of the convex decomposition and cached search regions.
export function checkArrangement(kernel,surface,pages,options){
 const border=footprint([surface.border]),zones=surface.blocked.map(p=>footprint([p]))
 const visited=new Set()
 for(const page of pages){
  const tested=[]
  const tower=page.towerBox?footprint([corners(page.towerBox)]):null
  if(!tower&&page.template?.tower?.enabled&&(page.template.tower.forced||page.forced||page.slots.size>1))return 'Platz für den Spülturm fehlt · '+page.name
  if(tower&&!contained(kernel,surface,tower,0,border,zones))return 'Spülturm außerhalb der freien Druckfläche · '+page.name
  for(const placement of page.placed){
   const {item,x,y,angle}=placement
   const {cx,cy,minZ,maxZ}=item.source
   if(visited.has(item.token))return 'Doppelte Platzierung · '+item.name
   visited.add(item.token)
   if(!Number.isFinite(x+y+angle))return 'Ungültige Position · '+item.name
   if(item.fixed&&(page.id!==item.page||x!==cx||y!==cy||angle!==0))return 'Gesperrtes Teil wurde verschoben · '+item.name
   if(maxZ-minZ>surface.bed.H+.0001||item.fixed&&Math.abs(minZ)>.0001)return 'Bauhöhe oder Auflage prüfen · '+item.name
   if(item.solo&&page.placed.length>1)return 'Kopffreiheit erfordert eine eigene Platte · '+item.name
   const {required}=geometryAt(placement)
   if(!contained(kernel,surface,required,edgeGap(item,options),border,zones))return 'Rand oder Sperrfläche zu nah · '+item.name+' · '+page.name
   if(tower&&!separate(required.b,tower.b,towerGap(item,options)-.00015))return 'Abstand zum Spülturm zu klein · '+item.name
   for(const other of tested){
    if(conflict(kernel,other.required,required,itemGap(other.item,item,options)))return 'Zu wenig Abstand zwischen „'+other.item.name+'“ und „'+item.name+'“ · '+page.name
   }
   tested.push({item,required})
  }
 }
 return ''
}

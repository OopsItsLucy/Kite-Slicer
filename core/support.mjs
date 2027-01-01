// Geometric estimates for existing toolpaths. No machine commands are generated.
// Each extrusion lays down a capsule on a height raster. All queries for one
// layer finish before that layer is written. Signed heights distinguish support
// material. Same-layer bonds, material stiffness and airflow are not modelled.
import {STRIDE} from './motion.mjs'

export const supportKeys=[
 ['Weitere Bahnen','#657792'],
 ['Breite Auflage','#4fc6a6'],
 ['Teilweise Auflage','#ffbd5b'],
 ['Beidseitig verankert','#67b9ff'],
 ['Ohne klare Auflage','#ff5366'],
 ['Auf Stützmaterial','#b197ff'],
 ['Auf dem Bett','#84e3d1'],
 ['Über Brückengrenze','#f88141']
]
export const isSolid=r=>r>0&&r<16&&r!==14||r===19||r===20
const inspect=r=>r===1||r===2||r===3||r===7||r===8||r===9
const clamp=(v,l,h)=>Math.max(l,Math.min(v,h))
const trim=v=>Math.round(v*1000)/1000

// Exact intersections between parallel scan lines and a capsule in pixel space.
function deposit(grid,nx,ny,x,y,X,Y,r,z){
 if(y>Y){let old=x;x=X;X=old;old=y;y=Y;Y=old}
 const dx=X-x,dy=Y-y,len=Math.sqrt(dx*dx+dy*dy)
 const rs=r*r,ax=len?dx*r/len:0,ay=len?dy*r/len:0
 const slope=dy>1e-8?dx/dy:0
 const lo=Math.max(0,Math.ceil(y-r)),hi=Math.min(ny-1,Math.floor(Y+r))
 for(let i=lo;i<=hi;i++){
  const a=i-y,b=i-Y
  let left=Infinity,right=-Infinity
  if(a*a<=rs){
   const f=Math.sqrt(rs-a*a)
   left=x-f;right=x+f
  }
  if(b*b<=rs){
   const f=Math.sqrt(rs-b*b)
   left=Math.min(left,X-f);right=Math.max(right,X+f)
  }
  if(dy>1e-8){
   if(a>=ax&&b<=ax)left=Math.min(left,x-ay+(a-ax)*slope)
   if(a>=-ax&&b<=-ax)right=Math.max(right,x+ay+(a+ax)*slope)
  }
  const u=Math.max(0,Math.ceil(left)),v=Math.min(nx-1,Math.floor(right))
  if(u>v)continue
  let p=i*nx+u,end=i*nx+v
  if(v-u>15&&z>0)grid.fill(z,p,end+1)
  else if(z>0)for(;p<=end;p++)grid[p]=z
  else for(;p<=end;p++)if(grid[p]!==-z)grid[p]=z
 }
}
// Slicers can split a single straight bridge into several G1 commands for
// speed changes. Use the complete strand for its bearing test. Every vertex
// must stay in the same 3 µm corridor, measured from the first point. Travel,
// discontinuities, turns, changed tools, width or height always end a run.
// The second (deposit) pass still uses each original command independently.
function strandEnd(chunks,size,first,last,a,k){
 let end=first
 const x=a[k],y=a[k+1],z=a[k+2],dx=a[k+3]-x,dy=a[k+4]-y
 const length=Math.hypot(dx,dy),eps=.003
 if(!(length>.01)||a[k+5]!==z)return end
 const tx=dx/length,ty=dy/length
 let X=a[k+3],Y=a[k+4],distance=length,low=-eps/length,high=eps/length
 for(let j=first+1;j<last;j++){
  const c=Math.floor(j/size),m=chunks[c],b=(j-c*size)*STRIDE
  if(m[b+6]!==8||m[b+7]!==a[k+7]||m[b+10]!==a[k+10]||m[b+11]!==a[k+11]||
     m[b]!==X||m[b+1]!==Y||m[b+2]!==z||m[b+5]!==z)break
  const u=m[b+3]-x,v=m[b+4]-y,along=u*tx+v*ty
  if(!(along>distance+.001))break
  const slope=(v*tx-u*ty)/along
  if(!(slope>=low&&slope<=high))break
  const projection=(m[b+3]-X)*ty-(m[b+4]-Y)*tx
  if(Math.abs(projection)>.04*(along-distance))break
  low=Math.max(low,slope-eps/along)
  high=Math.min(high,slope+eps/along)
  distance=along
  X=m[b+3];Y=m[b+4]
  end=j
 }
 return end
}

export function supportMap({chunks,chunkSize=65536,segments,layers,stats,opts={}},progress=()=>{},bridge=null){
 if(!layers?.length||!segments||!Number.isInteger(segments)||segments>8000000)throw Error('Keine geeigneten Schichten für die Auflageprüfung.')
 const b=stats?.pathBounds||stats?.objectBounds
 if(!b||!b.every(Number.isFinite)||b[3]-b[0]>5000||b[4]-b[1]>5000)throw Error('Druckbereich zu groß oder unplausibel.')
 const nozzle=clamp(stats.nozzle||.4,.15,2)
 const maxSpan=Number.isFinite(opts.maxSpan)?clamp(opts.maxSpan,0,500):0
 const gap=Number.isFinite(opts.supportGap)?clamp(opts.supportGap,0,2):0
 const w=b[3]-b[0]+10,d=b[4]-b[1]+10
 const cell=Math.max(opts.precise?nozzle/10:nozzle/6,Math.sqrt((w+1)*(d+1)/(opts.precise?2.45e7:1.55e7)))
 const nx=Math.ceil(w/cell)+2,ny=Math.ceil(d/cell)+2
 const gx=b[0]-5,gy=b[1]-5
 if(nx*ny>27500000||nx<1||ny<1)throw Error('Rastergröße prüfen.')
 const grid=new Float32Array(nx*ny)
 const levels=new Uint8Array(segments)
 const totals=Array(supportKeys.length).fill(0)
 const rows=[],suspicious=[]
 let scanned=0,longest=0,longestLoose=0,misses=0,weighted=0,totalWidth=0,unknown=0,skipped=0,previousZ=0,passes=1
 let lastChunk=-1,chunk=null
 const widthLimit=Math.max(2,nozzle*4),tolerance=Math.min(.036,nozzle*.09)
 let cellsVisited=0,looseArea=0,partialArea=0,alignedGap=gap,maxGap=gap
 function near(x,y,dx,dy,distance,depth){
  for(let offset=0;offset<=distance;offset+=cell*.9){
   const ix=Math.round(x+dx*offset/cell),iy=Math.round(y+dy*offset/cell)
   if(ix<0||iy<0||ix>=nx||iy>=ny)continue
   const z=grid[iy*nx+ix]
   if(z>0&&z>=depth||z<0&&-z>=depth-alignedGap)return true
  }
  return false
 }
 for(let layerIndex=0;layerIndex<layers.length;layerIndex++){
  const l=layers[layerIndex],z=l.z
  const amounts=Array(supportKeys.length).fill(0)
  const lineStart=Math.max(0,l.start),lineEnd=Math.min(l.end,segments)
  let primary=null,span=0,loose=0,contact=0,checked=0
  if(!Number.isFinite(z)||z<=0){skipped++;continue}
  const restart=previousZ>z+.03
  if(restart){
   grid.fill(0);passes++
  }
  const first=layerIndex===0||restart&&z<nozzle*1.6
  const keep=(i,code,run,a,x,y,X,Y,role,coverage)=>{
   const level=code===4?4:code===7?3:code===3?2:code===2?1:0
   if(!level||run<=0)return
   if(!primary||level>primary.level||level===primary.level&&run>primary.run){
    primary={index:i,code,level,run:trim(run),x:trim(x+(X-x)*a),y:trim(y+(Y-y)*a),z,role,contact:trim(coverage)}
   }
  }
  for(let phase=0;phase<2;phase++){
   // Capture the previous layer before any same-layer path enters the grid.
   if(phase&&bridge)bridge.finishLayer({grid,nx,ny,gx,gy,cell,layer:layerIndex,z})
   for(let i=lineStart;i<lineEnd;i++){
    const c=Math.floor(i/chunkSize)
    if(c!==lastChunk){chunk=chunks[c];lastChunk=c}
    const k=(i-c*chunkSize)*STRIDE,r=chunk[k+6]
    if(!isSolid(r))continue
    const start=i,x=chunk[k],y=chunk[k+1]
    let X=chunk[k+3],Y=chunk[k+4]
    if(!phase&&!first&&r===8&&i+1<lineEnd){
     i=strandEnd(chunks,chunkSize,i,lineEnd,chunk,k)
     if(i!==start){
      const endChunk=Math.floor(i/chunkSize),last=chunks[endChunk],b=(i-endChunk*chunkSize)*STRIDE
      X=last[b+3];Y=last[b+4]
     }
    }
    const dx=X-x,dy=Y-y,len=Math.sqrt(dx*dx+dy*dy)
    if(!(len>1e-5&&Number.isFinite(len)))continue
    const width=clamp(chunk[k+10]||nozzle,.075,widthLimit)
    const height=clamp(chunk[k+11]||l.height||nozzle*.5,.02,3)
    const px=(x-gx)/cell,py=(y-gy)/cell
    if(phase){
     deposit(grid,nx,ny,px,py,(X-gx)/cell,(Y-gy)/cell,width*.5/cell,r===10||r===11?-z:z)
     continue
    }
    const test=inspect(r)||r===15&&opts.includeUnknown
    if(r===15)unknown+=len
    const level=first?6:test?1:0
    if(!test||first){
     levels[i]=level;amounts[level]+=len
     continue
    }
    const depth=Math.max(.001,z-height-tolerance)
    // On a common Z grid the actual support separation is quantised to
    // complete layers. Never apply this to independent support increments.
    alignedGap=opts.alignedSupport&&gap>0?Math.ceil(gap/height-.001)*height:gap
    if(alignedGap>maxGap)maxGap=alignedGap
    const tx=dx/len,ty=dy/len
    const widthStep=width/7/cell
    const stepX=-ty*widthStep,stepY=tx*widthStep
    // Seven points across each line, at least one sample for a short segment.
    const count=Math.max(1,Math.ceil(len/Math.max(cell*1.34,width*(opts.precise ? .19 : .36))))
    cellsVisited+=count
    if(cellsVisited>2.8e8)throw Error('Zu viele Prüfstellen. Bitte kleinere Platten oder die normale Auflösung verwenden.')
    const ds=len/count,ux=dx/cell/count,uy=dy/cell/count
    let total=0,support=0,weak=0,empty=0,maxEmpty=0,end=0,maxWeak=0,short=0,weakEnd=0
    // Bridge direction experiments inspect every free run of the bridge
    // fill, including multiple spans crossed by one straight extrusion.
    const addGap=bridge&&r===8?(end,steps)=>{
     const span=steps*ds
     if(span<=Math.max(width*.7,cell*2))return
     const u=(end-steps)/count,v=end/count,reach=Math.min(1.3,width*1.8)
     const left=near(px+u*dx/cell,py+u*dy/cell,-tx,-ty,reach,depth)
     const right=near(px+v*dx/cell,py+v*dy/cell,tx,ty,reach,depth)
     bridge.gap({x:x+u*dx,y:y+u*dy,X:x+v*dx,Y:y+v*dy,span,width,depth,gap:alignedGap,left,right})
    }:null
    for(let n=0;n<count;n++){
     let sx=px+(n+.5)*ux-3*stepX,sy=py+(n+.5)*uy-3*stepY
     let covered=0,below=0
     for(let q=0;q<7;q++,sx+=stepX,sy+=stepY){
      const ix=Math.round(sx),iy=Math.round(sy)
      if(ix>=0&&iy>=0&&ix<nx&&iy<ny){
       const value=grid[iy*nx+ix]
       if(value>=depth)covered++
       else if(value<0&&-value>=depth-alignedGap){covered++;below++}
      }
     }
     support+=below;total+=covered
     if(covered===0){
      empty++
      if(empty>maxEmpty){maxEmpty=empty;end=n+1}
     }else{
      if(addGap&&empty)addGap(n,empty)
      empty=0
     }
     if(covered<=3){
      weak++;short++
      if(short>maxWeak){maxWeak=short;weakEnd=n+1}
     }else short=0
    }
    if(addGap&&empty)addGap(count,empty)
    const ratio=total/(count*7),probing=maxEmpty*ds,limited=maxWeak*ds
    const amount=width*len
    scanned+=len;totalWidth+=amount;weighted+=ratio*amount
    checked+=len;contact+=ratio*len
    let status=support>total*.35?5:1
    let run=0,at=.5
    if(probing>Math.max(width*.7,cell*2)){
     const u=(end-maxEmpty)/count,v=end/count
     const reach=Math.min(1.3,width*1.8)
     const left=near(px+u*dx/cell,py+u*dy/cell,-tx,-ty,reach,depth)
     const right=near(px+v*dx/cell,py+v*dy/cell,tx,ty,reach,depth)
     run=probing;at=(u+v)*.5
     if(left&&right){
      status=maxSpan>0&&probing>maxSpan+cell?7:3
      span=Math.max(span,run);longest=Math.max(longest,run)
     }else{
      status=4
      loose=Math.max(loose,run);longestLoose=Math.max(longestLoose,run);misses+=probing
     }
    }else if(limited>width*.65||ratio<.5&&weak>.6*count){
     status=2;run=limited;at=(weakEnd-maxWeak*.5)/count
    }
    if(i===start)levels[i]=status
    else levels.fill(status,start,i+1)
    amounts[status]+=len
    // Length times layer height is an approximate wall projection. Using it
    // to compare resolutions avoids counting thin layers twice as heavily.
    if(status===4||status===7)looseArea+=run*height
    if(status===2)partialArea+=limited*height
    let point=start
    if(i>start&&run>0){
     for(;point<i;point++){
      const seg=Math.floor(point/chunkSize),a=chunks[seg],b=(point-seg*chunkSize)*STRIDE
      if((a[b+3]-x)*tx+(a[b+4]-y)*ty>=at*len)break
     }
    }
    keep(point,status,run,at,x,y,X,Y,r,ratio)
   }
  }
  const row={layer:layerIndex,z,amounts:amounts.map(trim),longest:trim(span),loose:trim(loose),contact:checked?trim(contact/checked):null,point:primary}
  rows.push(row)
  if(primary)suspicious.push(row)
  for(let k=0;k<totals.length;k++)totals[k]+=amounts[k]
  previousZ=z
  if(layerIndex%4===0)progress((layerIndex+1)/layers.length)
 }
 suspicious.sort((a,b)=>b.point.level-a.point.level||b.point.run-a.point.run||a.layer-b.layer)
 const report={totals:totals.map(trim),rows,order:suspicious.map(x=>x.layer),grid:trim(cell),worst:suspicious[0]?.layer??null,
 scanned:trim(scanned),contact:totalWidth?trim(weighted/totalWidth):null,unanchored:trim(misses),longest:trim(longest),longestLoose:trim(longestLoose),
 maxSpan,gap,passes,skipped,unknown:trim(unknown),nozzle,precise:!!opts.precise,includeUnknown:!!opts.includeUnknown,coarse:cell>nozzle*.26}
 report.looseArea=trim(looseArea);report.partialArea=trim(partialArea)
 report.alignedSupport=!!opts.alignedSupport;report.maxGap=trim(maxGap)
 return {levels,report}
}

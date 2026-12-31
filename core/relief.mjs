// Colour reliefs are regular, face-up solids. A stack uses typed plate events
// at real layer heights. A segmented image instead paints its top faces with
// native filament ids. No raw machine instructions are generated here.
import {rgb} from './image-palette.mjs'
import {reliefSize,resampleRelief,reliefTones} from './relief-image.mjs'

const precision=n=>Math.round(n*1e5)/1e5
export const layerTop=(n,{first,layer})=>n<1?0:precision(first+(n-1)*layer)
function integer(v,min,max){return Number.isInteger(v)&&v>=min&&v<=max}
function finite(v,min,max){return Number.isFinite(v)&&v>=min&&v<=max}
function validate(o){
 const {mode,layer,first,base,detail,margin=0,frame,baseSlot,colors,stack,palette,half=1}=o
 if(!['mono','stack','palette'].includes(mode))throw Error('Farbmodus prüfen.')
 if(!finite(layer,.02,1.5)||!finite(first,.02,1.5))throw Error('Schichthöhen prüfen.')
 if(!integer(base,1,160)||!integer(detail,1,320))throw Error('Sockel und Reliefhöhe in ganzen Schichten angeben.')
 if(margin&& !integer(frame,1,base+detail))throw Error('Rahmenhöhe in Schichten prüfen.')
 if(!finite(half,.05,30))throw Error('Halbwertsdicke prüfen.')
 if(!Array.isArray(colors)||!integer(colors.length,1,32)||!integer(baseSlot,1,colors.length))throw Error('Filamentplätze prüfen.')
 for(const color of colors)rgb(color)
 if(mode==='stack'){
  if(!Array.isArray(stack)||!integer(stack.length,2,16)||stack[0].from!==1)throw Error('Eine Folge mit zwei bis 16 Farbabschnitten ab Schicht 1 anlegen.')
  let previous=0
  for(const entry of stack){
   if(!integer(entry.from,previous+1,base+detail))throw Error('Die Startschichten müssen aufsteigend innerhalb des Reliefs liegen.')
   if(o.manual)rgb(entry.color)
   else if(!integer(entry.slot,1,colors.length))throw Error('Filamentplatz der Schichtfolge prüfen.')
   if(!finite(entry.half??half,.05,30))throw Error('Halbwertsdicke der Schichtfolge prüfen.')
   previous=entry.from
  }
 }
 if(mode==='palette'){
  if(!Array.isArray(palette)||!integer(palette.length,1,12))throw Error('Bildfarben prüfen.')
  for(const entry of palette){
   if(!integer(entry.slot,1,colors.length))throw Error('Filament für alle Bildfarben wählen.')
   if(o.perColor&&!finite(entry.height,0,1))throw Error('Höhe der Farbflächen prüfen.')
   rgb(entry.color)
  }
 }
}
export function regularStack(slots,base,detail){
 if(!slots.length)return []
 if(slots.length>base+detail)throw Error('Weniger Farben wählen oder die Schichtzahl erhöhen.')
 const bottom=Math.min(base,base+detail+1-slots.length),span=base+detail-bottom+1
 return slots.map((slot,i)=>({slot,from:i?bottom+Math.floor(span*i/slots.length):1}))
}
// Partition *occupied* image heights into contiguous colour ranges. Each
// segment gets real image samples. A global least-squares fit gives fewer
// empty-looking sections than independent percentile cuts around large peaks.
export function balancedStarts(histogram,count){
 if(!integer(count,2,16)||!histogram||histogram.length>481)throw Error('Anzahl der Farbabschnitte prüfen.')
 const levels=[0],area=[0]
 for(let i=1;i<histogram.length;i++){
  const n=histogram[i]
  if(!integer(n,0,420*420))throw Error('Höhenverteilung prüfen.')
  if(n){levels.push(i);area.push(area.at(-1)+n)}
 }
 const last=levels.length-1
 if(last<count)throw Error('Zu wenige verschiedene Bildhöhen. Weniger Abschnitte oder mehr Reliefschichten wählen.')
 const cost=new Float64Array(last+1).fill(Infinity)
 const path=Array.from({length:count+1},()=>new Uint16Array(last+1))
 const target=area[last]/count
 cost[0]=0
 for(let i=1;i<=count;i++){
  // Descending order lets cost retain the preceding row for k < j.
  for(let j=last-count+i;j>=i;j--){
   let best=Infinity,split=0
   for(let k=i-1;k<j;k++){
    const candidate=cost[k]+(area[j]-area[k]-target)**2
    if(candidate<best){best=candidate;split=k}
   }
   cost[j]=best
   path[i][j]=split
  }
 }
 const starts=[1]
 let j=last
 for(let i=count;i>1;i--){
  j=path[i][j]
  starts[i-1]=Math.ceil((levels[j]+levels[j+1])/2)
 }
 return starts
}
export function reliefSchedule(options,maximum=options.base+options.detail){
 validate(options)
 const {baseSlot,mode,colors,stack,manual,half=1}=options
 const sequence=mode==='stack'?stack.map(entry=>({
  from:entry.from,slot:manual?baseSlot:entry.slot,color:manual?entry.color:colors[entry.slot-1],half:entry.half??half
 })):[{from:1,slot:baseSlot,color:colors[baseSlot-1],half}]
 const segments=sequence.filter(entry=>entry.from<=maximum).map((entry,i)=>({
  ...entry,to:Math.min(maximum,(sequence[i+1]?.from??maximum+1)-1),z:layerTop(entry.from,options)
 }))
 const events=[]
 for(let i=1;i<segments.length;i++){
  const entry=segments[i]
  if(!manual&&entry.slot===segments[i-1].slot)continue
  events.push({type:manual?'pause':'tool',z:entry.z,tool:entry.slot})
 }
 return {segments,events,slot:segments[0].slot}
}

// Deliberately approximate optical model. The user supplies the thickness
// that halves transmitted intensity. A weak tint is estimated from spool RGB.
// It is used for preview and optional tone compensation, never for G-code.
function opticalTable(o,sequence){
 const count=o.base+o.detail
 const light=new Float32Array((count+1)*3),luma=new Float32Array(count+1)
 light.set([1,1,1]);luma[0]=1
 let index=0
 for(let n=1;n<=count;n++){
  if(sequence[index+1]?.from===n)index++
  const item=sequence[index],color=rgb(item.color),peak=Math.max(...color,1)
  const thickness=(n===1?o.first:o.layer)/item.half
  for(let k=0;k<3;k++){
   const tint=.5+.5*color[k]/peak
   light[3*n+k]=light[3*(n-1)+k]*(.5*tint**.55)**thickness
  }
  luma[n]=.2126*light[3*n]+.7152*light[3*n+1]+.0722*light[3*n+2]
 }
 return {light,luma}
}
function compensated(luma,amount,low,high){
 const goal=luma[low]+(luma[high]-luma[low])*amount
 while(high-low>1){
  const mid=(low+high)>>1
  if(luma[mid]>goal)low=mid
  else high=mid
 }
 return Math.abs(luma[low]-goal)<Math.abs(luma[high]-goal)?low:high
}
function heightData(raster,options){
 const {slots,tone}=reliefTones(raster,options)
 const {base,detail,baseSlot,colors,half=1}=options
 const sequence=reliefSchedule(options).segments
 const plate=opticalTable(options,sequence),bySlot=[plate]
 if(options.mode==='palette'){
  for(let i=0;i<colors.length;i++){
   bySlot[i+1]=opticalTable(options,[{from:1,color:colors[baseSlot-1],half},{from:base+1,color:colors[i],half}])
  }
 }
 const levels=new Uint16Array(tone.length),light=new Float32Array(tone.length*3)
 const histogram=new Uint32Array(base+detail+1)
 let min=base+detail,max=0
 for(let i=0;i<tone.length;i++){
  const table=bySlot[slots[i]]??plate
  const n=options.compensate&&!(options.mode==='palette'&&options.perColor)?
   compensated(table.luma,tone[i],base,base+detail):base+Math.round(tone[i]*detail)
  levels[i]=n;histogram[n]++
  min=Math.min(min,n);max=Math.max(max,n)
  light[3*i]=table.light[3*n];light[3*i+1]=table.light[3*n+1];light[3*i+2]=table.light[3*n+2]
 }
 const frameLight=options.frame?Array.from(plate.light.slice(options.frame*3,options.frame*3+3)):[]
 return {levels,slots,light,histogram,min,max,frameLight}
}

function coordinates(total,inside,count,margin,pad){
 const result=new Float64Array(count+2*pad+1)
 for(let i=0;i<=count;i++)result[i+pad]=margin+i*inside/count
 if(pad){
  const bevel=Math.min(margin*.45,inside/count,.6)
  result[0]=0;result[1]=margin-bevel
  result[result.length-2]=total-margin+bevel;result[result.length-1]=total
 }
 return result
}
function makeSolid(size,field,options){
 const {width,depth,margin,innerWidth,innerDepth,cols,rows}=size
 const {baseSlot,mode}=options
 const pad=margin?2:0,N=cols+2*pad,M=rows+2*pad
 const xs=coordinates(width,innerWidth,cols,margin,pad)
 const ys=coordinates(depth,innerDepth,rows,margin,pad)
 const count=4*cols*rows+2*(N*M-cols*rows)+6*(N+M)
 const points=new Float32Array(count*9),faceSlots=mode==='palette'?new Uint8Array(count):null
 const corners=new Float64Array((N+1)*(M+1)),zFrame=layerTop(options.frame||options.base,options)
 const used=new Set()
 let face=0,volume=0
 // Image samples sit at cell centres. Adjacent cells share averaged corners,
 // retaining thin peaks without holes at diagonal height transitions.
 function cell(x,y){return (rows-1-y)*cols+x}
 for(let j=0;j<=M;j++)for(let i=0;i<=N;i++){
  const x=i-pad,y=j-pad
  let sum=0,n=0
  for(let b=y-1;b<=y;b++)for(let a=x-1;a<=x;a++){
   if(a<0||b<0||a>=cols||b>=rows)continue
   sum+=layerTop(field.levels[cell(a,b)],options);n++
  }
  corners[j*(N+1)+i]=n?sum/n:zFrame
 }
 function vertex(x,y){return [xs[x],ys[y],corners[y*(N+1)+x]]}
 function tri(a,b,c,slot=baseSlot,top=true){
  const k=face*9
  points.set(a,k);points.set(b,k+3);points.set(c,k+6)
  if(faceSlots){faceSlots[face]=slot;used.add(slot)}
  if(top)volume+=((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]))*(a[2]+b[2]+c[2])/6
  face++
 }
 for(let j=0;j<M;j++)for(let i=0;i<N;i++){
  const a=vertex(i,j),b=vertex(i+1,j),c=vertex(i+1,j+1),d=vertex(i,j+1)
  if(i<pad||j<pad||i>=N-pad||j>=M-pad){
   tri(a,b,c);tri(a,c,d);continue
  }
  const k=cell(i-pad,j-pad),slot=field.slots[k]
  const p=[(a[0]+c[0])/2,(a[1]+c[1])/2,layerTop(field.levels[k],options)]
  tri(a,b,p,slot);tri(b,c,p,slot);tri(c,d,p,slot);tri(d,a,p,slot)
 }
 const centre=[width*.5,depth*.5,0]
 function wall(a,b){
  const low=[a[0],a[1],0],high=[b[0],b[1],0]
  tri(low,high,b,baseSlot,false);tri(low,b,a,baseSlot,false);tri(centre,high,low,baseSlot,false)
 }
 for(let i=0;i<N;i++){
  wall(vertex(i,0),vertex(i+1,0));wall(vertex(i+1,M),vertex(i,M))
 }
 for(let j=0;j<M;j++){
  wall(vertex(N,j),vertex(N,j+1));wall(vertex(0,j+1),vertex(0,j))
 }
 if(face!==count)throw Error('Geometrie des Reliefs ist unvollständig.')
 return {points,faceSlots,volume,used:[...used].sort((a,b)=>a-b)}
}

export function buildRelief(image,options){
 validate(options)
 const size=reliefSize(image,options)
 const raster=resampleRelief(image,options,size)
 const field=heightData(raster,options)
 const maximum=options.margin?Math.max(field.max,options.frame):field.max
 const minimum=options.margin?Math.min(field.min,options.frame):field.min
 const plan=reliefSchedule(options,maximum)
 const solid=makeSolid(size,field,options)
 if(!solid.faceSlots)solid.used=[...new Set(plan.segments.map(item=>item.slot))]
 return {
  ...size,...plan,...solid,raster,levels:field.levels,light:field.light,histogram:field.histogram,frameLight:field.frameLight,
  maximum,minimum,height:layerTop(maximum,options),thin:layerTop(minimum,options)
 }
}
export function reliefPaint(result){
 const color={}
 if(result.faceSlots)for(let f=0;f<result.faceSlots.length;f++){
  const n=result.faceSlots[f]
  if(n!==result.slot)color[f]=n
 }
 return {color,support:{},seam:{}}
}

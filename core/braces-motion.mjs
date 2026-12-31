import {parseMotion,STRIDE} from './motion.mjs'
import {supportMap} from './support.mjs'
import {braceHead,braceSettings} from './braces-profile.mjs'

const clamp=(v,l,h)=>Math.max(l,Math.min(v,h))
const trim=v=>Math.round(v*100000)/100000
export const deposition=r=>r>=1&&r<=9||r===15||r===19||r===20
export const elevated=level=>level===3||level===4||level===7

export function readLayer(motion,index,roles=deposition){
 const {layers,chunks,chunkSize=65536}=motion
 const layer=layers[index]
 if(!layer)return []
 const lines=[]
 for(let i=layer.start;i<layer.end;i++){
  const src=chunks[Math.floor(i/chunkSize)],k=i%chunkSize*STRIDE
  const role=src[k+6]
  if(!roles(role)||!(src[k+9]>0))continue
  const x=src[k],y=src[k+1],X=src[k+3],Y=src[k+4]
  const dx=X-x,dy=Y-y,length=Math.hypot(dx,dy)
  if(length<.00001||!Number.isFinite(length))continue
  const width=src[k+10]||motion.stats.nozzle||.4
  lines.push({i,role,x,y,X,Y,dx,dy,length,width,z:src[k+2],Z:src[k+5],height:src[k+11]||layer.height,
   tool:src[k+7],level:motion.levels?.[i]})
 }
 return lines
}
export function lineDistance(q,s){
 const dx=q.x-s.x,dy=q.y-s.y
 const t=clamp((dx*s.dx+dy*s.dy)/(s.length*s.length),0,1)
 return Math.hypot(dx-t*s.dx,dy-t*s.dy)
}
export function lineSegment(x,y,X,Y,width=0){
 const dx=X-x,dy=Y-y
 return {x,y,X,Y,dx,dy,width,length:Math.hypot(dx,dy)}
}
export function segmentDistance(a,b){
 if(a.length<1e-8)return b.length<1e-8?Math.hypot(a.x-b.x,a.y-b.y):lineDistance(a,b)
 if(b.length<1e-8)return lineDistance(b,a)
 const den=a.dx*b.dy-a.dy*b.dx
 if(Math.abs(den)>1e-12){
  const u=b.x-a.x,v=b.y-a.y
  const t=(u*b.dy-v*b.dx)/den,r=(u*a.dy-v*a.dx)/den
  if(t>=0&&t<=1&&r>=0&&r<=1)return 0
 }
 return Math.min(lineDistance(a,b),lineDistance(b,a),
  lineDistance({x:a.X,y:a.Y},b),lineDistance({x:b.X,y:b.Y},a))
}
export function headAxis(tip){
 const {x,y,head}=tip
 const angle=head.turn*Math.PI/180
 const dx=(head.half-head.r)*Math.cos(angle),dy=(head.half-head.r)*Math.sin(angle)
 return lineSegment(x-dx,y-dy,x+dx,y+dy,head.r*2)
}
export function motionInput(source,settings){
 const m=typeof source==='string'?parseMotion(source):source
 if(!m?.layers?.length||!m?.segments||m.layers.length<4||!m.stats?.firstPrint)
  throw Error('Keine geeigneten Extrusionsbahnen gefunden.')
 if(m.segments>2600000||m.layers.length>7200)throw Error('Für den Probeschnitt ein kleineres Bauteil auswählen.')
 if(settings){
  let z=0
  for(const [i,l] of m.layers.entries()){
   const h=i?settings.layer:settings.first
   if(!Number.isFinite(l.z)||l.z<=z||Math.abs(l.z-z-h)>.012)
    throw Error('Die Druckbahnen weichen von der festen Schichthöhe ab. Druckprofil prüfen.')
   z=l.z
  }
 }
 return m
}

export function analyseMotion(motion,settings,automatic=false){
 const opts={maxSpan:20,precise:false,supportGap:settings.gap*settings.layer,
  alignedSupport:true,includeUnknown:false}
 const {report,levels}=supportMap({...motion,opts})
 if(!report.scanned||report.passes!==1)throw Error('Keine durchgehende Schichtfolge für den Vergleich gefunden.')
 const stats=motion.stats
 const summary={
  seconds:stats.seconds,grams:stats.total,filament:stats.used,layers:motion.layers.length,
  longest:report.longest,longestLoose:report.longestLoose,loose:report.unanchored,
  unsupported:report.looseArea,contact:report.contact,maxSpan:report.maxSpan,grid:report.grid,
  automatic,strokes:report.totals.reduce((a,b)=>a+b,0)
 }
 return {report,summary,levels}
}
export function referenceMotion(source,values={}){
 const settings=braceSettings(values)
 const motion=motionInput(source,settings)
 return {...motion,...analyseMotion(motion,settings),settings}
}

function localAlignment(line){
 let turn=Math.atan2(line.dy,line.dx)*180/Math.PI+90
 while(turn>90)turn-=180
 while(turn<=-90)turn+=180
 return trim(turn)
}
export function contactLayer(reference,point,hit,values=reference.settings){
 const settings=braceSettings(values),{line,layer,first,gap}=settings
 const {layers}=reference
 const z=hit.position[2]
 const expected=Math.round((z-first)/layer)+1
 let best=null
 for(let k=Math.max(1,expected-2);k<=Math.min(layers.length-1,expected+2);k++){
  const bottom=layers[k-1].z
  const error=Math.abs(bottom-z)
  if(error>layer*1.52+.002)continue
  for(const s of readLayer(reference,k)){
   const d=lineDistance(point,s)
   if(d>Math.max(.88*line,s.width*.74))continue
   const score=error*2+d*.8+(elevated(s.level)?0:.3*line)+(s.role===8?-.02:0)
   if(!best||score<best.score)best={index:k,segment:s,score}
  }
 }
 if(!best)throw Error('An diesem Punkt liegt keine passende Unterseitenbahn. Etwas weiter innen wählen.')
 const n=hit.normal
 const slope=Math.hypot(n[0],n[1])/Math.max(.05,-n[2])
 const contour=point.shape==='bridge'&&point.turn==null&&slope*line>layer*.1
 const head=braceHead(point,settings,localAlignment(contour?{dx:n[0],dy:n[1]}:best.segment))
 const turn=head.turn*Math.PI/180
 const follows=head.shape==='bridge'&&Math.abs(n[0]*Math.cos(turn)+n[1]*Math.sin(turn))<.001
 const nominal=head.r
 let trace=headAxis({...point,head})
 const reach=Math.min(80,Math.ceil((head.half*slope+.01)/layer)+2)
 // A horizontal landing pad has to clear the low edge of an inclined
 // underside. Look down the native layer stack, not just at the centre.
 let target=best.index,segment=best.segment
 for(let k=Math.max(1,target-reach);k<target;k++){
  if(layers[k-1].z<z-slope*head.half-layer*.72-.002)continue
  let distance=Infinity,nearest=null
  for(const s of readLayer(reference,k)){
   const d=segmentDistance(s,trace)-s.width/2
   if(d<distance){distance=d;nearest=s}
  }
  if(!nearest||distance>head.r-.02*line)continue
  // Avoid choosing the top layer from a sliver of overlap on a ramp.
  // A small reduction across the contour keeps the full bar length.
  const narrow=distance-line*.14
  if(slope>.02&&(head.shape==='pad'||follows)&&narrow>settings.neck*.5+.16*line&&nominal-narrow<line*.42){
   head.r=trim(narrow)
   if(head.shape==='pad')head.half=head.r
   trace=headAxis({...point,head})
   continue
  }
  target=k;segment=nearest;break
 }
 const top=target-gap-1
 if(top<3)throw Error('Unter dieser Bahn ist zu wenig Platz für eine Stütze.')
 const topZ=layers[top].z,below=layers[target-1].z
 const clearance=below-topZ
 if(!(clearance>.02&&Math.abs(clearance-gap*layer)<.015))throw Error('Der Luftspalt liegt außerhalb der Schichtfolge.')
 const {x,y,id}=point
 return {id,x,y,surface:z,normal:hit.normal,model:hit.model,head,
  top,target,topZ,targetZ:layers[target].z,bottomZ:below,gap:trim(clearance),
  delta:trim(z-topZ),lowered:best.index-target,angle:localAlignment(segment),contour,reduced:trim((nominal-head.r)*2),
  role:segment.role,tool:segment.tool,seed:segment.i,level:segment.level}
}

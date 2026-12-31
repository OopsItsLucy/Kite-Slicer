// Read-only evidence from a second native slice. No coordinates, roles or
// commands in the printable job are altered. Only the copy passed to the
// projection raster distinguishes the breakaway bodies as support.
import {STRIDE} from './motion.mjs'
import {motionInput,readLayer,segmentDistance,headAxis,analyseMotion,deposition} from './braces-motion.mjs'
import {insideSection,sectionsAt} from './braces-shapes.mjs'

const lengthOf=lines=>lines.reduce((n,s)=>n+s.length,0)
const onlyXY=lines=>new Float32Array(lines.flatMap(s=>[s.x,s.y,s.X,s.Y,s.width]))
const round=v=>Math.round(v*1000)/1000
const touches=(a,b,factor)=>{
 const d=(a.width+b.width)*.5*factor
 if(Math.min(a.x,a.X)>Math.max(b.x,b.X)+d||Math.max(a.x,a.X)<Math.min(b.x,b.X)-d||
    Math.min(a.y,a.Y)>Math.max(b.y,b.Y)+d||Math.max(a.y,a.Y)<Math.min(b.y,b.Y)-d)return false
 return segmentDistance(a,b)<d
}
const overlaps=(strokes,other,factor)=>strokes.some(s=>other.some(b=>touches(s,b,factor)))
const near=(s,box,pad)=>Math.min(s.x,s.X)<=box.maxX+pad&&Math.max(s.x,s.X)>=box.minX-pad&&
 Math.min(s.y,s.Y)<=box.maxY+pad&&Math.max(s.y,s.Y)>=box.minY-pad
const local=(s,box)=>near(s,box,s.width*.5)

function grounded(current,before,line){
 // New islands must reach the preceding layer. Same-layer strokes can
 // continue from that anchored perimeter, including short gap-fill moves.
 const anchors=[],rest=[]
 for(const s of current){
  if(before.some(t=>touches(s,t,.89)))anchors.push(s)
  else rest.push(s)
 }
 if(!anchors.length)return false
 for(let k=0;k<anchors.length&&rest.length;k++){
  const a=anchors[k]
  for(let i=rest.length-1;i>=0;i--){
   if(touches(a,rest[i],1.13))anchors.push(rest.splice(i,1)[0])
  }
 }
 return lengthOf(rest)<line*.45
}

function tagPrinted(motion,layout){
 const {trees,tips,settings}=layout,{line}=settings
 if(!trees.length||!tips.length)throw Error('Zuerst mindestens einen Kontakt setzen.')
 const chunks=motion.chunks.slice(),changed=new Set()
 const mark=index=>{
  const n=motion.chunkSize||65536,c=Math.floor(index/n)
  if(!changed.has(c)){chunks[c]=chunks[c].slice();changed.add(c)}
  chunks[c][index%n*STRIDE+6]=10
 }
 const last=Math.max(...tips.map(t=>t.target))
 const caps=new Map(),progress=new Map(),prior=new Map()
 let paths=0,strokes=0,checked=0
 for(let i=0;i<=last;i++){
  const layer=motion.layers[i]
  if(!layer)throw Error('Im Vergleich fehlen Schichten der Unterseite.')
  const middle=(layer.z+(motion.layers[i-1]?.z||0))*.5
  const lines=readLayer(motion,i,r=>deposition(r)||r>=10&&r<=13)
  const owners=new Map()
  for(const tree of trees){
   const parts=sectionsAt(tree,middle)
   if(!parts.length)continue
   const captured=parts.map(()=>[]),all=[],others=[]
   for(const s of lines){
    if(!near(s,tree.bounds,s.width+line))continue
    // Prime-tower, skirt or engine support paths must never stand in for
    // a missing printed stem, even if they cross its expected section.
    if(!deposition(s.role)){others.push(s);continue}
    const x=(s.x+s.X)/2,y=(s.y+s.Y)/2
    let present=false
    for(const [j,part] of parts.entries())if(insideSection(part,x,y,line*.14)){
     captured[j].push(s);present=true
    }
    if(!present){others.push(s);continue}
    if(Math.max(Math.abs(s.z-layer.z),Math.abs(s.Z-layer.z))>.012)
     throw Error('Schicht '+(i+1)+' · Stamm '+tree.id+' verlässt die vorgesehene Druckhöhe.')
    const at=(x,y)=>parts.some(p=>insideSection(p,x,y,line*.32))
    if(!at(s.x,s.y)||!at(s.X,s.Y))throw Error('Schicht '+(i+1)+' · Bahn am Stamm '+tree.id+' lässt sich nicht sicher vom Modell trennen.')
    if(owners.has(s.i))throw Error('Schicht '+(i+1)+' · Die Stammprofile überlappen.')
    owners.set(s.i,tree.id);all.push(s);mark(s.i)
   }
   for(const [j,part] of parts.entries()){
    if(lengthOf(captured[j])<line*.95)
     throw Error('Schicht '+(i+1)+' · '+(part.contact?'Ast '+part.contact:'Stamm '+tree.id)+' hat keine tragende Druckbahn. Breiter anlegen.')
    if(part.contact!=null){
     const t=tree.tips.find(t=>t.id===part.contact)
     if(i===t.top)caps.set(t.id,captured[j])
    }
   }
   if(i>0&&!grounded(all,prior.get(tree.id)||[],line))
    throw Error('Schicht '+(i+1)+' · Stamm '+tree.id+' hat eine unverbundene Insel. Fuß näher heranziehen oder Stamm verbreitern.')
   if(overlaps(all,others,.96))
    throw Error('Schicht '+(i+1)+' · Modell- und Stammwege liegen zu dicht zusammen. Fuß oder Kontakt versetzen.')
   prior.set(tree.id,all)
   progress.set(tree.id,(progress.get(tree.id)||0)+1)
   paths+=all.length;strokes+=lengthOf(all);checked++
  }
  for(const t of tips){
   if(i<=t.top||i>=t.target)continue
   const cap=caps.get(t.id)
   if(!cap?.length)throw Error('Auflage '+t.id+' fehlt in der letzten Schicht.')
   if(overlaps(cap,lines,.94))
    throw Error('Punkt '+t.id+' · Der Luftspalt enthält eine Druckbahn. Kleinere Auflage oder anderen Kontakt wählen.')
  }
 }
 return {motion:{...motion,chunks},caps,paths,strokes:round(strokes),checked,progress}
}

// Form the union of deposited capsules on a local raster. Count overlap
// once even at seams. Coordinates stay in the machine frame throughout.
function raster(box,step){
 const {minX,minY}=box
 const w=Math.ceil((box.maxX-minX)/step),h=Math.ceil((box.maxY-minY)/step)
 if(!(w*h>0)||w*h>1500000)throw Error('Auflage für die Detailprüfung verkleinern.')
 function cover(strokes){
  const grid=new Uint8Array(w*h)
  for(const s of strokes){
   const r=.5*s.width
   const i0=Math.max(0,Math.floor((Math.min(s.x,s.X)-r-minX)/step)),i1=Math.min(w,Math.ceil((Math.max(s.x,s.X)+r-minX)/step))
   const j0=Math.max(0,Math.floor((Math.min(s.y,s.Y)-r-minY)/step)),j1=Math.min(h,Math.ceil((Math.max(s.y,s.Y)+r-minY)/step))
   for(let j=j0;j<j1;j++){
    const y=minY+(j+.5)*step-s.y
    for(let i=i0;i<i1;i++){
     if(grid[j*w+i])continue
     const x=minX+(i+.5)*step-s.x
     const t=Math.max(0,Math.min(1,(x*s.dx+y*s.dy)/(s.length*s.length)))
     if((x-t*s.dx)**2+(y-t*s.dy)**2<=r*r)grid[j*w+i]=1
    }
   }
  }
  return grid
 }
 return {cover,w,h,step}
}

function localProof(t,cap,reference,candidate,settings){
 const {line}=settings
 const {x,y,head}=t,axis=headAxis(t)
 const radius=head.half+line*4
 const box={minX:x-radius,maxX:x+radius,minY:y-radius,maxY:y+radius}
 const clipped=(m,i)=>readLayer(m,i).filter(s=>local(s,box))
 const before=clipped(reference,t.target),previous=clipped(reference,t.target-1)
 const model=clipped(candidate,t.target),lower=clipped(candidate,t.target-1)
 const d=head.r+line
 const region={minX:Math.min(axis.x,axis.X)-d,maxX:Math.max(axis.x,axis.X)+d,
  minY:Math.min(axis.y,axis.Y)-d,maxY:Math.max(axis.y,axis.Y)+d}
 const step=Math.max(.035,line/7),grid=raster(region,step)
 const top=grid.cover(cap),raw=grid.cover(before),now=grid.cover(model)
 const old=grid.cover(previous),base=grid.cover(lower)
 let hit=0,area=0
 const spans=[]
 for(let row=0;row<grid.h;row++){
  let start=-1
  for(let col=0;col<=grid.w;col++){
   const k=row*grid.w+col
   const printed=col<grid.w&&top[k]
   if(printed)area++
   if(printed&&now[k]&&raw[k]&&!old[k]&&!base[k]){
    hit++
    if(start===-1)start=col
   }else if(start!==-1){
    spans.push(region.minX+start*step,region.minY+row*step,(col-start)*step)
    start=-1
   }
  }
 }
 const gained=hit*step*step,total=area*step*step
 const expected=Math.PI*head.r**2+(head.half-head.r)*4*head.r
 const angle=head.turn*Math.PI/180,u=Math.cos(angle),v=Math.sin(angle)
 let low=Infinity,high=-Infinity
 for(const s of cap){
  const a=(s.x-x)*u+(s.y-y)*v,b=(s.X-x)*u+(s.Y-y)*v
  low=Math.min(low,Math.min(a,b)-s.width/2)
  high=Math.max(high,Math.max(a,b)+s.width/2)
 }
 if(total<expected*.7||Math.min(-low,high)<head.half-line*.85)
  throw Error('Punkt '+t.id+' · Die letzte Auflage ist lückenhaft. Kopf verbreitern.')
 if(gained<Math.max(.025,line*line*.88))
  throw Error('Punkt '+t.id+' bietet kaum zusätzliche Bahnauflage. Freiere Unterseite wählen.')
 const spacing=candidate.layers[t.target-1].z-candidate.layers[t.top].z
 if(Math.abs(spacing-t.gap)>.012)throw Error('Punkt '+t.id+' · Luftspalt stimmt nicht mit dem G-Code überein.')
 for(const s of model){
  if(!cap.some(c=>touches(s,c,.96)))continue
  const underside=Math.min(s.z,s.Z)-s.height
  if(!Number.isFinite(underside)||underside-t.topZ<t.gap-.025)
   throw Error('Punkt '+t.id+' · Die Bahndicke verkleinert den Luftspalt. Brückeneinstellungen prüfen.')
 }
 const trace={box,model:onlyXY(model),lower:onlyXY(lower),before:onlyXY(before),cap:onlyXY(cap),
  gain:new Float32Array(spans),step}
 return {id:t.id,step:round(step),area:round(gained),total:round(total),ratio:round(gained/total),
  top:t.top,target:t.target,gap:round(spacing),paths:cap.length,strokes:round(lengthOf(cap)),trace}
}

export function proveBraces(source,reference,layout){
 const {settings,tips}=layout
 const candidate=motionInput(source,settings)
 if(candidate.layers.length!==reference.layers.length||
    candidate.layers.some((l,i)=>Math.abs(l.z-reference.layers[i].z)>.012))
  throw Error('Die Schichtfolgen stimmen nicht überein. Prozess und Modellposition prüfen.')
 const work=tagPrinted(candidate,layout)
 const checks=tips.map(t=>localProof(t,work.caps.get(t.id),reference,work.motion,settings))
 const {summary}=analyseMotion(work.motion,settings)
 if(![summary.grams,reference.summary.grams].every(v=>Number.isFinite(v)&&v>0))
  throw Error('Die Engine liefert keine belastbare Materialmenge.')
 const area=round(checks.reduce((sum,c)=>sum+c.area,0))
 const result={...summary,area,extra:round(summary.grams-reference.summary.grams),
  deltaLoose:round(reference.summary.loose-summary.loose),
  deltaSpan:round(reference.summary.longest-summary.longest)}
 return {summary:result,checks,paths:work.paths,strokes:work.strokes,checked:work.checked,
  layers:Object.fromEntries(work.progress)}
}

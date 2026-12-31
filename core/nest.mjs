// Plate nesting operates only on the XY projection. Each assembly is rigid.
// A worker may try several orders without changing the open document.
import {geometry,workSurface,area,hull,signature,translate,fittingRegion} from './nest-geometry.mjs'
import {edgeGap,itemGap,towerGap,checkArrangement,geometryAt,separate} from './nest-clearance.mjs'
import {box,corners,rect,towerPosition,bedCheck,expanded} from './bed.mjs'

const round=value=>Math.round(value*1e5)/1e5
const snap=value=>{
 const thousandth=Math.round(value*1000)/1000
 return Math.abs(value-thousandth)<.000045?thousandth:round(value)
}
const constrain=(value,lo,hi)=>Math.max(lo,Math.min(hi,value))
const asNumber=(value,min,max,label,whole=false)=>{
 if(!Number.isFinite(value)||value<min||value>max||whole&&!Number.isInteger(value))throw Error(label+' · zulässig '+min+' bis '+max)
 return value
}
function optionsOf(raw={}){
 const group=raw.group||'none'
 if(!['none','material','color'].includes(group))throw Error('Gruppierung prüfen.')
 const step=asNumber(raw.step??45,0,180,'Winkelschritt')
 if(step>0&&step<1)throw Error('Bitte mindestens 1° als Winkelschritt angeben.')
 return {
  step,group,align:!!raw.align,center:raw.center!==false,
  gap:asNumber(raw.gap??5,0,150,'Abstand'),margin:asNumber(raw.margin??2,0,150,'Rand'),
  copies:asNumber(raw.copies??1,1,1000,'Sätze',true),
  limit:asNumber(raw.limit??200,1,200,'Plattenzahl',true),
  passes:asNumber(raw.passes??2,1,3,'Suchdurchläufe',true)
 }
}
function angles(paths,options){
 const values=new Set([0])
 if(options.step>0)for(let i=1;i*options.step<360-.00001;i++)values.add(round(i*options.step))
 if(options.align){
  const outer=hull(paths.flat()),edges=[]
  for(let i=0,j=outer.length-1;i<outer.length;j=i++){
   const dx=outer[i][0]-outer[j][0],dy=outer[i][1]-outer[j][1]
   if(dx||dy)edges.push({length:dx*dx+dy*dy,angle:round((360-Math.atan2(dy,dx)*180/Math.PI)%90)})
  }
  // Principal directions are independent of the chosen increment. An imported
  // rectangle at 37 degrees should also benefit from axis alignment.
  for(const {angle} of edges.sort((a,b)=>b.length-a.length).slice(0,6)){
   for(let j=0;j<4;j++)values.add(round((angle+j*90)%360))
  }
 }
 return [...values]
}
function footprintKey(item,mode){
 const values=mode==='color'?item.slots:mode==='material'?item.materials:[]
 return JSON.stringify([...new Set(values||[])].sort())
}
function targetPage(template,id=template.id,name=template.name){
 const volumes=id===template.id?(template.reserved||0):0
 return {id,name,template,family:template.family,placed:[],space:new Map(),used:0,towerBox:null,tower:null,forced:false,limits:null,slots:new Set(),volumes,faces:0}
}
// Archive and slicing limits also apply to series that fit geometrically.
// Disabled objects remain on their source plate. Printable modifiers count
// toward the slicing budget even though they have no independent footprint.
const fitsBudget=(page,item={})=>page.volumes+(item.volumes||0)<=2000&&page.faces+(item.faces||0)<=2200000
const occupied=page=>page.placed.length||page.volumes
function attach(page,placement,tower=null){
 const {item,shape,x,y}=placement
 page.placed.push(placement)
 page.used+=item.source.area
 page.volumes+=item.volumes
 page.faces+=item.faces
 page.forced||=item.forced
 for(let slot of item.slots)page.slots.add(slot)
 const b=shape.limits
 const footprint=rect(x+b.minX,y+b.minY,b.w,b.d)
 page.limits=page.limits?box([...corners(page.limits),...corners(footprint)]):footprint
 if(tower){page.tower=tower.point;page.towerBox=tower.box}
}
function touchingBoxes(placed){
 const boxes=placed.map(({x,y,shape})=>{
  const b=shape.limits
  return rect(x+b.minX,y+b.minY,b.w,b.d)
 }).sort((a,b)=>a.minX-b.minX)
 for(let i=0;i<boxes.length;i++){
  const a=boxes[i]
  for(let j=i+1;j<boxes.length&&boxes[j].minX<a.maxX;j++){
   const b=boxes[j]
   if(b.maxY>a.minY&&b.minY<a.maxY)return true
  }
 }
 return false
}
function diagram(kernel,surface,pages,before=false){
 const rows=[]
 for(const page of pages){
  if(!page.placed.length)continue
  let used=page.used
  if(before){
   const paths=page.placed.flatMap(p=>geometryAt(p).exact.paths)
   used=area(kernel.intersection(kernel.join(paths),surface.usable))
  }
  const towerArea=page.towerBox?area(kernel.intersection([corners(page.towerBox)],surface.usable)):0
  const available=Math.max(0,surface.area-towerArea)
  rows.push({id:page.id,template:page.template.id,name:page.name,used,available,bedArea:surface.area,slots:[...page.slots].sort((a,b)=>a-b),
   tower:page.tower,towerBox:page.towerBox,needsProof:!before&&touchingBoxes(page.placed),
   placed:page.placed.map(({item,x,y,angle})=>({id:item.id,copy:item.copy,x,y,angle,fixed:item.fixed}))})
 }
 const used=rows.reduce((v,p)=>v+p.used,0),available=rows.reduce((v,p)=>v+p.available,0)
 // Compare the same physical area before and after. Removing a tower must
 // never appear to decrease the percentage occupied by unchanged parts.
 const bedArea=surface.area*rows.length
 return {pages:rows,count:rows.length,groups:rows.reduce((v,p)=>v+p.placed.length,0),used,available,bedArea,towers:rows.filter(p=>p.towerBox).length,
  percentage:bedArea?100*used/bedArea:0,mixed:rows.filter(p=>p.slots.length>1).length}
}
function fitScore(limits,x,y,shape,bed,axis,angle){
 const b=shape.limits
 const top=y+b.maxY-bed.minY,right=x+b.maxX-bed.minX
 const wide=limits?Math.max(limits.maxX,x+b.maxX)-Math.min(limits.minX,x+b.minX):b.w
 const high=limits?Math.max(limits.maxY,y+b.maxY)-Math.min(limits.minY,y+b.minY):b.d
 const envelope=wide*high/(bed.W*bed.D)
 const turn=Math.min(angle,360-angle)*.00000008
 // A low shelf wins the first pass. The second balances both axes so
 // a staggered row of cylinders cannot waste the far corner of a bed.
 if(axis===1)return right/bed.W+top/bed.D*.63+envelope*.1+turn
 if(axis===2)return Math.max(right/bed.W,top/bed.D)+(right/bed.W+top/bed.D)*.38+envelope*.16+turn
 return top/bed.D+right/bed.W*.13+envelope*.08+turn
}
const groupMismatch=(page,item)=>page.placed.length&&page.placed.some(p=>p.item.group!==item.group)
const giveRoom=gap=>Math.max(0,gap-.000035)
function table(kernel,surface,toolCount,options){
 const {bed}=surface
 const obstacles=surface.obstacles.map(p=>kernel.shape(p))
 const beds=new Map(),checks=bedCheck(bed,toolCount)
 const available=(shape,edge)=>{
  const key=shape.uid+':'+edge
  if(beds.has(key))return beds.get(key)
  let region=fittingRegion(surface,shape,edge)
  for(const block of obstacles){
   if(!region.length)break
   region=kernel.difference(region,kernel.forbidden(block,shape,giveRoom(edge)))
  }
  beds.set(key,region)
  return region
 }
 function towerFor(page,item=null,before=false,finalize=false){
  const spec=page.template.tower
  if(!spec?.enabled)return null
  const previous=page.towerBox?{point:page.tower,box:page.towerBox}:null
  const slots=new Set([...page.slots,...(item?.slots||[])])
  if(slots.size<2&&!spec.forced&&!page.forced&&!item?.forced)return finalize?null:previous
  const size=spec.sizes?.[[...slots].sort((a,b)=>a-b).join(',')]||spec.size
  const {w,d,dx,dy}=size
  if(previous&&!finalize&&w<=previous.box.w+.00001&&d<=previous.box.d+.00001)return previous
  function candidate(point){
   if(!point||!Number.isFinite(point.x+point.y+w+d+dx+dy)||w<=0||d<=0)return false
   const b=rect(point.x+dx,point.y+dy,w,d)
   if(!before){
    if(!checks.bounds(b))return false
    for(const p of page.placed){
     const k=p.shape.limits
     if(!separate(rect(p.x+k.minX,p.y+k.minY,k.w,k.d),b,towerGap(p.item,options)-.00015))return false
    }
   }
   return {point:{x:point.x,y:point.y},box:b}
  }
  if(spec.manual)return candidate(spec.manual)
  if(before&&spec.current)return candidate(spec.current)
  if(previous){
   const resized=candidate(previous.point)
   if(resized)return resized
  }
  const occupied=page.placed.map(p=>{
   const b=p.shape.limits
   return expanded(rect(p.x+b.minX,p.y+b.minY,b.w,b.d),Math.max(0,towerGap(p.item,options)-2.9))
  })
  return candidate(towerPosition(bed,toolCount,size,occupied))
 }
 function regionFor(page,item,shape,tower){
  const edge=edgeGap(item,options)
  const t=tower?.box
  const key=[shape.uid,edge,item.pad,item.head,t?.minX,t?.minY,t?.w,t?.d].join(':')
  let state=page.space.get(key)
  if(!state){
   if(page.space.size>=(options.step>0&&options.step<3?440:160))page.space.delete(page.space.keys().next().value)
   let region=available(shape,edge)
   if(region.length&&t){
    // The final native tower check uses rectangular object extents. Keep
    // that dedicated space even when a model has a large through-hole.
    const b=shape.limits,g=giveRoom(towerGap(item,options))
    const rejected=rect(t.minX-g-b.maxX,t.minY-g-b.maxY,t.w+2*g+b.w,t.d+2*g+b.d)
    region=kernel.difference(region,[corners(rejected)])
   }
   state={region,seen:0}
   page.space.set(key,state)
  }
  if(state.region.length&&state.seen<page.placed.length){
   // Incremental no-fit regions make repeated series cheap. Only the newly
   // added assemblies cut into the remaining placement region.
   const unavailable=[]
   for(let i=state.seen;i<page.placed.length;i++){
    const p=page.placed[i]
    const forbidden=kernel.forbidden(p.shape,shape,giveRoom(itemGap(item,p.item,options)))
    unavailable.push(...translate(forbidden,p.x,p.y))
   }
   state.region=kernel.difference(state.region,unavailable)
   state.seen=page.placed.length
  }
  return state.region
 }
 function fit(page,item,axis,future=null){
  if(page.family!==item.family||!fitsBudget(page,item)||page.used+item.source.area>surface.area+.0001)return null
  if(page.placed.length&&(item.solo||page.placed.some(p=>p.item.solo)||groupMismatch(page,item)))return null
  const tower=towerFor(page,future?{slots:future}:item)
  if(tower===false)return null
  let best=null,score=Infinity
  for(const {shape,angle} of item.variants){
   const region=regionFor(page,item,shape,tower)
   if(!region.length)continue
   const b=shape.limits,edge=edgeGap(item,options)
   for(const path of region)for(const [x0,y0] of path){
    const x=snap(constrain(x0,bed.minX+edge-b.minX,bed.maxX-edge-b.maxX))
    const y=snap(constrain(y0,bed.minY+edge-b.minY,bed.maxY-edge-b.maxY))
    const rank=fitScore(page.limits,x,y,shape,bed,axis,angle)
    if(rank+1e-10<score){score=rank;best={item,shape,x,y,angle,tower}}
   }
  }
  return best
 }
 return {fit,towerFor}
}
function original(items,pages,planner){
 const set=pages.map(p=>targetPage(p))
 const targets=new Map(set.map(page=>[page.id,page]))
 for(const item of items)if(!item.copy){
  const {cx,cy}=item.source
  attach(targets.get(item.page),{item,shape:item.variants[0].shape,x:cx,y:cy,angle:0})
 }
 for(const page of set){
  const tower=planner.towerFor(page,null,true)
  if(tower){page.towerBox=tower.box;page.tower=tower.point}
 }
 return set
}
function center(kernel,surface,page,options){
 if(!page.placed.length||page.placed.some(p=>p.item.fixed))return
 const b=page.limits,{bed}=surface
 const dx=(bed.minX+bed.maxX-b.minX-b.maxX)/2,dy=(bed.minY+bed.maxY-b.minY-b.maxY)/2
 const before=page.placed
 for(const [x,y] of [[dx,dy],[dx,0],[0,dy],[dx*.5,dy*.5]]){
  page.placed=before.map(p=>({...p,x:round(p.x+x),y:round(p.y+y)}))
  if(!checkArrangement(kernel,surface,[page],options))return
 }
 page.placed=before
}
function ordered(items,axis){
 const value=p=>{
  const b=p.variants[0].shape.limits
  if(axis===1)return p.source.area
  if(axis===2)return Math.max(b.w,b.d)
  return b.w*b.d+Math.max(b.w,b.d)*.001
 }
 return items.filter(p=>!p.fixed).sort((a,b)=>b.solo-a.solo||value(b)-value(a)||a.copy-b.copy)
}
function score(pages){
 const occupied=pages.filter(p=>p.placed.length)
 return [occupied.length,occupied.filter(p=>p.slots.size>1).length,occupied.reduce((v,p)=>v+p.limits.w*p.limits.d,0)]
}
function better(a,b){
 if(!b)return true
 const left=score(a),right=score(b)
 for(let i=0;i<left.length;i++)if(Math.abs(left[i]-right[i])>1e-6)return left[i]<right[i]
 return false
}
function pack(kernel,surface,items,pages,options,planner,axis,progress){
 const targets=pages.map(p=>targetPage(p)),mapped=new Map(targets.map(p=>[p.id,p]))
 for(const item of items)if(item.fixed)attach(mapped.get(item.page),{item,shape:item.variants[0].shape,x:item.source.cx,y:item.source.cy,angle:0})
 for(const page of targets){
  if(!page.placed.length)continue
  if(!fitsBudget(page))throw Error('Zu viele gesperrte Teile oder Dreiecke · '+page.name)
  if(groupMismatch(page,page.placed[0].item))throw Error('Gesperrte Teile mit unterschiedlicher Belegung können nicht getrennt werden · '+page.name)
  const tower=planner.towerFor(page)
  if(tower===false)throw Error('Kein freier Spülturmplatz neben den gesperrten Teilen · '+page.name)
  if(tower){page.tower=tower.point;page.towerBox=tower.box}
 }
 const locked=checkArrangement(kernel,surface,targets,options)
 if(locked)throw Error(locked+' · Gesperrte Teile und Abstände prüfen.')
 const queue=ordered(items,axis)
 const future=new Map()
 for(const item of items){
  if(item.solo)continue
  const key=JSON.stringify([item.family,item.group])
  if(!future.has(key))future.set(key,new Set())
  for(const slot of item.slots)future.get(key).add(slot)
 }
 function fit(page,item){
  const spec=page.template.tower
  // Reserve a manual or likely multicolor tower before the first part can
  // occupy its location. Other passes still try a just-in-time reservation.
  if(spec?.enabled&&!page.tower&&!item.solo&&(spec.manual||axis===1)){
   const slots=future.get(JSON.stringify([item.family,item.group]))
   if(slots?.size>1){
    const early=planner.fit(page,item,axis,slots)
    if(early)return early
   }
  }
  return planner.fit(page,item,axis)
 }
 for(let [index,item] of queue.entries()){
  let result,chosen
  const preferred=targets.filter(p=>p.family===item.family).sort((a,b)=>Number(!!b.placed.length)-Number(!!a.placed.length))
  for(let page of preferred){
   result=fit(page,item)
   if(result){chosen=page;break}
  }
  if(!result){
   const base=mapped.get(item.page).template
   if(base.noSplit)throw Error('Diese Platte muss zusammenbleiben. Platz und Abstände prüfen · '+base.name)
   if(targets.filter(occupied).length>=options.limit)throw Error('Mehr als '+options.limit+' Platten erforderlich. Bitte Stückzahl oder Abstände prüfen.')
   const n=targets.length-pages.length+1
   const page=targetPage(base,'additional-'+n,base.name+' · '+(n+1))
   result=fit(page,item)
   if(!result)throw Error('Kein Platz für „'+item.name+'“. Abmessungen, Winkel, Sperrflächen und Rand prüfen.')
   targets.push(page);chosen=page
  }
  attach(chosen,result,result.tower)
  progress((index+1)/queue.length,index+1,queue.length)
 }
 const output=targets.filter(p=>p.placed.length)
 if(targets.filter(occupied).length>options.limit)throw Error('Die Auswahl benötigt mehr Platten als vorgesehen.')
 for(const page of output){
  page.space.clear()
  const sized=planner.towerFor(page,null,false,true)
  if(sized===false)throw Error('Platz für den Spülturm prüfen · '+page.name)
  page.tower=sized?.point||null
  page.towerBox=sized?.box||null
  if(options.center)center(kernel,surface,page,options)
 }
 const error=checkArrangement(kernel,surface,output,options)
 if(error)throw Error(error)
 return output
}
export async function planNest(input,progress=()=>{}){
 const {bed,items,pages,toolCount=1}=input,options=optionsOf(input.options)
 if(!bed||![bed.minX,bed.minY,bed.maxX,bed.maxY,bed.H,bed.W,bed.D].every(Number.isFinite)||bed.maxX<=bed.minX||bed.maxY<=bed.minY||bed.H<=0||bed.W<=0||bed.D<=0)throw Error('Ungültige Druckfläche.')
 if(!bed.rectangle&&(!Array.isArray(bed.area)||bed.area.length<3||bed.area.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite))))throw Error('Ungültiger Druckbettumriss.')
 asNumber(toolCount,1,32,'Filamentplätze',true)
 if(!Array.isArray(pages)||!pages.length||pages.length>200||!Array.isArray(items)||!items.length)throw Error('Keine Druckplatten mit Bauteilen ausgewählt.')
 const templates=new Map(pages.map(page=>[page.id,page]))
 for(const p of pages)asNumber(p.reserved??0,0,2000,'Belegte Objektplätze',true)
 const movable=items.filter(m=>!m.fixed).length
 if(templates.size!==pages.length||new Set(items.map(i=>i.id)).size!==items.length)throw Error('Doppelte Platten- oder Bauteilkennung.')
 if(!movable)throw Error('Alle ausgewählten Baugruppen sind gesperrt.')
 if(items.length+movable*(options.copies-1)>3000)throw Error('Bitte höchstens 3.000 Baugruppen in einem Durchgang anordnen.')
 if(options.copies>1&&items.some(m=>!m.fixed&&templates.get(m.page)?.noSplit))throw Error('Platten mit Schichtaktionen oder Spülobjekten bitte einzeln optimieren.')
 const kernel=await geometry(),surface=workSurface(kernel,bed,toolCount)
 const planner=table(kernel,surface,toolCount,options)
 const variants=new Map(),parts=[],work=[],notes=new Set()
 let token=0,searchSize=0
 for(const [index,entry] of items.entries()){
  const page=templates.get(entry.page)
  if(!page)throw Error('Die Quellplatte einer Baugruppe fehlt.')
  if(entry.slots?.some(slot=>!Number.isInteger(slot)||slot<1||slot>toolCount))throw Error('Ungültiger Filamentplatz · '+entry.name)
  let source
  try{source=kernel.project(entry.meshes)}
  catch(e){throw Error(entry.name+' · '+e.message)}
  source.area=area(source.paths)
  const height=source.maxZ-source.minZ
  if(height>bed.H+.0001)throw Error('Baugruppe überschreitet die Bauhöhe · '+entry.name)
  const guard=entry.guard||{},sequential=!!guard.sequential
  const volumes=asNumber(entry.volumes??entry.meshes.length,1,2000,'Anzahl der Teile in „'+entry.name+'“',true)
  const faces=asNumber(entry.faces??entry.meshes.reduce((n,m)=>n+m.length/9,0),1,2200000,'Dreiecke in „'+entry.name+'“',true)
  const pad=asNumber(guard.pad??0,0,2000,'Haftungsreserve')
  const rim=asNumber(guard.rim??0,0,2000,'Schürzenreserve')
  const head=sequential?asNumber(guard.head??0,0,2000,'Kopffreiheit'):0
  const solo=!!entry.solo||sequential&&(!head||!guard.headroom||height>=guard.headroom-.01)
  if(sequential)notes.add('Objektweiser Druck verwendet die Außenhülle und die Kopffreiheit der Vorlage. Reihenfolge und Fahrwege vor dem Druck prüfen.')
  if(solo&&sequential)notes.add('Bei fehlender oder zu geringer Kopffreiheit bleibt eine Baugruppe allein auf ihrer Platte.')
  if(guard.automatic)notes.add('Die Breite des automatischen Brims steht erst nach dem Slicen fest. Die eingestellte Reserve ist eine Schätzung.')
  if(guard.support)notes.add('Stützen können über den Modellumriss hinausreichen. Nach dem Slicen kontrollieren.')
  if(guard.variableSkirt)notes.add('Eine Mindestlänge für den Skirt kann zusätzliche Bahnen erfordern.')
  const paths=sequential?[hull(source.paths.flat())]:source.paths
  const signatureKey=signature(paths)+(entry.fixed?'#locked':'')
  if(!variants.has(signatureKey)){
   const original=kernel.shape(paths)
   if(original.reduced)notes.add('Komplexe Umrisse wurden für die Suche nach außen vereinfacht. Die Kontrolle nutzt die ursprünglichen Flächen.')
   if(original.outer)notes.add('Bei sehr komplexen Umrissen wurde vorsichtig mit der konvexen Hülle geplant.')
   const list=[],seen=new Set()
   for(const angle of entry.fixed?[0]:angles(original.paths,options)){
    const shape=kernel.turn(original,angle)
    const key=signature(shape.paths)
    if(seen.has(key))continue
    searchSize+=shape.paths.reduce((n,p)=>n+p.length,0)+shape.pieces.reduce((n,p)=>n+p.length,0)
    if(searchSize>3500000)throw Error('Zu viele Winkelvarianten für diese Netze. Bitte einen größeren Winkelschritt wählen oder weniger Platten gleichzeitig optimieren.')
    seen.add(key);list.push({shape,angle})
   }
   variants.set(signatureKey,list)
  }
  const base={id:entry.id,name:entry.name,page:entry.page,family:page.family,slots:entry.slots||[1],group:footprintKey(entry,options.group),fixed:!!entry.fixed,
   source,variants:variants.get(signatureKey),pad,rim,head,sequential,solo,volumes,faces,forced:!!entry.forced}
  for(let i=0;i<(base.fixed?1:options.copies);i++)work.push({...base,copy:i,token:++token})
  const diagramPaths=source.paths.flat().length>650?kernel.compress(source.paths,.035):source.paths
  parts.push({id:entry.id,page:entry.page,name:entry.name,slots:base.slots,paths:diagramPaths,area:source.area,x:source.cx,y:source.cy,z:source.minZ,pad,rim,head})
  progress({fraction:(index+1)/items.length*.28,label:'Umrisse · '+(index+1)+' / '+items.length})
 }
 const start=original(work,pages,planner)
 const before=diagram(kernel,surface,start,true)
 const baselineError=checkArrangement(kernel,surface,start,options)
 const baselineEligible=!baselineError&&options.copies===1&&options.group==='none'&&before.count<=options.limit&&start.every(p=>fitsBudget(p))&&parts.every(m=>Math.abs(m.z)<.0001)
 let best=null,failure
 for(let pass=0;pass<options.passes;pass++){
  try{
   const candidate=pack(kernel,surface,work,pages,options,planner,pass,(f,i,total)=>{
    progress({fraction:.28+.69*(pass+f)/options.passes,label:'Suche '+(pass+1)+' / '+options.passes+' · '+i+' / '+total})
   })
   if(better(candidate,best))best=candidate
  }catch(error){failure=error}
 }
 if(baselineEligible&&(!best||better(start,best))){
  best=start.filter(p=>p.placed.length)
  notes.add('Die vorhandene Anordnung ist bereits günstiger als die berechneten Varianten.')
 }
 if(!best)throw failure||Error('Keine passende Belegung gefunden.')
 progress({fraction:.98,label:'Abstände prüfen'})
 if(best.reduce((n,p)=>n+p.placed.length,0)!==work.length)throw Error('Die Anordnung ist unvollständig.')
 const problem=checkArrangement(kernel,surface,best,options)
 if(problem)throw Error(problem)
 const after=diagram(kernel,surface,best)
 if(kernel.usedPairHull)notes.add('Bei zwei sehr komplexen Umrissen wurde für die Abstandssuche ein Außenumriss verwendet. Die Kontrolle nutzt die ursprünglichen Flächen.')
 return {parts,before,after,options,notes:[...notes],baselineError,checked:true,border:surface.border,blocked:surface.blocked}
}

// Pure, transactional preview jobs. The worker always starts with the same
// immutable annotation channel. The UI applies precisely the masks displayed.
import { annotate, leaves, maskTree, remapMask, vertexTriplet } from './annotations.mjs'
import { facets } from './inspect.mjs'
import { bandLayout, bandSampler, paintFace } from './paint-masks.mjs'
import { paintRegions, replaceRegions, speckPlan } from './paint-regions.mjs'
import { projectPoints, stencilFrame, stencilLoops, stencilScene } from './paint-stencil.mjs'
import { paintOverhangs } from './paint-overhang.mjs'

export function paintChannel(paint,kind){
 return {[kind]:{...paint[kind]},detail:{[kind]:{...paint.detail?.[kind]}}}
}

function reassigned(model,paint,kind,{source,target,swap,onlyPainted}){
 let edits=0
 const defaultValue=kind==='color'?model.slot:0
 for(let f=0;f<model.points.length/9;f++){
  const tree=maskTree(model.paint,kind,f)
  let dirty=false
  const next=remapMask(tree,old=>{
   if(onlyPainted&&old===0)return old
   const current=old||defaultValue
   const value=current===source?target:swap&&current===target?source:old
   if(value!==old)dirty=true
   return value
  })
  if(dirty){annotate(paint,kind,f,next);edits++}
 }
 return edits
}

function weighted(node,index){return node.splits===1||node.splits===2&&index===2?.5:.25}
// Both masks descend from the same editable source, so where two internal
// nodes coexist they have identical split patterns. Collapsed leaves inherit
// their parent's area uniformly.
function difference(a,b){
 if(a===b)return 0
 if(typeof a==='number'&&typeof b==='number')return 1
 const branch=typeof a==='number'?b:a
 let sum=0
 for(let i=0;i<branch.parts.length;i++)sum+=weighted(branch,i)*difference(a.parts?.[i]??a,b.parts?.[i]??b)
 return sum
}
function countLeaves(tree,counts,fallback){
 if(typeof tree==='number'){counts[tree||fallback]++;return 1}
 let total=0
 for(const part of tree.parts)total+=countLeaves(part,counts,fallback)
 return total
}
function allocatePreview(models,assignments,kind,cache){
 const counts=new Uint32Array(33),positions=new Uint32Array(33)
 let total=0,area=0,triangles=0,assigned=0
 for(let j=0;j<models.length;j++){
  const model=models[j],paint=assignments[j].paint
  const fallback=kind==='color'?model.slot:0
  const sizes=cache[j].sizes??=facets(model.points).area
  for(let f=0;f<model.points.length/9;f++){
   const root=maskTree(paint,kind,f)
   const source=model.paint
   const altered=source[kind]?.[f]!==paint[kind][f]||source.detail?.[kind]?.[f]!==paint.detail[kind][f]
   if(altered){
    area+=sizes[f]*difference(maskTree(source,kind,f),root)
    triangles++
   }
   if(typeof root==='number'){
    counts[root||fallback]++;total++
    if(root>0)assigned++
   }else{
    total+=countLeaves(root,counts,fallback)
    assigned++
   }
   if(total>1400000)throw Error('Sehr viele Farbdetails. Auf gröbere Auflösung wechseln oder weniger Teile auswählen.')
  }
 }
 const groups=Array.from(counts,n=>n?new Float32Array(n*9):null)
 for(let j=0;j<models.length;j++){
  const {points}=models[j],paint=assignments[j].paint
  const fallback=kind==='color'?models[j].slot:0
  for(let f=0;f<points.length/9;f++){
   const root=maskTree(paint,kind,f)
   if(typeof root==='number'){
    const key=root||fallback,a=groups[key],at=positions[key]
    for(let i=0;i<9;i++)a[at+i]=points[f*9+i]
    positions[key]+=9
   }else leaves(vertexTriplet(points,f),root,(v,n)=>{
    const key=n||fallback
    groups[key].set(v[0],positions[key])
    groups[key].set(v[1],positions[key]+3)
    groups[key].set(v[2],positions[key]+6)
    positions[key]+=9
   })
  }
 }
 return {groups:groups.map((points,value)=>({points,value})).filter(g=>g.points),triangles,total,area,assigned}
}

export function originalPreview(models,kind,cache=[]){
 if(!models.length||models.reduce((n,m)=>n+m.points.length/9,0)>900000)throw Error('Für die Vorschau höchstens 900.000 Dreiecke auswählen.')
 for(let i=0;i<models.length;i++)cache[i]??={}
 return allocatePreview(models,models,kind,cache)
}
export function paintJob(models,job,cache=[]){
 const {mode,kind,options}=job
 const {resolution=.2}=options
 if(!['color','support','seam'].includes(kind))throw Error('Unbekannte Markierung.')
 if(!models.length||models.reduce((n,m)=>n+m.points.length/9,0)>900000)throw Error('Für die Vorschau höchstens 900.000 Dreiecke auswählen.')
 if(!Number.isFinite(resolution)||resolution<.025||resolution>2)throw Error('Auflösung der Bemalung prüfen.')
 const valid=mark=>Number.isInteger(mark)&&mark>=0&&mark<=(kind==='color'?32:2)
 const assignments=[],changes={islands:0,found:0}
 let projected,stencil,bands,intervals
 if(mode==='stencil'){
  if(!valid(options.value))throw Error('Ungültige Markierung.')
  const frame=stencilFrame(options.side)
  const loops=stencilLoops(options)
  const image=options.shape==='image'?options:null
  if(image&&(!Array.isArray(options.mapping)||options.mapping.some(n=>n!==-1&&!valid(n))))throw Error('Bildfarben prüfen.')
  projected=models.map(m=>projectPoints(m.points,frame))
  stencil=stencilScene(projected,{loops,exposure:options.exposure,value:options.value,image})
 }else if(mode==='bands'){
  intervals=bandLayout(options)
  if(intervals.some(b=>b.value!==-1&&!valid(b.value)))throw Error('Ungültige Bandfarbe.')
  bands=bandSampler(intervals,options.axis)
 }else if(mode==='overhang'){
  if(!valid(options.value))throw Error('Ungültige Markierung.')
  changes.selectedArea=0;changes.projected=0
 }else if(mode==='replace'){
  if(!valid(options.target)||!valid(options.source)||options.target===options.source)throw Error('Zwei unterschiedliche Markierungen wählen.')
 }else if(mode!=='cleanup')throw Error('Unbekanntes Malwerkzeug.')
 let size=0
 for(let j=0;j<models.length;j++){
  const m=models[j],paint=paintChannel(m.paint,kind)
  const data=cache[j]??={}
  let edits=0
  if(mode==='stencil'||mode==='bands'){
   const points=projected?.[j]||m.points
   for(let f=0;f<points.length/9;f++){
    const sampler=bands||stencil(points,f)
    if(sampler&&paintFace(paint,kind,points,f,null,sampler,resolution)){
     edits++
     size+=paint.detail[kind][f]?.length||1
     if(size>3500000)throw Error('Zu viele feine Farbdetails. Gröbere Auflösung oder weniger Teile wählen.')
    }
   }
  }else if(mode==='overhang'){
   const result=paintOverhangs(m,paint,kind,options,data)
   edits=result.edits
   for(const [key,n] of Object.entries(result.metrics))changes[key]+=n
  }else if(mode==='replace')edits=reassigned(m,paint,kind,options)
  else{
   if(data.graph?.kind!==kind)data.graph=paintRegions(m.points,m.paint,kind,m.slot,{measure:true})
   const g=data.graph
   const {changes:plan}=speckPlan(g,options.limit,options)
   changes.islands+=plan.size;changes.found+=g.count
   edits=replaceRegions(g,plan,paint).length
  }
  assignments.push({id:m.id,paint,edits})
 }
 const display=allocatePreview(models,assignments,kind,cache)
 const edits=assignments.reduce((n,m)=>n+m.edits,0)
 return {...display,...changes,edits,assignments:assignments.filter(a=>a.edits),intervals}
}

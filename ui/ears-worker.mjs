import {layoutEars,designEars} from '../core/ears-geometry.mjs'
import {firstMotion,baselineLayout,motionView} from '../core/ears-motion.mjs'
import {proveEars,automaticContacts} from '../core/ears-proof.mjs'
import {recallEars} from '../core/ears-build.mjs'

let source,layout,reference,design
const comparisons=new Map()
async function process(data){
 const {op,version}=data
 if(op==='open'){
  source=data.source
  comparisons.clear()
  layout=await layoutEars(source,data.settings)
  reference=design=null
  return layout
 }
 if(op==='baseline'){
  reference=firstMotion(data.code,layout.settings)
  layout=baselineLayout(layout,reference)
  return {layout,restored:recallEars(layout,data.entries),...motionView(reference)}
 }
 if(!reference)throw Error('Zuerst die erste Schicht berechnen.')
 if(op==='layout'){
  design={version,...await designEars(layout,data.points,source)}
  return design
 }
 if(op==='auto'){
  const motion=firstMotion(data.code,layout.settings)
  const {settings,body,pads}=motion
  comparisons.set(data.key,{settings,body,pads})
  return motionView(motion)
 }
 if(op==='coverage'){
  if(design?.version!==version)throw Error('Die Kontaktpositionen haben sich geändert.')
  return Object.fromEntries([...comparisons].map(([key,m])=>[key,automaticContacts(m,layout,design)]))
 }
 if(op==='prove'){
  if(!design||design.version!==version)throw Error('Zwischenzeitlich hat sich der Entwurf geändert.')
  const motion=firstMotion(data.code,layout.settings)
  return {...motionView(motion),...proveEars(reference,motion,layout,design)}
 }
 throw Error('Unbekannter Arbeitsschritt.')
}

let queue=Promise.resolve()
self.onmessage=({data})=>{
 queue=queue.then(async()=>{
  try{
   const result=await process(data)
   self.postMessage({id:data.id,result})
  }catch(e){self.postMessage({id:data.id,error:e.message||'Die erste Schicht konnte nicht ausgewertet werden.'})}
 })
}

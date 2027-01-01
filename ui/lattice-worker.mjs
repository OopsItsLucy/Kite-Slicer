import {latticeSource,latticeSurfaces,latticeField} from '../core/lattice-surfaces.mjs'
import {latticeRequest} from '../core/lattice-profile.mjs'
import {latticeLayout} from '../core/lattice-layout.mjs'
import {latticeBuild} from '../core/lattice-build.mjs'
import {latticeMotion,latticeCompare,latticeLayer} from '../core/lattice-motion.mjs'

let source,field,design,reference,candidate
async function initialField(){
 let error
 for(const f of source.faces.slice(0,8)){
  try{return await latticeField(source,f.id)}
  catch(e){error=e}
 }
 throw error||Error('Keine geeignete Wand gefunden.')
}
async function calculate(d){
 const {op,version}=d
 if(op==='open'){
  source=field=design=reference=candidate=null
  source=await latticeSource(d.points,d.settings)
  const planes=latticeSurfaces(source)
  try{field=await initialField()}
  catch(error){return {planes,issue:error.message}}
  return {planes,field}
 }
 if(!source)throw Error('Das Ausgangsmodell erneut laden.')
 if(op==='plan'){
  const {front,back,optimize}=d
  const change=!field||field.frame.id!==front||field.frame.back!==back
  const area=change?await latticeField(source,front,back):field
  const request=d.request||latticeRequest(source.settings,area.frame.standing)
  const layout=await latticeLayout(area,request,optimize)
  if(optimize)Object.assign(request.params,{shiftX:layout.grid.shiftX,shiftY:layout.grid.shiftY})
  field=area
  let build
  if(!layout.issue){
   try{build=await latticeBuild(source,field,layout)}
   catch(error){layout.issue=error.message}
  }
  design={version,layout,valid:!!build}
  candidate=null
  return {request,layout,version,field:change?field:null,build}
 }
 if(op==='base'){
  reference=latticeMotion(d.code,source.settings)
  return reference.summary
 }
 if(!design?.valid||design.version!==version)throw Error('Der Entwurf hat sich geändert. Erneut prüfen.')
 if(!reference)throw Error('Den Ausgangskörper erneut prüfen.')
 if(op==='compare'){
  const motion=latticeMotion(d.code,source.settings)
  const comparison=latticeCompare(reference,motion,field,design.layout)
  candidate=motion
  return comparison
 }
 if(op==='layer'&&candidate)return latticeLayer(d.before?reference:candidate,field,design.layout,d.layer)
 throw Error('Keine geprüften Druckbahnen verfügbar.')
}

let chain=Promise.resolve()
self.onmessage=({data})=>{
 chain=chain.then(async()=>{
  try{
   const result=await calculate(data)
   const buf=result.build?.points?.buffer||result.strokes?.buffer
   self.postMessage({id:data.id,result},buf?[buf]:[])
  }catch(e){self.postMessage({id:data.id,error:e.message||'Die Wand konnte nicht geprüft werden.'})}
 })
}

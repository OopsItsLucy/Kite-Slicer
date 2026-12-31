import {createBraceContext} from '../core/braces-geometry.mjs'
import {referenceMotion,readLayer,elevated,analyseMotion,motionInput} from '../core/braces-motion.mjs'
import {proposeBraces} from '../core/braces-suggest.mjs'
import {proveBraces} from '../core/braces-proof.mjs'

let context,reference,layout,revision
function riskPaths(){
 const anchored=[],loose=[]
 for(const k of reference.report.order.slice(0,100)){
  if(k<=0)continue
  const z=reference.layers[k-1].z-.018
  for(const s of readLayer(reference,k)){
   if(!elevated(s.level))continue
   const target=s.level===4?loose:anchored
   if(target.length<240000)target.push(s.x,s.y,z,s.X,s.Y,z)
  }
 }
 return {anchored:new Float32Array(anchored),loose:new Float32Array(loose)}
}

async function action({op,source,code,settings,families,version,point}){
 if(op==='open'){
  context?.close();layout=null;reference=null
  context=await createBraceContext(source.models,source.bed,source.tools)
  return true
 }
 if(op==='baseline'){
  reference=referenceMotion(code,settings)
  const suggestions=proposeBraces(context,reference,settings)
  return {summary:reference.summary,suggestions,risk:riskPaths()}
 }
 if(!context||!reference)throw Error('Zuerst die Ausgangsbahnen prüfen.')
 if(op==='project'){
  const hit=context.underside(point.x,point.y)
  if(!hit||hit.normal[2]>-.2||hit.position[2]<.002)throw Error('Unter dieser Position liegt keine freie Unterseite.')
  return {x:point.x,y:point.y,z:hit.position[2]}
 }
 if(op==='layout'){
  revision=version
  layout=null
  layout=context.layout(families,reference,settings)
  return {version,settings:layout.settings,volume:layout.volume,tips:layout.tips,
   trees:layout.trees.map(({pieces,...tree})=>tree)}
 }
 if(op==='prove'){
  if(!layout||revision!==version)throw Error('Die Vorschau hat sich geändert. Erneut prüfen.')
  return proveBraces(code,reference,layout)
 }
 if(op==='auto')return analyseMotion(motionInput(code),settings,true).summary
 throw Error('Unbekannter Arbeitsschritt.')
}
self.onmessage=async({data})=>{
 try{self.postMessage({id:data.id,result:await action(data)})}
 catch(e){self.postMessage({id:data.id,error:e.message||'Die Druckbahnen konnten nicht geprüft werden.'})}
}

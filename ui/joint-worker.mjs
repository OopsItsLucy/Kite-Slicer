import {cutJoint} from '../core/joint.mjs'
import {suggestCuts} from '../core/parting.mjs'
let source
self.onmessage=async({data})=>{
 const {id,opts,suggest}=data
 if(data.source)source=data.source
 try{
  if(suggest){
   const report=suggestCuts(source,opts,progress=>postMessage({id,progress}))
   postMessage({id,report})
  }else{
   const result=await cutJoint({...opts,source})
   postMessage({id,result},result.pieces.map(p=>p.buffer))
  }
 }catch(e){postMessage({id,error:e?.message||'Schnitt konnte nicht berechnet werden.'})}
}

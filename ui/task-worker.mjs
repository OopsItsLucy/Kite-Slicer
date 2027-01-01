import {packProject,unpackProject} from '../core/archive.mjs'
import {read3MF,readProgram} from '../core/three-mf.mjs'
import {orient,scan,adaptive} from '../core/inspect.mjs'
import {parseMotion} from '../core/motion.mjs'
import {supportMap} from '../core/support.mjs'
import {adaptJob} from '../core/overhang.mjs'
function progress(percent){postMessage({percent})}
const actions={
 colorContacts:async({models,layout})=>(await import('../core/color-steps.mjs')).checkStepContacts(models,layout),
 pack:({doc,level})=>packProject(doc,level),
 unpack:bytes=>unpackProject(bytes),
 mf:bytes=>read3MF(bytes),
 program:({bytes,name})=>readProgram(bytes,name),
 orient:({points,opts})=>orient(points,opts,progress),
 inspect:({points,angle})=>scan(points,angle,true),
 adaptive:({points,opts})=>adaptive(points,opts),
 boolean:async({op,points,opts})=>(await import('../core/solid.mjs')).booleanOp(op,points,opts),
 readFileStats:({code})=>{
  const {stats,layers}=parseMotion(code,{geometry:false,progress})
  return {stats,layers:layers.length}
 },
 motion:({code,limit,pause})=>parseMotion(code,{geometry:true,limit,pause,progress,layerFlow:true}),
 bearing:data=>supportMap(data,progress),
 adaptJob:({models,opts})=>adaptJob(models,opts)
}
self.onmessage=async({data})=>{
 try{
  const result=await actions[data.name](data.payload)
  const buffers=new Set()
  if(data.name==='pack'||data.name==='archive')buffers.add(result.buffer)
  else if(data.name==='unpack')for(let p of result.plates)for(let m of p.models)buffers.add(m.points.buffer)
  else if(data.name==='mf')for(let m of result.parts||[])buffers.add(m.points.buffer)
  else if(data.name==='boolean'||data.name==='motion')for(let v of result.chunks||result)buffers.add(v.buffer)
  if(data.name==='motion'){
   for(let v of result.sourceChunks)buffers.add(v.buffer)
   if(result.layerFlow)buffers.add(result.layerFlow.buffer)
  }
  if(data.name==='bearing')buffers.add(result.levels.buffer)
  postMessage({result},[...buffers])
 }catch(e){postMessage({error:String(e?.message||e)})}
}

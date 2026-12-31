import {originalPreview,paintJob} from '../core/paint-jobs.mjs'
let models,cache=[]
self.onmessage=({data})=>{
 const {seq,job}=data
 try{
  if(data.models){models=data.models;cache=[]}
  const result=data.models?originalPreview(models,data.kind,cache):paintJob(models,job,cache)
  self.postMessage({seq,result},result.groups.map(it=>it.points.buffer))
 }catch(error){self.postMessage({seq,error:error.message})}
}

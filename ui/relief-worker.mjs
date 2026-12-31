import {buildRelief} from '../core/relief.mjs'
let source
self.onmessage=({data:{seq,image,options}})=>{
 if(image)source=image
 try{
  const result=buildRelief(source,options)
  const buffers=[result.points,result.levels,result.histogram,result.light,result.raster.data,result.faceSlots].filter(Boolean).map(a=>a.buffer)
  self.postMessage({seq,result},buffers)
 }catch(error){self.postMessage({seq,error:error.message})}
}

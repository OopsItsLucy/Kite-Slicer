import {precisionFeatures} from '../core/precision-features.mjs'

self.onmessage=({data:{id,points}})=>{
 try{
  const index=precisionFeatures(points)
  const buffers=new Set()
  for(const item of Object.values(index))if(ArrayBuffer.isView(item))buffers.add(item.buffer)
  for(const c of index.cylinders)buffers.add(c.faces.buffer)
  self.postMessage({id,index},[...buffers])
 }catch(error){self.postMessage({id,error:error?.message||'Die Geometrie ließ sich nicht auswerten.'})}
}

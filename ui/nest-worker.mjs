import {planNest} from '../core/nest.mjs'

self.onmessage=async({data})=>{
 let last=-Infinity
 try{
  const result=await planNest(data,progress=>{
   if(performance.now()-last<65&&progress.fraction<.97)return
   last=performance.now()
   postMessage({progress})
  })
  postMessage({result})
 }catch(error){postMessage({error:String(error?.message||'Die Platten konnten nicht berechnet werden.').slice(0,480)})}
}

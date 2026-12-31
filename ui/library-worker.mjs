import {planPlacement} from '../core/library-placement.mjs'

self.onmessage=async({data})=>{
 try{
  let last=-Infinity
  const result=await planPlacement(data,p=>{
   if(performance.now()-last<90)return
   last=performance.now()
   postMessage({progress:p.label})
  })
  postMessage({result})
 }catch(e){postMessage({error:String(e?.message||'Die Einfügeposition konnte nicht ermittelt werden.').slice(0,480)})}
}

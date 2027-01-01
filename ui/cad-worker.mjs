import {buildCad} from '../core/cad-build.mjs'
import {typeface} from './fonts.mjs'
// A single build per request. The editor discards stale replies when the
// user is still editing, and can terminate an expensive job independently.
self.onmessage=async({data:{seq,doc,plane}})=>{
 try{
  const result=await buildCad(doc,{plane,loadFont:typeface})
  self.postMessage({seq,result},result.items.filter(i=>i.points).map(i=>i.points.buffer))
 }catch(error){
  self.postMessage({seq,error:error.message||'Konstruktion prüfen.'})
 }
}

import {readQR} from './qr-read.mjs'
import {paint,project} from '../core/imprint.mjs'
self.onmessage=({data})=>{
 try{
  const {model,settings,colors,widthDelta}=data
  const {w,h}=settings
  const canvas=new OffscreenCanvas(w,h)
  const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true})
  const map=project(model.bounds,settings)
  const results=[]
  for(const delta of [0,-.06,.06]){
   const actual=widthDelta+delta
   paint(ctx,model,map,{palette:i=>colors[i]||'#888888',widthDelta:actual})
   const hit=readQR(canvas)
   if(hit)hit.points=hit.points.map(pt=>map.world(...pt))
   results.push({width:actual,decoded:null,...hit})
   postMessage({progress:results.length})
  }
  postMessage({results})
 }catch(e){postMessage({error:e?.message||'Prüfung fehlgeschlagen.'})}
}

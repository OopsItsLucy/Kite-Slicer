// Isolate path parsing, spatial indexing and support rasters. The UI only
// receives per-layer measurements and short contour descriptors.
import {parseMotion} from '../core/motion.mjs'
import {scanDiagnosis} from '../core/diagnosis-motion.mjs'

let last=-1
function progress(v){
 const percent=Math.max(0,Math.min(100,Math.floor(v*100)))
 if(percent!==last){last=percent;self.postMessage({percent})}
}
self.onmessage=({data})=>{
 try{
  const {input,code}=data
  if(typeof code!=='string'||!code.trim())throw Error('Keine Druckbahnen verfügbar.')
  const motion=parseMotion(code,{progress:f=>progress(.35*f)})
  const result=scanDiagnosis(input,motion,f=>progress(.35+.65*f))
  self.postMessage({result})
 }catch(e){self.postMessage({error:e.message||'Diese Bahnen lassen sich nicht auswerten.'})}
}

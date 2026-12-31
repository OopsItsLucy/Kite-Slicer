import '../lib/jsQR.js'
// Try a range of optical scales on the same raster. The high-contrast
// spaces between individual paths can make a single sample ambiguous.
export function readQR(canvas,{capture=false}={}){
 const {width:w,height:h}=canvas
 for(const fraction of capture?[.5,.28,1,.75,.16]:[.4,.22,.15,.11,.68,1]){
  const a=Math.round(w*fraction),b=Math.round(h*fraction)
  if(Math.min(a,b)<35)continue
  const scaled=new OffscreenCanvas(a,b)
  const probe=scaled.getContext('2d',{alpha:false,willReadFrequently:true})
  probe.imageSmoothingEnabled=true
  probe.imageSmoothingQuality='high'
  probe.fillStyle='#fff'
  probe.fillRect(0,0,a,b)
  probe.drawImage(canvas,0,0,a,b)
  const buffer=probe.getImageData(0,0,a,b)
  const result=self.jsQR(buffer.data,a,b,{inversionAttempts:'attemptBoth'})
  if(!result)continue
  const corners=['topLeftCorner','topRightCorner','bottomRightCorner','bottomLeftCorner']
  const points=corners.map(k=>[result.location[k].x*w/a,result.location[k].y*h/b])
  return {decoded:result.data,points,version:result.version,sample:a+'×'+b}
 }
 return null
}

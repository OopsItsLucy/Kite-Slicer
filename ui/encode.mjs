// Consume one JPEG at a time. Never hold a decoded film in memory.
import {webm} from '../core/webm.mjs'
const canEncode=()=>typeof VideoEncoder!=='undefined'&&typeof VideoFrame!=='undefined'
export async function makeMovie({width,height,from,to,fps},load,step=()=>{},stop=()=>false){
 if(!canEncode())throw Error('Auf diesem System steht kein Videoencoder bereit. Du kannst die Bilder als ZIP sichern.')
 if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to-from>1799||to<from||![4,6,8,10,12,15,20,24,25,30].includes(fps))throw Error('Filmbereich oder Bildrate prüfen.')
 const config={codec:'vp8',width,height,framerate:fps,bitrate:Math.round(Math.max(320000,Math.min(6500000,width*height*fps*.14))),latencyMode:'quality',hardwareAcceleration:'prefer-software'}
 let support
 try{support=await VideoEncoder.isConfigSupported(config)}catch{}
 if(!support?.supported){
  config.hardwareAcceleration='no-preference'
  if(!(await VideoEncoder.isConfigSupported(config)).supported)throw Error('Diese Auflösung wird vom Videocodec nicht unterstützt. Du kannst die Bilder als ZIP sichern.')
 }
 const chunks=[]
 let size=0,fault
 const encoder=new VideoEncoder({output:chunk=>{
  if(fault)return
  size+=chunk.byteLength
  if(size>118*1024**2){fault=Error('Video über 118 MB. Bitte den Bereich verkürzen oder eine Bildfolge speichern.');return}
  const data=new Uint8Array(chunk.byteLength)
  chunk.copyTo(data)
  chunks.push({key:chunk.type==='key',timestamp:chunk.timestamp,data})
 },error:e=>{fault=e}})
 const check=()=>{if(fault)throw fault;if(stop())throw new DOMException('Abgebrochen','AbortError')}
 try{
  encoder.configure(config)
  for(let i=from;i<=to;i++){
   check()
   const {data}=await load(i)
   const image=await createImageBitmap(new Blob([data],{type:'image/jpeg'}))
   try{
    check()
    if(image.width!==width||image.height!==height)throw Error('Wechselnde Bildgröße in der Aufnahme.')
    const frame=new VideoFrame(image,{timestamp:Math.round((i-from)*1e6/fps),duration:Math.round(1e6/fps)})
    try{encoder.encode(frame,{keyFrame:(i-from)%(fps*2)===0})}
    finally{frame.close()}
   }finally{image.close()}
   if(encoder.encodeQueueSize>=6)await encoder.flush()
   check()
   step(i-from+1,to-from+1)
  }
  await encoder.flush()
  check()
  chunks.sort((a,b)=>a.timestamp-b.timestamp)
  if(chunks.length!==to-from+1||chunks.some((c,i)=>Math.abs(c.timestamp-i*1e6/fps)>2))throw Error('Der Encoder hat Bilder ausgelassen. Bitte den Bereich prüfen.')
  return webm(chunks,width,height,fps)
 }finally{if(encoder.state!=='closed')encoder.close()}
}

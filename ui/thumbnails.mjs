import * as T from 'three'
import {S,color} from './base.mjs'
import {miniature} from './miniature.mjs'
import {encodeQOI} from '../core/thumbnail.mjs'
const readBlob=async blob=>new Uint8Array(await blob.arrayBuffer())
const encode=(canvas,type='image/png')=>new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(readBlob(b)):reject(Error('Vorschaubild nicht verfügbar.')),type,.89))
function materials(job){
 let palette=job.tools.map(t=>new T.Color(color(t.color)).toArray())
 return job.models.filter(m=>m.role==='part').map(m=>{
  let vertexColors=null
  if(Object.keys(m.paint?.color||{}).length){
   vertexColors=new Float32Array(m.points.length)
   for(let j=0;j<m.points.length;j+=9){
    const c=palette[(m.paint.color[j/9]||m.slot)-1]||palette[0]
    for(let i=0;i<9;i+=3)vertexColors.set(c,j+i)
   }
  }
  return {points:m.points,color:job.tools[m.slot-1].color,vertexColors}
 })
}
async function resize(image,w,h,type='PNG'){
 const canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=h
 const g=canvas.getContext('2d',{alpha:type!=='JPG',willReadFrequently:true})
 g.imageSmoothingQuality='high'
 if(type==='JPG'){g.fillStyle='#192330';g.fillRect(0,0,w,h)}
 const size=Math.min(w,h)
 g.drawImage(image,(w-size)*.5,(h-size)*.5,size,size)
 if(type==='QOI')return {w,h,type,bytes:encodeQOI(g.getImageData(0,0,w,h).data,w,h)}
 const bytes=await encode(canvas,type==='JPG'?'image/jpeg':'image/png')
 if(type==='CR_PNG'){
  const pixels=g.getImageData(0,0,w,h).data
  let lo=h,hi=0
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   if(pixels[(y*w+x)*4+3]){
    lo=Math.min(lo,h-1-y);hi=Math.max(hi,h-1-y);break
   }
  }
  return {w,h,type,bytes,lo,hi}
 }
 return {w,h,type,bytes}
}
export async function illustrated(job,project=false){
 const packet=!project&&S.meta.engine==='orca'&&S.config.packets!==false
 const specs=project?[]:S.meta.thumbnails||[]
 if(S.config.thumbnails===false||!specs.length&&!packet&&!project)return {...job,packet}
 try{
  const side=Math.max(640,...specs.map(x=>Math.max(x.w,x.h)))
  const image=new Image()
  image.src=miniature(materials(job),{width:side,height:side,margin:1.13,direction:[.52,-1,.66],layer:0,shadow:false})
  await image.decode()
  const images=await Promise.all(specs.map(x=>resize(image,x.w,x.h,x.type)))
  const pictures={images}
  if(project||packet){
   pictures.cover=(await resize(image,512,512)).bytes
   pictures.small=(await resize(image,128,128)).bytes
  }
  return {...job,pictures,packet}
 }catch(e){
  console.warn('Vorschaubild übersprungen',e.message)
  return {...job,packet}
 }
}

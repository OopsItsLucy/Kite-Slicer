// Local image decoding shared by projected motifs and the relief editor.
import {api,$,$$,h,ic} from './base.mjs'
const maxBytes=48*1024**2
function check(bytes){
 if(bytes.length>maxBytes)throw Error('Bitte ein Bild mit höchstens 48 MB wählen.')
 const png=bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71
 const jpg=bytes[0]===255&&bytes[1]===216
 const bmp=bytes[0]===66&&bytes[1]===77
 const webp=String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP'
 if(!(png||jpg||webp||bmp))throw Error('Ein Bild im Format PNG, JPG, WebP oder BMP wählen.')
 if(png&&bytes.length>=24){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  if(view.getUint32(16)*view.getUint32(20)>96000000)throw Error('Das Bild hat mehr als 96 Megapixel.')
 }
}
export async function decodeImage(file,side=1024){
 if(file?.size>maxBytes)throw Error('Bitte ein Bild mit höchstens 48 MB wählen.')
 const bytes=file.data instanceof Uint8Array?file.data:new Uint8Array(file.data||await file.arrayBuffer())
 check(bytes)
 let bitmap
 try{bitmap=await createImageBitmap(new Blob([bytes]))}catch{throw Error('Bild konnte nicht geöffnet werden. Bitte eine andere Datei wählen.')}
 try{
  if(bitmap.width*bitmap.height>96000000)throw Error('Das Bild hat mehr als 96 Megapixel.')
  const scale=Math.min(1,side/Math.max(bitmap.width,bitmap.height))
  const width=Math.max(1,Math.round(bitmap.width*scale)),height=Math.max(1,Math.round(bitmap.height*scale))
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.imageSmoothingQuality='high';ctx.drawImage(bitmap,0,0,width,height)
  return {name:file.name||'Bild',width,height,data:ctx.getImageData(0,0,width,height).data,sourceWidth:bitmap.width,sourceHeight:bitmap.height}
 }finally{bitmap.close()}
}
export async function chooseImage(side){
 const chosen=await api.chooseFiles('image')
 if(chosen?.files?.length)return decodeImage(chosen.files[0],side)
}
export function pictureButton(label='Bild öffnen'){
 return '<button type="button" class="paint-file" data-picture>'+ic('image-plus',21)+'<span><b>'+h(label)+'</b><small>Auswählen, hineinziehen oder einfügen</small></span></button>'
}
export function connectPicture(zone,{load,error,side=1024}){
 const dialog=zone.closest('dialog'),button=$('[data-picture]',zone)
 let ticket=0
 async function read(file){
  const t=++ticket
  try{
   const image=file?await decodeImage(file,side):await chooseImage(side)
   if(t===ticket&&image&&dialog?.open)load(image)
  }catch(e){if(t===ticket&&dialog?.open)error(e.message)}
 }
 button.addEventListener('click',()=>read())
 zone.addEventListener('dragover',e=>{
  if(e.dataTransfer?.types.includes('Files')){e.preventDefault();e.stopPropagation();button.classList.add('dropping')}
 })
 zone.addEventListener('dragleave',()=>button.classList.remove('dropping'))
 zone.addEventListener('drop',e=>{
  e.preventDefault();e.stopPropagation();button.classList.remove('dropping')
  const file=e.dataTransfer?.files?.[0]
  if(file)read(file)
 })
 document.addEventListener('paste',paste)
 function paste(e){
  if(!dialog?.open||zone.hidden||$$('dialog[open]').at(-1)!==dialog)return
  const file=e.clipboardData?.files?.[0]
  if(file&&file.type.startsWith('image/')){e.preventDefault();e.stopPropagation();read(file)}
 }
 return ()=>{ticket++;document.removeEventListener('paste',paste)}
}

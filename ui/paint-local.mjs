import {lx} from './language.mjs'
import {api,$,toast} from './base.mjs'
import {planarBounds,readFont} from '../core/artwork.mjs'

// A vector stencil and a solid inlay share the same restricted parser. Load
// the label editor lazily so ordinary brush sessions need no SVG machinery.
export function localArtwork(root,{font,vector}){
 let ticket=0
 async function open(kind,file){
  const id=++ticket
  try{
   if(file){
    const limit=kind==='font'?12:5
    if(file.size>limit*1024**2)throw Error((lx('Eine Datei bis')+' ')+limit+(' '+lx('MB wählen.')))
    file={name:file.name,data:new Uint8Array(await file.arrayBuffer())}
   }else file=await api.chooseFiles(kind)
   if(!file||id!==ticket||!root.isConnected)return
   if(kind==='font'){
    const face=await readFont(new Uint8Array(file.data))
    if(id===ticket&&root.isConnected)font(face,file.name)
   }else{
    const {vectorDesign}=await import('./stamp.mjs')
    if(id!==ticket||!root.isConnected)return
    const loops=vectorDesign(file),box=planarBounds(loops)
    if(box.n>24000)throw Error(lx('Sehr viele Konturpunkte. SVG vor dem Öffnen vereinfachen.'))
    vector({loops,box},file.name)
   }
  }catch(e){if(id===ticket&&root.isConnected)toast(e.message,'error')}
 }
 for(const kind of ['font','vector']){
  const b=$('[data-open-art="'+kind+'"]',root)
  const zone=kind==='font'?b.closest('.paint-letter'):b
  b.addEventListener('click',()=>open(kind))
  zone.addEventListener('dragover',e=>{
   if(!e.dataTransfer?.types.includes('Files'))return
   e.preventDefault();e.stopPropagation();b.classList.add('dropping')
  })
  zone.addEventListener('dragleave',()=>b.classList.remove('dropping'))
  zone.addEventListener('drop',e=>{
   e.preventDefault();e.stopPropagation();b.classList.remove('dropping')
   const file=e.dataTransfer?.files?.[0]
   if(file)open(kind,file)
  })
 }
 return ()=>ticket++
}

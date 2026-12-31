import {S,$,h,ic,fmt,chip,toast} from './base.mjs'
import {button,selectField,picker,colorPickers} from './paint-form.mjs'
import {pictureButton,connectPicture} from './image-source.mjs'
import {reduceImage,matchPalette} from '../core/image-palette.mjs'

export function imageEditor(root,{kind,selected,change}){
 const count=kind==='color'?Math.min(8,Math.max(2,S.tools.length)):2
 root.innerHTML=pictureButton('Eigenes Bild oder Logo')+
 '<div class="paint-picture-data" hidden><div class="grid2">'+
 selectField('inkCount','Bildfarben',Array.from({length:8},(_,i)=>[i+1,i+1===1?'Einfarbig':'Bis zu '+(i+1)]),count)+
 selectField('pitch','Bildraster',[[.2,'0,20 mm'],[.3,'0,30 mm'],[.4,'0,40 mm'],[.6,'0,60 mm'],[.8,'0,80 mm'],[1.2,'1,20 mm']],.4)+'</div>'+
 '<div class="paint-map"></div><div class="line">'+button('automatic','wand-sparkles','Zuordnen','ghost small')+
 button('skip','eye-off','Rand auslassen','ghost small')+'</div>'+
 selectField('alpha','Minimale Deckkraft',[[1,'Jeder sichtbare Pixel'],[64,'25 %'],[128,'50 %'],[192,'75 %'],[250,'98 %']],128)+
 '<small>„Unverändert“ lässt die vorhandene Bemalung stehen. Transparente Bereiche bleiben immer frei.</small></div>'
 const by=name=>$('[name="'+name+'"]',root)
 const map=$('.paint-map',root),buttonEl=$('[data-picture]',root)
 let picture,indexed,error=''
 const refresh=()=>{
  if(!indexed)return
  const slots=kind==='color'?matchPalette(indexed.palette,S.tools.map(t=>t.color)):indexed.palette.map(()=>selected)
  if(indexed.palette.length===1)slots[0]=selected
  map.innerHTML=indexed.palette.map((p,i)=>
   '<div class="paint-map-row"><span data-tip="'+h(p.color)+'">'+chip(p.color)+fmt(p.share*100,1)+' %</span>'+ic('arrow-right',15)+picker(kind,'ink'+i,slots[i],{keep:true})+'</div>').join('')
  $('[data-paint-cmd=skip]',root).disabled=indexed.border==null
  colorPickers(root,kind)
 }
 function reduce(){
  if(!picture)return
  try{
   indexed=reduceImage(picture,{limit:+by('inkCount').value,alpha:+by('alpha').value})
   error=''
   refresh()
  }catch(e){
   indexed=null;error=e.message;map.replaceChildren()
  }
 }
 const dispose=connectPicture(root,{side:768,error:message=>toast(message,'error'),load:image=>{
  picture=image
  $('.paint-picture-data',root).hidden=false
  $('b',buttonEl).textContent=image.name
  $('small',buttonEl).textContent=image.sourceWidth+' × '+image.sourceHeight+' px · Bild wechseln'
  reduce();change(true)
 }})
 root.addEventListener('click',e=>{
  const cmd=e.target.closest('[data-paint-cmd]')?.dataset.paintCmd
  if(cmd==='skip'&&indexed?.border!=null){by('ink'+indexed.border).value=-1;change()}
  if(cmd==='automatic'){refresh();change()}
 })
 root.addEventListener('input',e=>{
  if(['inkCount','alpha'].includes(e.target.name))reduce()
 })
 return {
  dispose,
  ratio:()=>picture?picture.width/picture.height:1,
  options(){
   if(!indexed)throw Error(error||'Ein Bild öffnen oder auf die Bildauswahl ziehen.')
   const {indices,width,height,palette}=indexed
   const mapping=palette.map((_,i)=>+by('ink'+i).value)
   if(mapping.every(n=>n<0))throw Error('Mindestens eine Bildfarbe zuordnen.')
   return {indexed:{indices,width,height},mapping,pitch:+by('pitch').value}
  }
 }
}

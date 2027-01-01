import {lx} from './language.mjs'
import {S,$,$$,field,fmt,clamp} from './base.mjs'
import {bed,process} from './document.mjs'
import {button,numeric,picker} from './paint-form.mjs'
import {stencilFrame} from '../core/paint-stencil.mjs'

const presets=[30,45,60,90]
export function overhangEditor({fields,kind,selected,queue,toolbar,caption,view}){
 const p=process(),height=bed().H
 const first=clamp(parseFloat(p.initial_layer_print_height)||parseFloat(p.layer_height)||.2,.001,height)
 const start=clamp(Math.round(+S.config.overhangAngle||48),1,90)
 const guide='<svg class="paint-slope" viewBox="0 0 74 61" aria-hidden="true">'+
  '<path d="M17 53 V5" stroke="currentColor" stroke-dasharray="3 3" fill="none"/>'+
  '<path class="paint-slope-wall"/><path class="paint-slope-arc"/></svg>'
 fields.innerHTML=field(kind==='color'?lx('Filament'):lx('Markierung'),picker(kind,'mark',selected))+
  '<div class="paint-angle">'+guide+numeric('angle',lx('Neigung ab'),start,1,90,'°',1)+'</div>'+
  '<input type="range" min="1" max="90" value="'+start+('" name="tilt" aria-label="'+lx('Neigung ab der Senkrechten')+'">')+
  '<div class="paint-angles">'+presets.map(n=>button('preset-'+n,'',n+'°','outline small')).join('')+'</div>'+
  ('<p class="paint-explain">'+lx('Von der Senkrechten gemessen. 90° wählt nur waagerechte Unterseiten.')+'</p>')+
  '<div class="grid2">'+numeric('lo',lx('Über Z'),first,0,height)+numeric('hi',lx('Bis Z'),height,0,height)+'</div>'+
  '<div class="line paint-first">'+button('first','layers-3',lx('Ab zweiter Schicht'),'ghost small')+
  '<span class="grow"></span><small>'+fmt(first,3)+' mm</small></div>'+
  numeric('minimum',lx('Mindestfläche je Bereich'),0,0,10000000,'mm²')+
  ('<label class="toggle"><input type="checkbox" name="protect" checked><span></span><b>'+lx('Markierungen schützen')+'</b></label>')+
  '<div class="paint-clean-summary paint-slope-summary"></div>'+
  ('<p class="paint-note">'+lx('Nur zusammenhängende Flächen im gewählten Höhenbereich zählen. Die Draufsicht summiert ihre waagerechten Projektionen. Überlappungen können mehrfach zählen.')+'</p>')+
  (kind==='support'?('<p class="paint-explain">'+lx('Die Auswahl bewertet die Geometrie. Brücken und tatsächliche Stützen nach dem Slicen prüfen.')+'</p>'):'')
 toolbar.insertAdjacentHTML('beforeend',button('underside','square',lx('Unterseite'),'outline small'))
 $('[data-paint-cmd=underside]',toolbar).addEventListener('click',()=>view.reset(true))
 caption.textContent=lx('Blick von unten · Ziehen zum Drehen · Mausrad zum Zoomen')
 const by=name=>$('[name="'+name+'"]',fields)
 const box=$('.paint-slope-summary',fields)
 function update(){
  const angle=clamp(+by('angle').value||1,1,90)
  const rad=angle*Math.PI/180
  const dx=Math.sin(rad),dy=-Math.cos(rad)
  const x=17+44*dx,y=53+44*dy
  $('.paint-slope-wall',fields).setAttribute('d','M17 53 L'+x+' '+y)
  $('.paint-slope-arc',fields).setAttribute('d','M17 32 A21 21 0 0 1 '+(17+21*dx)+' '+(53+21*dy))
  for(const b of $$('.paint-angles button',fields)){
   const active=b.dataset.paintCmd==='preset-'+angle
   b.classList.toggle('active',active)
   b.setAttribute('aria-pressed',String(active))
  }
  by('protect').disabled=+by('mark').value===0
  box.replaceChildren()
 }
 fields.addEventListener('input',e=>{
  if(e.target.name==='angle')by('tilt').value=e.target.value
  if(e.target.name==='tilt')by('angle').value=e.target.value
  update();queue()
 })
 fields.addEventListener('click',e=>{
  const cmd=e.target.closest('[data-paint-cmd]')?.dataset.paintCmd
  if(!cmd)return
  if(cmd==='first'){by('lo').value=first;by('hi').value=height}
  else if(cmd.startsWith('preset-'))by('tilt').value=by('angle').value=cmd.slice(7)
  else return
  update();queue()
 })
 update()
 return {
  frame:()=>stencilFrame('bottom'),
  options:()=>{
   const lo=+by('lo').value,hi=+by('hi').value
   return {value:+by('mark').value,angle:+by('angle').value,lo,hi,
    minimum:+by('minimum').value,protect:by('protect').checked,resolution:clamp((hi-lo)/10,.04,.12)}
  },
  show(r){
   const item=(text,label)=>'<div><strong>'+text+'</strong><span>'+label+'</span></div>'
   box.innerHTML=item(fmt(r.islands,0)+' / '+fmt(r.found,0),lx('Bereiche'))+
    item(fmt(r.selectedArea,2),lx('Fläche mm²'))+item(fmt(r.projected,2),lx('Draufsicht mm²'))
  }
 }
}

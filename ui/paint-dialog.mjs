import {lx} from './language.mjs'
import {S,$,$$,h,ic,field,toggle,modal,confirmFoot,fmt,chip} from './base.mjs'
import {world,combined} from './document.mjs'
import {PartView} from './part-view.mjs'
import {paintValue,markColor,markLabel} from './paint-brush.mjs'
import {button,numeric,picker,colorPickers} from './paint-form.mjs'
import {bandEditor} from './paint-bands.mjs'
import {stencilEditor} from './paint-stencil.mjs'
import {overhangEditor} from './paint-overhang.mjs'
import {paintChannel} from '../core/paint-jobs.mjs'
import {stencilFrame} from '../core/paint-stencil.mjs'

const settings={
 bands:{title:'Bänder gestalten',icon:'rows-3',submit:'Bänder anwenden'},
 stencil:{title:'Schablone auflegen',icon:'stamp',submit:'Motiv anwenden'},
 overhang:{title:'Überhänge markieren',icon:'triangle-right',submit:'Markieren'},
 cleanup:{title:'Kleine Inseln entfernen',icon:'sparkles',submit:'Inseln entfernen'},
 replace:{title:'Markierungen ersetzen',icon:'replace',submit:'Änderungen anwenden'}
}
const types={color:'Farbe',support:'Stützen',seam:'Naht'}
function cleanupEditor({fields,kind,queue}){
 fields.innerHTML=numeric('limit',lx('Maximale Inselfläche'),1,.001,1000000,'mm²')+
 ('<input type="range" min="-3" max="3" value="0" step=".025" name="size" aria-label="'+lx('Grenzfläche ändern')+'">')+
 ('<div class="line paint-scale"><small>'+lx('0,001 mm²')+'</small><small>1 mm²</small><small>'+lx('1.000 mm²')+'</small></div>')+
 field(lx('Zu prüfende Inseln'),picker(kind,'source','all',{all:true,erase:kind!=='color',source:true}))+
 toggle('includeBase',false,kind==='color'?lx('Grundfarbe einbeziehen'):lx('Unmarkierte Inseln einbeziehen'))+
 '<div class="paint-clean-summary"></div>'+
 ('<p class="paint-note">'+lx('Eine kleine Insel übernimmt die Markierung mit der längsten gemeinsamen Kante. Nur größere Nachbarn oberhalb der Grenzfläche kommen infrage. Freistehende Teile bleiben erhalten.')+'</p>')
 const by=name=>$('[name="'+name+'"]',fields)
 fields.addEventListener('input',e=>{
  if(e.target.name==='size')by('limit').value=+Math.pow(10,+by('size').value).toPrecision(3)
  if(e.target.name==='limit')by('size').value=Math.log10(+by('limit').value||1)
  by('includeBase').closest('label').hidden=by('source').value!=='all'
  queue()
 })
 return {
  options:()=>({source:by('source').value==='all'?null:+by('source').value,limit:+by('limit').value,includeBase:by('includeBase').checked}),
  show:r=>{
   $('.paint-clean-summary',fields).innerHTML='<div><strong>'+fmt(r.found,0)+('</strong><span>'+lx('Inseln')+'</span></div><div><strong>')+fmt(r.islands,0)+('</strong><span>'+lx('Ausgewählt')+'</span></div><div><strong>')+fmt(r.area,2)+'</strong><span>mm²</span></div>'
  }
 }
}
function replaceEditor({fields,kind,selected,queue,models}){
 const colour=kind==='color',cap=colour?S.tools.length:2
 const source=selected>0?selected:colour?models[0].slot:1
 const target=cap>1?(source%cap)+1:0
 fields.innerHTML=field(lx('Von'),picker(kind,'source',source,{erase:!colour,source:true}))+
  field(lx('Nach'),picker(kind,'target',target))+
  toggle('swap',false,lx('Beide Werte tauschen'))+
  (colour?toggle('preserve',true,lx('Unbemalte Flächen schützen')):'')+
  ('<p class="paint-note">'+lx('Wirkt auf alle ausgewählten Bauteile bis in einzelne Farbdetails. Für eine einzelne zusammenhängende Fläche die Inselauswahl im Malwerkzeug nutzen.')+'</p>')+
  (colour?('<p class="paint-note">'+lx('Die Filamentplätze der Bauteile bleiben zugewiesen. „Grundfarbe“ entfernt die explizite Markierung und zeigt das jeweilige Bauteilfilament.')+'</p>'):'')
 const by=name=>$('[name="'+name+'"]',fields)
 function update(){
  by('swap').disabled=colour&&+by('target').value===0
  if(by('swap').disabled)by('swap').checked=false
 }
 update()
 fields.addEventListener('input',()=>{update();queue()})
 return {options:()=>({source:+by('source').value,target:+by('target').value,onlyPainted:!!by('preserve')?.checked,swap:by('swap').checked})}
}
const editors={bands:bandEditor,stencil:stencilEditor,overhang:overhangEditor,cleanup:cleanupEditor,replace:replaceEditor}

export function paintDialog(mode,items,apply){
 const cfg=settings[mode],kind=S.brush.type,serial=S.serial
 const models=items.map(m=>({id:m.id,points:world(m),slot:m.slot,paint:paintChannel(m.paint,kind)}))
 if(models.reduce((sum,m)=>sum+m.points.length/9,0)>900000)throw Error(lx('Für die Vorschau höchstens 900.000 Dreiecke auswählen.'))
 const box=combined(items)
 const subtitle=lx(types[kind])+' · '+(items.length===1?items[0].name:items.length+(' '+lx('Bauteile')))
 let view,worker,controller,current=null,original=null,queued=null,sent=null,seq=0,busy=false,closed=false,timer,showBefore=false
 const d=modal({title:lx(cfg.title),icon:cfg.icon,subtitle,width:965,cls:'paint-dialog',
 body:'<div class="paint-work"><section class="paint-view">'+
 ('<div class="paint-toolbar"><div class="segment"><button type="button" data-paint-cmd="before">'+lx('Vorher')+'</button><button type="button" data-paint-cmd="after" class="active">'+lx('Vorschau')+'</button></div><span class="grow"></span>')+
 button('reset','expand','','outline',lx('Ansicht einpassen'))+'</div>'+
 '<div class="paint-stage"></div>'+
 ('<div class="paint-legend"></div><small class="paint-caption">'+lx('Ziehen zum Drehen · Mausrad zum Zoomen')+'</small></section>')+
 '<section class="paint-fields"></section></div>',
 foot:'<div class="paint-status grow" aria-live="polite"></div>'+confirmFoot(lx(cfg.submit),cfg.icon),
 onClose:()=>{
  closed=true;seq++;clearTimeout(timer);worker?.terminate();controller?.dispose?.();view?.dispose()
 },
 submit:()=>{
  if(!current||!current.result.edits||current.seq!==seq)return false
  if(S.serial!==serial||items.some(m=>!S.models.includes(m)||m.locked||m.hidden))throw Error(lx('Das Modell wurde geändert. Die Vorschau neu öffnen.'))
  apply({result:current.result,job:current.job,title:lx(cfg.title)})
 }})
 const fields=$('.paint-fields',d),stage=$('.paint-stage',d),toolbar=$('.paint-toolbar',d)
 const legend=$('.paint-legend',d),caption=$('.paint-caption',d)
 const status=$('.paint-status',d),submit=$('[type=submit]',d)
 const before=$('[data-paint-cmd=before]',d),after=$('[data-paint-cmd=after]',d)
 function state(text,level=''){
  status.className='paint-status grow '+level
  status.textContent=text
  submit.disabled=!current||current.seq!==seq||!current.result.edits
  stage.classList.toggle('paint-updating',level==='pending')
  stage.classList.toggle('paint-invalid',level==='error')
 }
 function display(reset=false){
  const shown=showBefore||!current?original:current.result
  if(!shown||closed)return
  const frame=controller.frame?.()||stencilFrame('front')
  const groups=shown.groups.map(({points,value})=>({points,color:markColor(kind,value)}))
  view.set(groups,frame,{reset})
  controller.setView?.(reset)
  legend.innerHTML=shown.groups.map(({value})=>'<span>'+chip(markColor(kind,value))+h(value===0?lx('Unmarkiert'):markLabel(kind,value))+'</span>').join('')
 }
 function failed(message){
  current=null
  state(message,'error')
 }
 function dispatch(){
  if(!queued||busy||closed||queued.seq!==seq)return
  busy=true
  sent=queued
  worker.postMessage(sent)
  queued=null
 }
 function queue(now=false){
  if(closed)return
  clearTimeout(timer)
  const ticket=++seq
  queued=null
  colorPickers(fields,kind)
  state(lx('Vorschau wird berechnet …'),'pending')
  timer=setTimeout(async()=>{
   if(ticket!==seq||closed)return
   try{
    if(!fields.querySelector(':invalid')){
     const options=await controller.options()
     if(ticket!==seq||closed)return
     queued={seq:ticket,job:{mode,kind,options}}
     dispatch()
    }else failed(lx('Eingaben und zulässige Werte prüfen.'))
   }catch(error){if(ticket===seq)failed(error.message)}
  },now?0:130)
 }
 function toggleBefore(value){
  showBefore=value
  stage.classList.toggle('paint-before',value)
  before.classList.toggle('active',value);after.classList.toggle('active',!value)
  before.setAttribute('aria-pressed',String(value));after.setAttribute('aria-pressed',String(!value))
  display()
 }
 before.addEventListener('click',()=>toggleBefore(true))
 after.addEventListener('click',()=>toggleBefore(false))
 $('[data-paint-cmd=reset]',d).addEventListener('click',()=>{view.reset(false);controller.setView?.(true)})
 try{
  view=new PartView(stage)
  controller=editors[mode]({fields,kind,stage,toolbar,caption,view,box,models,selected:paintValue(),queue,reframe:()=>display(true)})
  worker=new Worker(new URL('./paint-worker.mjs',import.meta.url),{type:'module'})
  worker.onmessage=({data})=>{
   if(closed)return
   try{
    if(data.seq===0){
     if(data.error){failed(data.error);return}
     original=data.result
     display(true)
     return
    }
    busy=false
    if(data.seq===seq){
     if(data.error)failed(data.error)
     else{
      const r=data.result
      current={seq,result:r,job:sent.job}
      display()
      controller.show?.(r)
      let message=r.edits?fmt(r.area,2)+' mm² · '+fmt(r.triangles,0)+(r.triangles===1?(' '+lx('geänderte Fläche')):(' '+lx('geänderte Flächen'))):lx('Keine Änderung für diese Auswahl.')
      if(mode==='cleanup'&&!r.edits)message=lx('Keine passenden Inseln gefunden.')
      if(mode==='stencil'&&!r.edits)message=lx('Keine Änderung. Position und Markierung prüfen.')
      if(mode==='overhang'&&!r.edits)message=!r.found?lx('Keine passenden Überhänge im Höhenbereich.'):!r.islands?lx('Alle Bereiche liegen unter der Mindestfläche.'):lx('Keine Änderung. Markierung und Schutz prüfen.')
      state(message,r.edits?'ready':'')
     }
    }
    dispatch()
   }catch(error){failed(error.message)}
  }
  worker.onerror=event=>{event.preventDefault();busy=false;failed(lx('Vorschau fehlgeschlagen. Weniger Bauteile auswählen.'))}
  worker.postMessage({models,kind,seq:0})
  queue(true)
 }catch(error){d.close();throw error}
 return d
}

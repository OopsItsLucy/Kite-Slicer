import {S,$,$$,use,call,modal,confirmFoot,toast,h,fmt,cleanName,chip} from './base.mjs'
import {bed,process,copyProcess,edit,appendModels,nextPlate,makeModel} from './document.mjs'
import {button} from './paint-form.mjs'
import {connectPicture,decodeImage} from './image-source.mjs'
import {reliefControls} from './relief-controls.mjs'
import {ReliefPreview} from './relief-preview.mjs'
import {layerTop,reliefPaint} from '../core/relief.mjs'
import {reliefExample} from '../core/relief-image.mjs'
import {bedCheck,planBed,rect,towerPosition,towerSize,touches} from '../core/bed.mjs'

const modes={solid:'3D',image:'Vorlage',height:'Höhenbild',light:'Lichtbild'}
const actions='<div class="relief-views segment">'+Object.entries(modes).map(([id,title])=>
 '<button type="button" class="'+(id==='solid'?'active':'')+'" data-view="'+id+'">'+title+'</button>').join('')+'</div>'
function previewBody(){
 return '<div class="relief-work"><section class="relief-display"><div class="relief-viewbar">'+actions+
 '<span class="grow"></span>'+button('top','square','','outline','Senkrecht von oben')+button('reset','expand','','outline','3D-Ansicht zurücksetzen')+'</div>'+
 '<div class="relief-stage"></div>'+
 '<div class="relief-legend"></div><div class="relief-caption"></div>'+
 '<div class="relief-layer">'+
 '<div class="line"><strong class="relief-level">Schichtvorschau</strong><span class="grow"></span><small class="relief-remaining"></small>'+
 button('all','layers-3','Alle','small ghost')+'</div>'+
 '<div class="relief-ruler"><div class="relief-colors"></div><input type="range" min="1" max="1" value="1" name="level" aria-label="Schnitt durch die Schichten"></div></div>'+
 '<div class="relief-gain" hidden><div class="line"><strong>Hinterleuchtung</strong><span class="grow"></span><output>1,6×</output></div><input type="range" min=".25" max="6" step=".05" value="1.6" name="gain" aria-label="Hinterleuchtung"></div>'+
 '<div class="relief-image-info" hidden></div></section><section class="relief-controls"></section></div>'
}
function positionFor(result){
 const e=bed(),n=S.tools.length,p=process()
 if(result.height>e.H)throw Error('Das Relief überschreitet die Bauhöhe des Druckers.')
 const w=result.width,d=result.depth,check=bedCheck(e,n)
 const centered=rect(e.cx-w/2,e.cy-d/2,w,d)
 const find=reserved=>planBed(e,[{id:'relief',w,d}],{n,reserved,rotate:false,gap:4,margin:1}).arranged[0]
 let area=check.bounds(centered)?centered:find([])
 if(!area)throw Error('Für diese Druckplatte die Breite verkleinern oder den Bildausschnitt drehen.')
 if(result.used.length>1&&p.enable_prime_tower!=='0'){
  const dims=towerSize(S.meta,n,p)
  const reserve=used=>{
   const pt=towerPosition(e,n,dims,used)
   return rect(pt.x+dims.dx,pt.y+dims.dy,dims.w,dims.d)
  }
  const preferred=reserve([area])
  if(!check.bounds(preferred)||touches(area,preferred,2)){
   const tower=reserve([])
   const next=check.bounds(tower)&&find([tower])
   if(!next)throw Error('Platz für den Spülturm fehlt. Gesamtbreite verkleinern.')
   area=next
  }
 }
 return [area.minX+w/2,area.minY+d/2,result.height/2]
}
function plateNote(result,options){
 const rows=['Farbrelief · '+fmt(result.width,2)+' × '+fmt(result.depth,2)+' × '+fmt(result.height,3)+' mm',
  fmt(options.layer,3)+' mm Schichthöhe · '+fmt(options.first,3)+' mm erste Schicht']
 if(options.mode==='stack'){
  rows.push(options.manual?'Pausen für manuellen Filamentwechsel':'Filamentfolge für die gesamte Platte')
  for(const s of result.segments)rows.push('Ab Schicht '+s.from+' · Z '+fmt(s.z,3)+' mm · '+(options.manual?s.color:'Platz '+s.slot))
  rows.push('Bei Änderungen an Geometrie oder Schichthöhe die Aktionen in der Druckvorschau prüfen.')
 }
 if(options.mode==='palette')rows.push('Bildfarben als bearbeitbare Oberflächenmarkierungen')
 return rows.join('\n')
}
function insertRelief({result,options,position},image,newPage){
 const label=image.example?'Abend am See':cleanName(image.name)
 const name=('Farbrelief · '+label).slice(0,100)
 const m=makeModel(result.points,name,{slot:result.slot,paint:reliefPaint(result),position})
 const profile=copyProcess()
 Object.assign(profile.settings,{layer_height:String(options.layer),initial_layer_print_height:String(options.first)})
 if(options.dense)Object.assign(profile.settings,{sparse_infill_density:'100%',sparse_infill_pattern:S.meta.engine==='cp'?'zig-zag':'rectilinear'})
 edit('Farbrelief einfügen',()=>{
  if(newPage){nextPlate(name);S.current=S.plates.length-1}
  appendModels([m],{keep:true})
  S.plate.name=name;S.plate.note=plateNote(result,options);S.plate.processProfile=profile
  S.plate.events=result.events;S.plate.tower=null
  S.tool='select'
 },'plates')
 S.renderer.view('focus')
 toast(options.manual?'Relief mit Pausen eingefügt. Farbfolge in der Plattennotiz prüfen.':'Farbrelief eingefügt.')
}
function metrics(result,options){
 const dim=fmt(result.width,2)+' × '+fmt(result.depth,2)+' × '+fmt(result.height,3)+' mm'
 const events=options.mode==='stack'?' · '+result.events.length+' '+(options.manual?'Pausen':'Wechsel'):''
 const materials=options.manual?'Handwechsel':result.used.length+' '+(result.used.length===1?'Filament':'Filamente')
 return '<b>'+dim+'</b><small>'+fmt(result.volume/1000,2)+' cm³ · '+materials+events+'</small>'
}
function caption(mode,r,o){
 if(mode==='image')return 'Gewählter Bildausschnitt vor der Umrechnung in Schichthöhen'
 if(mode==='height')return 'Hell steht für höhere Flächen. Dunkel steht für niedrigere Flächen.'
 if(mode==='light')return 'Geschätztes Durchlicht · Filament, Füllung und Beleuchtung beeinflussen das Ergebnis.'
 if(o.mode==='stack'&&o.stack.length>r.segments.length)return 'Das Bild erreicht nicht alle Startschichten. Höhere Wechsel entfallen.'
 if(o.manual)return 'Geplante Farben für den Handwechsel · Die Platte erhält Pausen.'
 return 'Ziehen zum Drehen · Mausrad zum Zoomen · Regler für den Geometrieschnitt'
}

export async function photoRelief(file){
 if(S.working)throw Error('Die laufende Berechnung zuerst abschließen.')
 if(S.view!=='prepare')await call('navigate','prepare')
 const example=()=>({...reliefExample(),example:true})
 const initial=file?.data?await decodeImage(file):example()
 const serial=S.serial
 const starter=S.showcase&&S.plates.length===1
 const newPage=!starter&&Boolean(S.models.length||S.plate.events.length||S.plate.note||S.plate.tower)
 if(newPage&&S.plates.length>=96)throw Error('Keine freie Druckplatte. Zuerst eine Platte freigeben.')
 let closed=false,timer,seq=0,current=null,busy=false,pending,active,lastImage,worker,preview,controls,disconnect
 const d=modal({title:'Farbrelief aus Bild',subtitle:newPage?'Eigene Druckplatte mit separatem Prozess':'Schichthöhen und Filamentfolge gelten für diese Platte',
  icon:'image',width:1080,cls:'relief-dialog',body:previewBody(),
  foot:'<div class="relief-status grow" aria-live="polite"></div>'+confirmFoot(newPage?'Neue Platte anlegen':'Relief einfügen','plus'),
  submit:()=>{
   if(!current||current.seq!==seq||!current.position)return false
   if(S.serial!==serial)throw Error('Die Druckplatte wurde geändert. Das Relief neu öffnen.')
   insertRelief(current,controls.image(),newPage)
  },
  onClose:()=>{
   closed=true;seq++;clearTimeout(timer);disconnect?.();worker?.terminate();preview?.dispose()
  }})
 $('form',d).noValidate=true
 const fields=$('.relief-controls',d),host=$('.relief-stage',d),submit=$('[type=submit]',d)
 const status=$('.relief-status',d),slider=$('[name=level]',d),gain=$('[name=gain]',d)
 const card=$('.relief-display',d)
 const by=key=>$('[data-paint-cmd="'+key+'"]',d)
 function state(html,level=''){
  status.innerHTML=html;status.className='relief-status grow '+level
  submit.disabled=!current||current.seq!==seq||!current.position
  host.classList.toggle('pending',level==='pending')
  host.classList.toggle('stale',level==='error'&&current?.seq!==seq)
  controls?.map.current(current?.seq===seq)
 }
 function layerInfo(){
  if(!current)return
  const {result:r,options:o}=current
  const n=+slider.value
  const z=layerTop(n,o)
  $('.relief-level',d).textContent='Schicht '+n+' von '+r.maximum
  $('.relief-remaining',d).textContent='Z '+fmt(z,3)+' mm'
  const segment=r.segments.find(s=>s.from<=n&&s.to>=n)
  for(const el of $$('[data-level]',d))el.classList.toggle('current',+el.dataset.level===segment?.from)
 }
 function showViewInfo(){
  if(!current)return
  const {result:r,options:o}=current,mode=preview.mode
  const solid=mode==='solid'
  for(const b of $$('[data-view]',d)){
   b.classList.toggle('active',mode===b.dataset.view)
   b.setAttribute('aria-pressed',String(mode===b.dataset.view))
  }
  by('top').hidden=by('reset').hidden=!solid
  $('.relief-layer',d).hidden=!solid
  $('.relief-gain',d).hidden=mode!=='light'
  $('.relief-image-info',d).hidden=solid||mode==='light'
  const label=mode==='height'?fmt(r.thin,3)+' bis '+fmt(r.height,3)+' mm · '+r.maximum+' Schichten':
   r.cols+' × '+r.rows+' Bildzellen · '+fmt(r.dx,3)+' × '+fmt(r.dy,3)+' mm'
  $('.relief-image-info',d).textContent=label
  $('.relief-caption',d).textContent=caption(mode,r,o)
 }
 function results(r,o){
  const count=r.maximum
  slider.max=count;slider.value=count
  controls.map.data(r.histogram)
  const legend=$('.relief-legend',d)
  if(o.mode==='stack'){
   legend.innerHTML=r.segments.map(item=>'<button type="button" data-level="'+item.from+'" data-tip="Schicht '+item.from+' bis '+item.to+'">'+chip(item.color)+(o.manual?'Ab '+item.from:'Platz '+item.slot+' · '+item.from+'–'+item.to)+'</button>').join('')
  }else legend.innerHTML=r.used.map(slot=>'<span>'+chip(o.colors[slot-1])+'Platz '+slot+'</span>').join('')
  const colors=$('.relief-colors',d)
  colors.innerHTML=r.segments.map(item=>'<i style="flex:'+(item.to-item.from+1)+';background:'+item.color+'"></i>').join('')
  showViewInfo();layerInfo()
 }
 function fail(message){state(h(message),'error')}
 function dispatch(){
  if(!pending||busy||pending.seq!==seq||closed)return
  active=pending;pending=null;busy=true
  const image=controls.image(),changed=image!==lastImage
  worker.postMessage({seq:active.seq,options:active.options,image:changed?image:undefined})
  lastImage=image
 }
 function update(immediate=false){
  if(closed)return
  clearTimeout(timer)
  const ticket=++seq
  pending=null
  state('Relief wird berechnet …','pending')
  timer=setTimeout(()=>{
   if(ticket!==seq||closed)return
   try{
    pending={seq:ticket,options:controls.options()}
    dispatch()
   }catch(error){fail(error.message)}
  },immediate?0:145)
 }
 function cut(level){
  if(!current)return
  slider.value=level
  if(preview.mode!=='solid'){preview.show('solid');showViewInfo()}
  preview.cut(+slider.value);layerInfo()
 }
 card.addEventListener('click',e=>{
  if(!current)return
  const target=e.target.closest('button')
  if(!target)return
  if(target.dataset.view){preview.show(target.dataset.view);showViewInfo()}
  if(target.dataset.level)cut(+target.dataset.level)
  if(target.dataset.paintCmd==='reset')preview.reset()
  if(target.dataset.paintCmd==='top')preview.reset(true)
  if(target.dataset.paintCmd==='all')cut(+slider.max)
 })
 slider.addEventListener('input',()=>cut(+slider.value))
 gain.addEventListener('input',()=>{
  $('.relief-gain output',d).textContent=fmt(+gain.value,2)+'×'
  preview.setGain(+gain.value)
 })
 try{
  preview=new ReliefPreview(host)
  controls=reliefControls(fields,{process:process(),bed:bed(),update,example})
  controls.source(initial,true)
  disconnect=connectPicture($('.relief-work',d),{side:1024,load:image=>controls.source(image),error:message=>toast(message,'error')})
  worker=new Worker(new URL('./relief-worker.mjs',import.meta.url),{type:'module'})
  worker.onmessage=({data})=>{
   if(closed)return
   busy=false
   if(data.seq===seq){
    try{
     if(data.error)throw Error(data.error)
     const r=data.result,o=active.options
     current={seq,result:r,options:o}
     preview.set(r,o);results(r,o)
     current.position=positionFor(r)
     state(metrics(r,o),'ready')
    }catch(error){fail(error.message)}
   }
   dispatch()
  }
  worker.onerror=e=>{e.preventDefault();busy=false;fail('Das Relief ließ sich nicht berechnen. Ein kleineres Bild oder gröberes Raster wählen.')}
  update(true)
 }catch(error){d.close();throw error}
 return d
}
export function registerRelief(){use({photoRelief})}

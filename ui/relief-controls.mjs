import {S,$,$$,field,h,ic,chip,opt,numberInput,fmt,clamp} from './base.mjs'
import {button,selectField,picker,colorPickers,numeric} from './paint-form.mjs'
import {layerMap} from './relief-layout.mjs'
import {pictureButton} from './image-source.mjs'
import {reduceImage,matchPalette,rgb} from '../core/image-palette.mjs'
import {regularStack,layerTop} from '../core/relief.mjs'

const toggle=(name,on,label)=>'<label class="toggle"><input type="checkbox" name="'+name+'" '+(on?'checked':'')+'><span></span><b>'+h(label)+'</b></label>'
const choice=(name,values,current)=>'<select name="'+name+'">'+values.map(([id,text])=>opt(id,text,current)).join('')+'</select>'
const num=(name,value,min,max,unit='mm',step='any',attrs='')=>numberInput(name,value,min,max,step,unit,'required '+attrs)
const slider=(key,label,min,max,value,step=1,unit='')=>'<label class="relief-slider"><span>'+label+'</span><output data-value="'+key+'">'+value+unit+'</output><input type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'" name="'+key+'" data-unit="'+unit+'"></label>'
const section=(name,body)=>'<section data-section="'+name+'" hidden>'+body+'</section>'
const swatch=(key,current)=>picker('color',key,current,{erase:false})
const luminance=color=>{const [r,g,b]=rgb(color);return (.2126*r+.7152*g+.0722*b)/255}
const note=text=>'<p class="relief-note">'+h(text)+'</p>'
function tabs(keys){
 return '<div class="relief-tabs segment">'+Object.entries(keys).map(([id,title])=>'<button type="button" data-panel="'+id+'">'+title+'</button>').join('')+'</div>'
}

export function reliefControls(root,{process,bed,update,example}){
 const colors=S.tools.map(t=>t.color),multi=colors.length>1
 const minLayer=+S.meta.minLayer||.05,maxLayer=+S.meta.maxLayer||.4
 const layer=clamp(parseFloat(process.layer_height)||.2,minLayer,maxLayer)
 const first=clamp(parseFloat(process.initial_layer_print_height)||layer,.02,1.5)
 const base=clamp(Math.round(.65/layer),2,12),detail=clamp(Math.round(2.5/layer),8,42)
 const defaultWidth=Math.max(15,Math.min(96,Math.floor(Math.min(bed.W,bed.D)*.55)))
 const choices=[['mono','Einfarbig'],['stack','Farbwechsel nach Schicht'],['palette','Bildfarben zuordnen']]
 const mode=multi?'stack':'mono'
 const blurb=multi?'Du kannst die Filamente nach Schichthöhe wechseln oder die Bildflächen einzeln zuordnen.':'Mit einem Filament ist eine Schichtfolge mit manuellen Pausen möglich. Für automatische Wechsel und Bildfarben in der Seitenleiste weitere Plätze einrichten.'
 root.innerHTML='<div class="relief-source">'+pictureButton('Eigenes Bild öffnen')+button('example','rotate-ccw','','outline','Beispielbild laden')+'</div>'+
 tabs({image:'Bild',print:'Aufbau',colors:'Farben'})+
 '<div class="relief-scroll">'+
 section('image',
 '<div class="grid2">'+numeric('width','Gesamtbreite',defaultWidth,3,2000)+selectField('aspect','Zuschnitt',[[0,'Original'],[1,'Quadrat'],[4/3,'4 zu 3'],[3/4,'3 zu 4'],[16/9,'16 zu 9'],[9/16,'9 zu 16']],0)+'</div>'+
 '<div class="line relief-transform">'+button('left','rotate-ccw','','outline','90° nach links')+button('right','rotate-cw','','outline','90° nach rechts')+button('flip','flip-horizontal-2','Spiegeln','outline small')+'<span class="grow"></span>'+button('normal','refresh-ccw','Zurücksetzen','ghost small')+'</div>'+
 slider('zoom','Bildausschnitt',100,500,100,1,' %')+
 '<div class="grid2 relief-pan" hidden>'+slider('panX','Horizontal',-100,100,0,1,' %')+slider('panY','Vertikal',-100,100,0,1,' %')+'</div>'+
 '<div class="relief-curve">'+slider('brightness','Helligkeit',-70,70,0,1,' %')+slider('contrast','Kontrast',10,300,100,1,' %')+slider('gamma','Gamma',.25,3,1,.05)+'</div>'+
 '<div class="relief-switches">'+toggle('stretch',true,'Tonwerte spreizen')+toggle('darkHigh',!multi,'Dunkle Stellen höher')+'</div>'+
 '<p class="relief-subtle">Die Bildmitte bleibt beim Zoomen erhalten. Transparente Bereiche liegen auf dem Sockel.</p>')+
 section('print',
 '<div class="grid2">'+numeric('layer','Schichthöhe',layer,minLayer,maxLayer)+numeric('first','Erste Schicht',first,Math.min(first,minLayer),Math.max(first,maxLayer))+'</div>'+
 '<div class="grid2">'+numeric('base','Sockelschichten',base,1,160,'',1)+numeric('detail','Reliefschichten',detail,1,320,'',1)+'</div>'+
 '<div class="relief-count"></div>'+
 '<div class="grid2">'+numeric('margin','Rahmenbreite',2.4,0,100)+selectField('frameMode','Rahmenhöhe',[['high','Maximal'],['low','Sockel'],['custom','Eigene Höhe']],'high')+'</div>'+
 '<div class="relief-frame-value" hidden>'+numeric('frameLevel','Rahmenschichten',base+detail,1,base+detail,'',1)+'</div>'+
 '<div class="grid2">'+selectField('pitch','Bildraster',[[.2,'0,20 mm'],[.3,'0,30 mm'],[.4,'0,40 mm'],[.5,'0,50 mm'],[.6,'0,60 mm'],[.8,'0,80 mm'],[1,'1,00 mm'],[1.4,'1,40 mm']],.5)+
 selectField('soften','Glättung',[[0,'Aus'],[1,'Leicht'],[2,'Mittel'],[4,'Stark']],1)+'</div>'+
 toggle('dense',true,'100 % Füllung für das Relief')+
 note('Schichthöhen und Füllung gelten nur für die Reliefplatte. Die Vorschau zeigt eine geometrische Schichtansicht. Die tatsächlichen Bahnen entstehen beim Slicen.'))+
 section('colors',
 field('Farbmodus',choice('mode',choices,mode))+
 '<div class="relief-slot">'+field('Filament für den Grundkörper',swatch('baseSlot',S.slot))+'</div>'+
 '<div class="relief-mono">'+note(blurb)+'</div>'+
 '<div class="relief-stack">'+
 '<div class="line">'+toggle('manual',!multi,'Pausen zum Handwechsel')+button('add','plus','Abschnitt','outline small')+'</div>'+
 '<div class="relief-layout"></div><div class="relief-sequence"></div>'+
 '<div class="line relief-stack-actions">'+button('space','equal','Gleiche Höhe','ghost small')+button('reverse','arrow-up-down','Umkehren','ghost small')+button('sort','sun','Nach Helligkeit','ghost small')+'</div>'+
 '<p class="relief-stack-note relief-subtle"></p></div>'+
 '<div class="relief-palette">'+
 '<div class="line">'+field('Bildfarben',choice('colors',Array.from({length:8},(_,i)=>[i+1,'Bis zu '+(i+1)]),Math.min(8,Math.max(2,colors.length))))+
 button('remap','wand-sparkles','Neu zuordnen','outline small')+'</div>'+
 toggle('perColor',false,'Höhe je Bildfarbe festlegen')+'<div class="relief-inks"></div>'+
 note('Die Farbe liegt auf der Reliefoberfläche. Mehrere Farben pro Schicht können viele Filamentwechsel erfordern.')+'</div>'+
 '<div class="relief-optics"><div class="line"><strong>'+ic('sun',16)+' Lichtdurchlass</strong></div>'+
 '<div class="relief-half">'+numeric('half','Halbwertsdicke',1,.05,30)+'</div>'+
 toggle('compensate',false,'Höhen für Durchlicht anpassen')+
 '<p class="relief-subtle">Die Halbwertsdicke ist die geschätzte Materialstärke, bei der noch die Hälfte des Lichts durchtritt. Die Lichtansicht dient zur Orientierung.</p></div>')+
 '</div>'
 const by=name=>$('[name="'+name+'"]',root)
 if(!multi)$('[value="palette"]',by('mode')).disabled=true
 const cmd=name=>$('[data-paint-cmd="'+name+'"]',root)
 const panel=name=>$('[data-section="'+name+'"]',root)
 const sequence=$('.relief-sequence',root),inkList=$('.relief-inks',root)
 const total=()=>+by('base').value + +by('detail').value
 const firstSlot=()=>+by('baseSlot').value
 let image,turn=0,mirror=false,manualLayout=false,changedTone=false,palette=[],error=''
 const sorted=colors.map((c,i)=>i+1).sort((a,b)=>luminance(colors[a-1])-luminance(colors[b-1]))
 let rows=multi?sorted.slice(0,8).map(slot=>({slot,color:colors[slot-1],half:1})):
  [colors[0],'#f4a452','#ffefd7'].map(color=>({slot:1,color,half:1}))
 const map=layerMap($('.relief-layout',root),starts=>{
  manualLayout=true
  for(let i=1;i<rows.length;i++){
   rows[i].from=starts[i]
   by('from'+i).value=starts[i]
  }
  sync();update()
 })
 function choosePanel(name){
  for(const button of $$('[data-panel]',root)){
   const active=button.dataset.panel===name
   button.classList.toggle('active',active)
   button.setAttribute('aria-pressed',String(active))
  }
  for(const section of $$('[data-section]',root))section.hidden=section.dataset.section!==name
  $('.relief-scroll',root).scrollTop=0
 }
 function distribute(){
  if(!integerCounts()||total()<rows.length)return
  const spread=regularStack(rows.map(r=>r.slot),+by('base').value,+by('detail').value)
  rows.forEach((row,i)=>row.from=spread[i].from)
  manualLayout=false
 }
 function integerCounts(){return ['base','detail'].every(k=>by(k).checkValidity())}
 function stackRows(){
  const manual=by('manual').checked
  const top=total()
  sequence.innerHTML='<div class="relief-stack-row relief-stack-title"><span>Ab Schicht</span><span>'+(manual?'Farbe':'Filament')+'</span><span data-tip="Halbwertsdicke für die Lichtansicht in Millimetern">Halbwert</span><span></span></div>'+
   rows.map(({slot,from,color,half},i)=>'<div class="relief-stack-row" data-row="'+i+'">'+
    num('from'+i,from,1,top,'',1,'aria-label="Ab Schicht für Abschnitt '+(i+1)+'" '+(i?'':'readonly'))+
    (manual?'<input type="color" name="color'+i+'" value="'+color+'" aria-label="Farbe für Abschnitt '+(i+1)+'">':swatch('slot'+i,slot))+
    num('half'+i,half,.05,30,'mm','any','aria-label="Halbwertsdicke für Abschnitt '+(i+1)+'"')+
    button('remove','x','','tiny','Abschnitt entfernen')+'</div>').join('')
  for(const b of $$('[data-paint-cmd=remove]',sequence))b.disabled=rows.length<=2
  cmd('add').disabled=rows.length>=Math.min(16,top)
  $('.relief-stack-note',root).textContent=manual?
   'Die Farben im Modell sind ein Vorschlag. Die Platte erhält Pausen für den Handwechsel. Vor dem Drucken die Pausen und die Farbfolge prüfen.':
   'Jeder Wechsel gilt ab der angegebenen Schicht für die gesamte Platte. Die letzte Spalte steuert die Lichtansicht.'
  colorPickers(sequence,'color')
 }
 function buildPalette(){
  if(!image)return
  try{
   const reduced=reduceImage(image,{limit:+by('colors').value,alpha:1})
   const slots=matchPalette(reduced.palette,colors)
   palette=reduced.palette.map((p,i)=>({...p,slot:slots[i],height:Math.round((by('darkHigh').checked?1-luminance(p.color):luminance(p.color))*100)/100}))
   error=''
  }catch(e){palette=[];error=e.message}
  paletteRows()
 }
 function paletteRows(){
  const fixed=by('perColor').checked
  inkList.classList.toggle('fixed',fixed)
  inkList.innerHTML='<div class="relief-ink relief-stack-title"><span>Vorlage</span><span>Filament</span>'+(fixed?'<span>Höhe</span>':'')+'</div>'+
   palette.map(({color,slot,share,height},i)=>'<div class="relief-ink">'+
    '<span data-tip="'+h(color)+'">'+chip(color)+fmt(share*100,1)+' %</span>'+swatch('ink'+i,slot)+
    (fixed?num('level'+i,Math.round(height*100),0,100,'%',1,'aria-label="Relative Höhe der Bildfarbe '+(i+1)+'"'):'')+'</div>').join('')
  colorPickers(inkList,'color')
 }
 function sync(){
  const mode=by('mode').value,stack=mode==='stack',regions=mode==='palette',fixed=regions&&by('perColor').checked
  $('.relief-mono',root).hidden=mode!=='mono'
  $('.relief-stack',root).hidden=!stack
  $('.relief-palette',root).hidden=!regions
  $('.relief-half',root).hidden=stack
  $('.relief-slot',root).hidden=stack&&!by('manual').checked
  by('manual').disabled=!multi
  by('frameMode').disabled=!+by('margin').value
  const custom=+by('margin').value>0&&by('frameMode').value==='custom'
  $('.relief-frame-value',root).hidden=!custom
  by('frameLevel').disabled=!custom
  by('frameLevel').max=total()
  $('.relief-pan',root).hidden=+by('aspect').value===0&&+by('zoom').value===100
  for(const name of ['compensate','gamma','stretch','brightness','contrast','darkHigh'])by(name).disabled=fixed
  for(const el of $$('input[type=range]',root)){
   const label=$('[data-value="'+el.name+'"]',root)
   if(label)label.textContent=fmt(+el.value,2)+(el.dataset.unit||'')
  }
  const opts={layer:+by('layer').value,first:+by('first').value}
  $('.relief-count',root).textContent=fmt(total(),0)+' Schichten · '+fmt(layerTop(+by('base').value,opts),3)+' bis '+fmt(layerTop(total(),opts),3)+' mm'
  cmd('flip').classList.toggle('active',mirror)
  colorPickers(root,'color')
  if(stack)map.layout(rows.map(r=>({from:r.from,color:by('manual').checked?r.color:colors[r.slot-1]})),total())
 }
 function source(pic,initial=false){
  image=pic
  const b=$('[data-picture]',root)
  $('b',b).textContent=pic.example?'Eigenes Bild öffnen':pic.name
  $('small',b).textContent=pic.example?'Beispiel · Abend am See':pic.sourceWidth+' × '+pic.sourceHeight+' px · Bild wechseln'
  turn=0;mirror=false
  by('zoom').value=100;by('panX').value=by('panY').value=0
  if(by('mode').value==='palette')buildPalette()
  else palette=[]
  sync()
  if(!initial)update(true)
 }
 function options(){
  const mode=by('mode').value,manual=by('manual').checked
  if(mode==='palette'&&error)throw Error(error)
  if(mode==='palette'&&!multi)throw Error('Für Bildfarben zunächst weitere Filamentplätze einrichten.')
  if(mode==='stack'&&rows.length>total())throw Error('Mehr Reliefschichten oder weniger Farbabschnitte wählen.')
  for(const input of $$('input:invalid',root)){
   if(input.closest('.relief-stack[hidden],.relief-half[hidden],.relief-palette[hidden]'))continue
   const label=input.closest('.field')?.firstElementChild?.textContent||input.getAttribute('aria-label')||'Wert'
   throw Error(label+' prüfen · '+input.min+' bis '+input.max)
  }
  const number=key=>+by(key).value
  return {
   mode,manual:mode==='stack'&&manual,colors,baseSlot:firstSlot(),turn,mirror,
   zoom:number('zoom')/100,aspect:number('aspect'),panX:number('panX')/100,panY:number('panY')/100,
   width:number('width'),margin:number('margin'),pitch:number('pitch'),
   frame:by('frameMode').value==='high'?total():by('frameMode').value==='low'?number('base'):number('frameLevel'),
   first:number('first'),layer:number('layer'),base:number('base'),detail:number('detail'),
   contrast:number('contrast')/100,brightness:number('brightness')/100,gamma:number('gamma'),
   soften:number('soften'),stretch:by('stretch').checked,darkHigh:by('darkHigh').checked,
   perColor:by('perColor').checked,compensate:by('compensate').checked,half:mode==='stack'?1:number('half'),
   stack:rows.map(row=>({...row})),palette:palette.map(entry=>({...entry})),dense:by('dense').checked
  }
 }
 root.addEventListener('input',e=>{
  const el=e.target,key=el.name
  if(!key)return
  const id=key.match(/^(from|slot|color|half|ink|level)(\d+)$/)
  if(id){
   const [,name,number]=id,i=+number
   if(name==='ink')palette[i].slot=+el.value
   else if(name==='level')palette[i].height=+el.value/100
   else{
    rows[i][name]=name==='color'?el.value:+el.value
    if(name==='slot')rows[i].color=colors[+el.value-1]
    if(name==='from')manualLayout=true
   }
  }
  if(key==='darkHigh')changedTone=true
  if(key==='mode'){
   if(!changedTone)by('darkHigh').checked=el.value!=='stack'
   if(el.value==='palette'&&!palette.length)buildPalette()
   if(el.value==='stack')stackRows()
  }
  if(key==='manual')stackRows()
  if(key==='colors')buildPalette()
  if(key==='perColor')paletteRows()
  if((key==='base'||key==='detail')&&integerCounts()){
   if(!manualLayout)distribute()
   stackRows()
  }
  sync();update()
 })
 root.addEventListener('click',e=>{
  const tab=e.target.closest('[data-panel]')
  if(tab){choosePanel(tab.dataset.panel);return}
  const target=e.target.closest('[data-paint-cmd]'),key=target?.dataset.paintCmd
  if(!key)return
  if(key==='example'){source(example());return}
  if(key==='left'||key==='right')turn=(turn+(key==='left'?270:90))%360
  else if(key==='flip')mirror=!mirror
  else if(key==='normal'){
   turn=0;mirror=false;changedTone=false
   for(const name of ['zoom','contrast'])by(name).value=100
   for(const name of ['panX','panY','brightness','aspect'])by(name).value=0
   by('gamma').value=1;by('stretch').checked=true;by('darkHigh').checked=by('mode').value!=='stack'
  }else if(key==='remap')buildPalette()
  else if(['add','remove','sort','reverse','space'].includes(key)){
   if(key==='add'&&rows.length<Math.min(16,total())){
    const widths=rows.map(({from},i)=>(rows[i+1]?.from??total()+1)-from)
    if(widths.some(n=>!Number.isInteger(n)||n<=0))manualLayout=false
    const index=manualLayout?widths.indexOf(Math.max(...widths)):rows.length-1
    const slot=(rows[index].slot%colors.length)+1
    const from=rows[index].from+Math.floor(widths[index]/2)
    rows.splice(index+1,0,{slot,from,color:by('manual').checked?'#84cdb4':colors[slot-1],half:1})
   }
   if(key==='remove'&&rows.length>2){
    rows.splice(+target.closest('[data-row]').dataset.row,1)
    rows[0].from=1
   }
   if(key==='reverse'||key==='sort'){
    const starts=rows.map(r=>r.from)
    const ink=row=>by('manual').checked?row.color:colors[row.slot-1]
    if(key==='reverse')rows.reverse()
    else rows.sort((a,b)=>luminance(ink(a))-luminance(ink(b)))
    rows.forEach((r,i)=>r.from=starts[i])
   }else if(!manualLayout||key==='space')distribute()
   stackRows()
   if(key==='add')sequence.scrollTop=sequence.scrollHeight
  }else return
  sync();update()
 })
 distribute();stackRows();sync();choosePanel(multi?'colors':'image')
 return {source,options,choosePanel,image:()=>image,map}
}

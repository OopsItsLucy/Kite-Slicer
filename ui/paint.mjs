import {S,$,h,ic,ib,btn,act,field,hint,numberInput,toggle,modal,confirmFoot,ask,clamp,fmt,chip,shortMat,use,emit,on,call,toast} from './base.mjs'
import {bed,bounds,record,snapshot,restore,select,changed,edit,process,activeProcess} from './document.mjs'
import {facets} from '../core/inspect.mjs'
import {bandSampler,paintFace} from '../core/paint-masks.mjs'
import {preparePaint,paintValue,pickValue,paintPixels,clearPaintHover,previewPaint,markLabel} from './paint-brush.mjs'
import {paintDialog} from './paint-dialog.mjs'

let stroke
const defaultBrush={mode:'brush',radius:3,type:'color',marker:1,angle:18,slot:1,precision:true,erase:false,band:2,front:true,same:false}
const types={color:'Farbe',support:'Stützen',seam:'Naht'}
const names={brush:'Pinsel',fill:'Fläche füllen',island:'Insel füllen',height:'Höhenband',facet:'Dreieck',sample:'Pipette'}
const modes={brush:'paintbrush',fill:'paint-bucket',island:'lasso-select',height:'layers-2',facet:'triangle',sample:'pipette'}
const descriptions={
 brush:'Links malen, rechts löschen. Alt nimmt eine Markierung auf. Strg oder ⌘ und Ziehen dreht die Ansicht.',
 fill:'Füllt benachbarte Dreiecke bis zur gewählten Kantenneigung. Rechtsklick löscht die Auswahl.',
 island:'Füllt die zusammenhängende Farbe oder Markierung unter dem Zeiger bis an die nächste Farbgrenze.',
 height:'Klicken setzt ein umlaufendes Band in der Höhe des Zeigers.',
 facet:'Ein Klick ersetzt die gesamte Dreiecksfläche einschließlich ihrer Farbdetails.',
 sample:'Klicke auf eine Farbe oder Markierung, um sie für das vorherige Werkzeug zu übernehmen.'
}
function paintBody(){
 const b=S.brush
 b.slot=clamp(b.slot,1,S.tools.length)
 const sync=S.tools.map((t,i)=>'<button type="button" class="model-color '+(!b.erase&&b.slot===i+1?'on':'')+'"'+act('paintSlot',i+1,'Platz '+(i+1)+' · '+shortMat(t.material))+'>'+chip(t.color,i+1)+'</button>').join('')
 const toggleType=Object.keys(types).map(k=>'<button type="button" class="'+(k===b.type?'active':'')+'"'+act('paintType',k)+'>'+types[k]+'</button>').join('')
 const active=b.type==='color'?'<div class="paint-source">'+sync+(S.tools.length<S.meta.cap?ib('addMaterial','plus','Platz hinzufügen','','outline'):'')+'</div>'+
  (S.tools.length===1?'<p class="paint-hint">'+(S.meta.cap>1?'Mit + weitere Filamente ergänzen.':'Ein Filamentplatz · Stützen und Nähte verfügbar.')+'</p>':''):
  '<div class="grid2 mt">'+btn('paintMarker',b.type==='support'?'Erzwingen':'Bevorzugen','circle-plus','small '+(!b.erase&&b.marker===1?'green-flag':''),1)+btn('paintMarker','Sperren','circle-minus','small '+(!b.erase&&b.marker===2?'red-flag':''),2)+'</div>'
 const brush='<div class="selection-actions">'+Object.entries(modes).map(([v,i])=>ib('paintBrush',i,names[v],v,b.mode===v?'active':'')).join('')+'</div>'
 const range=(key,low,hi,suffix,step=1)=>'<div class="line sub-label"><span>'+({radius:'Radius',angle:'Kantenwinkel',band:'Bandhöhe'})[key]+'</span><div class="paint-amount">'+numberInput('amount',b[key],low,hi,'any',suffix,'aria-label="Wert eingeben" data-f="brushField" data-v="'+key+'" required')+'</div></div><input type="range" min="'+low+'" max="'+hi+'" step="'+step+'" value="'+b[key]+'" data-f="brushSlider" data-v="'+key+'" aria-label="Wert einstellen">'
 const mirror='<div class="paint-mirror">'+ic('flip-horizontal-2',16)+'Spiegeln<span class="grow"></span>'+['X','Y','Z'].map((name,i)=>btn('paintMirror',name,'','small '+(b.axes.includes(i)?'active':'outline'),i,'An der Bauteilmitte entlang '+name+' spiegeln')).join('')+'</div>'
 const more=b.mode==='brush'?range('radius',.15,30,'mm',.05)+'<div class="line paint-flags">'+toggle('brushCheck',b.precision,'Feine Kanten','precision','Unterteilt große Dreiecke für rundere Pinselstriche.')+toggle('brushCheck',b.front,'Vorne','front','Nur Flächen mit ähnlicher Ausrichtung wie am Startpunkt.')+'</div>'+mirror:
  b.mode==='fill'?range('angle',0,135,'°')+'<div class="paint-flags">'+toggle('brushCheck',b.same,'Farbgrenzen beachten','same','Bleibt innerhalb derselben zusammenhängenden Farbe oder Markierung.')+'</div>':
  b.mode==='height'?range('band',.1,50,'mm',.1):''
 const m=S.picked
 const count=m?new Set([...Object.keys(m.paint[b.type]),...Object.keys(m.paint.detail?.[b.type]||{})]).size:0
 const idle=b.mode==='sample'?'Markierung aufnehmen':markLabel(b.type,paintValue())+(b.type==='color'&&!b.erase?' · '+shortMat(S.tools[b.slot-1].material):'')
 const extra=[
  ['paintStencil','Schablone','stamp','Text, Formen oder ein eigenes Lasso auflegen'],
  ['paintPattern','Bänder','rows-3','Farbfolgen mit eigenen Breiten wiederholen'],
  ['paintCleanup','Bereinigen','sparkles','Kleine Inseln prüfen und entfernen'],
  ['paintReplace','Ersetzen','replace','Farben oder Markierungen tauschen'],
  ['paintByAngle','Überhang','triangle-right','Überhänge ab einer Neigung markieren'],
  ['paintBand','Z-Bereich','layers-3','Ein einzelnes Höhenband in Millimetern']
 ]
 return '<div class="paint-tools"><div class="segment">'+toggleType+'</div>'+active+brush+
 '<div class="line paint-mode"><strong>'+names[b.mode]+'</strong>'+(b.mode!=='sample'?btn('paintErase','Radierer','eraser','small '+(b.erase?'active':'')):'')+'</div>'+more+
 '<div class="paint-hit" role="status" id="paint-hit" data-idle="'+h(idle)+'">'+h(idle)+'</div><p class="paint-hint">'+descriptions[b.mode]+'</p>'+
 (b.type==='support'?hint(process().enable_support==='1'?'Grün erzwingt Stützen, Rot sperrt sie.':'Beim ersten Erzwingen wird die manuelle Stützung aktiviert.'):'')+
 '<div class="paint-extras">'+extra.map(([a,t,i,tip])=>btn(a,t,i,'small outline','',tip)).join('')+'</div>'+
 '<div class="line inspector-end"><small class="clip">'+(m?fmt(count,0)+(count===1?' Fläche':' Flächen'):'Modell wählen')+'</small>'+btn('paintClear','Löschen','eraser','small','','Markierungen für die Auswahl löschen',!m)+'</div></div>'
}
function sample(hit){
 const b=S.brush,n=pickValue(hit)
 if(b.type==='color')b.slot=n
 else if(n)b.marker=n
 b.erase=!n
 if(b.mode==='sample')b.mode=b.previous||'brush'
 refresh()
}
function paintStart(hit,e={}){
 const m=hit.m,b=S.brush
 if(m.role!=='part')throw Error('Ein Bauteil auswählen.')
 if(e.altKey||b.mode==='sample'){sample(hit);return}
 if(m.locked)throw Error('Vor dem Bemalen das Bauteil entsperren.')
 if(b.slot>S.tools.length)b.slot=1
 if(S.picked!==m)select([m])
 stroke={m,before:snapshot(),value:e.button===2?0:paintValue(),type:b.type,touched:false}
 paintMove(hit)
 if(b.mode!=='brush')clearPaintHover()
}
function paintMove(hit){
 if(!stroke||stroke.m!==hit.m||S.working)return
 if(stroke.last&&S.brush.mode!=='brush')return
 if(stroke.last&&stroke.last.distanceToSquared(hit.point)<Math.min(.55,S.brush.radius*.12)**2)return
 try{
  const m=hit.m
  const pixels=paintPixels(m,hit,stroke)
  stroke.last=hit.point.clone();stroke.normal=hit.normal.clone();stroke.face=hit.faceIndex
  if(pixels.length){
   stroke.touched=true
   S.renderer.pointColor(m,pixels)
  }
 }catch(e){let s=stroke;stroke=null;clearPaintHover();restore(s.before);emit('reset');throw e}
}
function autoSupport(k,value){
 if(k==='support'&&value===1&&process().enable_support!=='1'){
  Object.assign(activeProcess().settings,{enable_support:'1',support_type:'normal(manual)',support_style:'default'})
  return true
 }
 return false
}
function paintEnd(){
 const s=stroke;stroke=null
 if(!s?.touched)return
 const global=autoSupport(s.type,s.value)
 S.showcase=false
 record('Malen · '+types[s.type],false,s.before)
 changed(global?'settings':'paint')
}
function batchMark(items,sampler,byFace,resolution=.18){
 const k=S.brush.type,value=paintValue()
 let total=0
 const enable=k==='support'&&value===1&&process().enable_support!=='1'
 edit('Markieren · '+types[k],()=>{
  for(const m of items){
   const c=preparePaint(m)
   if(byFace)c.faces??=facets(c.p)
   for(let j=0;j<c.p.length/9;j++){
    if(byFace&&!byFace(j,c))continue
    if(paintFace(m.paint,k,c.p,j,value,sampler,resolution))total++
   }
  }
  if(!total)return false
  autoSupport(k,value)
  S.showcase=false
 },enable?'settings':'paint')
 toast(fmt(total,0)+' Flächen geändert.','info')
}
function selected(){
 const models=(S.chosen.length?S.chosen:S.models).filter(m=>m.role==='part'&&!m.locked&&!m.hidden)
 if(!models.length)throw Error('Kein bearbeitbares Bauteil ausgewählt.')
 return models
}
function paintByAngle(){
 const models=selected()
 modal({title:'Überhänge markieren',icon:'triangle-right',subtitle:types[S.brush.type]+' · '+models.length+' Teile',width:458,
 body:field('Neigung von der Senkrechten',numberInput('angle',S.config.overhangAngle,1,89,1,'°','required'))+
 '<p class="copy mt">Erfasst abwärts gerichtete Flächen oberhalb der ersten Schicht. Die aktuelle Farbe oder Markierung wird verwendet.</p>',
 foot:confirmFoot('Markieren'),submit:f=>{
  const limit=-Math.sin(+f.get('angle')*Math.PI/180)
  batchMark(models,null,(j,c)=>c.faces.normals[3*j+2]<limit&&Math.max(c.p[j*9+2],c.p[j*9+5],c.p[j*9+8])>.25)
 }})
}
function paintBand(){
 const models=selected()
 const z=Math.max(...models.map(m=>bounds(m).maxZ))
 modal({title:'Höhenbereich markieren',icon:'layers-3',subtitle:types[S.brush.type]+' · '+models.length+' Teile',width:445,
 body:'<div class="grid2">'+field('Von Z',numberInput('from',0,0,bed().H,'any','mm','required'))+field('Bis Z',numberInput('to',+Math.min(z/2,bed().H).toFixed(3),0,bed().H,'any','mm','required'))+'</div><p class="copy mt">Bezieht sich auf das Druckbett. Die Bemalung folgt der Dreiecksoberfläche. Einen Farbwechsel über den gesamten Querschnitt setzt du in der Vorschau.</p>',
 foot:confirmFoot('Markieren'),submit:f=>{
  let low=+f.get('from'),high=+f.get('to')
  if(high<=low)throw Error('Obergrenze prüfen.')
  batchMark(models,bandSampler([{lo:low,hi:high,value:paintValue()}]),null,clamp((high-low)/6,.05,.18))
 }})
}
function openJob(mode){
 const models=selected()
 clearPaintHover()
 return paintDialog(mode,models,({result,job,title})=>{
  const k=job.kind,o=job.options
  const force=k==='support'&&(mode==='bands'?o.pattern.some(row=>row.value===1):
   mode==='stencil'?(o.shape==='image'?o.mapping.includes(1):o.value===1):mode==='replace'?(o.target===1||o.swap&&o.source===1):false)
  const enable=force&&process().enable_support!=='1'
  edit(title+' · '+types[k],()=>{
   for(const {id,paint} of result.assignments){
    const target=models.find(m=>m.id===id).paint
    target[k]=paint[k]
    const detail=target.detail??={color:{},support:{},seam:{}}
    detail[k]=paint.detail[k]
   }
   if(force)autoSupport(k,1)
   S.showcase=false
  },enable?'settings':'paint')
  toast(fmt(result.area,2)+' mm² · '+types[k]+' aktualisiert.')
 })
}
function refresh(recolor=false){
 clearPaintHover()
 if(recolor)S.renderer.refreshColors()
 call('inspector')
}
export function registerPaint(){
 S.brush={...defaultBrush,axes:[]}
 const b=S.brush
 use({paintBody,paintEnd,paintStart,paintMove,paintByAngle,paintBand,
  paintHover:(hit,stage)=>previewPaint(hit,stage,stroke),
  paintPattern:()=>openJob('bands'),paintStencil:()=>openJob('stencil'),paintCleanup:()=>openJob('cleanup'),paintReplace:()=>openJob('replace'),
  paintType:v=>{b.type=v;b.erase=false;refresh(true)},
  paintBrush:v=>{
   if(v==='sample'&&b.mode==='sample')b.mode=b.previous||'brush'
   else{if(v==='sample')b.previous=b.mode;b.mode=v}
   refresh()
  },
  paintMirror:v=>{b.axes=b.axes.includes(+v)?b.axes.filter(x=>x!==+v):[...b.axes,+v];refresh()},
  paintSlot:v=>{b.slot=+v;b.erase=false;refresh()},
  paintMarker:v=>{b.marker=+v;b.erase=false;refresh()},
  paintErase:()=>{b.erase=!b.erase;refresh()},
  paintClear:async()=>{
   let items=selected()
   if(!await ask('Markierungen löschen?','Entfernt nur „'+types[b.type]+'“ auf den ausgewählten Teilen.','Entfernen',true))return
   edit('Markierungen löschen',()=>{for(const m of items){m.paint[b.type]={};if(m.paint.detail)m.paint.detail[b.type]={}}},'paint')
  }
 },{
  brushCheck:(value,el,key)=>{b[key]=value;clearPaintHover()},
  brushField:(value,el,key)=>{
   if(!el.checkValidity()){el.value=b[key];return}
   b[key]=+value
   const slider=$('[data-f=brushSlider]')
   if(slider)slider.value=b[key]
  }
 },{
  brushSlider:(value,el,key)=>{
   b[key]=+value
   const field=$('[data-f=brushField]')
   if(field)field.value=value
  }
 })
 on('change',clearPaintHover);on('reset',clearPaintHover);on('route',clearPaintHover)
}

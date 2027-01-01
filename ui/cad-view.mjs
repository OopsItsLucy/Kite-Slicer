import {h,ic,opt,fmt,numberInput} from './base.mjs'
import {lx} from './language.mjs'
import {bases,features,featureFields,planeNames} from '../core/cad-design.mjs'
import {wheelPair,wheel} from '../core/cad-gears.mjs'
import {frames} from '../core/cad-paths.mjs'
export const glyph={blank:'pen-tool',gear:'cog',pair:'settings-2',rack:'ruler',case:'box',bracket:'triangle-right',pipe:'cylinder',flange:'circle-dot',sleeve:'cylinder',thread:'bolt',knob:'component',plate:'square-stack',rect:'rectangle-horizontal',polygon:'hexagon',circle:'circle',hole:'drill',slot:'pill',ball:'orbit',cone:'cone',sketch:'pen-tool',turn:'rotate-3d',text:'type'}
export const cadButton=(cmd,text,icon,cls='',value='',label=true)=>'<button type="button" class="'+(label?'btn ':'ib ')+cls+'" data-cad="'+cmd+'" data-value="'+h(value)+'" aria-label="'+h(lx(text))+'" data-tip="'+h(lx(text))+'">'+ic(icon,label?16:17)+(label?h(lx(text)):'')+'</button>'
export const toolButton=(cmd,text,icon,value='',cls='')=>cadButton(cmd,text,icon,cls,value,false)
export const options=(list,value)=>Object.entries(list).map(([v,label])=>opt(v,lx(label),value)).join('')
const partNames=doc=>bases[doc.kind].parts||[doc.kind==='blank'?'Bauteil':bases[doc.kind].label]
export const names=doc=>partNames(doc).map(lx)
const label=s=>s.label||lx(features[s.kind].label)
const group=(key,caption,content)=>'<section class="cad-field-group" data-group="'+key+'"><h4>'+h(lx(caption))+'</h4><div>'+content+'</div></section>'
const summary={blank:'Eigene Kontur zeichnen und extrudieren',plate:'Maße, Radien und Kanten',case:'Wandstärke, Spiel und Schraubdome',bracket:'Schenkel, Versteifung und Bohrungen',pipe:'Zwei Durchmesser mit Übergang',flange:'Stutzen und Lochkreis',sleeve:'Rund, D-Welle oder Sechskant',knob:'Griffmulden und Wellenprofil',gear:'Evolvente, Nabe und Bohrung',pair:'Übersetzung und Achsabstand',rack:'Modul, Zähne und Rückenstärke',thread:'Steigung, Spiel und Drehrichtung'}
export function galleryMarkup(){
 const order=['blank','plate','case','bracket','pair','gear','rack','thread','pipe','flange','sleeve','knob']
 return '<div class="cad-tiles">'+order.map((key,i)=>'<button type="button" data-template="'+key+'" class="cad-tile'+(i?'':' empty-cad')+'"><div class="cad-tile-art">'+ic(glyph[key],i?30:44)+'</div><strong>'+h(lx(bases[key].label))+'</strong><span>'+h(lx(summary[key]))+'</span></button>').join('')+'</div>'
}
export function mainMarkup(){
 return '<div class="cad-head"><div class="cad-brand">'+ic('drafting-compass',21)+'Kite CAD</div><span class="cad-file-title"></span><span class="grow"></span>'+
 toolButton('undo','Rückgängig','undo-2')+toolButton('redo','Wiederherstellen','redo-2')+'<i></i>'+
 cadButton('save','Entwurf speichern','save','small outline')+cadButton('stl','STL exportieren','download','small outline')+toolButton('close','Schließen','x')+'</div>'+
 '<div class="cad-middle"><aside class="cad-tree"></aside><div class="cad-stage"><div class="cad-tools">'+
 toolButton('tool','Auswählen und verschieben','mouse-pointer-2','move')+
 Object.entries(features).map(([kind,t])=>toolButton('tool',t.label,glyph[kind],kind)).join('')+
 '<i></i>'+toolButton('tool','Messen','ruler','measure')+toolButton('tool','Verschieben','hand','pan')+'</div>'+
 '<div class="cad-display"><div class="cad-overlay"><div class="cad-mode">'+cadButton('mode','Skizze','pen-tool','small','sketch')+cadButton('mode','3D','box','small','solid')+'</div>'+
 '<span class="grow"></span><div class="cad-sketch-options"><select id="cad-plane" aria-label="'+lx('Zeichenebene')+'"></select>'+
 '<select id="cad-snap" aria-label="'+lx('Fangraster')+'">'+options({0:'Frei',.1:'0.1 mm',.25:'0.25 mm',.5:'0.5 mm',1:'1 mm',2:'2 mm',5:'5 mm'},1)+'</select></div>'+
 '<div class="cad-solid-options"><select id="cad-camera" aria-label="'+lx('Ansicht')+'">'+options({iso:'Isometrisch',top:'Oben',front:'Vorne',right:'Rechts',bottom:'Unten'},'iso')+'</select></div>'+toolButton('fit','Ansicht einpassen','scan')+'</div>'+
 '<div class="cad-solid"></div><canvas class="cad-sketch" aria-label="'+lx('Bemaßte Skizze')+'"></canvas>'+
 '<div class="cad-playback" hidden>'+toolButton('play','Zahneingriff ansehen','play')+'<input id="cad-roll" type="range" min="0" max="1" value="0" step=".001" aria-label="'+lx('Zahneingriff')+'"></div>'+
 '<div class="cad-draw-actions" hidden>'+cadButton('back','Letzten Punkt entfernen','undo-2','small')+cadButton('finish','Kontur schließen','check','small primary')+'</div>'+
 '<div class="cad-spinner" hidden>'+ic('loader-circle',20)+'</div></div>'+
 '<div class="cad-guidance"></div><div class="cad-warning" aria-live="polite" hidden></div></div><aside class="cad-props"></aside></div>'+
 '<div class="cad-bottom"><div class="cad-size"></div><span class="grow"></span><select id="cad-output" aria-label="'+lx('Ausgabe')+'"></select>'+cadButton('apply','Auf Druckplatte','layers-3','primary')+'</div>'
}
export function treeMarkup(doc,index,part,overview,editing){
 const list=names(doc),root=bases[doc.kind]
 return '<div class="cad-tree-head"><strong>'+lx('Konstruktion')+'</strong>'+(!editing?toolButton('templates','Andere Vorlage','layout-grid'):'')+'</div>'+
 '<div class="cad-tree-body">'+cadButton('select',root.label,glyph[doc.kind],index===-1?'active':'ghost','-1')+
 (list.length>1?'<div class="cad-parts">'+list.map((name,i)=>cadButton('part',name,'box',i===part?'active':'ghost',i)).join('')+(editing?'':'<label class="cad-check"><input id="cad-overview" type="checkbox" '+(overview?'checked':'')+'>'+lx('Beide Teile zeigen')+'</label>')+'</div>':'')+
 '<h4>'+lx('Schritte')+'</h4>'+
 (doc.steps.some(s=>s.part===part)?doc.steps.map((s,i)=>s.part!==part?'':'<div class="cad-step'+(i===index?' is-active':'')+(s.hidden?' is-hidden':'')+'">'+
 '<button type="button" data-cad="select" data-value="'+i+'"><span>'+(i+1)+'</span>'+ic(glyph[s.kind],16)+'<div>'+h(label(s))+'<small>'+h(lx(({add:'Aufbauen',cut:'Ausschneiden',common:'Schnittmenge'})[s.values.op]))+' · '+frames[s.values.plane].uv+'</small></div></button>'+
 toolButton('hide',s.hidden?'Einblenden':'Ausblenden',s.hidden?'eye-off':'eye',i)+'</div>').join(''):'<p class="cad-help">'+lx('Wähle oben ein Werkzeug. Jeder Schritt lässt sich später ändern.')+'</p>')+
 '</div><div class="cad-step-actions">'+toolButton('earlier','Schritt nach oben','arrow-up')+toolButton('later','Schritt nach unten','arrow-down')+toolButton('clone','Duplizieren','copy')+toolButton('rename','Umbenennen','pencil')+toolButton('remove','Löschen','trash-2')+'</div>'
}
const info=(name,value)=>'<div><span>'+h(lx(name))+'</span><b>'+h(value)+'</b></div>'
export function derived(doc){
 const v=doc.values
 let rows=''
 const mm=n=>fmt(n,2)+' mm'
 try{
  if(doc.kind==='pair'){
   const {center,ratio,first,second,contact}=wheelPair(v)
   rows+=info('Übersetzung B / A',fmt(ratio,3)+' ∶ 1')+info('Achsabstand',mm(center))+info('Teilkreis A / B',fmt(first.r*2,2)+' / '+mm(second.r*2))+info('Überdeckungsgrad',fmt(contact,2))
  }else if(doc.kind==='gear'){
   const g=wheel(v,v.teeth)
   rows+=info('Teilkreis Ø',mm(g.r*2))+info('Kopfkreis Ø',mm(g.a*2))+info('Fußkreis Ø',mm(g.f*2))+info('Zahndicke am Teilkreis',mm(g.thickness))
  }else if(doc.kind==='case'){
   rows+=info('Innenmaß ohne Dome',[v.width-v.wall*2,v.depth-v.wall*2,v.height-v.floor].map(n=>fmt(n,1)).join(' × '))+info('Gesamthöhe',mm(v.height+v.cap))
  }else if(doc.kind==='rack')rows+=info('Länge',mm(v.teeth*v.module*Math.PI))+info('Teilung',mm(v.module*Math.PI))
  else if(doc.kind==='pipe')rows+=info('Innen Ø unten / oben',fmt(v.diameter-v.wall*2,2)+' / '+mm(v.top-v.wall*2))
  else if(doc.kind==='thread')rows+=info('Gewindegänge',fmt(v.length/v.pitch,2))
 }catch{}
 return rows
}
export function properties(doc,index,part,editing){
 const s=doc.steps[index],v=s?.values||doc.values
 const fields=s?featureFields(s.kind):bases[doc.kind].fields
 const uv=s&&frames[v.plane].uv
 const title=s?label(s):lx(bases[doc.kind].label)
 let base='',location='',pattern='',action='',shape=''
 for(const [key,f] of Object.entries(fields)){
  let caption=f.label
  if(s&&(key==='x'||key==='y'))caption='Position '+uv[key==='x'?0:1]
  const attr=' data-dim="'+key+'"'
  let input
  if(f.check)input='<label class="cad-check"><input type="checkbox"'+attr+(v[key]?' checked':'')+'>'+h(lx(caption))+'</label>'
  else if(f.options)input='<label class="cad-field wide"><span>'+h(lx(caption))+'</span><select'+attr+'>'+options(f.options,v[key])+'</select></label>'
  else if(f.string)input='<label class="cad-field wide"><span>'+h(lx(caption))+'</span><input type="text" maxlength="60"'+attr+' value="'+h(v[key])+'"></label>'
  else input='<label class="cad-field"><span>'+h(lx(caption))+'</span>'+numberInput('cad-'+key,v[key],f.min,f.max,f.step,f.unit,attr)+'</label>'
  const row='<div class="cad-input'+(f.check||f.options||f.string?' wide':'')+'" data-key="'+key+'"'+(f.when&&!f.when(v)?' hidden':'')+'>'+input+'</div>'
  if(!s)base+=row
  else if(key==='op'||key==='plane')action+=row
  else if(['x','y','offset','angle','anchor'].includes(key))location+=row
  else if(['pattern','nx','ny','n','dx','dy','pitch','rotate','start'].includes(key))pattern+=row
  else shape+=row
 }
 const presets=s?.kind==='hole'?'<div class="cad-fasteners">'+[2,2.5,3,4,5,6,8].map(n=>cadButton('fastener','M'+n,'','small',n)).join('')+'</div>':''
 const top='<div class="cad-props-head"><div class="cad-kicker">'+h(s?names(doc)[part]+' / '+lx('Schritt')+' '+(index+1):lx('Grundkörper'))+'</div><h3>'+h(title)+'</h3></div>'
 const steps=s?.points?'<details class="cad-vertices"><summary>'+lx('Skizzenpunkte')+' · '+s.points.length+'</summary><div>'+s.points.map(([x,y],i)=>'<div class="cad-pair"><b>'+(i+1)+'</b>'+[x,y].map((n,j)=>'<input type="number" step=".1" aria-label="'+(j?'Y':'X')+' '+(i+1)+'" data-pt="'+i+','+j+'" value="'+n+'">').join('')+toolButton('deletePoint','Punkt entfernen','minus',i)+'</div>').join('')+'</div></details>':''
 const details=s?group('op','Werkzeug',action)+presets+(shape?group('shape','Maße',shape):'')+steps+
 group('location','Position',location)+group('pattern','Wiederholung',pattern):base?group('base','Maße',base):'<p class="cad-help">'+lx('Zeichne eine Form auf dem Raster. Mit der Extrusion legst du die Höhe fest.')+'</p>'
 const hint=({pair:'Die Vorschau zeigt den Zahneingriff. Auf der Druckplatte liegen die Räder getrennt.',gear:'Das Zahnspiel wird zur Hälfte von jedem Rad am Teilkreis abgezogen.',thread:'Vereinfachtes Druckgewinde. Kein genormtes Metallgewinde.',case:'Der Deckel wird mit der Außenseite nach unten gedruckt.'})[doc.kind]
 return top+'<div class="cad-values"><div class="cad-derived">'+derived(doc)+'</div>'+(!s&&hint?'<p class="cad-help">'+lx(hint)+'</p>':'')+details+
 (editing&&bases[doc.kind].parts?'<p class="cad-help">'+lx('Du änderst nur das ausgewählte Bauteil. Das Gegenstück behält seine bisherigen Maße.')+'</p>':'')+'</div>'
}
export function outputOptions(doc,edit,old){
 if(edit)return opt('replace',lx('Auswahl ersetzen'),'replace')
 const parts=names(doc)
 if(parts.length<2)return opt('one',lx('Aktuelle Platte'),'one')+opt('new',lx('Neue Platte'),old)
 const current=old||(['case','thread'].includes(doc.kind)?'separate':'one')
 return opt('one',lx('Beide auf eine Platte'),current)+opt('separate',lx('Auf getrennte Platten'),current)+parts.map((n,i)=>opt('only'+i,lx('Nur')+' '+n,current)).join('')
}

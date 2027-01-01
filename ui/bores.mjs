import * as T from 'three'
import {S,$,$$,h,ic,field,hint,numberInput,modal,confirmFoot,fmt,err,call,use,toast} from './base.mjs'
import {world,edit,select,process,groupOf,bounds} from './document.mjs'
import {studyHeight} from '../core/study-height.mjs'
import {lineWidth} from '../core/overhang.mjs'
import {boreOptions,suggestedAngle} from '../core/bores.mjs'
import {PartView} from './part-view.mjs'
import {sectionArt} from './bore-section.mjs'
import {borePlate,runBoreStudy} from './bore-study.mjs'
const mm=v=>fmt(v,2)+' mm'
const label=c=>c.kind==='step'?'Senkung Ø '+mm(c.radius*2):'Bohrung Ø '+mm(c.radius*2)
const metric=(name,value)=>'<span><small>'+h(name)+'</small><b>'+h(value)+'</b></span>'
const action=(id,label,icon='',cls='')=>'<button data-bore="'+id+'" class="btn '+cls+'" type="button">'+ic(icon,16)+h(label)+'</button>'
const number=(key,label,value,lo,hi,unit='mm')=>field(label,numberInput(key,value,lo,hi,'any',unit,'required'))
const tabs=[['result','Ergebnis'],['original','Original'],['section','Querschnitt'],['study','Druckbahnen']]
function controls(first,layer,line,angle){
 return '<div class="bore-work"><div class="bore-left"><div class="line"><div class="segment">'+tabs.map(([id,text])=>'<button type="button" data-bore-tab="'+id+'">'+text+'</button>').join('')+'</div>'+
 '<button type="button" class="ib" data-bore="reset" data-tip="Ansicht einpassen · Umschalt für Achsansicht" aria-label="Ansicht einpassen">'+ic('maximize',17)+'</button></div>'+
 '<div class="bore-display"><div class="bore-part"></div><div class="bore-chart" hidden></div><div class="bore-comparison" hidden></div></div>'+
 '<div class="bore-legend"></div><div class="bore-metrics"></div></div>'+
 '<section class="bore-panel"><div class="line"><h3>Öffnungen</h3><div class="row gap4">'+action('all','Alle','','tiny ghost')+action('none','Keine','','tiny ghost')+'</div></div>'+
 '<div class="bore-holes"></div><div class="bore-advice"></div>'+
 '<div class="bore-change"><div class="bore-options">'+
 '<section class="bore-roof"><div class="line"><h3>Selbsttragendes Dach</h3>'+action('suggest','Vorschlag','sparkles','small ghost')+'</div>'+
 '<div class="line bore-angle"><label for="bore-angle">Neigung ab der Waagerechten</label><b id="bore-degrees">'+angle+'°</b></div>'+
 '<input name="angle" aria-label="Dachneigung" id="bore-angle" type="range" min="30" max="70" step="1" value="'+angle+'">'+
 '<div class="bore-stepinfo"></div></section>'+
 '<div class="grid2 bore-fields">'+number('wall','Restwand',Math.max(.5,Math.round(line*30)/10),.2,25)+number('bridge','Kurze Brücke',0,0,20)+'</div>'+
 '<section class="bore-recess"><h3>Zweistufige Decke</h3>'+number('turn','Richtung der ersten Brücke',0,-180,180,'°')+
 '<small>Der Schraubenkopf liegt auf einer kleineren Fläche auf. Anpressdruck und Festigkeit prüfen.</small></section></div>'+
 '<div class="bore-rules">'+ic('layers',15)+'<div>'+mm(layer)+' Schicht · '+mm(first)+' am Anfang · '+mm(line)+' Außenwand<p>Die Kopie hat einen eigenen Prozess mit fester Schichthöhe und ohne Stützen. Bemalung, lokale Einstellungen und Schichtaktionen bleiben beim Original.</p></div></div></div></section></div>'
}
function compareIntro(){
 return '<div class="bore-empty">'+ic('chart-spline',36)+'<h3>Auflage nach dem Slicen vergleichen</h3><p>Die Probe schneidet Original und geänderte Kopie separat mit deinem Druckprofil. Der Vergleich untersucht Brücken und einseitig freie Abschnitte im gesamten Teil.</p><div class="row gap6">'+action('test','Beide prüfen','layers','soft')+action('variants','Weitere Varianten','columns-3','outline')+'</div></div>'
}
function axisView(c){
 if(!c||c.kind==='step')return {n:[0,0,-1],u:[1,0,0],v:[0,-1,0]}
 const n=c.axis
 return {n,u:[-n[1],n[0],0],v:[0,0,1],eye:[n[0]-.21*n[1],n[1]+.21*n[0],-.24]}
}
function setup(input){
 const sample=typeof input==='string'&&['mixed','step','roof'].includes(input)?input:''
 if(sample)return {slot:S.slot||1,sample,name:sample==='roof'?'Waagerechte Bohrung':sample==='step'?'Schraubensenkung':'Bohrungsprobe'}
 const part=S.chosen.length===1?S.chosen[0]:S.chosen.length===0&&S.models.length===1?S.models[0]:null
 if(!part||part.role!=='part')throw Error('Ein einzelnes Bauteil auswählen oder eine Bohrungsprobe öffnen.')
 if(groupOf(part).length>1)throw Error('Das Bauteil gehört zu einer Gruppe. Zuerst eine getrennte Kopie anlegen.')
 if(part.points.length>9e6)throw Error('Das Modell zuerst auf höchstens eine Million Dreiecke vereinfachen.')
 const points=world(part).slice(),z=bounds(part).minZ
 for(let i=2;i<points.length;i+=3)points[i]-=z
 return {slot:part.slot,name:part.name,source:points}
}
export async function bores(input){
 if(S.working)throw Error('Die laufende Berechnung zuerst abschließen.')
 if(S.view!=='prepare')await call('navigate','prepare')
 const {name,source,sample,slot}=setup(input)
 const profile=process(),line=lineWidth(profile,S.meta.nozzle)
 const {layer,first,before,adjusted}=studyHeight(S.meta,profile)
 const adjustment=adjusted?'Erste Schicht der Kopie auf '+mm(first)+' angepasst. Im Profil sind '+mm(before)+' hinterlegt.':''
 const suggested=suggestedAngle(layer,line)
 const serial=S.serial
 const starter=S.showcase&&S.plates.length===1
 const newPage=!starter&&!!(S.models.length||S.plate.note||S.plate.events.length||S.plate.tower||S.plate.processProfile)
 if(newPage&&S.plates.length>=96)throw Error('Keine freie Druckplatte. Zuerst eine Platte freigeben.')
 let id=0,focus=null,tab='result',timer,closed=false,analysis,settings,original=source,result,active=new Set(),pending=false,study=null,rows=[]
 const d=modal({title:'Bohrungen ohne Stützen',subtitle:adjustment||name,icon:'drill',cls:'bore-dialog',width:1100,
  body:controls(first,layer,line,suggested),
  foot:'<div role="status" class="bore-status grow"></div>'+action('test','Probeschnitt','layers-3','outline')+action('variants','Varianten testen','columns-3','outline')+confirmFoot(newPage?'Kopie auf neue Platte':'Kopie einfügen','plus'),
  onClose:()=>{closed=true;clearTimeout(timer);study?.();worker.terminate();view.dispose()},
  submit:()=>apply()})
 const el=q=>$(q,d),all=q=>$$(q,d),control=k=>el('[name="'+k+'"]')
 const go=el('[type="submit"]'),panel=el('.bore-panel'),scores=el('.bore-comparison'),status=el('.bore-status')
 const view=new PartView(el('.bore-part'))
 const worker=new Worker('/ui/bore-worker.mjs',{type:'module'})
 const button=id=>el('[data-bore="'+id+'"]')
 const current=()=>analysis?.items.find(c=>c.id===focus)
 const entry=()=>result?.results.find(r=>r.id===focus)
 function tabsView(mode=tab){
  tab=mode
  for(let b of all('[data-bore-tab]')){
   b.classList.toggle('active',b.dataset.boreTab===mode)
   b.setAttribute('aria-pressed',String(b.dataset.boreTab===mode))
  }
  const drawing=['original','result'].includes(mode)
  el('.bore-part').hidden=!drawing
  el('.bore-chart').hidden=mode!=='section'
  scores.hidden=mode!=='study'
  button('reset').hidden=!drawing
  if(drawing){view.resize();paint(!!current()&&view.boreId!==focus)}
  if(mode==='section')el('.bore-chart').innerHTML=sectionArt(current(),entry())
  el('.bore-legend').innerHTML=mode==='study'?'Berechnet mit dem aktuellen Drucker und Material.':
   mode==='section'?'Schematische Maßansicht der gewählten Öffnung.':
   '<span><i></i> Ausgangskontur</span>'+(mode==='result'?'<span><i></i> Neue Flächen</span>':'')+'<span>Ziehen zum Drehen · Rad zum Zoomen</span>'
 }
 function paint(reset=false){
  if(!original)return
  const c=current()
  const changed=tab!=='original'&&result?.points
  const items=[{points:changed||original,color:'#729bca'}]
  if(changed)for(const r of result.results)if(r.ok&&r.highlight)items.push({points:r.highlight,color:r.id===focus?'#51e5b4':'#3fcbb8'})
  view.set(items,axisView(c),{reset,layer})
  view.boreId=focus
  for(const node of view.root.children.slice(1)){
   node.material.polygonOffset=true
   node.material.polygonOffsetFactor=-1
   node.material.polygonOffsetUnits=-2
  }
  if(c?.outline?.length){
   const geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.BufferAttribute(c.outline,3))
   const mat=new T.LineBasicMaterial({color:'#ffba64',transparent:true,opacity:.83,depthTest:false,depthWrite:false})
   const line=new T.LineSegments(geo,mat)
   line.renderOrder=3
   view.root.add(line)
  }
  view.draw()
 }
 function statusView(message=''){
  const ready=!!result?.done&&!pending&&!study
  panel.inert=!!study
  go.disabled=!ready
  for(let b of all('[data-bore="test"],[data-bore="variants"]'))b.disabled=!ready&&!(study&&b.dataset.bore==='test')
  el('.dialog-foot [data-bore=test]').innerHTML=study?ic('square',15)+'Abbrechen':ic('layers-3',15)+'Probeschnitt'
  if(message){status.textContent=message;return}
  if(!result?.done){status.textContent='Keine Änderung ausgewählt oder möglich.';return}
  status.innerHTML=ic('circle-check',16,'good')+result.done+' von '+active.size+' möglich · '+fmt(result.removed,2)+' mm³ entfernt'
 }
 function metrics(){
  const c=current(),r=entry()
  let values='',info=''
  if(c?.kind==='roof'&&r?.plan){
   const a=r.plan
   values=metric('Durchmesser',mm(c.radius*2))+metric('Höhe zusätzlich','+'+mm(a.rise))+metric('Brücke am Dach',mm(a.bridge))+metric('Überdeckung je Lage',fmt(a.overlap*100,0)+' %')
   if(a.bridge<settings.bridge-.001)info='Die Brücke wurde auf '+mm(a.bridge)+' begrenzt, damit die freie Öffnung erhalten bleibt.'
   if(c.ends.includes('transition'))info+=' Ein- oder Auslauffasen bleiben außerhalb des Zylinders unverändert.'
   if(a.overlap<.35)info+=' Geringe Überdeckung. Größere Dachneigung oder feinere Schichten prüfen.'
  }else if(c&&r?.plan){
   const a=r.plan
   values=metric('Durchgang',mm(c.inner*2))+metric('Senkung',mm(c.radius*2))+metric('Erste Brücke','Schicht '+a.firstLayer)+metric('Auflage verbleibt',fmt(a.contact*100,0)+' %')
  }else if(c){
   values=metric('Durchmesser',mm(c.radius*2))+metric('Tiefe',mm(c.length))+metric('Kreissegmente',c.segments)+metric('Kreisabweichung',mm(c.maxError))
  }
  el('.bore-metrics').innerHTML=values
  if(r?.error)info=r.error
  if(result?.results.some(x=>!x.ok)&&!r?.error)info=(info?info+' ':'')+'Markierte Konflikte werden ausgelassen.'
  el('.bore-advice').innerHTML=info?hint(info,r?.error?'triangle-alert':'info',r?.error?'warn':''):''
 }
 function list(){
  if(!analysis)return
  const holes=el('.bore-holes')
  const scroll=holes.scrollTop
  holes.innerHTML=analysis.items.map(c=>{
   const r=result?.results.find(x=>x.id===c.id)
   const suffix=c.kind==='step'?'Durchgang Ø '+mm(c.inner*2):'Länge '+mm(c.length)
   return '<div class="bore-hole '+(focus===c.id?'focus ':'')+(r?.error?'bad':'')+'">'+
   '<input type="checkbox" data-include="'+c.id+'" aria-label="'+h(label(c)+' ändern')+'" '+(active.has(c.id)?'checked':'')+'>'+
   '<button type="button" data-focus="'+c.id+'" aria-pressed="'+(focus===c.id)+'"><span><b>'+c.id+' · '+h(label(c))+'</b><small>'+h(suffix)+'</small></span>'+
   ic(r?.error?'triangle-alert':r?.ok?'circle-check':'scan',16,r?.error?'warn':r?.ok?'good':'')+'</button></div>'
  }).join('')||'<p class="small">Keine rundum geschlossene waagerechte Bohrung oder passende Schraubensenkung erkannt.</p>'
  holes.scrollTop=scroll
  const roof=analysis.items.some(x=>x.kind==='roof'),step=analysis.items.some(x=>x.kind==='step')
  el('.bore-roof').hidden=!roof
  control('bridge').closest('label').hidden=!roof
  el('.bore-recess').hidden=!step
  el('.bore-options').hidden=!analysis.items.length
  metrics()
 }
 function displayAngle(){
  const angle=+control('angle').value
  el('#bore-degrees').textContent=angle+'°'
  const shift=layer/Math.tan(angle*Math.PI/180)
  el('.bore-stepinfo').textContent='Seitlicher Versatz je Schicht ca. '+fmt(shift,3)+' mm'
 }
 function recalc(initial=false,wait=160){
  const key=++id
  clearTimeout(timer)
  pending=true
  result=null;rows=[]
  scores.innerHTML=compareIntro()
  displayAngle()
  list()
  if(!initial&&tab==='study')tabsView('result')
  statusView(initial?'Runde Öffnungen suchen …':'Restwand und Konturen prüfen …')
  timer=setTimeout(()=>{
   try{
    settings=boreOptions({layer,first,line,angle:control('angle').valueAsNumber,wall:control('wall').valueAsNumber,
      bridge:control('bridge').valueAsNumber,turn:control('turn').valueAsNumber})
    if(active.size>60)throw Error('Höchstens 60 Öffnungen je Schritt wählen.')
    const args=initial?{points:source?.slice(),sample}:{selection:[...active]}
    worker.postMessage({id:key,settings,...args},args.points?[args.points.buffer]:[])
   }catch(error){failed(err(error))}
  },wait)
 }
 function failed(text){
  result=null;pending=false
  statusView('Eingaben prüfen.')
  el('.bore-advice').innerHTML=hint(text,'triangle-alert','warn')
  if(original)paint()
  if(!analysis)panel.inert=false
 }
 worker.onerror=e=>failed(e.message||'Die Form ließ sich nicht berechnen.')
 worker.onmessage=({data})=>{
  if(closed||id!==data.id)return
  if(data.info){
   analysis=data.info
   original=original||data.original
   active=new Set(analysis.items.slice(0,12).map(c=>c.id))
   focus=analysis.items[0]?.id
   panel.inert=false
   list()
   paint(true)
   return
  }
  if(data.error){failed(data.error);return}
  if(data.progress){statusView('Restwand prüfen · '+(data.progress.done+1)+' / '+data.progress.total);return}
  if(data.result){
   pending=false;result=data.result
   list();tabsView();statusView()
   if(!analysis.items.length){
    el('.bore-advice').innerHTML=hint('Die Achse muss waagerecht sein. Senkungen für Schraubenköpfe brauchen eine ebene Stufe, die nach unten weist.')+
    action('example','Beispiel ausprobieren','box','mt soft')
   }
  }
 }
 function test(more){
  if(study){study();study=null;rows=[];scores.innerHTML=compareIntro();statusView('Probeschnitt abgebrochen.');return}
  if(pending||!result?.done||closed||S.serial!==serial)return
  tabsView('study')
  study=runBoreStudy({points:original,result,settings,info:analysis,slot,name,more,paint:html=>{if(!closed)scores.innerHTML=html},
   finish:results=>{study=null;rows=results;statusView()}})
  statusView('Lokaler Vergleich läuft …')
 }
 function apply(){
  if(!result?.points||!result.done||pending||study)return false
  if(serial!==S.serial)throw Error('Das Projekt hat sich geändert. Die Bohrungen neu prüfen.')
  const title=name+' · Ohne Stützen'
  const plate=borePlate(result.points,title,slot,settings)
  const notes=result.results.filter(r=>r.ok).map(r=>{
   const c=analysis.items.find(x=>x.id===r.id),a=r.plan
   return c.id+' · '+label(c)+' · '+(c.kind==='roof'?settings.angle+'° ab der Waagerechten · '+mm(a.bridge)+' Brücke':mm(c.inner*2)+' Durchgang · Stufe ab Schicht '+a.firstLayer+' · '+a.turn+'°')
  })
  plate.note=(adjustment?adjustment+'\n':'')+'Bearbeitete Kopie · '+mm(settings.wall)+' Restwand geprüft. Feste Schichthöhe und Lage beibehalten. Vor dem Drucken Auflage und Passung prüfen.\n'+notes.join('\n')
  edit('Bohrungen anpassen',()=>{
   if(newPage){S.plates.push(plate);S.current=S.plates.length-1}
   else S.plates[S.current]=plate
   select(plate.models,false);S.showcase=false;S.tool='select'
  },'plates')
  S.renderer.view('focus')
  toast(result.done+' Öffnung'+(result.done===1?'':'en')+' auf der Kopie angepasst.')
  return true
 }
 d.addEventListener('click',e=>{
  const target=e.target.closest('button')
  if(!target||target.disabled)return
  const {bore,boreTab,variant}=target.dataset
  if(boreTab){tabsView(boreTab);return}
  if(bore==='reset'){view.reset(e.shiftKey);return}
  if(study&&bore!=='test')return
  if(bore==='example'){d.close();bores('mixed').catch(e=>toast(err(e),'error'));return}
  if(target.dataset.focus){
   focus=Number(target.dataset.focus)
   list();tabsView()
  }else if(bore==='test'||bore==='variants')test(bore==='variants')
  else if(bore==='all'||bore==='none'){
   active=new Set(bore==='all'?analysis.items.slice(0,60).map(c=>c.id):[])
   recalc(false,0)
  }else if(bore==='suggest'){
   control('angle').value=suggested
   control('bridge').value='0'
   recalc(false,0)
  }else if(variant!=null&&rows[+variant]?.params){
   const params=rows[+variant].params
   active=new Set(result.results.filter(x=>x.ok).map(x=>x.id))
   for(let field of ['angle','bridge','turn'])control(field).value=String(params[field])
   recalc(false,0)
  }
 })
 el('.bore-holes').onchange=e=>{
  const n=Number(e.target.dataset.include)
  if(!n)return
  focus=n
  if(e.target.checked)active.add(n);else active.delete(n)
  recalc(false,0)
 }
 el('.bore-options').oninput=()=>recalc()
 tabsView();recalc(true,0)
 panel.inert=true
 return d
}
export function registerBores(){
 use({bores,openBores:(v,b)=>{b?.closest('dialog')?.close();return bores(v)}})
}

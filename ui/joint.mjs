import {S,$,$$,btn,ib,ic,h,tag,field,hint,opt,numberInput,toggle,modal,confirmFoot,ask,clamp,fmt,err,call,use,clone,toast} from './base.mjs'
import {world,edit,makeModel,groupOf,distributeNew,bed,bounds,checkPlate} from './document.mjs'
import {extent} from '../core/inspect.mjs'
import {fromLocal} from '../core/parting.mjs'
import {manufacturing} from '../core/joint.mjs'
import {PartView} from './part-view.mjs'
import {SectionMap,jointColors} from './joint-map.mjs'
import {compareCut} from './cut-study.mjs'
const modes={none:'Ohne Verbinder',pin:'Lose Passstifte',peg:'Zapfen an A',socket:'Nur Bohrungen',magnet:'Magnettaschen'}
const profiles={round:'Rund',hex:'Sechskant',square:'Quadrat'}
const labels=['X','Y','Z']
const views=[['assembly','Montage','layers-3'],['section','Schnittfläche','scan'],['print','Drucklage','box']]
const choices=(key,values,selected)=>'<select name="'+key+'">'+Object.entries(values).map(([v,label])=>opt(v,label,selected)).join('')+'</select>'
const number=(key,label,value,lo,hi,unit='mm',step='any')=>field(label,numberInput(key,value,lo,hi,step,unit,'required'))
const local=(key,name,icon,cls='')=>'<button type="button" class="btn '+cls+'" data-join="'+key+'">'+ic(icon,16)+h(name)+'</button>'
const dot=(i,text)=>'<span><i style="background:'+jointColors[i]+'"></i>'+text+'</span>'
const metric=(label,text)=>'<div><small>'+h(label)+'</small><b>'+h(text)+'</b></div>'
const helpers=()=>'<div class="joint-views"><div class="segment">'+views.map(([key,label,icon])=>'<button type="button" data-tab="'+key+'">'+ic(icon,15)+h(label)+'</button>').join('')+'</div><span class="grow"></span><button type="button" class="ib" data-join="reset" data-tip="Ansicht einpassen" aria-label="Ansicht einpassen">'+ic('maximize',16)+'</button></div>'
function panels(axis,at){
 return '<div class="joint-left">'+helpers()+
 '<div class="joint-canvas label-stage"><div class="joint-scene"></div><div class="joint-map" hidden></div><div class="label-frame-status"></div><div class="label-legend joint-key"></div></div>'+
 '<div class="label-information"><div class="label-metrics"></div><div class="label-messages"></div><small class="joint-tip"></small></div></div>'+
 '<div class="label-editor joint-controls">'+
 '<div class="line"><h3>Trennebene</h3>'+local('suggest','Vorschläge','sparkles','small')+'</div>'+
 '<div class="joint-ideas" hidden></div>'+
 '<div class="grid3 mt">'+field('Achse',choices('axis',labels,axis))+number('a','Kippung U',0,-89.9,89.9,'°')+number('b','Kippung V',0,-89.9,89.9,'°')+'</div>'+
 '<div class="joint-offset"><div class="line"><small>Abstand von A</small>'+numberInput('position',0,0,10000,'any','mm','required')+'</div><input type="range" min="1" max="9999" step="1" name="at" aria-label="Schnittposition" value="'+Math.round(at*1e4)+'"><div class="line"><small>A</small><span class="joint-span small"></span><small>B</small></div></div>'+
 '<div class="label-block">'+field('Verbindung',choices('mode',modes,'none'))+
 '<div data-part="connect"><div class="grid2 mt">'+number('count','Anzahl',2,1,16,'',1)+field('Querschnitt',choices('profile',profiles,'round'))+
 number('diameter','Durchmesser',4,.5,90)+number('depth','Tiefe je Seite',5,.3,140)+
 number('play','Spiel gesamt',.3,0,5)+number('space','Tiefenzugabe',.2,0,6)+number('wall','Restwand',1.2,.15,18)+
 '<div data-part="tip">'+number('tip','Fase',.35,0,15)+'</div></div>'+
 '<p class="joint-help small mt"></p><div class="line mt"><b>Positionen</b>'+local('auto','Verteilen','orbit','small')+'</div>'+
 '<div class="grid3 mt joint-location">'+field('Verbinder','<select name="pin"></select>')+number('u','U',0,-10000,10000)+number('v','V',0,-10000,10000)+'</div>'+
 '<div class="mt">'+local('map','Positionen auf der Fläche bearbeiten','move','full small')+'</div></div></div>'+
 '<div class="label-block">'+field('Drucklage',choices('layout',{faces:'Auf die Schnittflächen',keep:'Ursprüngliche Ausrichtung'},'faces'))+
 '<div class="mt">'+toggle('explode',true,'Teile auseinanderziehen')+'</div>'+
 '<p class="small mt">Nach dem Schnitt werden die Teile einzeln angeordnet. Mit Rückgängig erhältst du das Ausgangsteil zurück.</p></div></div>'
}
function riskText(before,after){
 const delta=Math.abs(after-before)
 if(delta<.1)return 'Unverändert'
 if(before<=.1)return '+'+fmt(delta,1)+' mm²'
 return (after>before?'+':'−')+fmt(100*delta/before,1)+' %'
}
function displayParts(result,tab,explode){
 const {pieces,frame,joint,layout}=result
 const moved=tab==='print'?manufacturing(pieces,frame,joint,layout):pieces.map(p=>fromLocal(p,frame))
 const boxes=moved.map(extent)
 const spread=Math.max(joint.depth*1.35,Math.min(50,result.before.b.h*.24+6))
 let x=0
 return moved.map((p,i)=>{
  const b=boxes[i]
  let delta=[0,0,0]
  if(tab==='print'){
   delta=[x-b.minX,-b.y,-b.minZ]
   x+=b.w+Math.max(3,Math.min(10,b.w*.05))
  }else if(explode&&i<2)delta=frame.n.map(n=>n*(i?1:-1)*spread)
  for(let k=0;k<p.length;k+=3){p[k]+=delta[0];p[k+1]+=delta[1];p[k+2]+=delta[2]}
  return {points:p,color:jointColors[Math.min(2,i)]}
 })
}
function proposals(report){
 const title=report.examined+' Schnitte'+(report.sampled?' · Stichprobe':'')
 return '<div class="line"><small>'+title+'</small><button type="button" class="ib tiny" data-join="hide" aria-label="Liste schließen">'+ic('x',14)+'</button></div>'+
 '<div class="joint-ranking">'+['Überhänge','Bauhöhe'].map((t,i)=>'<button type="button" class="btn small '+(i===+(report.goal==='height')?'active':'')+'" data-join="rank'+i+'">'+t+'</button>').join('')+'</div>'+
 '<div class="joint-order"><span>Achse · Schnitt</span><span>Kritisch</span><span>Höhe</span></div>'+
 report.choices.slice(0,5).map((x,i)=>'<button type="button" data-idea="'+i+'" class="joint-order"><b>'+labels[x.axis]+(x.a||x.b?' ↗':'')+' · '+fmt(x.at*100,1)+' %</b><span>'+fmt(x.risk,1)+' mm²</span><span>'+(x.fits?fmt(x.h,1)+' mm':'Zu groß')+'</span></button>').join('')+
 '<small>Schätzung für die Schnittflächen unten, ohne Verbinder. Breite und Höhe vor dem Slicen prüfen.</small>'
}
export async function joints(value){
 if(S.view!=='prepare')await call('navigate','prepare')
 const original=S.picked
 if(!original||S.chosen.length!==1||original.role!=='part'||original.locked||original.hidden||!original.printable||groupOf(original).length>1)throw Error('Ein einzelnes, sichtbares und entsperrtes Druckteil auswählen.')
 const source=world(original),b=bounds(original)
 const axis=Number.isInteger(value?.axis)?value.axis:2
 const name=labels[axis],min=b['min'+name],max=b['max'+name]
 let at=Number.isFinite(value?.value)?clamp((value.value-min)/(max-min),.0001,.9999):.5
 let worker,version=0,completed=-1,delay,timer,closed=false,running=false,plan,choicesReport
 let positions=null,selected=0,tab='assembly',lastKey='',span=max-min,applying=false
 const foot='<span class="joint-foot grow muted small"></span>'+local('compare','Drucklagen vergleichen','columns-3')+confirmFoot('Schneiden','scissors')
 const d=modal({icon:'scissors',title:'Schnitt und Verbinder',subtitle:original.name,width:1140,cls:'label-maker joint-dialog',body:panels(axis,at),foot,submit:accept,onClose:()=>{
  closed=true;clearTimeout(delay);finish();scene?.dispose()
 }})
 const get=sel=>$(sel,d),entry=key=>get('[name="'+key+'"]'),valueOf=k=>entry(k).value,num=k=>+valueOf(k)
 const button=k=>get('[data-join="'+k+'"]'),all=sel=>$$(sel,d),part=k=>get('[data-part="'+k+'"]')
 const go=get('[type=submit]'),status=get('.label-frame-status'),messages=get('.label-messages')
 const stage=get('.joint-canvas'),ideas=get('.joint-ideas')
 let scene
 try{scene=new PartView(get('.joint-scene'))}catch(e){d.close();throw e}
 const diagram=new SectionMap(get('.joint-map'),(points,k,done)=>{
  selected=k
  positions=points.map(pt=>[...pt])
  refreshLocation()
  if(done)schedule(75,false)
  else go.disabled=true
 },i=>{selected=i;refreshLocation()})
 function refreshLocation(){
  const points=positions||plan?.centers||[]
  selected=clamp(selected,0,Math.max(0,points.length-1))
  const v=entry('pin')
  if(v.options.length!==points.length)v.innerHTML=points.map((_,i)=>opt(i,'Nr. '+(i+1),selected)).join('')
  v.value=String(selected)
  for(const [i,key] of ['u','v'].entries()){
   const el=entry(key)
   el.disabled=!points.length
   el.value=points.length?+points[selected][i].toFixed(4):0
  }
  v.disabled=button('map').disabled=!points.length
 }
 function showSettings(){
  const mode=valueOf('mode'),type=valueOf('profile'),enabled=mode!=='none'
  part('connect').hidden=!enabled
  for(const input of $$('input,select',part('connect')))input.disabled=!enabled
  const bevel=['pin','peg'].includes(mode)
  part('tip').hidden=!bevel;entry('tip').disabled=!bevel
  entry('profile').disabled=!enabled||mode==='magnet'
  if(mode==='magnet')entry('profile').value='round'
  const label=(k,v)=>$('span',entry(k).closest('label')).textContent=v
  label('diameter',mode==='magnet'||type==='round'?'Durchmesser':'Schlüsselweite')
  label('depth',mode==='peg'?'Zapfenlänge':mode==='magnet'?'Magnetdicke':'Tiefe je Seite')
  get('.joint-help').textContent=mode==='peg'?'A bekommt feste Zapfen. B bekommt die Vertiefungen. Spiel vergrößert deren Breite.':mode==='magnet'?'Je Hälfte eine offene Tasche pro Magnet. Die Zugabe gilt je Tasche.':mode==='socket'?'Beide Hälften erhalten passende Bohrungen. Die Stifte stellst du separat bereit.':'Separate Passstifte mit doppelter Einstecktiefe. Das Spiel vergrößert die Bohrungen insgesamt.'
  if(!enabled&&tab==='section')tab='assembly'
  if(enabled)refreshLocation()
 }
 function showPlan(reset=false){
  const graph=tab==='section'
  const actual=tab==='print'
  get('.joint-map').hidden=!graph;get('.joint-scene').hidden=graph
  for(const key of all('[data-tab]'))key.classList.toggle('active',key.dataset.tab===tab)
  entry('explode').disabled=tab!=='assembly'
  if(!plan)return
  const {joint,frame,stats,before,errors,notices}=plan
  if(graph)diagram.set(plan,selected,reset)
  else{
   const objects=displayParts(plan,tab,entry('explode').checked)
   scene.resize()
   scene.set(objects,{n:[.56,-.92,.48],u:[1,0,0],v:[0,0,1]},{reset,layer:actual?.24:0})
  }
  get('.joint-key').innerHTML=graph?
   '<span><i style="background:var(--sky)"></i>Schnitt</span>'+(joint.count?'<span><i style="background:var(--accent)"></i>Mögliche Mitte</span>'+dot(2,'Verbinder'):''):
   dot(0,'Hälfte A')+dot(1,'Hälfte B')+(plan.pieces.length>2?dot(2,'Stifte'):'')
  const after=stats.reduce((v,p)=>v+p.critical,0)
  const contact=stats.slice(0,2).reduce((v,p)=>v+p.contact,0)
  const critical=fmt(before.critical,1)+' → '+fmt(after,1)+' mm²'
  get('.label-metrics').innerHTML=metric('Kritische Flächen',critical)+metric('Auflage A + B',fmt(contact,1)+' mm²')+metric('Schnittfläche',fmt(plan.area,1)+' mm²')
  const notes=[...errors,...notices]
  if(joint.mode==='pin'&&joint.depth*2>joint.diameter*4)notes.push('Schlanke Stifte stehen hoch. Haftung und Stabilität prüfen.')
  if(stats.slice(0,2).some(p=>p.b.h>bed().H))notes.push('Eine Hälfte ist höher als der Bauraum. Lage prüfen.')
  messages.innerHTML=notes.map(s=>hint(s,'triangle-alert','warn')).join('')
  get('.joint-foot').textContent=errors.length?'Position oder Maße der Verbinder korrigieren.':plan.pieces.length+' Körper · Kritische Flächen '+riskText(before.critical,after)+' · geometrische Schätzung'
  get('.joint-tip').textContent=graph?'Nummer ziehen oder Ziel anklicken. Umschalt rastet auf volle mm ein. Mausrad zoomt.':actual?'Ausrichtung nach dem Schnitt. Die Positionen bestimmt die freie Druckfläche.':'Drehen mit links, verschieben mit rechts. Die Farben unterscheiden die Teile.'
  const ok=!errors.length
  status.innerHTML=ic(ok?'circle-check':'triangle-alert',15)+(ok?(joint.count?joint.count+' Position'+(joint.count===1?'':'en')+' geprüft':'Geschlossene Schnittflächen'):'Schnitt prüfen')
  status.classList.toggle('warn',!ok)
  stage.classList.remove('invalid')
  if(!running&&!applying)button('compare').disabled=go.disabled=!ok||completed!==version
 }
 function finish(){
  clearTimeout(timer)
  worker?.terminate();worker=null;running=false
 }
 function failed(e){
  finish()
  messages.innerHTML=hint(err(e),'triangle-alert','warn')
  get('.joint-foot').textContent='Eingaben prüfen'
  status.innerHTML=ic('triangle-alert',15)+'Keine Berechnung'
  status.classList.add('warn')
  stage.classList.add('invalid')
  go.disabled=true
 }
 function compute(id,report=false,goal='support'){
  try{
   if(closed||version!==id)return
   if(running)finish()
   if(!get('form').checkValidity())throw Error('Eingaben auf der rechten Seite prüfen.')
   const opts=report?{angle:S.config.overhangAngle,bed:{W:bed().W,D:bed().D,H:bed().H,circle:!!bed().circle},objective:goal}:{
    plane:{axis:num('axis'),a:num('a'),b:num('b'),at},positions:valueOf('mode')==='none'?null:positions,
    connect:{mode:valueOf('mode'),profile:valueOf('profile'),...Object.fromEntries(['count','diameter','depth','tip','wall','space','play'].map(k=>[k,num(k)]))},
    angle:S.config.overhangAngle,layout:valueOf('layout')
   }
   const first=!worker
   if(!worker)worker=new Worker('/ui/joint-worker.mjs',{type:'module'})
   running=true
   worker.onerror=e=>failed(Error(e.message||'Schnitt konnte nicht berechnet werden.'))
   worker.onmessage=({data})=>{
    if(closed||data.id!==version)return
    if(data.progress!=null){
     status.innerHTML=ic('loader-circle',15,'spin')+'Vergleich · '+fmt(data.progress*100,0)+' %'
     return
    }
    clearTimeout(timer);running=false
    if(data.error){
     if(report){
      ideas.hidden=false;ideas.innerHTML=hint(data.error,'triangle-alert','warn')
      schedule(0)
     }else failed(Error(data.error))
     return
    }
    if(data.report){
     choicesReport={...data.report,goal}
     ideas.hidden=false;ideas.innerHTML=proposals(choicesReport)
     applyIdea(0)
     return
    }
    completed=version
    plan=data.result
    const f=plan.frame
    span=f.hi-f.lo
    entry('position').max=span-.00001
    entry('position').value=+f.distance.toFixed(5)
    get('.joint-span').textContent=fmt(f.distance,2)+' / '+fmt(span,2)+' mm'
    refreshLocation()
    const pose=[tab,f.axis,f.a,f.b,valueOf('layout'),entry('explode').checked,plan.joint.mode].join(',')
    showPlan(lastKey!==pose)
    lastKey=pose
   }
   timer=setTimeout(()=>failed(Error('Berechnung dauert zu lange. Netz vereinfachen oder weniger Verbinder wählen.')),65000)
   worker.postMessage({id,opts,suggest:report,...(first?{source}:{})})
  }catch(e){failed(e)}
 }
 function schedule(wait=230,auto=false,goal=null){
  if(closed||applying)return
  clearTimeout(delay)
  if(running)finish()
  if(auto)positions=null
  button('compare').disabled=go.disabled=true
  status.classList.remove('warn')
  status.innerHTML=ic('loader-circle',15,'spin')+(goal?'Vorschläge prüfen':'Schnitt berechnen')
  const id=++version
  delay=setTimeout(()=>compute(id,!!goal,goal),wait)
 }
 function applyIdea(i){
  const choice=choicesReport.choices[i]
  for(const k of ['axis','a','b'])entry(k).value=choice[k]
  at=choice.at
  entry('at').value=Math.round(at*1e4)
  entry('layout').value='faces'
  for(const el of all('[data-idea]'))el.classList.toggle('active',+el.dataset.idea===i)
  selected=0;positions=null
  schedule(0,true)
 }
 d.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b||b.disabled)return
  const {join,tab:next,idea}=b.dataset
  if(join==='compare'&&!go.disabled&&completed===version&&plan?.pieces){
   try{compareCut(original,buildParts(),d)}catch(e){toast(err(e),'error')}
   return
  }
  if(next||join==='map'){
   tab=next||'section'
   showPlan(true)
   return
  }
  if(idea!==undefined){applyIdea(+idea);return}
  if(join==='suggest'||join==='rank0'||join==='rank1')schedule(0,false,join==='rank1'?'height':'support')
  if(join==='hide')ideas.hidden=true
  if(join==='auto'){selected=0;positions=null;schedule(0,true)}
  if(join==='reset'){if(tab==='section')diagram.reset();else scene.reset()}
 })
 get('.joint-controls').oninput=e=>{
  const k=e.target.name
  if(!k||applying)return
  if(k==='explode'){showPlan(true);return}
  if(k==='pin'){
   selected=num('pin');refreshLocation()
   diagram.selected=selected
   if(tab==='section')diagram.drawPins()
   return
  }
  if(k==='u'||k==='v'){
   const list=positions||plan?.centers
   if(!list?.[selected])return
   if(!e.target.validity.valid){go.disabled=true;return}
   positions=list.map(x=>[...x]);positions[selected]=[num('u'),num('v')]
   if(tab==='section')diagram.set({...plan,centers:positions},selected,false)
   schedule();return
  }
  if(k==='mode'){
   const magnet=valueOf(k)==='magnet'
   for(const [key,value] of Object.entries({diameter:magnet?6:4,depth:magnet?2:5,play:magnet?.2:.3,space:magnet?.1:.2}))entry(key).value=value
   showSettings()
  }
  if(k==='profile')showSettings()
  if(k==='at'||k==='position'){
   at=k==='at'?num('at')/10000:clamp(num('position')/span,.0001,.9999)
   if(k==='at')entry('position').value=+(at*span).toFixed(4)
   else entry('at').value=Math.round(at*10000)
   get('.joint-span').textContent=fmt(at*span,2)+' / '+fmt(span,2)+' mm'
  }
  if(['axis','a','b','at','position'].includes(k)){
   for(const el of all('[data-idea]'))el.classList.remove('active')
   if(k!=='position'){entry('position').removeAttribute('max');entry('position').value=+(at*span).toFixed(5)}
  }
  const restart=['axis','mode','count'].includes(k)
  if(restart)selected=0
  schedule(k==='at'?120:220,restart)
 }
 function buildParts(){
  const pieces=manufacturing(plan.pieces,plan.frame,plan.joint,plan.layout)
  return pieces.map((p,i)=>makeModel(p,i>=2?'Passstift '+(i-1):original.name+' · '+(i===0?'A':'B'),{
   slot:original.slot,settings:i>=2?{}:clone(original.settings),volumeSettings:i>=2?{}:clone(original.volumeSettings),smooth:i<2&&original.smooth
  }))
 }
 async function accept(){
  if(completed!==version||!get('form').checkValidity()||!plan||plan.errors.length||closed||running||applying||go.disabled)return false
  if(!S.models.includes(original)||original.locked||world(original)!==source)throw Error('Ausgangsteil wurde geändert. Werkzeug erneut aufrufen.')
  if(Object.values(original.paint||{}).some(p=>Object.keys(p||{}).length)||original.heights?.length||original.ranges?.length){
   if(!await ask('Neues Dreiecksnetz','Bemalung und Höhenverläufe am bisherigen Teil werden ersetzt. Über Rückgängig erhältst du den Ausgangszustand.','Schneiden'))return false
  }
  applying=true;go.disabled=true
  try{
   const all=buildParts()
   let moved=0
   edit('Schnitt und Verbinder',()=>{
    S.plate.models=S.models.filter(x=>x!==original)
    moved=distributeNew(all,{selectAll:true})
    S.tool='select';S.showcase=false;S.renderer.cutPlane(null)
   })
   S.renderer.view('home')
   const blocking=checkPlate().find(x=>x.level==='block')
   if(blocking)toast(blocking.text,'warn')
   else toast(all.length+' Körper angelegt'+(moved?' · '+moved+' weitere Druckplatte'+(moved>1?'n':''):'')+'.')
   return true
  }finally{applying=false;go.disabled=false}
 }
 entry('position').value=+(span*at).toFixed(5)
 showSettings();showPlan();schedule(0)
 return d
}
export function registerJoints(){use({joints})}

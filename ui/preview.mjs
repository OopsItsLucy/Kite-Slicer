import {needsProof,checkPrintedCopy,localRelay} from './relay-session.mjs'
import {spoolRelay} from './spool-relay.mjs'
import {layerReach} from './reach.mjs'
import {tandemTools,tandemNotice} from '../core/tandem.mjs'
import {materialAt} from '../core/variant.mjs'
import {illustrated} from './thumbnails.mjs'
import {S,api,$,$$,uid,h,ic,ib,btn,act,opt,field,hint,tag,numberInput,toggle,modal,confirmFoot,menu,menuItem,textPrompt,ask,clone,clamp,fmt,grams,time,money,chip,readable,shortMat,shortProcess,run,use,emit,on,call,toast,saveSoon,color,err} from './base.mjs'
import {bed,job,process,select,edit,checkPlate,hasTower,shownSlots,activeProcess} from './document.mjs'
import {working,task,progress} from './tasks.mjs'
import {showShell,navigate,plates,header,footer,dock} from './shell.mjs'
import {displayPrinter} from './sidebar.mjs'
import {intent,intents} from '../core/options.mjs'
import {roles,STRIDE,attr} from '../core/motion.mjs'
import {cost,massFromLength} from '../core/cost.mjs'
import {modes,modeBy,PathView,ramp,motionAt,rangeFor} from './paths.mjs'
import {printPlan} from './plan.mjs'
import {thermalLimits} from '../core/temperature.mjs'
import {bearingLegend,registerBearing,bearingData,bearingSummary} from './bearing.mjs'
import {attachTransferOptions,afterTransfer,timeExperience} from './transfers.mjs'
import {fitsDevice} from '../core/machine.mjs'
import {imprint} from './imprint.mjs'
import {supportKeys} from '../core/support.mjs'
const fallback=['#69c9ae','#ffc45c','#8ca3ed','#e779a3','#48b8cb','#d9844c','#b282de','#83b344']
const nonPrint=[0,16,17,18]
const validPlates=()=>S.plates.filter(p=>p.models.some(m=>m.printable&&m.role==='part'))
let paths,ui,tick,pointer,lastFrame,priorCamera
function title(plate=S.plate){return S.name+(S.plates.length>1?' – '+plate.name:'')}
function cache(plate,data){
 S.previews.delete(plate.id)
 const {code,...meta}=data
 S.previews.set(plate.id,meta)
}
function printLimits(s,plate){
 const warn=[]
 if(s.stats.badArcs)warn.push('Einige Kreisbögen erscheinen vereinfacht.')
 for(const id of s.stats.used){
  if(!s.tools[id])warn.push('T'+id+' ist keinem Material zugeordnet.')
 }
 return warn
}
async function calculate(plate){
 const pre=checkPlate(plate)
 if(pre.some(v=>v.level==='block'))throw Error(plate.name+' · '+pre.find(v=>v.level==='block').text)
 progress('Modellvorschaubilder erstellen')
 const request=await illustrated(job(plate))
 const s=await api.slice({...request,compact:true,verifyRelay:needsProof(plate)})
 s.tools=s.tools.map((v,i)=>{
  const mat=materialAt(S.meta,v.material,i+1)
  return {...v,spool:S.tools[i]?.spool,twinSpool:S.tools[i]?.twinSpool,price:mat?.price,density:mat?.density,type:mat?.type}
 })
 s.tools=tandemTools(s.tools,s.stats.tandem,S.inventory.spools)
 s.name=title(plate);s.plate=plate.id;s.when=Date.now();s.profile=displayPrinter()
 s.warnings=[...new Set([...pre.filter(x=>!x.text.includes('Platz für den Spülturm')).map(x=>x.text),...s.warnings,...printLimits(s,plate)])]
 checkPrintedCopy(plate,s)
 cache(plate,s)
 return s
}
async function readPaths(raw,check){
 check?.()
 if(!raw.code&&raw.token)raw={...raw,code:await api.plateCode(raw.token)}
 check?.()
 progress('Werkzeugwege aufbereiten')
 const m=await task('motion',{code:raw.code,pause:raw.external?undefined:raw.pause})
 check?.()
 if(!m.segments||!m.layers.length||!m.stats.firstPrint)throw Error('Keine extrudierten Bahnen in der Datei erkannt.')
 const s=m.stats
 s.layerCount=m.layers.length
 if(!raw.tools?.length){
  raw.tools=Array.from({length:Math.min(64,Math.max(1,s.colors.length,s.grams.length,...s.used.map(v=>v+1)))},(_,i)=>({color:s.colors[i]||fallback[i%fallback.length],material:s.slots[i]||'Filament '+(i+1)}))
 }
 if(raw.external&&s.tandem)raw.warnings.push(tandemNotice(s.tandem))
 if(raw.external&&s.badArcs)raw.warnings.push('Kreisbögen mit fehlenden Angaben wurden als Geraden dargestellt.')
 let sum=0
 for(let layer of m.layers){sum+=layer.seconds||0;layer.elapsed=sum}
 return {...raw,...m}
}
async function slice(which='',options={}){
 if(S.working)return
 if(S.view!=='prepare')await navigate('prepare')
 const all=which==='all'||Array.isArray(which),todo=Array.isArray(which)?validPlates().filter(p=>which.includes(p.id)):all?validPlates():[S.plate]
 if(!todo.length)throw Error('Ein Modell auf der Druckplatte platzieren.')
 for(let plate of todo){
  if(checkPlate(plate).some(x=>x.level==='block')){
   if(plate!==S.plate)call('switchPlate',String(S.plates.indexOf(plate)))
   return call('preflight')
  }
 }
 if(!S.boot.ready[S.meta.engine])throw Error('Das Rechenmodul für dieses Profil fehlt im Paket.')
 S.renderer.abort()
 const chosen=todo.includes(S.plate)||options.keep&&S.previews.has(S.plate.id)?S.plate:todo[0]
 const data=await working('Druck vorbereiten',async check=>{
  let result=S.previews.get(chosen.id)
  for(let i=0;i<todo.length;i++){
   check()
   const p=todo[i]
   progress((all?(i+1)+' / '+todo.length+' · ':'')+p.name)
   const resultNext=await calculate(p)
   if(p===chosen)result=resultNext
   check()
  }
  return readPaths(result,check)
 })
 openPreview(data,S.plates.indexOf(chosen))
 if(all&&todo.length>1){
  toast(todo.length+' Platten für den Druckplan berechnet.','info')
 }
}
async function showSlice(raw,index=S.current){
 if(S.working||!raw)return
 let data=await working('Vorschau laden',check=>readPaths(raw,check))
 openPreview(data,index)
}
function preview(){
 if(S.view==='preview')return
 let raw=S.previews.get(S.plate.id)
 return raw?showSlice(raw):slice()
}
async function externalCode(code,name,extra={}){
 let raw={code,name,external:true,warnings:['Geöffneter G-Code ist nur zur Ansicht und zum Speichern freigegeben. Die Druckbettanzeige stammt aus deinem aktuell gewählten Profil.'],...extra}
 return showSlice(raw)
}
function openPreview(data,index){
 const previous=S.view
 if(paths)closePreview()
 if(previous!=='preview')call('cleanupView',previous)
 priorCamera={plate:S.plate?.id,selection:[...S.selection],focus:S.focus,target:S.renderer.controls.target.clone(),position:S.renderer.camera.position.clone(),min:S.renderer.controls.minDistance,max:S.renderer.controls.maxDistance}
 S.renderer.abort()
 S.renderer.measure([]);S.renderer.cutPlane(null)
 S.tool='select';S.analysis=false
 S.current=index
 if(!data.external)select([],false)
 S.view='preview';S.preview=data
 ui={high:data.layers.length-1,low:0,step:data.layers.at(-1).end-data.layers.at(-1).start,playing:false,
  hidden:new Set(nonPrint),muted:new Set(),single:false,focus:false,detail:false,nozzle:true,ranges:{},rate:160,
  color:data.stats.used.length>1?'tool':S.config.pathStyle==='bearing'?'role':S.config.pathStyle||'role',list:false,loop:false,masked:new Set()}
 $('#inspection').innerHTML='';$('#assistant').innerHTML=''
 showShell()
 emit('route',{key:'preview',previous})
 S.renderer.sync();S.renderer.mode()
 paths=new PathView(data)
 previewSidebar();controls()
 paths.configure(ui)
 S.renderer.view('home',true)
 if(data.external||!data.stats.towerBounds&&data.stats.objectBounds&&Math.max(data.stats.objectBounds[3]-data.stats.objectBounds[0],data.stats.objectBounds[4]-data.stats.objectBounds[1],data.stats.objectBounds[5]-data.stats.objectBounds[2])<bed().W*.48)S.renderer.view('focus',true)
}
function closePreview(){
 stop()
 paths?.close();paths=null;ui=null;S.preview=null
 if(priorCamera?.plate===S.plate?.id){
  const {camera,controls}=S.renderer
  const available=new Set(S.models.map(m=>m.id))
  const restored=priorCamera.selection.filter(id=>available.has(id))
  if(restored.length){
   select(restored,false)
   if(available.has(priorCamera.focus))S.focus=priorCamera.focus
  }
  S.renderer.animation=null
  controls.target.copy(priorCamera.target)
  controls.minDistance=priorCamera.min;controls.maxDistance=priorCamera.max
  camera.position.copy(priorCamera.position);camera.lookAt(controls.target)
  controls.update();S.renderer.request()
 }else S.renderer.view('home',true)
 priorCamera=null
 $('#playback').innerHTML=''
}
const numbers=p=>cost(p.stats,p.tools,S.config.rates,S.inventory.spools)
function spoolWarnings(p){
 const c=numbers(p)
 return c.needs.filter(s=>s.short>.005).map(s=>'„'+s.name+'“ · '+grams(s.short)+' fehlen einschließlich Reserve.')
}
function warningList(p){return [...new Set([...(p.warnings||[]),...spoolWarnings(p)])]}
function legend(){
 const p=S.preview,s=p.stats
 let rows=''
 const item=(code,col,label,value,off,isTool=false)=>'<button type="button" class="key-line '+(off?'off':'')+'"'+act('keyLine',(isTool?'t':'r')+code,'Ein- oder ausblenden · Umschalt für Solo')+'><span style="--key:'+color(col)+'" class="dot-square"></span><span class="clip">'+h(label)+'</span><span class="key-value">'+h(value)+'</span>'+ic(off?'eye-off':'eye',14)+'</button>'
 if(ui.color==='role'){
  let scale=s.seconds/Math.max(1,s.roleSeconds.reduce((a,b)=>a+b,0))
  rows=roles.map(([label,col],i)=>{
   if(!s.roleLengths[i]||nonPrint.includes(i))return ''
   return item(i,col,label,time(s.roleSeconds[i]*scale),ui.hidden.has(i))
  }).join('')
 }else if(ui.color==='bearing'){
  rows=bearingLegend(p,ui)
 }else if(ui.color==='tool'){
  rows=(s.tandem?p.tools.slice(0,1):p.tools).map((t,i)=>s.used.includes(i)||s.grams[i]>0?item(i,t.color,(i+1)+' · '+shortMat(t.material),grams(s.grams[i]||0),ui.muted.has(i),true):'').join('')
 }else{
  const [,label,unit]=modeBy(ui.color)
  const [lo,hi]=ui.ranges[ui.color]||rangeFor(s,ui.color)
  rows='<div class="scalar-key"><div class="line"><strong>'+h(label)+'</strong><span>'+unit+'</span></div><div style="background:linear-gradient(to right,'+ramp.join(',')+')" class="gradient"></div><div class="line"><span>'+fmt(lo,2)+'</span><span>'+fmt((hi+lo)/2,2)+'</span><span>'+fmt(hi,2)+'</span></div>'+btn('previewRange','Skala anpassen','sliders-horizontal','ghost small full mt')+'</div>'
 }
 let motion=roles.map(([label,col],i)=>nonPrint.includes(i)&&s.roleLengths[i]?item(i,col,label,fmt(s.roleLengths[i]/1000,1)+' m',ui.hidden.has(i)):'').join('')
 return '<div class="view-key">'+rows+'</div>'+(motion?'<div class="motion-key">'+motion+'</div>':'')
}
function previewSidebar(){
 const p=S.preview
 if(!p||S.view!=='preview')return
 const s=p.stats,c=numbers(p)
 const items=p.tools.map((t,i)=>{
  const g=s.grams[i]||0
  if(!g&&!s.used.includes(i))return ''
  const bar=clamp(100*g/Math.max(.0001,s.total),0,100)
  return '<div class="fil-use">'+chip(t.color,i+1)+'<span class="clip">'+h(shortMat(t.material))+'</span><b>'+grams(g)+'</b><div class="use-bar"><span style="background:'+color(t.color)+';width:'+bar+'%"></span></div></div>'
 }).join('')
 const warnings=warningList(p)
 const root=$('#rail'),scroll=$('.rail-scroll',root)?.scrollTop||0
 root.innerHTML='<div class="rail-scroll simulation"><section class="panel-top">'+
  '<div class="line"><h3>Druckübersicht</h3>'+ib('printDetail','chart-no-axes-combined','Detaillierte Auswertung','','tiny')+'</div>'+
  '<div class="preview-info"><div class="preview-time"><small>Geschätzte Druckzeit</small><strong>'+time(s.seconds)+'</strong><span class="clip" data-tip="'+h(p.machine||s.printer||'')+'">'+h(p.external?p.name:(p.profile||'')+' · '+shortProcess(p.process))+'</span></div>'+
  '<div class="preview-metrics"><span><small>Filament</small><b>'+grams(s.total)+'</b></span><span><small>Schichten</small><b>'+fmt(p.layers.length,0)+'</b></span><button type="button"'+act('costDialog')+'><small>Kosten '+ic('pencil',11)+'</small><b>'+money(c.base)+'</b></button></div></div>'+
  (s.tandem?'<p class="muted mt">'+h((s.tandem==='copy'?'Kopiermodus':'Spiegelmodus')+' · Gezeigt wird Kopf 1. Gewicht und Kosten gelten für beide Teile zusammen.')+'</p>':'')+
  timeExperience(p)+
  (warnings.length?'<button class="warning-link"'+act('printWarnings')+'>'+ic('triangle-alert',16)+h(warnings.length===1?'1 Hinweis zur Datei':warnings.length+' Hinweise zur Datei')+ic('chevron-right',15)+'</button>':'')+
  (items?'<div class="use-list">'+items+'</div>':'')+
  (localRelay(p)?btn('printMedia','Restrollen · '+p.refillCount+' Abschnitte sichern','usb','full small bearing-launch','','Druckdatei auf Datenträger kopieren und den Wechselplan als lokalen Beleg behalten'):'')+
  (!s.pellet&&p.layerFlow?.length?btn('reach','Reicht die Spule?','spool','full small bearing-launch','','Verbrauch je Schicht und mögliche Wechsel planen'):'')+
  (s.changes>0?'<button class="row btn ghost small full"'+act('materialFlow','','Material und Wechsel untersuchen')+'>'+ic('repeat-2',15)+fmt(s.changes,0)+' Filamentwechsel'+ic('chevron-right',14)+'</button>':'')+
  (!p.external&&s.changes>0?btn('optimizeMaterial','Material sparen','columns-2','full small bearing-launch'):'')+
  (ui.color==='bearing'?'':btn('analyzeBearing',p.bearing?'Auflage ansehen':'Auflage prüfen','layers-2','full small bearing-launch','','Freie Bahnen mit den vorherigen Schichten vergleichen'))+'</section>'+
  '<section class="panel-top"><div class="line"><h3>Farbschema</h3>'+btn('resetKey','Alle zeigen','','small ghost')+'</div><select class="full" aria-label="Farbschema" data-f="pathStyle">'+modes.map(([v,l])=>opt(v,l,ui.color)).join('')+'</select><div id="legend">'+legend()+'</div></section>'+
  '<section class="panel-top"><div class="column view-controls">'+toggle('simToggle',ui.single,'Nur aktuelle Schicht','single')+toggle('simToggle',ui.focus,'Unterbau abdunkeln','focus')+toggle('simToggle',ui.nozzle,'Düse bei Wiedergabe','nozzle')+(p.segments>175000?toggle('simToggle',ui.detail,'Volle Detailstufe','detail','Kann auf großen Platten die Bildrate senken.'):'')+'</div></section></div>'
 $('.rail-scroll',root).scrollTop=scroll
}
function resetKey(){ui.hidden=new Set(nonPrint);ui.muted.clear();ui.masked.clear();refreshKey()}
function refreshKey(){
 $('#legend').innerHTML=legend()
 paths.configure(ui)
}
function keyLine(code,b,e){
 let n=+code.slice(1),isTool=code[0]==='t'
 const set=isTool?ui.muted:ui.hidden
 if(e?.shiftKey){
  set.clear()
  const items=isTool?S.preview.tools:roles
  items.forEach((v,i)=>{if(i!==n)set.add(i)})
 }else if(set.has(n))set.delete(n);else set.add(n)
 refreshKey()
}
async function styleChange(v){
 if(!modes.some(m=>m[0]===v))return
 if(v==='bearing')return analyzeBearing()
 ui.color=S.config.pathStyle=v;saveSoon()
 previewSidebar();refreshKey()
}
async function analyzeBearing(request){
 const p=S.preview
 if(!p||S.working)return
 stop()
 try{
  if(!p.bearing||request&&typeof request==='object')p.bearing=await bearingData(p,request||{})
  paths.setBearing(p.bearing.levels)
  ui.color='bearing';ui.hidden=new Set(nonPrint);ui.muted.clear();ui.masked.clear()
  previewSidebar();paths.configure(ui);update()
 }catch(e){if(S.preview===p)previewSidebar();throw e}
}
function previewRange(){
 const [k,label,unit]=modeBy(ui.color)
 let low=ui.ranges[k]||rangeFor(S.preview.stats,k)
 const d=modal({title:'Farbskala · '+label,width:440,body:'<div class="grid2">'+
 field('Untergrenze',numberInput('a',low[0],0,1e6,'any',unit,'required'))+field('Obergrenze',numberInput('b',low[1],0,1e6,'any',unit,'required'))+'</div>',foot:btn('autoScale','Automatisch','rotate-ccw','ghost')+'<span class="grow"></span>'+confirmFoot(),submit:f=>{
  if(+f.get('a')>=+f.get('b'))throw Error('Die Obergrenze muss größer sein als die Untergrenze.')
  ui.ranges[k]=[+f.get('a'),+f.get('b')];refreshKey()
 }})
 $('[data-a=autoScale]',d).onclick=()=>{delete ui.ranges[k];refreshKey();d.close()}
}

function controls(){
 const p=S.preview,max=p.layers.length
 const tools='<div class="sim-tools glass">'+ib('firstLayer','arrow-down-to-line','Erste Schicht')+ib('lastLayer','arrow-up-to-line','Alle Schichten')+'<span class="sep"></span>'+ib('imprint','microscope','Schichtlupe · Abstände messen und QR-Code prüfen')+ib('layerActions','list-plus','Pausen und Wechsel verwalten')+ib('gcodeList','file-code-2','G-Code an der aktuellen Bewegung lesen','',ui.list?'active':'')+ib('compare','columns-2','Druckprofile vergleichen','','',!!p.external)+ib('printDetail','chart-column','Auswertung')+'</div>'
 const vertical='<div class="layer-control glass"><div class="layer-data"><small>Schicht</small><input type="number" step="1" min="1" max="'+max+'" value="'+(ui.high+1)+'" data-f="layerNo" aria-label="Schicht"><span id="layer-mm"></span></div>'+
 ib('layerDelta','chevron-up','Nächste Schicht · ↑',1,'tiny')+'<div class="vertical-range"><input type="range" min="1" max="'+max+'" value="'+(ui.high+1)+'" data-f="layerSlider" aria-label="Obere Schicht"><div class="event-ticks"></div></div>'+
 ib('layerDelta','chevron-down','Vorherige Schicht · ↓',-1,'tiny')+
 (!p.external?ib('layerEvent','plus','Pause oder Filamentwechsel an dieser Höhe','','mark-action'):'')+ib('layerLower','arrow-down-from-line','Unterste sichtbare Schicht festlegen','','tiny')+'<small id="lower-info"></small></div>'
 const player='<div class="player glass"><div class="play-keys">'+ib('stepDelta','skip-back','Vorherige Bewegung · ←',-1,'tiny')+ib('play','play','Start oder Pause · Leertaste','','play-main')+ib('stepDelta','skip-forward','Nächste Bewegung · →',1,'tiny')+'</div><div class="timeline"><div class="line"><small id="timeline-text"></small><small id="timeline-time"></small></div><input type="range" min="0" data-f="stepSlider" aria-label="Bewegung in der Schicht"></div><select aria-label="Simulationsgeschwindigkeit" data-f="stepRate">'+[[5,'5/s'],[40,'40/s'],[160,'160/s'],[650,'650/s'],[3000,'3k/s'],[15000,'15k/s'],[80000,'80k/s']].map(([n,l])=>opt(n,l,ui.rate)).join('')+'</select></div>'
 const container=$('#playback')
 container.innerHTML=tools+vertical+player+'<div id="code-slot"></div>'
 const list=p.external?p.stats.events:S.plate.events
 const layerOf=a=>a.layer?a.layer-1:p.layers.findIndex(l=>l.z>=a.z-.001)
 const ticks=[...new Set(list.map(layerOf))].slice(0,2000)
 $('.event-ticks').innerHTML=ticks.map(n=>'<i style="bottom:'+clamp(n/Math.max(1,max-1)*100,0,100)+'%"></i>').join('')
 const wheel=e=>{e.preventDefault();moveLayer(ui.high+Math.sign(-e.deltaY))}
 $('.layer-control').onwheel=wheel
 if(ui.list)codeView()
 update()
}
function progressFraction(p){
 const l=p.layers[ui.high]
 return (l.elapsed-l.seconds+l.seconds*ui.step/Math.max(1,l.end-l.start))/Math.max(.00001,p.stats.seconds)
}
function update(){
 if(!ui)return
 const p=S.preview,l=p.layers[ui.high]
 const n=l.end-l.start
 const slab=$('[data-f=layerSlider]'),step=$('[data-f=stepSlider]')
 const count=ui.high+1
 slab.value=count
 const input=$('[data-f=layerNo]')
 if(document.activeElement!==input)input.value=count
 $('#layer-mm').textContent=fmt(l.z,3)+' mm'
 $('#lower-info').textContent='ab '+fmt((ui.single?ui.high:ui.low)+1,0)
 step.max=n;step.value=ui.step
 const pos=motionAt(p,l.start+Math.max(ui.step-1,0))
 const m=l.start+Math.max(ui.step-1,0),status=p.bearing?.levels[m]
 const col=ui.color==='tool'?color(p.tools[pos.tool]?.color):ui.color==='bearing'?supportKeys[status||0][1]:roles[pos.role][1]
 if(ui.color==='bearing')bearingSummary(p,ui,status)
 const text=(ui.step>0?roles[pos.role][0]:'Schichtbeginn')+' · '+fmt(ui.step,0)+' / '+fmt(n,0)
 const duration=clamp(p.stats.seconds*progressFraction(p),0,p.stats.seconds)
 $('#timeline-text').innerHTML='<i style="background:'+col+'"></i><b>'+text+'</b><span>'+fmt(pos.speed,1)+' mm/s · '+fmt(pos.flow,1)+' mm³/s</span>'
 $('#timeline-time').textContent=(duration>0?time(duration,true):'00:00')+' / '+time(p.stats.seconds,true)
 if(ui.list)refreshCode(pos)
 paths.update(ui)
}
function goto(hi,step){
 const p=S.preview
 ui.high=clamp(Math.round(hi),0,p.layers.length-1)
 if(ui.low>ui.high)ui.low=ui.high
 const l=p.layers[ui.high]
 ui.step=clamp(Math.round(step??l.end-l.start),0,l.end-l.start)
 update()
}
function moveLayer(n,step){
 if(!ui||!Number.isFinite(n))return
 stop();goto(n,step)
}
function stepDelta(d){
 if(!ui)return
 stop()
 const p=S.preview,l=p.layers[ui.high],n=ui.step+ +d
 if(n>l.end-l.start&&ui.high+1<p.layers.length)goto(ui.high+1,1)
 else if(n<0&&ui.high>0)goto(ui.high-1)
 else goto(ui.high,n)
}
function firstLayer(){ui.low=0;moveLayer(0);S.renderer.view('top')}
function lastLayer(){ui.low=0;ui.single=false;moveLayer(S.preview.layers.length-1);previewSidebar();S.renderer.view('home')}
function layerLower(){
 const l=S.preview.layers
 modal({title:'Sichtbarer Bereich',width:432,icon:'layers',body:'<div class="grid2">'+
 field('Von Schicht',numberInput('first',ui.low+1,1,l.length,1,'','required'))+
 field('Bis Schicht',numberInput('last',ui.high+1,1,l.length,1,'','required'))+'</div>',foot:confirmFoot('Anzeigen'),submit:f=>{
  if(+f.get('first')>+f.get('last'))throw Error('Schichtbereich prüfen.')
  ui.low=+f.get('first')-1;ui.single=false;moveLayer(+f.get('last')-1);previewSidebar()
 }})
}
function playIcon(){
 const b=$('.play-main')
 if(!b)return
 b.classList.toggle('running',ui.playing)
 b.innerHTML=ic(ui.playing?'pause':'play',16)
}
function stop(){
 cancelAnimationFrame(tick)
 if(ui?.playing){ui.playing=false;playIcon();paths.update(ui)}
}
function play(){
 if(!ui)return
 if(ui.playing){stop();return}
 const p=S.preview,l=p.layers[ui.high]
 if(ui.step>=l.end-l.start){
  if(ui.high===p.layers.length-1&&!ui.single)goto(ui.low,0)
  else goto(ui.high,0)
 }
 ui.playing=true;playIcon()
 let then=performance.now(),fraction=0
 function frame(now){
  if(!ui?.playing)return
  fraction+=Math.min(.2,(now-then)/1000)*ui.rate
  then=now
  if(fraction>=1){
   let count=ui.step+Math.floor(fraction),hi=ui.high
   fraction-=Math.floor(fraction)
   while(count>=p.layers[hi].end-p.layers[hi].start){
    if(ui.single||hi+1>=p.layers.length){goto(hi);stop();return}
    count-=p.layers[hi].end-p.layers[hi].start;hi++
   }
   goto(hi,count)
  }
  tick=requestAnimationFrame(frame)
 }
 tick=requestAnimationFrame(frame)
}
function codeView(){
 $('#code-slot').innerHTML='<aside class="code-reader glass"><div class="inspect-title">'+ic('file-code-2',17)+'<b>G-Code</b><span class="grow"></span>'+ib('textSearch','search','G-Code durchsuchen','','tiny')+ib('gcodeList','x','Schließen','','tiny')+'</div><div id="source-header"></div><div id="source-lines"></div><div id="source-read"></div></aside>'
 ui.lastCode=-1
}
function address(p,i){
 let j=clamp(i,0,p.segments-1)
 return p.sourceChunks[Math.floor(j/p.chunkSize)][j%p.chunkSize]
}
function refreshCode(pos){
 const p=S.preview,l=p.layers[ui.high]
 let q=address(p,l.start+Math.max(ui.step-1,0))
 if(q===ui.lastCode)return
 ui.lastCode=q
 const a=p.code
 let start=q
 for(let i=0;i<5&&start>0;i++)start=a.lastIndexOf('\n',start-2)+1
 let row=''
 for(let i=0;i<13&&start<a.length;i++){
  let end=a.indexOf('\n',start);if(end<0)end=a.length
  const txt=a.slice(start,Math.min(end,start+240))
  row+='<div class="'+(q===start?'current':txt.startsWith(';')?'comment':'')+'">'+h(txt||' ')+'</div>'
  start=end+1
 }
 $('#source-header').textContent='T'+pos.tool+' · '+roles[pos.role][0]
 $('#source-lines').innerHTML=row
 $('#source-read').innerHTML=[['X',pos.X,''],['Y',pos.Y,''],['Z',pos.Z,''],['Tempo',pos.speed,'mm/s'],['Breite',pos.width,'mm'],['Höhe',pos.height,'mm'],['Lüfter',pos.fan,'%'],['Düse',pos.temp,'°C']].map(([name,value,u])=>'<span>'+name+' <b>'+fmt(value,3)+' '+u+'</b></span>').join('')
}
function textSearch(){
 const p=S.preview
 stop()
 let matches=[],page=0
 const d=modal({title:'Druckdatei durchsuchen',width:780,icon:'search',body:'<input id="line-find" type="search" placeholder="Befehl oder Kommentar" maxlength="180" autofocus><div id="line-results"></div>',foot:btn('dismiss','Fertig','','primary')})
 const find=$('#line-find',d),list=$('#line-results',d)
 let delay
 find.oninput=()=>{
  clearTimeout(delay)
  const term=find.value.trim()
  if(!term){list.innerHTML='';return}
  delay=setTimeout(()=>{
   const results=[]
   let start=0
   while(results.length<200&&start<p.code.length){
    let pos=p.code.indexOf(term,start)
    if(pos<0)break
    let a=p.code.lastIndexOf('\n',pos-1)+1,b=p.code.indexOf('\n',pos)
    results.push({pos:a,text:p.code.slice(a,Math.min(b<0?Infinity:b,a+180))})
    start=b<0?p.code.length:b+1
   }
   list.innerHTML='<small>'+results.length+(results.length===200?'+':'')+' Treffer · Groß-/Kleinschreibung beachten</small>'+results.map(r=>'<button type="button" class="clip" data-pos="'+r.pos+'">'+h(r.text)+'</button>').join('')
  },180)
 }
 list.onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  const addressAt=+b.dataset.pos
  let lo=0,hi=p.segments-1
  while(lo<hi){
   const mid=(lo+hi)>>1
   if(address(p,mid)<addressAt)lo=mid+1;else hi=mid
  }
  const i=p.layers.findIndex(l=>l.end>lo)
  d.close()
  if(i>=0)moveLayer(i,lo-p.layers[i].start+1)
 }
}

function reach(){
 const p=S.preview
 if(!p||S.view!=='preview'||!ui)return
 stop()
 const spiral=!p.external&&process().spiral_mode==='1'
 layerReach(p,ui.high,spiral,(i,ask)=>{
  if(p!==S.preview||!ui)return
  ui.low=0;ui.single=false;moveLayer(i);previewSidebar()
  if(ask)layerEvent()
 })
}
function layerEvent(){
 const p=S.preview
 if(!p||p.external)return
 stop()
 const l=p.layers[ui.high]
 if(!l.z||l.z<.01)throw Error('Diese Höhe kann keine Aktion aufnehmen.')
 const existing=S.plate.events.find(ev=>S.preview.layers.findIndex(row=>row.z>=ev.z-.001)===ui.high)
 const used=shownSlots(S.models),slot=[...used][0],tool=S.tools[slot-1],mat=materialAt(S.meta,tool?.material,slot)
 const lim=thermalLimits(S.meta,mat)
 const allowTemp=lim.ok&&used.size===1&&ui.high>=2&&!S.plate.events.some(ev=>ev.type==='tool'&&ev!==existing)
 const choices=opt('pause','Pause',existing?.type)+(allowTemp?opt('temp','Düsentemperatur ändern',existing?.type):'')+(S.tools.length>1&&!S.plate.events.some(ev=>ev.type==='temp'&&ev!==existing)?S.tools.map((m,i)=>opt('tool'+(i+1),'Ab hier Platz '+(i+1)+' · '+shortMat(m.material),existing?.type==='tool'?'tool'+existing.tool:'')).join(''):'')
 const temp=allowTemp?'<div class="mt event-temp">'+field('Zieltemperatur · Platz '+slot,numberInput('temp',existing?.temp??clamp(tool.overrides?.temp??mat.temp,lim.low,lim.high),lim.low,lim.high,1,'°C','required'),'Profilbereich '+lim.low+'–'+lim.high+' °C. Grenze der Düse und Angaben auf der Spule beachten. Der Druck läuft während des Aufheizens oder Abkühlens weiter.')+'</div>':''
 const d=modal({title:'Schichtaktion',subtitle:'Schicht '+(ui.high+1)+' · Z '+fmt(l.z,3)+' mm',icon:'list-plus',width:475,
 body:field('Aktion','<select name="action">'+choices+'</select>')+temp+'<div class="mt">'+hint('Die Platte wird neu geslict. Gespeichert wird die Höhe. Bei abweichenden Schichthöhen gilt die nächste passende Schicht. Temperaturstufen und Farbwechsel jeweils mit einfarbigen Objekten verwenden.')+'</div>',
 foot:(existing?btn('removeEvent','Löschen','trash-2','ghost red',S.plate.events.indexOf(existing))+'<span class="grow"></span>':'')+confirmFoot('Neu slicen'),submit:async f=>{
  const v=f.get('action')
  const ev=v==='pause'?{type:'pause',z:l.z}:v==='temp'?{type:v,z:l.z,temp:Number(f.get('temp'))}:{type:'tool',z:l.z,tool:+v.slice(4)}
  if(ev.type==='tool'&&S.models.some(m=>Object.keys(m.paint.color).length||Object.keys(m.paint.detail?.color||{}).length))throw Error('Farbwechsel in Z und mehrfarbige Bemalung bitte getrennt verwenden.')
  d.close()
  await changeEvents([...S.plate.events.filter(a=>a!==existing),ev],ev.z)
 }})
 if(allowTemp){
  const sel=$('select',d)
  sel.onchange=()=>{$('.event-temp',d).hidden=$('[name=temp]',d).disabled=sel.value!=='temp'}
  sel.onchange()
 }
}
async function changeEvents(next,target){
 await navigate('prepare')
 edit('Schichtaktionen',()=>{S.plate.events=next.sort((a,b)=>a.z-b.z)})
 await slice()
 if(target&&ui){
  const n=S.preview.layers.findIndex(l=>l.z>=target-.001)
  if(n>=0)moveLayer(n)
 }
}
function layerActions(){
 const p=S.preview
 stop()
 const planned=S.plate.events
 const evText=e=>e.type==='temp'?fmt(e.temp)+' °C':e.type==='tool'?'Platz '+e.tool:'Pause'
 const items=(p?.stats.events||[])
 const label=p?'Schichtaktionen und Wechsel':'Schichtaktionen'
 const row=(e,i)=>'<div class="line event-item"><div><b>'+evText(e)+'</b><small> Z '+fmt(e.z,3)+' mm</small></div>'+ib('removeEvent','trash-2','Entfernen und neu berechnen',i,'red')+'</div>'
 const full=items.slice(0,600).map(e=>'<button type="button" class="event-item line" data-goto="'+(e.layer-1)+'"><span class="row">'+(e.type==='tool'?chip(p.tools[e.tool]?.color,e.tool+1):e.type==='temp'?ic('thermometer',16)+evText(e):ic('pause',16))+'Schicht '+fmt(e.layer,0)+'</span><span class="muted">Z '+fmt(e.z,3)+' mm</span>'+ic('chevron-right',16)+'</button>').join('')
 const body=(p?.external?'':'<div class="line"><h3>Im Projekt</h3>'+(p?btn('newEvent','Hier hinzufügen','plus','small'):'')+'</div>'+(planned.length?planned.map(row).join(''):'<p class="mt copy">Setze eine Pause oder einen Farbwechsel über das Plus am Schichtregler.</p>'))+
 (p?'<hr><h3>In der Druckdatei · '+items.length+'</h3>'+(full||'<p class="copy mt">Keine Wechsel oder Pausen erkannt.</p>')+(items.length>600?'<p>Erste 600 Einträge.</p>':''):'')
 const d=modal({title:label,body,icon:'list-plus',width:490,foot:btn('dismiss','Fertig','','primary')})
 for(let el of $$('[data-goto]',d))el.onclick=()=>{d.close();moveLayer(+el.dataset.goto)}
}
function printWarnings(){
 modal({title:'Hinweise zur Datei',icon:'triangle-alert',body:'<div class="column">'+warningList(S.preview).map(t=>hint(t,'info','warn')).join('')+'</div>',foot:btn('dismiss','Gelesen','','primary')})
}
function metrics(p){
 let s=p.stats,c=numbers(p)
 return [['Druckzeit',time(s.seconds,true)],['Material',grams(s.total)],['Kosten',money(c.base)],['Schichten',fmt(s.layerCount,0)],['Filamentwechsel',fmt(s.changes,0)],['Rückzüge',fmt(s.retracts,0)],['Druckwege',fmt(s.printed/1000,2)+' m'],['Leerfahrten',fmt(s.travel/1000,2)+' m'],['Kreisbögen',fmt(s.arcCount,0)],['Höchster Vorschub',fmt(s.maxSpeed,1)+' mm/s'],['Max. Volumenstrom',fmt(s.maxFlow,2)+' mm³/s'],['Energie',fmt(c.kWh,3)+' kWh'],['Düse bis',s.maxTemp?fmt(s.maxTemp,0)+' °C':'–'],['Bett bis',s.maxBed?fmt(s.maxBed,0)+' °C':'–'],['G-Code-Zeilen',fmt(s.lines,0)]]
}
function printDetail(){
 const p=S.preview,s=p.stats
 const rows=metrics(p).map(([label,v])=>'<div class="metric"><small>'+label+'</small><b>'+v+'</b></div>').join('')
 const counts=s.grams.map((v,i)=>!v?'':'<div class="usage-line"><span class="row">'+chip(p.tools[i]?.color,i+1)+h(shortMat(p.tools[i]?.material))+'</span><b>'+grams(v)+'</b><span>'+fmt((s.lengths[i]||0)/1000,2)+(s.pellet?' cm³':' m')+'</span><span>'+money(numbers(p).rows[i]?.cost)+'</span></div>').join('')
 const body='<div class="grid3">'+rows+'</div><hr><h3>Verbrauch nach Platz</h3>'+counts+'<div class="mt">'+hint('Zeit und Material sind Berechnungen. Wärmephasen, Kalibrierung, Abfall und die Firmware können das Ergebnis beeinflussen. Werte pro Linientyp beruhen auf den analysierten Bewegungen.')+'</div>'
  const d=modal({title:'Druckauswertung',subtitle:p.name,body,icon:'chart-no-axes-combined',width:740,foot:btn('report','Bericht speichern','download','ghost')+'<span class="grow"></span><button type="button" class="btn" id="open-flow">'+ic('repeat-2',16)+'Material</button>'+btn('costDialog','Kosten','calculator')+btn('dismiss','Fertig','','primary')})
  $('#open-flow',d).onclick=()=>{d.close();call('materialFlow')}
}
async function report(){
 const p=S.preview
 const doc='<!doctype html><html lang="de"><meta charset="utf-8"><title>'+h(p.name)+'</title><style>body{font:15px/1.5 system-ui;color:#162727;margin:55px auto;max-width:740px;padding:24px}h1{line-height:1.2}small{color:#375f58;letter-spacing:1px}table{width:100%;border-collapse:collapse}td{border-bottom:1px solid #d5dfde;padding:7px}td:last-child{font-weight:bold;text-align:right}.dot{display:inline-block;width:12px;height:12px;border-radius:4px}</style><small>SLICER · DRUCKAUSWERTUNG</small><h1>'+h(p.name)+'</h1><p>'+h(p.profile||p.stats.printer||'')+' · '+h(shortProcess(p.process))+' · '+h(new Date(p.when||Date.now()).toLocaleString('de-DE'))+'</p><table>'+metrics(p).map(([k,v])=>'<tr><td>'+h(k)+'</td><td>'+h(v)+'</td></tr>').join('')+'</table><h2>Material</h2>'+p.tools.map((t,i)=>p.stats.grams[i]?'<div><span class="dot" style="background:'+color(t.color)+'"></span> '+(i+1)+' · '+h(t.material)+' · '+grams(p.stats.grams[i])+'</div>':'').join('')+'<p>Zeiten, Kosten und Mengen sind Schätzungen.</p>'+warningList(p).map(t=>'<p>'+h(t)+'</p>').join('')+'</html>'
 if(await api.saveFile({name:'Druckbericht – '+p.name,format:'html',data:doc}))toast('Bericht gespeichert.')
}
async function compare(){
 if(S.preview?.external)return
 stop()
 const p=S.preview||S.previews.get(S.plate.id)
 const rows=Object.fromEntries(intents.map(opt=>[opt.id,opt]))
 const d=modal({title:'Druckprofile vergleichen',subtitle:'Für „'+S.plate.name+'“ berechnen',icon:'columns-2',width:620,
  body:'<p class="copy">Wähle die Varianten für einen Vergleich mit den aktuellen Einstellungen. Die Berechnung verwendet die Modelle und Filamente dieser Platte.</p><div class="grid2 mt20">'+intents.map(opt=>'<label class="row compare-check"><input type="checkbox" name="check" value="'+opt.id+'" '+(['speed','detail'].includes(opt.id)?'checked':'')+'>'+ic(opt.icon,16)+h(opt.label)+'</label>').join('')+'</div>',
  foot:confirmFoot('Varianten slicen'),submit:async f=>{
   const ids=f.getAll('check')
   if(!ids.length)throw Error('Mindestens eine Variante wählen.')
   d.close()
   const results=await working('Vergleich vorbereiten',async check=>{
    let list=[]
    const jobBase=job()
    for(let id of ['current',...ids]){
     check()
     let preset=id==='current'?{settings:jobBase.settings,process:jobBase.process}:intent(S.meta,id)
     const label=rows[id]?.label||'Aktuell'
     progress(label+' berechnen')
     try{
      const data=id==='current'&&p?p:await api.estimate({...jobBase,...preset})
      const {seconds,total,layerCount,changes}=data.stats
      const sum=cost(data.stats,S.tools.map(t=>({...t,price:S.meta.materials.find(v=>v.name===t.material)?.price})),S.config.rates,S.inventory.spools)
      list.push({id,label,preset,seconds,total,layerCount,changes,cost:sum.base})
     }catch(e){check();list.push({id,label,error:err(e)})}
    }
    return list
   })
   const max=Math.max(1,...results.map(r=>r.seconds||0))
   const body='<div class="compare-table"><div class="compare-line compare-caption"><span>Profil</span><span>Dauer</span><span>Material</span><span>Kosten</span><span>Schichten</span></div>'+results.map(r=>r.error?hint(r.label+' · '+r.error,'triangle-alert','warn'):'<label class="compare-line"><span class="row"><input type="radio" name="cmp" value="'+r.id+'" '+(r.id==='current'?'checked':'')+'>'+h(r.label)+'</span><span>'+time(r.seconds)+'</span><span>'+grams(r.total)+'</span><span>'+money(r.cost)+'</span><span>'+fmt(r.layerCount,0)+'</span><i style="width:'+100*r.seconds/max+'%"></i></label>').join('')+'</div><div class="mt20">'+hint('Übernehmen ersetzt die aktuellen Prozesswerte und berechnet die gewählte Variante wieder für die Vorschau. Die Objektwerte bleiben erhalten.')+'</div>'
   modal({title:'Profilvergleich',icon:'columns-2',width:780,body,foot:confirmFoot('Profil übernehmen'),submit:async(f,d)=>{
    const choice=results.find(r=>r.id===f.get('cmp'))
    if(!choice)throw Error('Profil auswählen.')
    d.close()
    await navigate('prepare')
    if(choice.id!=='current')edit('Profilvergleich',()=>Object.assign(activeProcess(),choice.preset,{processUid:null}),'settings')
    await slice()
   }})
  }})
}

async function exportCode(){
 const p=S.preview||S.previews.get(S.plate.id)
 if(!p)throw Error('Zuerst die Platte slicen.')
 const name=p.name||S.name
 if(p.review&&!await ask('Nur als Archivkopie speichern?',p.review,'Archivkopie speichern'))return
 const result=p.queued||p.token&&!p.external?await api.saveCode({name,token:p.queued||p.token}):await api.saveFile({name,format:'gcode',data:p.code})
 if(result)toast('Druckdatei gespeichert · '+result.name)
}
const archive=()=>printPlan()
async function enqueue(){
 const p=S.preview||S.previews.get(S.plate.id)
 if(!p?.token)throw Error('Zuerst Platte slicen.')
 const target=S.devices.filter(d=>fitsDevice(d,p.id,p.hardware))
 const d=modal({title:'Für später vormerken',icon:'list-plus',width:490,body:field('Auftragsname','<input name="name" maxlength="96" required value="'+h(p.name.slice(0,96))+'">')+
  '<div class="mt">'+field('Drucker','<select name="target">'+opt('','Noch offen')+target.map(x=>opt(x.id,x.name,S.currentDevice?.id)).join('')+'</select>')+'</div><div class="mt">'+hint('Speichert diese Druckdatei im lokalen Auftragsordner. Der Druck startet nicht automatisch. Es wird kein Material abgezogen.')+'</div>',foot:confirmFoot('Vormerken'),submit:async f=>{
   const name=String(f.get('name')).trim()
   if(!name)throw Error('Namen eingeben.')
   const id=await api.enqueue(p.token)
   const {grams,seconds,total,layerCount,changes,diameter,lengths,density,tandem,used}=p.stats
   const item={id,name,profile:p.id,hardware:p.hardware,printer:p.profile,device:f.get('target'),when:Date.now(),process:p.process,tools:p.tools,stats:{grams,seconds,total,layerCount,changes,diameter,lengths,density,tandem,used},cost:numbers(p).base}
   S.queue.push(item)
   try{await saveSoon(true)}
   catch(e){S.queue.splice(S.queue.indexOf(item),1);await api.dequeue(id);throw e}
   toast('Auftrag unter „Drucker“ vorgemerkt.')
  }})
}
function transferAlerts(d,p){
 const s=d.status,alerts=[]
 if(['elegoo','duet','dsf'].includes(d.type))return []
 if(!s?.online)return ['Gerät ist offline.']
 if(s.active)alerts.push('Dieses Gerät druckt gerade.')
 if(S.meta.system==='CFS'&&(S.meta.multi||p.stats.used.length>1||s.cfs)){
  if(!s.cfs)alerts.push('Kein verbundenes CFS gemeldet.')
  for(let n of p.stats.used){
   const slot=s.slots?.find(t=>t.slot===n+1)
   const tool=p.tools[n]
   if(!slot?.loaded)alerts.push('Platz '+(n+1)+' ist nicht als belegt gemeldet.')
   else if(tool?.type&&slot.type.toLowerCase()!==tool.type.toLowerCase())alerts.push('Platz '+(n+1)+' · Material weicht ab.')
   else if(slot.color&&slot.color.toUpperCase()!==tool?.color?.toUpperCase())alerts.push('Platz '+(n+1)+' · Farbe weicht ab.')
  }
 }
 return alerts
}
function transfer(){
 const p=S.preview
 if(!p?.token||p.external)throw Error('Nur eine aktuell berechnete Datei kann übertragen werden.')
 const list=S.devices.filter(d=>d.type!=='storage'&&fitsDevice(d,p.id,p.hardware))
 if(!list.length)throw Error('In der Druckerverbindung zuerst genau diese Profilvariante auswählen.')
 const body=field('Zielgerät','<select name="target">'+list.map(x=>opt(x.id,x.name+' · '+x.ip,S.currentDevice?.id)).join('')+'</select>')+
 '<div class="mt">'+field('Dateiname','<input name="name" maxlength="82" required value="'+h(p.name.slice(0,82))+'">')+'</div><div class="mt">'+hint('Prüfe Düse, Druckplatte und Filamentbelegung am Gerät. Der Auftrag wird auf das Gerät kopiert und muss dort gestartet werden.')+'</div><div class="column mt" id="transfer-info"></div><div id="receipt-options"></div>'
 const d=modal({title:'Druckdatei übertragen',subtitle:p.profile+' · '+time(p.stats.seconds)+' · '+grams(p.stats.total),icon:'send',width:500,body,foot:confirmFoot('Weiter'),submit:async f=>{
  const id=f.get('target'),name=f.get('name')
  if(!S.devices.some(x=>x.id===id&&x.status?.online))throw Error('Gerät ist offline.')
  const r=await api.upload({id,token:p.token,name})
  return afterTransfer(d,id,r,{...p,name},f)
 }})
 const current=$('[name=target]',d)
 const draw=()=>{attachTransferOptions(d,current.value,p);$('#transfer-info',d).innerHTML=[...transferAlerts(list.find(x=>x.id===current.value),p),...warningList(p)].map(t=>hint(t,'triangle-alert','warn')).join('')}
 current.onchange=draw;draw()
}
function sliceMenu(v,b){
 const available=S.previews.has(S.plate.id)
 menu(b,menuItem('slice','Aktuelle Platte slicen','layers-3')+menuItem('slice','Alle belegten Platten slicen','layers','all','',!validPlates().length)+menuItem('preview','Letzte Vorschau öffnen','play','','',!available)+'<hr>'+menuItem('compare','Profile vergleichen','columns-2')+menuItem('optimizeMaterial','Material sparen','repeat-2')+menuItem('preflight','Platte prüfen','scan')+menuItem('diagnosis','Druckhilfe','scan-search')+menuItem('guideOverhang','Überhänge prüfen','triangle-right')+menuItem('layerActions','Schichtaktionen','list-plus')+'<hr>'+menuItem('archive','Berechnete Platten als ZIP','archive','','',!S.previews.size),282)
}
function exportMenu(v,b){
 const external=S.preview.external
 menu(b,menuItem('export','G-Code speichern','download')+(!external?menuItem('printMedia','Auf Datenträger kopieren','usb'):'')+(S.preview.hasPacket?menuItem('exportPacket','Druckpaket (.gcode.3mf)','package-check'):'')+(!external?menuItem('archive','Berechnete Platten als ZIP','archive')+menuItem('enqueue','Für später vormerken','list-plus')+menuItem('export3MF','Modell als 3MF speichern','package'):'')+'<hr>'+menuItem('printDetail','Auswertung','chart-column')+menuItem('diagnosis','Druckhilfe','scan-search')+menuItem('report','Druckbericht speichern','file-text')+menuItem('snapshot','Bildschirmfoto','image'),262)
}
export function registerPreview(){
 registerBearing({refreshKey,moveLayer,previewSidebar,analyzeBearing,resetKey})
 use({imprint,exportPacket:async()=>{const p=S.preview;if(p?.hasPacket&&await api.packet({name:p.name,token:p.token}))toast('Druckpaket gespeichert.')},slice,preview,showSlice,externalCode,previewSidebar,sliceMenu,export:exportCode,exportMenu,enqueue,archive,transfer,compare,
  stopPreview:stop,reach,restRolls:()=>spoolRelay(S.preview),jumpChange:ev=>{
   if(!S.preview||!ui)return
   const l=S.preview.layers[ev.layer-1]
   if(!l)return
   ui.color='tool';ui.single=true;ui.muted.clear()
   previewSidebar();refreshKey();moveLayer(ev.layer-1,Math.max(1,ev.at-l.start+1))
  },
  analyzeBearing,
  play,stepDelta,layerDelta:v=>moveLayer(ui.high+ +v),firstLayer,lastLayer,layerLower,layerActions,layerEvent,printWarnings,printDetail,report,
  newEvent:(v,b)=>{b.closest('dialog').close();layerEvent()},
  removeEvent:(v,b)=>{b.closest('dialog').close();return changeEvents(S.plate.events.filter((e,i)=>i!==+v))},
  cleanupView:previous=>{if(previous==='preview')closePreview();emit('cleanup',previous)},
  resetKey,keyLine,previewRange,textSearch,
  gcodeList:()=>{ui.list=!ui.list;controls()},
  previewState:()=>ui,seekLayer:n=>moveLayer(n)
 },{
  pathStyle:styleChange,
  stepRate:v=>ui.rate=+v,
  simToggle:(v,el,k)=>{ui[k]=v;paths.configure(ui);update()},
  layerNo:(v,b)=>{moveLayer((+v||1)-1);b.value=ui.high+1}
 },{
  layerSlider:v=>moveLayer(+v-1),stepSlider:v=>moveLayer(ui.high,+v)
 })
}

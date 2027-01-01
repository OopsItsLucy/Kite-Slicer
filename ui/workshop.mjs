import {lx,isEnglish} from './language.mjs'
import {bridgeSample} from './bridge-lab.mjs'
import {S,api,$,$$,uid,h,ic,ib,btn,act,opt,field,hint,tag,numberInput,modal,confirmFoot,submitBtn,ask,clone,clamp,fmt,chip,shortMat,shortProcess,run,use,call,toast,saveSoon,color,err,empty,date} from './base.mjs'
import {bed,process,activeProcess,makeModel,newPlate,edit,select,center,checkPlate,combined,shift} from './document.mjs'
import {displayPrinter} from './sidebar.mjs'
import {navigate} from './shell.mjs'
import {trials,suggestedTrial,generateTrial,flowResult} from '../core/calibration.mjs'
import {thermalLimits} from '../core/temperature.mjs'
import {materialAt} from '../core/variant.mjs'
import {csv} from '../core/table.mjs'
import {miniature} from './miniature.mjs'
import {materialLabBody,registerMaterialLab,labNote} from './lab-controller.mjs'

let tab='models',filter='Alle',slot=0
const history=()=>S.profiles.measurements??=[]
const itemBy=id=>trials.find(x=>x.id===id)
const templates=new Map()
const tones=['#5fdfba','#7cbaef','#fbb069','#89adee','#f09060','#f3c266','#59d9ba','#829ffa','#ffa85d','#c89aec','#5ad5c4','#9ceac4']
function context(n=slot){
 const printer=bed(),tools=S.tools,tool=tools[n-1]||tools[0],index=tools.indexOf(tool)
 const nozzle=S.meta.nozzles?.[index]??S.meta.nozzle
 const meta=nozzle===S.meta.nozzle?S.meta:{...S.meta,nozzle},material=materialAt(meta,tool.material,index+1)
 const process=activeProcess().process
 return {printer,meta,tool,slot:index+1,tools,material,process}
}
function displayModel(result,tone,compact=false){
 let parts=result.parts.map((x,i)=>({points:x.points,color:result.id==='colors'?['#54d4ba','#ffc262','#86acff','#f77d8f'][i%4]:tone}))
 if(result.id==='flow'){
  // Depict the open single-wall result rather than the solid consumed by the slicer.
  const a=parts[0].points
  const p=[]
  for(let i=0;i<a.length;i+=9)if(a[i+2]<17.99||a[i+5]<17.99||a[i+8]<17.99)p.push(...a.subarray(i,i+9))
  parts[0].points=new Float32Array(p)
 }
 const direction=({slope:[.62,-1,.42],bridge:[.86,-1,.75],speed:[.86,-1,.5],temp:[.45,-1,.35],fit:[.35,-1,.94],colors:[.36,-1,.92],iron:[.46,-1,.97],bed:[.35,-1,.88]})[result.id]
 return miniature(parts,{paint:tone,direction,width:compact?460:560,height:compact?192:300,margin:1.26,edge:true})
}
function thumbnail(id){
 if(!templates.has(id)){
  const c=context(),colors=['#49DFBE','#7497DD','#F5AA56','#ED7891']
  Object.assign(c,{slot:1,tools:colors.map(color=>({material:c.tool.material,color})),meta:{...c.meta,firmware:'klipper',nozzles:[.4],nozzle:.4,maxTemp:260,machineData:{maxXY:260}},material:{...c.material,low:190,high:245,temp:220},printer:{W:180,D:180}})
  const t=generateTrial(id,c)
  templates.set(id,displayModel(t,tones[trials.indexOf(itemBy(id))],true))
 }
 return templates.get(id)
}
function workshop(){
 if(S.view!=='workshop')return
 slot=clamp(slot||S.slot,1,S.tools.length)
 const categories=['Alle',...new Set(trials.map(t=>t.group))]
 const logs=history(),available=trials.filter(t=>filter==='Alle'||t.group===filter)
 const pills='<div class="row gap8 dx-launch">'+btn('cad','Kite CAD','drafting-compass','small primary')+btn('bridgeWorkshop',lx('Brückenprobe'),'ruler','small outline')+btn('diagnosis',lx('Druckhilfe'),'scan-search','small outline')+'<div class="lab-tabs segment">'+[['models',lx('Prüfkörper'),'box'],['material',lx('Materiallabor'),'flask-conical'],['journal',lx('Messbuch'),'notebook-pen']].map(([key,title,icon])=>'<button type="button" class="'+(key===tab?'active':'')+'"'+act('labTab',key)+'>'+ic(icon,15)+title+(key==='journal'?' · '+logs.length:'')+'</button>').join('')+'</div></div>'
 if(tab==='material'){
  const {subtitle,body}=materialLabBody()
  $('#page').innerHTML=('<div class="page-wrap workshop material-workshop"><div class="page-title"><div><h1>'+lx('Werkstatt')+'</h1><p>')+h(subtitle)+'</p></div>'+pills+'</div>'+body+'</div>'
  return
 }
 const choose='<div class="row">'+chip(context().tool.color,slot)+('<select data-f="trialSlot" aria-label="'+lx('Filament für Tests')+'">')+S.tools.map((v,i)=>opt(i+1,(lx('Platz')+' ')+(i+1)+' · '+shortMat(v.material),slot)).join('')+'</select></div>'
 const controls=tab==='models'?'<div class="line lab-controls"><div class="row gap6">'+categories.map(key=>'<button type="button" class="lab-filter '+(key===filter?'on':'')+'"'+act('labFilter',key)+'>'+lx(key)+'</button>').join('')+'</div>'+choose+'</div>':'<div class="line lab-controls">'+choose+'<div class="row">'+btn('trialCSV',lx('CSV exportieren'),'download','','','',!logs.length)+btn('trialEntry',lx('Messung eintragen'),'plus','primary')+'</div></div>'
 const list=available.map(t=>{
  const count=logs.filter(l=>l.test===t.id&&l.printer===S.meta.id).length
  return '<button type="button" class="trial page-card"'+act('trial',t.id)+'><div class="trial-img" data-image="'+t.id+'">'+(count?'<span class="trial-done">'+ic('circle-check',14)+count+'</span>':'')+'</div><div class="trial-description"><span class="line"><strong>'+h(lx(t.title))+'</strong>'+ic('arrow-up-right',17)+'</span><span>'+h(lx(t.info))+'</span></div></button>'
 }).join('')
 $('#page').innerHTML=('<div class="page-wrap workshop"><div class="page-title"><div><h1>'+lx('Werkstatt')+'</h1><p>')+h(displayPrinter())+' · '+h(shortProcess(context().process))+'</p></div>'+pills+'</div>'+controls+(tab==='models'?'<div class="trial-grid">'+list+'</div>':journal())+'</div>'
 const views=$$('[data-image]',$('#page'))
 function paint(){
  const el=views.shift()
  if(!el||!el.isConnected)return
  try{
   const url=thumbnail(el.dataset.image)
   el.insertAdjacentHTML('beforeend','<img alt="" src="'+url+'">')
  }catch(e){el.insertAdjacentHTML('beforeend',ic('box',50));console.warn(e)}
  if(views.length)requestAnimationFrame(paint)
 }
 if(tab==='models')paint()
}
function inputs(id,c){
 const init=suggestedTrial(id,c)
 const limits=thermalLimits(c.meta,c.material)
 const descriptions={
  temp:[['start',lx('Unten'),limits.low,limits.high,1,'°C'],['step',lx('Abnahme'),1,10,1,'°C'],['count',lx('Stufen'),2,9,1,'']],
  speed:[['start',lx('Start'),5,100,1,'mm/s'],['step',lx('Anstieg'),1,60,1,'mm/s']],
  fit:[['start',lx('Kleinstes Spiel'),0,1,.01,'mm'],['step',lx('Schritt'),.01,.3,.01,'mm']],
  flow:[['width',lx('Sollwand'),c.meta.nozzle*.9,c.meta.nozzle*1.3,'any','mm']],
  scale:[['size',lx('Kantenlänge'),10,75,1,'mm']],
  iron:[['start',lx('Start'),3,20,1,'%'],['step',lx('Zuwachs'),1,6,1,'%']],
  slope:[['start',lx('Start bei'),10,65,1,'°'],['step',lx('Schritt'),1,8,1,'°']],
  bridge:[['start',lx('Kürzeste Brücke'),2,20,1,'mm'],['step',lx('Schritt'),1,20,1,'mm']]
 }
 const rows=descriptions[id]||[]
 return rows.length?'<div class="grid'+(rows.length===3?3:2)+'">'+rows.map(([key,label,min,max,step,u])=>field(label,numberInput(key,init[key],min,max,step,u,'required'))).join('')+'</div>':''
}
function trial(id){
 const c=context(),t=itemBy(id),lim=thermalLimits(c.meta,c.material)
 const tone=tones[trials.indexOf(t)]
 const problem=id==='temp'&&!lim.ok?lx('Für dieses Profil ist keine Temperaturstufe verfügbar. Sie benötigt ein unterstütztes Einzelhotend mit hinterlegten Düsengrenzen.'):id==='colors'&&S.tools.length<2?lx('Richte für diesen Test zuerst ein zweites Filament ein.'):''
 const body='<div class="trial-banner"><div class="trial-view"><img src="'+thumbnail(id)+'" alt=""></div><div class="column">'+tag(lx(t.group))+'<h3>'+h(lx(t.info))+'</h3><div class="row">'+chip(c.tool.color,c.slot)+h(shortMat(c.tool.material))+' · '+fmt(c.meta.nozzle,2)+' mm</div></div></div>'+
  (problem?hint(problem,'info','warn'):inputs(id,c)+'<div class="mt" id="trial-legend"></div>')+
  '<p class="copy mt20">'+h(lx(t.read))+'</p>'+(problem?'':('<p class="copy">'+lx('Für diesen Test wird eine separate Platte mit eigenem Prozess angelegt. Drucker und Filament bleiben im Projekt gemeinsam.')+'</p>'))
 let result=null,delay
 const d=modal({title:lx(t.title),subtitle:displayPrinter()+' · '+shortProcess(c.process),icon:'wrench',body,width:655,foot:btn('trialEntry',lx('Messung eintragen'),'notebook-pen','ghost',id)+'<span class="grow"></span>'+btn('dismiss',lx('Schließen'))+(problem?'':submitBtn(lx('Testplatte erstellen'),'plus')),submit:async f=>{
  if(problem)return false
  update(false)
  if(!result)return false
  const plate=createTrial(result)
  edit(lx('Testplatte erstellen'),()=>{
   if(S.showcase||!S.models.length&&!S.plate.note&&!S.plate.events.length&&!S.plate.processProfile&&S.plates.length===1){S.plates=[plate];S.current=0}
   else{S.plates.push(plate);S.current=S.plates.length-1}
   S.tool='select';S.showcase=false;S.analysis=false
   if(S.name===lx('Unbenannt'))S.name=result.title
   select(plate.models,false)
  },'plates')
  d.close();await navigate('prepare')
  S.renderer.view('focus');toast(lx('Testplatte erstellt. Den Prüfplan findest du beim Prozess.'),'done',4300)
 },onClose:()=>clearTimeout(delay)})
 function update(visual=true){
  try{
   const params=Object.fromEntries([...new FormData($('form',d))].map(([k,v])=>[k,v===''?NaN:+v]))
   result=generateTrial(id,c,params,{translate:lx,decimal:isEnglish()?'.':','})
   $('#trial-legend',d).innerHTML=hint(result.legend,'ruler')
   $('[type=submit]',d).disabled=false
   if(visual)$('.trial-view img',d).src=displayModel(result,tone)
  }catch(e){
   result=null;$('#trial-legend',d).innerHTML=hint(err(e),'info','warn')
   $('[type=submit]',d).disabled=true
  }
 }
 if(!problem){
  update()
  d.addEventListener('input',()=>{
   update(false)
   clearTimeout(delay);delay=setTimeout(()=>{if(d.open)update()},220)
  })
 }
}
export function createTrial(result){
 const plate=newPlate(result.title)
 plate.calibration=result.id
 plate.note=result.legend
 plate.events=clone(result.events)
 plate.processProfile={process:result.process,settings:result.settings,intent:'trial',processUid:null}
 plate.models=result.parts.map(({name,points,...extra})=>makeModel(points,name,{placed:true,...extra}))
 center(plate.models)
 const issues=checkPlate(plate)
 if(issues.some(i=>i.level==='block')){
  const e=bed(),b=combined(plate.models)
  let found=false
  for(const [x,y] of [[0,12],[0,-12],[12,0],[-12,0],[0,e.D*.13],[0,-e.D*.13]]){
   center(plate.models);shift(plate.models,x,y)
   if(!checkPlate(plate).some(i=>i.level==='block')){found=true;break}
  }
  if(!found)throw Error(lx('Die unveränderte Messgeometrie (')+fmt(b.w)+' × '+fmt(b.d)+' × '+fmt(b.h)+(' '+lx('mm) passt nicht in den freien Bauraum. Maße oder Drucker prüfen.')))
 }
 return plate
}
function plateNote(){
 const p=S.plate,t=itemBy(p.calibration)
 modal({title:t?(lx('Prüfplan ·')+' ')+lx(t.title):lx('Notiz zur Platte'),subtitle:p.name,icon:'notebook-pen',
  body:field(lx('Notiz'),('<textarea class="note-text" rows="4" name="note" maxlength="2300" placeholder="'+lx('Maße, Material oder Hinweise …')+'">')+h(p.note)+'</textarea>')+(t?'<p class="copy mt">'+h(lx(t.read))+'</p>'+hint(lx('Der Prüfplan beschreibt das ursprüngliche Modell. Nach Änderungen Einstellungen und Schichthöhen erneut kontrollieren.')):''),
  foot:(t?btn('trialEntry',lx('Messung eintragen'),'ruler','ghost',t.id)+'<span class="grow"></span>':labNote(p))+confirmFoot(lx('Speichern')),submit:f=>{
   if(f.get('note')!==(p.note||''))edit(lx('Notiz'),()=>{p.note=f.get('note')},'process')
  }})
}
function journal(){
 const logs=history()
 if(!logs.length)return '<div class="page-card">'+empty('notebook-pen',lx('Noch keine Messungen'),lx('Hier sammelst du die Ergebnisse zu Drucker, Profil und Filament. Über „Messung eintragen“ kannst du auch einen vorhandenen Test dokumentieren.'),btn('labTab',lx('Prüfkörper ansehen'),'box','','models'))+'</div>'
 const local=logs.filter(l=>l.printer===S.meta.id)
 const rows=logs.map(l=>'<tr><td>'+date(l.time,true)+'</td><td><strong>'+h(lx(itemBy(l.test)?.title)||lx('Eigene Messung'))+'</strong><span class="lab-sub">'+h(shortProcess(l.process))+'</span></td><td>'+h(l.machine)+'<span class="lab-sub">'+h(shortMat(l.material))+' · '+fmt(l.nozzle,2)+' mm</span></td><td class="word"><strong>'+h(l.result)+'</strong><span class="lab-sub">'+h(l.note)+'</span></td><td><div class="row">'+(l.apply?ib('applyTrial','check-check',lx('Ergebnis übernehmen'),l.uid,'',l.printer!==S.meta.id):'')+ib('viewTrial','eye',lx('Messung ansehen'),l.uid)+ib('dropTrial','trash-2',lx('Messung löschen'),l.uid,'red')+'</div></td></tr>').join('')
 return '<div class="page-card"><h3>'+logs.length+(' '+lx('Messungen ·')+' ')+local.length+(' '+lx('mit diesem Drucker')+'</h3><div class="scroll-x"><table class="table lab-history mt"><thead><tr><th>'+lx('Zeitpunkt')+'</th><th>'+lx('Test')+'</th><th>'+lx('Drucker')+'</th><th>'+lx('Ergebnis')+'</th><th></th></tr></thead><tbody>')+rows+'</tbody></table></div></div>'
}
function measurementFields(id,c){
 const init=suggestedTrial(id,c),q=process()
 const p=S.plate,live=p.calibration===id
 let entries=[]
 const limits=thermalLimits(c.meta,c.material)
 if(id==='flow')entries=[['target',lx('Sollbreite'),live?parseFloat(q.outer_wall_line_width):init.width,.05,4,'mm'],['previous',lx('Bisheriger Faktor'),c.tool.overrides?.flow??c.material.flow??1,.7,1.3,''],...[1,2,3,4].map(v=>['wall'+v,(lx('Wand')+' ')+v,'',.04,4,'mm'])]
 if(id==='scale')entries=[['target',lx('Sollmaß'),live?Number(p.note?.match(/je (\d+)/)?.[1])||20:init.size,1,1000,'mm'],...['X','Y','Z'].map(v=>[v,(lx('Istmaß')+' ')+v,'',.01,1000,'mm'])]
 const numberFields={slope:[lx('Letzter guter Winkel'),5,89,'°'],bridge:[lx('Größte saubere Spannweite'),1,500,'mm'],temp:[lx('Beste Temperatur'),limits.ok?limits.low:100,limits.ok?limits.high:350,'°C'],iron:[lx('Bester Bügelfluss'),1,60,'%'],fit:[lx('Kleinstes radiales Spiel'),0,4,'mm'],speed:[lx('Bewährtes Wandtempo'),1,c.meta.machineData?.maxXY||1000,'mm/s']}
 if(numberFields[id]){let [label,lo,hi,u]=numberFields[id];entries=[['best',label,'',lo,hi,u]]}
 return entries.length?'<div class="grid2">'+entries.map(([key,label,val,lo,hi,u])=>field(label,numberInput(key,val,lo,hi,id==='temp'||id==='iron'?1:'any',u,'required'))).join('')+'</div>':field(lx('Ergebnis'),('<input name="result" type="text" maxlength="160" placeholder="'+lx('Beobachtung')+'" required>'))
}
function summarize(id,f,c){
 const n=k=>Number(f.get(k)),test=itemBy(id)
 const fields=Object.fromEntries([...f].filter(([k])=>!['note','which','result'].includes(k)).map(([k,v])=>[k,+v]))
 let result=String(f.get('result')||'').trim(),apply=null
 if(id==='flow'){
  const r=flowResult(n('target'),n('previous'),[1,2,3,4].map(i=>n('wall'+i)))
  result='Ø '+fmt(r.avg,3)+' mm · '+(r.usable?(lx('Faktor')+' ')+fmt(r.suggested,3):lx('Streuung oder Abweichung zu groß. Erneut messen.'))
  if(r.usable)apply={type:'flow',value:r.suggested}
 }else if(id==='scale'){
  result=['X','Y','Z'].map(key=>{
   const d=n(key)-n('target')
   return key+' '+(d>=0?'+':'')+fmt(d,3)+' mm'
  }).join(' · ')
 }else if(f.has('best')){
  const unit=({slope:'°',bridge:' mm',temp:' °C',iron:' %',fit:' mm radial',speed:' mm/s'})[id]
  result=fmt(n('best'),3)+unit
  if(id==='temp'&&thermalLimits(c.meta,c.material).ok||id==='slope'||id==='iron')apply={type:id,value:n('best')}
 }
 if(!result)throw Error(lx('Eine Beobachtung eintragen.'))
 return {uid:uid(),time:Date.now(),test:test?.id||'custom',note:String(f.get('note')).trim(),printer:c.meta.id,machine:displayPrinter(),process:c.process,nozzle:c.meta.nozzle,material:c.tool.material,slot:c.slot,spool:c.tool.spool,color:c.tool.color,values:fields,result,apply,plate:S.plate.calibration===id?S.plate.note:'',settings:{height:process().layer_height,temp:c.tool.overrides?.temp??c.material.temp,flow:c.tool.overrides?.flow??c.material.flow}}
}
function trialEntry(initial,b){
 const c=context(b?.closest('dialog')&&S.view==='prepare'?S.models.find(m=>m.role==='part')?.slot||S.slot:slot)
 let id=initial||(itemBy(S.plate.calibration)?S.plate.calibration:'custom')
 b?.closest('dialog')?.close()
 let d=modal({title:lx('Messung eintragen'),subtitle:displayPrinter()+(' '+lx('· Platz')+' ')+c.slot+' · '+shortMat(c.tool.material),icon:'notebook-pen',width:575,body:field(lx('Test'),'<select name="which">'+opt('custom',lx('Eigene Messung'),id)+trials.map(t=>opt(t.id,lx(t.title),id)).join('')+'</select>')+'<div class="measure-content mt"></div>'+field(lx('Notiz (optional)'),('<textarea class="note-text" name="note" rows="3" maxlength="1000" placeholder="'+lx('Spule, Bedingungen, Oberfläche …')+'"></textarea>'))+'<div id="measure-preview" class="mt"></div>',foot:confirmFoot(lx('Im Messbuch speichern')),submit:f=>{
  const log=summarize(id,f,c)
  history().unshift(log);saveSoon()
  if(S.view==='workshop'){tab='journal';workshop()}
  toast(lx('Messung gespeichert.'))
  if(log.apply)setTimeout(()=>viewTrial(log.uid),40)
 }})
 const generate=()=>{
  $('.measure-content',d).innerHTML=measurementFields(id,c)+(itemBy(id)?'<p class="copy">'+h(lx(itemBy(id).read))+'</p>':'')
  $('#measure-preview',d).innerHTML=''
 }
 $('[name=which]',d).onchange=e=>{id=e.target.value;generate()}
 d.oninput=()=>{
  const el=$('#measure-preview',d),form=$('form',d)
  el.innerHTML=''
  if(!['scale','flow','fit'].includes(id)||!form.checkValidity())return
  const log=summarize(id,new FormData(form),c)
  el.innerHTML=hint(log.result,'ruler')
 }
 generate()
}
function viewTrial(key){
 const log=history().find(x=>x.uid===key)
 if(!log)return
 if(log.bridgeSample)return bridgeSample({previous:key})
 const labels={target:lx('Sollmaß'),previous:lx('Bisheriger Faktor'),wall1:lx('Wand 1'),wall2:lx('Wand 2'),wall3:lx('Wand 3'),wall4:lx('Wand 4'),best:lx('Messwert')}
 modal({title:lx(itemBy(log.test)?.title)||lx('Eigene Messung'),subtitle:date(log.time,true)+' · '+log.machine,icon:'notebook-pen',body:
 '<div class="row">'+chip(log.color,log.slot)+h(shortMat(log.material))+' · '+h(shortProcess(log.process))+'</div><p class="copy">'+fmt(log.settings?.height,3)+' mm · '+fmt(log.settings?.temp)+(' '+lx('°C · Faktor')+' ')+fmt(log.settings?.flow,3)+'</p>'+hint(log.result,'ruler')+
 '<table class="table mt"><tbody>'+Object.entries(log.values||{}).map(([k,v])=>'<tr><td>'+h(labels[k]||k)+'</td><td>'+fmt(v,4)+'</td></tr>').join('')+'</tbody></table>'+
 (log.plate?'<p class="copy">'+h(log.plate)+'</p>':'')+(log.note?'<p class="copy">'+h(log.note)+'</p>':''),
 foot:btn('dismiss',lx('Schließen'))+(log.apply?btn('applyTrial',lx('Ergebnis übernehmen'),'check-check','primary',key,'',log.printer!==S.meta.id):'')})
}
async function applyTrial(key,b){
 const l=history().find(x=>x.uid===key)
 if(!l?.apply||l.printer!==S.meta.id)throw Error(lx('Zuerst das passende Druckerprofil wählen.'))
 const {type,value:v}=l.apply
 if(!Number.isFinite(v))throw Error(lx('Ungültiger Messwert.'))
 const t=S.tools[l.slot-1]
 const isMaterial=['flow','temp'].includes(type)
 if(isMaterial&&(t?.material!==l.material||l.spool&&l.spool!==t.spool))throw Error((lx('Platz')+' ')+l.slot+(' '+lx('muss mit dem gemessenen Material belegt sein.')))
 const lim=thermalLimits(S.meta,materialAt(S.meta,l.material,l.slot))
 const allowed={flow:[.7,1.3],temp:lim.ok?[lim.low,lim.high]:null,slope:[5,89],iron:[1,60]}[type]
 if(!allowed||v<allowed[0]||v>allowed[1]||type==='temp'&&!Number.isInteger(v))throw Error(lx('Außerhalb des aktuellen Bereichs.'))
 const label={flow:(lx('Flussfaktor auf Platz')+' ')+l.slot+' auf '+fmt(v,3)+(' '+lx('setzen? Bestehende gespeicherte Materialprofile bleiben erhalten.')),temp:(lx('Düsentemperatur auf Platz')+' ')+l.slot+' auf '+fmt(v)+(' '+lx('°C setzen? Die Temperatur der ersten Schicht bleibt erhalten. Material- und Druckergrenzen prüfen.')),iron:(lx('Glätten für Deckflächen mit')+' ')+fmt(v)+(' '+lx('% Fluss im Projektprofil einschalten? Platten mit eigenem Prozess behalten ihre Werte.')),slope:(lx('Warnwinkel der Überhanganalyse auf')+' ')+fmt(v)+lx('° ab der Vertikalen einstellen? Die Stützparameter bleiben erhalten.')}[type]
 if(!await ask(lx('Ergebnis übernehmen?'),label,lx('Übernehmen')))return
 b?.closest('dialog')?.close()
 if(type==='slope'){S.config.overhangAngle=v;saveSoon();S.renderer.refreshColors();call('prepare')}
 else edit(lx('Messwert übernehmen'),()=>{
  if(isMaterial){t.overrides={...t.overrides,[type]:v};t.profile=null}
  else Object.assign(S.setup.settings,{ironing_type:'top',ironing_flow:v+'%'})
 },'settings')
 toast(lx('Messwert übernommen.'))
}
async function trialCSV(){
 const rows=history().map(l=>[new Date(l.time).toISOString(),lx(itemBy(l.test)?.title)||lx('Eigene Messung'),l.machine,l.nozzle,l.process,l.material,l.slot,l.settings?.temp,l.settings?.height,l.settings?.flow,l.result,l.note,JSON.stringify(l.values)])
 if(await api.saveFile({name:lx('Messbuch'),format:'csv',data:csv([[lx('Zeit'),lx('Test'),lx('Drucker'),lx('Düse'),lx('Prozess'),'Material',lx('Platz'),lx('Temperatur'),lx('Schicht'),lx('Faktor'),lx('Ergebnis'),lx('Notiz'),lx('Messwerte')],...rows])}))toast(lx('Messbuch gespeichert.'))
}
export function registerWorkshop(){
 registerMaterialLab({slot:()=>slot,active:()=>tab==='material',open:n=>{slot=n;tab='material'},render:workshop,createTrial})
 use({
  workshop,trial,plateNote,trialEntry,viewTrial,applyTrial,trialCSV,
  bridgeWorkshop:()=>bridgeSample({slot:context().slot}),
  trialForSlot:async(id,n)=>{
   if(!itemBy(id)||!Number.isInteger(n)||!S.tools[n-1])throw Error(lx('Prüfkörper und Filamentplatz prüfen.'))
   if(S.working)throw Error(lx('Vor dem Wechsel die laufende Berechnung abschließen.'))
   slot=n;tab='models'
   if(S.view==='workshop')workshop()
   else await navigate('workshop')
   return trial(id)
  },
  labTab:v=>{if(v==='material')return call('materialLab');tab=v;workshop()},
  labFilter:v=>{filter=v;workshop()},
  dropTrial:async key=>{
   if(await ask(lx('Messung löschen?'),lx('Der Eintrag wird aus dem Messbuch entfernt. Bereits übernommene Werte bleiben erhalten.'),lx('Löschen'),true)){
    S.profiles.measurements=history().filter(l=>l.uid!==key);saveSoon();workshop()
   }
  }
 },{trialSlot:n=>{slot=+n;workshop()}})
}

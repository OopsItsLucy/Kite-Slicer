import {S,h,$,ic,fmt,modal,field,numberInput,opt,toggle,confirmFoot,call,saveSoon,err} from './base.mjs'
import {bed} from './document.mjs'
import {nestInput,nestScope,useNest} from './nest-scene.mjs'
import {displayPlan} from './nest-display.mjs'
import {trialControls,trialPanel} from './nest-trial.mjs'

const select=(name,choices,value)=>'<select name="'+name+'">'+choices.map(([id,label])=>opt(id,label,value)).join('')+'</select>'
const number=(name,value,min,max,step=1,unit='mm')=>numberInput(name,value,min,max,step,unit,'required')
function controls(scope){
 const prefs=S.config.nest||{}
 const areas=[]
 if(scope.active)areas.push(['active','Aktive Platte'])
 if(scope.selected)areas.push(['selection','Auswahl auf dieser Platte'])
 if(scope.count>1||!scope.active)areas.push(['all','Alle belegten Platten'])
 const angles=[[0,'Keine Drehung'],[90,'90°'],[45,'45°'],[30,'30°'],[15,'15°'],[10,'10°'],[5,'5°'],[-1,'Eigener Winkel']]
 const step=prefs.step??(S.config.allowTurn===false?0:45)
 const standard=angles.some(([v])=>v===step)
 return '<aside class="nest-settings">'+
  field('Bereich',select('scope',areas,areas[0][0]))+
  field('Aufteilung',select('group',[['none','Möglichst wenige Platten'],['material','Materialprofile trennen'],['color','Farbplätze trennen']],prefs.group||'none'))+
  '<div class="nest-pair">'+field('Abstand',number('gap',prefs.gap??S.config.spacing??6,0,150,.1))+field('Rand',number('margin',prefs.margin??2,0,150,.1))+'</div>'+
  '<div class="nest-pair">'+field('Winkelschritt',select('step',angles,standard?step:-1))+field('Sätze insgesamt',number('copies',1,1,1000,1,''))+'</div>'+
  '<div data-nest-angle>'+field('Eigener Winkelschritt',number('custom',standard?22.5:step,1,180,.1,'°'))+'</div>'+
  '<div class="nest-toggle">'+toggle('nest-align',prefs.align!==false,'An langen Kanten ausrichten')+'<small>Ergänzt passende Winkel für schräg liegende Bauteile.</small></div>'+
  field('Suchaufwand',select('passes',[[1,'Schnell · 1 Durchlauf'],[2,'Ausgewogen · 2 Durchläufe'],[3,'Gründlich · 3 Durchläufe']],prefs.passes||2))+
  '<details class="nest-extra"><summary>Weitere Optionen</summary><div>'+
  toggle('nest-center',prefs.center!==false,'Belegung zentrieren')+
  field('Reserve für Auto-Brim',number('autoBrim',prefs.autoBrim??5,0,40,.1),'Schätzwert je Seite. Eine feste Brim-Breite kommt aus dem Profil.')+
  '</div></details>'+
  '<div class="nest-tip">'+ic('lock-keyhole',15)+'<small>Gesperrte Baugruppen bleiben an Ort und Stelle. Zusätzliche Sätze kopieren nur bewegliche Teile.</small></div></aside>'
}
function options(form){
 const values=new FormData(form)
 const angle=+values.get('step')
 return {scope:values.get('scope'),settings:{
  group:values.get('group'),gap:+values.get('gap'),margin:+values.get('margin'),step:angle===-1?+values.get('custom'):angle,
  copies:+values.get('copies'),passes:+values.get('passes'),autoBrim:+values.get('autoBrim'),align:angle!==0&&values.has('nest-align'),center:values.has('nest-center')
 }}
}
const waiting='<div class="nest-empty">'+ic('layout-grid',34)+'<b>Bauteile werden angeordnet</b><span>Die Druckplatten bleiben bis zum Übernehmen unverändert.</span></div>'
export async function optimizePlates(){
 if(S.working)throw Error('Eine Berechnung läuft. Bitte kurz warten.')
 const scope=nestScope()
 if(!scope.count)throw Error('Keine druckbaren Bauteile vorhanden.')
 if(S.view!=='prepare')await call('navigate','prepare')
 const e=bed()
 let worker,timer,ready=null
 const stop=()=>{clearTimeout(timer);worker?.terminate();worker=null}
 const d=modal({title:'Platten optimieren',subtitle:S.meta.machine+' · '+fmt(e.W,2)+' × '+fmt(e.D,2)+' mm',icon:'panels-top-left',width:1010,cls:'nest-dialog',
  body:'<div class="nest-layout">'+controls(scope)+'<section class="nest-output"><div id="nest-comparison">'+waiting+'</div>'+
   '<div class="nest-progress" hidden><div><i></i></div><small role="status"></small></div></section></div>',
  foot:'<button type="button" class="btn outline" id="nest-refresh"></button>'+trialControls+'<span class="grow"></span>'+confirmFoot('Anordnung übernehmen','check'),
  onClose:()=>{stop();trial.close();ready=null},submit:()=>{
   if(!ready||worker||trial.busy||trial.blocked)throw Error('Die Prüfung ist noch nicht abgeschlossen.')
   try{useNest(ready.source,ready.plan)}catch(error){failed(err(error));return false}
   const {copies,limit,...prefs}=ready.settings
   S.config.nest=prefs
   saveSoon()
  }})
 const output=$('#nest-comparison',d),apply=$('button[type=submit]',d),refresh=$('#nest-refresh',d),trial=trialPanel(d)
 const bar=$('.nest-progress',d),form=$('form',d),fields=$('.nest-settings',d)
 function state(text='',value=0){
  bar.hidden=!text
  $('i',bar).style.width=Math.min(100,Math.max(3,Math.round(value*100)))+'%'
  $('small',bar).textContent=text
  apply.disabled=!ready
  if(!ready)trial.set(null)
  refresh.innerHTML=worker?ic('x',15)+'Suche stoppen':ic('refresh-cw',15)+'Neu berechnen'
  output.classList.toggle('nest-pending',!!text)
 }
 function failed(message){
  stop();ready=null
  output.innerHTML='<div class="nest-empty nest-error">'+ic('triangle-alert',30)+'<b>Keine geprüfte Anordnung</b><span>'+h(message)+'</span></div>'
  state()
 }
 function calculate(){
  stop();ready=null
  if(!d.open)return
  if(!form.checkValidity()){failed('Bitte zuerst die markierten Zahlenwerte prüfen.');return}
  try{
   const {scope,settings}=options(form)
   const source=nestInput(scope,settings)
   worker=new Worker(new URL('./nest-worker.mjs',import.meta.url),{type:'module'})
   const instance=worker
   state('Druckflächen prüfen')
   worker.onerror=event=>{if(worker===instance)failed(event.message||'Die Geometriesuche konnte nicht gestartet werden.')}
   worker.onmessage=({data})=>{
    if(worker!==instance||!d.open)return
    if(data.error){failed(data.error);return}
    if(data.progress){state(data.progress.label,data.progress.fraction);return}
    stop()
    try{
     if(!data.result?.checked)throw Error('Die Abstandsprüfung konnte nicht abgeschlossen werden.')
     if(source.serial!==S.serial)throw Error('Das Projekt hat sich geändert. Bitte neu berechnen.')
     displayPlan(output,data.result,source)
     ready={source,plan:data.result,settings}
     trial.set(ready)
     state()
    }catch(error){failed(err(error))}
   }
   worker.postMessage(source.input)
  }catch(error){failed(err(error))}
 }
 function schedule(){
  stop();ready=null
  const angle=+$('select[name=step]',d).value
  $('[data-nest-angle]',d).hidden=angle!==-1
  $('input[name=custom]',d).disabled=angle!==-1
  $('input[name=nest-align]',d).disabled=angle===0
  state('Neue Werte prüfen')
  timer=setTimeout(calculate,330)
 }
 fields.addEventListener('input',schedule)
 refresh.onclick=()=>worker?failed('Suche gestoppt. Deine Druckplatten sind unverändert.'):calculate()
 schedule()
 calculate()
 return d
}

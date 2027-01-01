import {lx} from './language.mjs'
import {S,api,$,$$,h,ic,btn,tag,field,hint,modal,opt,shortProcess,shortMat,fmt,time,grams,err,toast} from './base.mjs'
import {meta} from './document.mjs'
import {printerImage,displayPrinter,plateLabel} from './sidebar.mjs'
import {customBed} from '../core/bed.mjs'
import {testCube,checkCube,fitsDevice,machineKey} from '../core/machine.mjs'
import {profileNote,materialIssue} from '../core/material-guard.mjs'
const value=(label,n)=>'<div><dt>'+h(label)+'</dt><dd>'+h(n)+'</dd></div>'
const button=(id,label,icon,extra='')=>'<button type="button" class="btn '+extra+'" data-hw="'+id+'">'+ic(icon,16)+h(label)+'</button>'
const select=(key,choices)=>'<select name="'+key+'">'+choices+'</select>'
const mm=(x)=>fmt(x,3)+' mm'
const heat=(x)=>x>0?fmt(x,0)+' °C':lx('Keine Angabe')
function blocked(e){
 const reasons={
  'Unterschiedliche Düsen':lx('Snapmaker unterstützt beim U1 derzeit keine Kombination verschiedener Düsendurchmesser in einem Auftrag. Wähle eine einheitliche Düsengröße, die zur tatsächlichen Bestückung und zur Gerätekonfiguration passt.'),
  'Spezialextrusion':lx('Dieses Profil erfordert eine spezielle Extrusion. Die verfügbaren Werkzeuge können Materialfluss und Schichthöhen für diese Düse noch nicht ausreichend prüfen.'),
  'Förderbandkinematik':lx('Bei einer schrägen Druckebene mit laufendem Band ändern sich die Bewegungsachsen. Der Bauraum und die Platzierung lassen sich mit der normalen Bettprüfung nicht zuverlässig bestätigen.'),
  'Düsenversatz ist kein Koordinatenpaar.':lx('Die Profildaten enthalten keinen eindeutigen X- und Y-Versatz für die Düse. Damit ist die tatsächliche Lage der Druckbahnen unklar.')
 }
 const message=reasons[e.block]||lx('Dieses Profil ist für die Ausgabe gesperrt.')
 return hint(e.block,'triangle-alert','warn')+('<h3>'+lx('Warum ist das Profil gesperrt?')+'</h3><p class="hw-muted">')+h(message)+('</p><p class="hw-muted">'+lx('Die Angaben dienen der Orientierung. Probeschnitt, Dateiausgabe und Übertragung sind gesperrt.')+'</p>')
}
function nozzleLabel(e){
 return [...new Set(e.nozzles?.length?e.nozzles:[e.nozzle])].map(d=>fmt(d,3)).join(' + ')+' mm'
}
function facts(e,draft,link){
 const machine=e.machineData
 const layers=e.processes.map(p=>+p.layer_height).filter(n=>n>0)
 const heights=layers.length?[...new Set(layers)].sort((a,b)=>a-b):[]
 const low=heights[0],high=heights.at(-1)
 const size=e.circle?'Ø '+fmt(e.W)+' × '+mm(e.H):[e.W,e.D,e.H].map(x=>fmt(x)).join(' × ')+' mm'
 const cap=e.pellet?lx('Granulat · mm³'):e.tandem?'2 · '+(e.tandem==='copy'?lx('Kopie'):lx('Spiegelung')):e.cap===1?lx('1 Filament'):(e.system||lx('Mehrfarbig'))+(' '+lx('· bis')+' ')+e.cap
 const connection=link?link.name+' · '+(link.status?.online?'Online':lx('Offline')):lx('Dateiexport')
 const maxTemp=e.operation?.maxTemp??e.maxTemp
 const maxBed=e.operation?.maxBed??e.maxBed
 const items=[
 [lx('Bauraum'),size],
 [lx('Düse'),nozzleLabel(e)],
 [lx('Werkzeuge'),cap],
 [lx('Schichthöhen'),low===high?mm(low):fmt(low,3)+' – '+mm(high)],
 ...(maxTemp>0?[[lx('Düse bis'),heat(maxTemp)]]:[]),
 ...(e.heatedBed===false?[[lx('Druckbett'),lx('Unbeheizt')]]:maxBed>0?[[lx('Heizbett bis'),heat(maxBed)]]:[]),
 [lx('Anbindung'),connection],
 [lx('Druckdatei'),e.block?lx('Gesperrt'):'G-Code'],
 ]
 const preview=printerImage(e,'hw-figure')
 return '<div class="hw-visual">'+preview+'<div><h3>'+h(displayPrinter(e,draft||undefined))+'</h3>'+
 '<p>'+h((draft?lx('Eigene Variante'):e.personal?lx('Persönliches Profil'):lx('Druckervorlage'))+' · '+e.processes.length+(' '+lx('Prozesse')))+'</p>'+
 '<div class="row gap6">'+(e.block?tag(lx('Gesperrt'),'warn'):!draft&&e.passed?tag(lx('Digital geprüft'),'good'):tag(lx('Profil')))+(link?tag(lx('Eingerichtet')):'')+'</div></div></div>'+
 '<dl class="hw-data">'+items.map(pair=>value(...pair)).join('')+'</dl>'+
 '<section class="hw-notes">'+ic('info',16)+'<div>'+h(lx(profileNote(e)))+'</div></section>'+
 (e.v==='Anycubic'&&!link?('<p class="hw-muted">'+lx('Für die Serienfirmware ist keine direkte Geräteverbindung eingerichtet. Die Druckdatei wird lokal gespeichert.')+'</p>'):'')+
 (machine.maxXY>0?('<details class="hw-motion"><summary>'+lx('Maschinendaten')+'</summary><dl class="hw-data">')+
 value(lx('Verfahrtempo X'),fmt(machine.maxXY)+' mm/s')+
 (machine.maxAccel>0?value(lx('Beschleunigung'),fmt(machine.maxAccel)+' mm/s²'):'')+
 value(lx('Rückzug'),mm(draft?.setup.machine?.retraction_length??machine.retraction))+
 value(lx('Z-Hub'),mm(draft?.setup.machine?.z_hop??machine.zHop))+
 '</dl></details>':'')
}
function resultTable(rows,target,e){
 const max=Math.max(1,...rows.map(v=>v.data?.seconds||0))
 const best=rows.filter(v=>v.data?.seconds>0).sort((a,b)=>a.data.seconds-b.data.seconds)[0]
 const lines=rows.map(({p,data:r,error,warnings})=>{
  const label='<span class="hw-process">'+h(shortProcess(p.name))+'</span>'
  if(!r)return '<tr><td>'+label+'</td><td colspan="3" class="hw-error">'+h(error)+'</td></tr>'
  const bestRow=best?.p===p&&rows.length>1
  const chart='<span class="hw-bar'+(bestRow?' best':'')+'" style="--pct:'+Math.max(1,100*r.seconds/max).toFixed(2)+'%"></span>'
  return '<tr><td>'+label+chart+'</td><td>'+r.layers+'</td><td class="'+(bestRow?'good':'')+'">'+time(r.seconds,true)+'</td><td>'+grams(r.grams)+'</td></tr>'+
    (warnings?.length?'<tr><td colspan="4" class="hw-error">'+warnings.map(h).join(' · ')+'</td></tr>':'')
 }).join('')
 const selected=rows.find(v=>v.p.name===target&&v.data)||rows.find(v=>v.data)
 const info=selected?.data
 const text=info?'<div class="hw-summary">'+ic('circle-check',17)+'<span>'+h(shortProcess(selected.p.name))+' · '+heat(info.maxTemp)+' / '+(e.heatedBed===false?'unbeheizt':heat(info.maxBed))+('<small>'+lx('Versatz der Modellmitte')+' ')+mm(info.error)+(' '+lx('· Spitze')+' ')+fmt(info.maxSpeed)+' mm/s</small></span></div>':''
 return ('<table class="hw-table"><thead><tr><th>'+lx('Vorlage')+'</th><th>'+lx('Schichten')+'</th><th>'+lx('Dauer')+'</th><th>'+lx('Masse')+'</th></tr></thead><tbody>')+lines+'</tbody></table>'+text
}
export async function machineSheet(entry,choose){
 if(S.working)return
 const draft=entry.custom
 const e=await meta(entry.id)
 const machine=draft?.setup.machine||{}
 const area=customBed({...e,passed:entry.passed},machine)
 const link=S.devices.find(d=>fitsDevice(d,e.id,machineKey(e,machine)))
 const start=draft?.setup||{}
 let process=start.process||e.proc,material=start.tools?.[0]?.material||e.fil,bed=start.bed||e.bed
 const initial=e.materials.find(t=>t.name===material)||e.materials[0]
 material=initial.name
 const cube=e.block?null:testCube(area)
 const testLabel=cube?(lx('Testkörper')+' ')+[cube.w,cube.w,cube.h].map(v=>fmt(v,2)).join(' × ')+' mm':''
 let serial=0,pending=false,closed=false,rows=[]
 const content='<div class="hw-grid"><aside>'+facts(area,draft,link)+'</aside><section class="hw-test">'+
 (e.block?blocked(e):
 ('<div class="line"><h3>'+lx('Probeschnitt')+'</h3><small>')+testLabel+'</small></div>'+
 '<div class="hw-controls">'+field('Material',select('mat',e.materials.map(m=>opt(m.name,shortMat(m.name)+' · '+fmt(m.temp,0)+' °C',material)).join('')))+
 field(lx('Druckplatte'),select('bed',''))+field(lx('Schichthöhe und Prozess'),select('proc',e.processes.map(p=>opt(p.name,shortProcess(p.name),process)).join('')))+
 '</div><div class="hw-message"></div><div class="row gap6 hw-actions">'+button('probe',lx('Testen'),'scan-line','soft')+button('compare',lx('Höhen vergleichen'),'columns-2')+'</div>'+
 '<div class="hw-results" aria-live="polite"></div>'+
 ('<p class="hw-muted">'+lx('Die Probe verwendet ein Filament und die Prozessvorlagen. Das ist eine lokale Berechnung mit geschätzten Zeiten. Sie löst keinen Druck aus und ändert dein Projekt nicht.')+'</p>'))+
 '</section></div>'
 const d=modal({title:lx('Druckerprofil'),subtitle:displayPrinter(e)+' · '+nozzleLabel(e)+(' '+lx('Düse')),icon:'printer',width:910,cls:'hardware-card',body:content,
  foot:'<span class="small grow muted">'+(choose?lx('Die Testwerte gelten nur für diese Probe.'):lx('Hardware und Startbefehle vor dem Drucken prüfen.'))+'</span>'+btn('dismiss',choose?lx('Zurück'):lx('Fertig'))+
  (choose&&!e.block?button('choose',lx('Drucker wählen'),'check','primary'):''),
  onClose:()=>{closed=true;serial++;if(pending)api.cancel().catch(()=>{})}})
 if(e.block)return d
 const view=$('.hw-results',d),message=$('.hw-message',d),mat=$('[name=mat]',d),beds=$('[name=bed]',d),proc=$('[name=proc]',d)
 const one=$('[data-hw=probe]',d),all=$('[data-hw=compare]',d),use=$('[data-hw=choose]',d)
 const item=()=>e.materials.find(m=>m.name===material)
 function setBeds(){
  const options=[...new Set([...(item().beds||[]),e.bed])]
  if(!options.includes(bed))bed=options[0]
  beds.innerHTML=options.map(x=>opt(x,plateLabel[x]||x,bed)).join('')
 }
 function refresh(){
  process=proc.value
  material=mat.value
  bed=beds.value
  const problem=materialIssue(area,item(),bed)
  const temperatures=item().bedTemps[bed]
  const labels=[[lx('Düse'),item().temp],[lx('Erste Schicht'),item().initial],[lx('Bett'),temperatures?.[0]],[lx('Bett am Anfang'),temperatures?.[1]]]
  message.innerHTML=problem?hint(problem,'triangle-alert','warn'):'<dl class="hw-temperatures">'+labels.map(([label,val])=>value(label,e.heatedBed===false&&label.startsWith('Bett')?lx('Aus · 0 °C'):heat(val))).join('')+'</dl>'
  one.disabled=!!problem
  all.disabled=!!problem||e.processes.length<2
  rows=[]
  view.innerHTML=''
  return !problem
 }
 setBeds()
 mat.onchange=()=>{material=mat.value;setBeds();refresh()}
 proc.onchange=beds.onchange=refresh
 function lock(v){
  pending=v
  one.innerHTML=v?ic('square',16)+lx('Abbrechen'):ic('scan-line',16)+lx('Testen')
  all.disabled=v||e.processes.length<2
  for(const field of [mat,beds,proc,use])if(field)field.disabled=v
 }
 async function run(many){
  if(pending){
   serial++
   await api.cancel().catch(()=>{})
   if(!closed){
    lock(false)
    view.innerHTML=rows.length?resultTable(rows,process,e):''
   }
   return
  }
  if(S.working||!refresh())return
  const key=++serial
  const active=e.processes.find(p=>p.name===process)||e.processes[0]
  const levels=new Map()
  for(const p of e.processes){
   const z=Number(p.layer_height)||p.name
   if(!levels.has(z)||p===active)levels.set(z,p)
  }
  const tests=many?[...levels.values()]:[active]
  lock(true)
  try{
   for(let i=0;i<tests.length;i++){
    const p=tests[i]
    view.innerHTML=(rows.length?resultTable(rows,process,e):'')+'<p class="hw-progress">'+ic('loader-circle',15)+(lx('Berechne')+' ')+(i+1)+' '+lx('von')+' '+tests.length+' · '+h(shortProcess(p.name))+'</p>'
    const job={id:e.id,process:p.name,machine,bed,tools:[{color:'#39B1B6',material,overrides:{}}],models:[cube.model]}
    try{
     const {stats,warnings}=await api.estimate(job)
     if(key!==serial||closed)return
     rows.push({p,data:checkCube(area,cube,stats),warnings})
    }catch(error){
     if(key!==serial||closed)return
     rows.push({p,error:err(error)})
    }
   }
   view.innerHTML=resultTable(rows,process,e)
  }finally{if(key===serial&&!closed)lock(false)}
 }
 one.onclick=()=>run(false).catch(e=>toast(err(e),'error'))
 all.onclick=()=>run(true).catch(e=>toast(err(e),'error'))
 if(use)use.onclick=()=>{if(!pending){d.close();choose()}}
 refresh()
 return d
}

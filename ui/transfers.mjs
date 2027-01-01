import {S,h,ic,ib,chip,color,$,$$,uid,opt,fmt,grams,time,money,date,btn,field,modal,hint,ask,clone,confirmFoot,shortMat,shortProcess,toast,call,use,on,saveSoon,err,toggle,tag,empty} from './base.mjs'
import {normalize,spoolBy,isActive,usageFor} from '../core/ledger.mjs'
import {prediction,canEstimate,recordTransfer,lookupTransfer,learnedTime,comparing} from '../core/transfers.mjs'
import {isDuet,duetUploadBlock} from '../core/duet-profile.mjs'
import {uploadBlock} from '../core/connected-slots.mjs'
import {usageLines} from '../core/relay-use.mjs'
import {localRelay} from './relay-session.mjs'
import {linkedDevice} from './document.mjs'

const len=mm=>fmt(mm/1000,3)+' m'
const when=seconds=>time(seconds,true)
const diff=(n,label)=>n==null?'–':(n<0?'−':n>0?'+':'')+(n===0?'0':label(Math.abs(n)))
const device=id=>S.devices.find(d=>d.id===id)
export function timeExperience(p){
 const d=linkedDevice()
 if(!d||p.external||S.config.logJobs===false)return ''
 const v=learnedTime(S.inventory,d,p.stats.seconds)
 if(!v)return ''
 const info='Median der Laufzeitverhältnisse von '+v.count+' abgeschlossenen Drucken mit dieser Maschinenvariante. Erkannte Pausen sind ausgeschlossen. Typische Abweichung vom Median '+fmt(v.spread*100,1)+' Prozentpunkte.'
 return '<button type="button" class="forecast-time" data-a="receipts" data-v="'+h(d.id)+'" data-tip="'+h(info)+'">'+ic('history',15)+'<span class="clip">Erfahrungswert · '+h(d.name)+'</span><b>≈ '+time(v.seconds)+'</b></button>'
}
export function attachTransferOptions(d,id,p){
 const slot=$('#receipt-options',d)
 if(!slot)return
 const target=device(id)
 updateUpload(d,slot,target,p)
 if(!target||S.config.logJobs===false){slot.innerHTML='';return}
 const draft=prediction(S.inventory,target,p,localRelay(p))
 const missing=draft.usage.filter(r=>!r.spool).length
 const mismatched=draft.usage.some(r=>r.conflict)
 const label=draft.pellet?'Granulat · Verbrauch in mm³, keine Spulenbuchung.':draft.relay?'Der Wechselplan mit '+draft.relay.steps.length+' Restrollen wird lokal für den Verlauf gespeichert. Mengen nach dem Druck prüfen.':draft.manualChanges?'Die Datei enthält Pausen. Nach dem Druck die verwendeten Spulen im Verlauf zuordnen.':mismatched?'Die gewählten Spulen passen teilweise nicht zur Zuordnung am Gerät.':missing?'Für '+missing+' Plätze fehlt eine Spule im Bestand.':'Alle verwendeten Plätze sind einer Spule zugeordnet.'
 slot.innerHTML='<div class="forecast-note"><div class="line"><b>Mit Druckverlauf verknüpfen</b>'+ic('history',16)+'</div><p class="small">'+h(label)+' Der Vergleich beginnt beim Druck derselben Datei auf diesem Gerät.</p>'+
 (canEstimate(target,draft)?'<div class="mt">'+toggle('estimateDebit',false,'Bei Erfolg einmalig '+grams(draft.grams)+' als Schätzung abbuchen')+'</div><small>Nur bei bestätigter Einzelspule, laufender App und beobachtetem Druck von Beginn bis Ende. Du kannst die Buchung stornieren.</small>':'')+'</div>'
 slot.draft=draft
}
export async function afterTransfer(d,id,filename,values,form){
 if(!filename)return false
 if(S.config.logJobs!==false){
  try{
   const target=device(id)
   if(!target)throw Error('Zielgerät fehlt.')
   recordTransfer(S.inventory,target,filename,values,{auto:form.has('estimateDebit'),prepared:$('#receipt-options',d)?.draft})
   await saveSoon(true)
  }catch(e){toast('Datei übertragen. Lokaler Vergleich konnte nicht gespeichert werden. '+err(e),'warn');return true}
 }
 toast('Druckdatei übertragen · '+filename)
 return true
}
function forecastRows(plan){
 return '<div class="forecast-tools">'+usageLines(plan).map(row=>{
  const spool=spoolBy(S.inventory,row.spool)
  return '<div>'+chip(row.color,row.slot)+'<span class="clip">'+h((row.source?'Schicht '+row.from+'–'+row.to+' · ':'')+(spool?.name||shortMat(row.material)))+'</span><small>'+len(row.mm)+'</small><b>'+grams(row.grams)+'</b></div>'
 }).join('')+'</div>'
}
export function comparisonBlock(j){
 const result=comparing(S.inventory,j)
 if(!result)return ''
 const {plan:p,actual,finished,timeDiff,lengthDiff}=result
 const row=(name,a,b,c)=>'<div class="versus-row"><span>'+name+'</span><span>'+a+'</span><span>'+b+'</span><b>'+c+'</b></div>'
 return '<section class="job-forecast mt20"><div class="line"><h3>Plan und Verlauf</h3>'+tag('Datei erkannt','good')+'</div>'+
  '<p class="small">'+h(p.title)+' · '+h(shortProcess(p.process))+' · '+(p.relay?fmt(p.relay.steps.length,0)+' Restrollen':fmt(p.changes,0)+' Wechsel')+'</p>'+
  row('','Geslict','Verlauf','Differenz')+
  row('Dauer',when(p.seconds),when(j.seconds),finished?diff(timeDiff,when):'–')+
  row('Filament',len(p.mm),actual?len(j.mm):'–',finished?diff(lengthDiff,len):'–')+
  '<details><summary>Geplanter Verbrauch · '+grams(p.grams)+'</summary>'+forecastRows(p)+'</details>'+
  (j.reportedMM?'<p class="small">Ursprüngliche Gerätemeldung · '+len(j.reportedMM)+'</p>':'')+
  (j.estimatedMM?'<p class="small">Der gebuchte Verbrauch stammt aus der Druckdatei und ist geschätzt.</p>':'')+'</section>'
}
function receipts(preferred=''){
 normalize(S.inventory)
 const inv=S.inventory
 let selected=device(preferred)?preferred:'',limit=30,terms=''
 const devices=new Map(inv.plans.map(p=>[p.device,p.deviceName]))
 const records=new Map()
 for(const j of inv.jobs){
  if(!j.plan)continue
  if(!records.has(j.plan))records.set(j.plan,[])
  records.get(j.plan).push(j)
 }
 const plans=inv.plans.slice().sort((x,y)=>y.at-x.at)
 const title=plans.length+' bestätigte '+(plans.length===1?'Übertragung':'Übertragungen')+' · lokal gespeichert'
 const d=modal({title:'Übertragene Druckdateien',subtitle:title,icon:'send',cls:'receipt-dialog',width:794,body:'<div class="row receipt-query"><label class="search grow">'+ic('search',16)+'<input type="search" placeholder="Auftrag oder Dateiname" aria-label="Übertragungen suchen"></label><select aria-label="Gerät">'+opt('','Alle Geräte')+[...devices].map(([id,name])=>opt(id,device(id)?.name||name,selected)).join('')+'</select></div><div id="receipt-stats"></div><div id="receipt-list"></div>',foot:'<span class="muted small grow">Nur exakt wiedererkannte Dateinamen werden auf dem Zielgerät zugeordnet.</span>'+btn('dismiss','Fertig','','primary')})
 function render(){
  const filtered=plans.filter(p=>(!selected||p.device===selected)&&(!terms||[p.title,p.filename,p.process].join(' ').toLowerCase().includes(terms)))
  const matching=filtered.flatMap(p=>records.get(p.id)||[])
  const done=matching.filter(x=>x.state==='finished')
  const tracked=done.filter(j=>j.mm>0&&!j.estimatedMM)
  const timeSet=done.filter(j=>!j.wasPaused&&j.seconds>0&&lookupTransfer(inv,j)?.seconds>0)
  const mean=(list,k)=>list.length?list.reduce((s,j)=>s+Math.abs(comparing(inv,j)[k]||0),0)/list.length:null
  const avg=mean(timeSet,'timeDiff'),mat=mean(tracked,'lengthDiff')
  const stat=(title,val,note)=>'<div class="metric"><small>'+title+'</small><b>'+val+'</b><small>'+note+'</small></div>'
  $('#receipt-stats',d).innerHTML='<div class="grid3 mt20">'+stat('Drucke erkannt',fmt(matching.length),done.length+' erfolgreich')+stat('Zeitabweichung Ø',avg===0?'0 s':when(avg),timeSet.length+' ohne erkannte Pause')+stat('Längenabweichung Ø',mat==null?'–':len(mat),tracked.length+' mit Gerätewert')+'</div>'
  $('#receipt-list',d).innerHTML=filtered.length?filtered.slice(0,limit).map((p,i)=>{
   const jobs=(records.get(p.id)||[]).slice().sort((a,b)=>b.start-a.start)
   const counts=jobs.length?jobs.length+(jobs.length>1?' Drucke':' Druck'):'Noch kein Druck'
   return '<details class="receipt"><summary><div class="grow"><b class="clip">'+h(p.title)+'</b><small class="clip">'+h(p.deviceName)+' · '+date(p.at,true)+'</small></div><span>'+time(p.seconds)+'</span><span>'+grams(p.grams)+'</span>'+tag(counts,jobs.length?'good':'')+'</summary>'+
    '<div class="receipt-detail"><div class="line"><span class="clip mono">'+h(p.filename)+'</span>'+ib('forgetReceipt','trash-2','Lokalen Vergleich entfernen',p.id,'tiny red')+'</div>'+
    forecastRows(p)+jobs.map(x=>'<button type="button" class="receipt-print" data-job="'+h(x.id)+'">'+ic('box',16)+'<span class="grow">'+date(x.start,true)+'</span><b>'+time(x.seconds)+'</b><span>'+h(x.state==='finished'?'Erfolgreich':isActive(x)?'Läuft':'Prüfen')+'</span>'+ic('chevron-right',16)+'</button>').join('')+
    (p.auto&&!p.reviewed&&p.interrupted?'<p class="small warn">Beobachtung unterbrochen. Nur manuelle Zuordnung möglich.</p>':p.auto&&!p.reviewed&&!p.observed?'<p class="small">Für den nächsten beobachteten Einzelspulendruck ist eine geschätzte Buchung aktiv.</p>':'')+'</div></details>'
  }).join('')+(filtered.length>limit?'<button type="button" class="btn ghost full" id="receipt-more">Weitere laden</button>':''):empty('send','Keine Übertragungen','Sende eine berechnete Datei an ein eingerichtetes Gerät. Mit aktivem Druckverlauf erscheint sie hier nach der Bestätigung durch den Drucker.')
  if($('#receipt-more',d))$('#receipt-more',d).onclick=()=>{limit+=30;render()}
 }
 $('.receipt-query input',d).oninput=e=>{terms=e.target.value.toLowerCase().trim();limit=30;render()}
 $('.receipt-query select',d).onchange=e=>{selected=e.target.value;limit=30;render()}
 $('#receipt-list',d).onclick=e=>{
  const jump=e.target.closest('[data-job]')
  if(jump)call('jobDetail',jump.dataset.job)
 }
 d.refresh=id=>{const i=plans.findIndex(p=>p.id===id);if(i!==-1)plans.splice(i,1);render()}
 render()
 return d
}
function updateUpload(d,slot,target,plate){
 const next=$('button[type=submit]',d)
 if(!next)return
 let block=$('[data-cc-check]',d)
 if(!block){
  block=document.createElement('div')
  block.dataset.ccCheck=''
  block.setAttribute('role','status')
  slot.before(block)
 }
 block.transfer=target?.type==='elegoo'||isDuet(target?.type)?{id:target.id,plate}:null
 if(!block.transfer){block.replaceChildren();next.disabled=false;return}
 const duet=isDuet(target.type)
 const issue=duet?duetUploadBlock(target,S.boot.catalog.find(e=>e.id===target.profile)):uploadBlock(target,plate)
 next.disabled=!!issue
 block.innerHTML='<div class="mt">'+(issue?hint(issue,'triangle-alert','warn'):hint(duet?'Duet meldet passenden Bauraum und Leerlauf. Ablage unter 0:/gcodes. Prüfe Düse, Werkzeug und Filament vor dem Druckstart am Gerät.':'Der Centauri Carbon ist bereit. Vergleiche Düse und eingelegtes Filament vor dem Start am Gerät.','circle-check','good'))+'</div>'
}
export function registerTransfers(){
 on('printer',({d})=>{
  if(d.type!=='elegoo'&&!isDuet(d.type))return
  for(const block of $$('dialog[open] [data-cc-check]')){
   if(block.transfer?.id!==d.id)continue
   const dialog=block.closest('dialog')
   attachTransferOptions(dialog,d.id,block.transfer.plate)
  }
 })
 use({receipts,forgetReceipt:async(id,b)=>{
  const inv=S.inventory
  if(!await ask('Vergleich entfernen?','Die lokale Planung für diese Datei und eine eventuell vorgemerkte Buchung entfallen. Druckerdatei, Druckverlauf und Materialbuchungen bleiben erhalten.','Entfernen',true))return
  inv.plans=inv.plans.filter(p=>p.id!==id)
  for(const j of inv.jobs)if(j.plan===id)delete j.plan
  await saveSoon(true)
  b.closest('dialog')?.refresh?.(id)
 }})
}

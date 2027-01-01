import {api,S,h,ic,ib,chip,color,$,$$,uid,opt,fmt,grams,time,money,date,btn,field,modal,hint,ask,clone,confirmFoot,shortMat,shortProcess,toast,call,use,on,saveSoon,err,toggle,tag,empty} from './base.mjs'
import {normalize,spoolBy,isActive,usageFor} from '../core/ledger.mjs'
import {prediction,canEstimate,recordTransfer,sameTransfer,lookupTransfer,learnedTime,comparing} from '../core/transfers.mjs'
import {lx} from './language.mjs'
import {fitsDevice} from '../core/machine.mjs'
import {canRequestPrint,canTransfer} from '../core/print-capability.mjs'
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
const awaiting=new Map()
function trackStart(d,filename){
 const token={filename}
 awaiting.set(d.id,token)
 const detect=()=>{
  if(awaiting.get(d.id)!==token)return false
  if(d.status?.online&&d.status?.active&&sameTransfer(filename,d.status.file)){
   awaiting.delete(d.id)
   toast(lx('Drucker bestätigt den Auftrag.')+' · '+d.name)
   return true
  }
  return false
 }
 token.detect=detect
 if(detect())return
 toast(lx('Start angefordert. Warte auf die Bestätigung des Druckers.')+' · '+d.name,'info',7500)
 setTimeout(()=>{
  if(awaiting.get(d.id)!==token||detect())return
  awaiting.delete(d.id)
  toast(lx('Start noch nicht bestätigt. Bitte vor einem neuen Versuch den Drucker prüfen.')+' · '+d.name,'warn',10000)
 },['bambu','anycubic','acbridge'].includes(d.type)?90000:45000)
}
function noteFor(draft){
 if(draft.pellet)return lx('Granulat · Verbrauch in mm³, keine Spulenbuchung.')
 if(draft.relay)return lx('Der Wechselplan bleibt im lokalen Druckverlauf. Mengen nach dem Druck prüfen.')
 if(draft.manualChanges)return lx('Nach den manuellen Wechseln die Spulen im Verlauf zuordnen.')
 if(draft.usage.some(r=>r.conflict))return lx('Spulen im Bestand und Belegung am Gerät weichen voneinander ab.')
 if(draft.usage.some(r=>!r.spool))return lx('Für mindestens einen Platz fehlt eine Spule im Bestand.')
 return lx('Alle verwendeten Plätze sind einer Spule zugeordnet.')
}
export async function sendPlate(p,{print=false,warnings=[],deviceId}={}){
 if(S.working||!p?.token||p.external)throw Error(lx('Nur eine aktuell berechnete Datei kann übertragen werden.'))
 const targets=S.devices.filter(d=>fitsDevice(d,p.id,p.hardware)&&(print?canRequestPrint(d,S.meta.model,p.tools?.length):canTransfer(d)))
 if(!targets.length)throw Error(lx('In der Druckerverbindung zuerst genau diese Profilvariante auswählen.'))
 const drafts=new Map(),notes=[]
 if(S.config.logJobs!==false)for(const d of targets){
  const draft=prediction(S.inventory,d,p,localRelay(p))
  drafts.set(d.id,draft)
  notes.push({id:d.id,note:noteFor(draft),estimate:canEstimate(d,draft)})
 }
 const result=await api.upload({token:p.token,id:deviceId||S.currentDevice?.id,name:p.name,intent:print?'print':'store',notes,warnings})
 if(!result)return null
 const {id,filename,state}=result
 const target=device(id)
 if(target&&!result.temporary&&S.config.logJobs!==false){
  try{
   recordTransfer(S.inventory,target,filename,{...p,name:result.title},{auto:!!result.estimate,prepared:drafts.get(id),routes:result.routes})
   await saveSoon(true)
  }catch(e){toast(lx('Datei übertragen. Lokaler Vergleich konnte nicht gespeichert werden.')+' '+err(e),'warn')}
 }
 if(state==='stored')toast(lx('Druckdatei übertragen')+' · '+filename)
 else if(state==='withheld')toast(lx(result.temporary?'Kein Startbefehl gesendet. Temporäre Datei nicht zum Drucken freigegeben.':'Datei übertragen. Kein Startbefehl gesendet.')+' '+lx(result.reason),'warn',12000)
 else if(state==='uncertain')toast(lx('Start unbestätigt. Bitte am Drucker prüfen und nicht erneut starten.')+' · '+filename,'warn',14000)
 else if(state==='requested'&&target)trackStart(target,filename)
 if(target&&['requested','uncertain'].includes(state)){
  S.config.device=id;saveSoon()
  if(S.view!=='devices')await call('navigate','devices')
  else call('devices')
 }
 return result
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
export function registerTransfers(){
 on('printer',({d})=>awaiting.get(d.id)?.detect())
 use({receipts,forgetReceipt:async(id,b)=>{
  const inv=S.inventory
  if(!await ask('Vergleich entfernen?','Die lokale Planung für diese Datei und eine eventuell vorgemerkte Buchung entfallen. Druckerdatei, Druckverlauf und Materialbuchungen bleiben erhalten.','Entfernen',true))return
  inv.plans=inv.plans.filter(p=>p.id!==id)
  for(const j of inv.jobs)if(j.plan===id)delete j.plan
  await saveSoon(true)
  b.closest('dialog')?.refresh?.(id)
 }})
}

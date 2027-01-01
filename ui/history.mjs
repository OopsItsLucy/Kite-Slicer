import {lx,numberLocale} from './language.mjs'
import {S,api,$,$$,uid,h,ic,ib,btn,act,opt,field,hint,tag,numberInput,toggle,modal,confirmFoot,menu,menuItem,textPrompt,ask,clone,clamp,fmt,grams,time,money,date,chip,readable,shortMat,run,use,emit,on,call,toast,saveSoon,color,err,empty} from './base.mjs'
import {normalize,spoolBy,reconcile,jobStates,isActive,usageFor,atMS} from '../core/ledger.mjs'
import {massFromLength,lengthFromMass} from '../core/cost.mjs'
import {localISO,interval,series,describeJob,aggregate} from '../core/stats.mjs'
import {csv} from '../core/table.mjs'
import {transferForSplit} from '../core/offline-usage.mjs'
import {stockForm} from './offline-form.mjs'
import {proposeSplit} from '../core/transfers.mjs'
import {comparisonBlock} from './transfers.mjs'
import {fetchHistory} from './devices.mjs'
import {reviewOf,usageIndex} from '../core/journal.mjs'
import {distinctJobs} from '../core/print-records.mjs'
import {historyTabs,registerJournal,drawJournal,resetJournal} from './journal.mjs'
import {offlineForJob,offlineCount} from './offline.mjs'
import {journalSummary} from './journal-review.mjs'

const filters={tab:'jobs',range:'30',device:'',status:'',measure:'seconds',query:'',sort:'desc',page:0,per:40,from:null,to:null}
const index=id=>S.inventory.jobs.find(x=>x.id===id)
const tone={finished:'good',printing:'good',failed:'bad',paused:'warn',cancelled:'bad',unfinished:'warn',unknown:''}
const label=s=>tag(lx(jobStates[s])||lx('Unbekannt'),tone[s]||'')
const deviceNames=()=>new Map([...distinctJobs(S.inventory).filter(x=>x.device).map(x=>[x.device,x.deviceName||lx('Gehört zu früherem Gerät')]),...S.devices.map(d=>[d.id,d.name]),['manual',lx('Manuelle Einträge')]])
const nameFor=x=>S.devices.find(d=>d.id===x.device)?.name||x.deviceName||(x.device==='manual'?lx('Manueller Eintrag'):lx('Gerät ohne Namen'))
const estimate=x=>x.estimatedGrams>0?'≈ ':''
const meters=mm=>fmt(mm/1000,2)+' m'
function span(){return filters.range==='custom'?[filters.from,filters.to]:interval(+filters.range)}
function dataset(){
 const [start,end]=span()
 const words=filters.query.trim().toLowerCase().split(/\s+/).filter(Boolean)
 const set=distinctJobs(S.inventory).filter(j=>{
  if(j.start<start||j.start>=end||filters.device&&j.device!==filters.device)return false
  if(!words.length)return true
  const text=[j.file,j.note,j.alias,j.deviceName].join(' ').toLowerCase()
  return words.every(q=>text.includes(q))
 })
 const indexed=usageIndex(S.inventory)
 let list=set.map(j=>describeJob(j,{entries:indexed.get(j.id)||[]},S.config.rates))
 if(filters.status==='missing')list=list.filter(t=>!isActive(t.job)&&t.usage.pending>.499)
 else if(filters.status==='errors')list=list.filter(t=>['unfinished','failed','cancelled'].includes(t.job.state))
 else if(filters.status==='starred')list=list.filter(t=>t.job.star)
 else if(filters.status)list=list.filter(t=>t.job.state===filters.status)
 list.sort((a,b)=>({asc:a.job.start-b.job.start,long:b.job.seconds-a.job.seconds,weight:b.total-a.total,cost:b.operating-a.operating})[filters.sort]??b.job.start-a.job.start)
 return list
}
function summary(a){
 const facts=[
  ['printer',lx('Druckaufträge'),fmt(a.jobs,0),a.active?fmt(a.active,0)+' '+lx('aktiv'):a.finished+' '+lx('erfolgreich')],
  ['clock-3',lx('Druckdauer'),time(a.seconds),a.timed?'Ø '+time(a.seconds/a.timed)+(' '+lx('je Druck')):lx('Keine Dauer erfasst')],
  ['spool','Material',a.total?(a.estimated?'≈ ':'')+(a.total>=1000?fmt(a.total/1000,2)+' kg':grams(a.total)):'–',a.mm?meters(a.mm)+(' '+lx('Filament')):lx('Keine Länge erfasst')],
  ['coins',lx('Betriebskosten'),a.timed||a.total?money(a.operating):'–',a.timed?'davon '+money(a.energy)+(' '+lx('Strom')):lx('Strombedarf offen')]
 ]
 return '<div class="history-facts">'+facts.map(([icon,k,n,t])=>'<div class="page-card"><div class="line"><small>'+k+'</small>'+ic(icon,17)+'</div><strong>'+n+'</strong><p>'+h(t)+'</p></div>').join('')+'</div>'
}
function sideChart(a){
 const segments=[
  [lx('Erfolgreich'),a.finished,'var(--accent)'],[lx('Nicht fertig'),a.unfinished,'var(--warm)'],[lx('Aktiv'),a.active,'var(--sky)'],[lx('Ungeklärt'),a.other,'var(--stroke)']
 ]
 let total=0
 const css=segments.map(([k,n,c])=>{let start=total;total+=100*n/Math.max(1,a.jobs);return c+' '+start+'% '+total+'%'}).join(',')
 return ('<div class="page-card success-block"><div class="line"><h3>'+lx('Druckergebnis')+'</h3>')+ib('statsHelp','info',lx('So werden die Werte berechnet'),'','tiny')+'</div><div class="ring-row">'+
  '<div class="chart-ring" style="background:'+(a.jobs?'conic-gradient('+css+')':'var(--ctrl)')+'"><div><b>'+(a.ratio==null?'–':fmt(a.ratio,1)+' %')+('</b><small>'+lx('Erfolg')+'</small></div></div>')+
  '<div class="column">'+segments.map(([k,n,c])=>'<div class="line"><span class="row"><i class="dot-square" style="--key:'+c+'"></i>'+k+'</span><b>'+n+'</b></div>').join('')+'</div></div></div>'
}
function bars(list){
 const [from,to]=span()
 const s=series(list,from,to,filters.measure)
 const max=Math.max(...s.items.map(t=>t.value),0)
 const nice=n=>filters.measure==='seconds'?n?time(n):'0 min':filters.measure==='grams'?grams(n):filters.measure==='cost'?money(n):fmt(n,0)
 const skip=Math.ceil(s.items.length/9)
 const keys=[['seconds',lx('Druckzeit')],['grams',lx('Filament')],['count',lx('Drucke')],['cost',lx('Kosten')]]
 const buttons='<div class="segment">'+keys.map(([v,k])=>'<button type="button" class="'+(v===filters.measure?'active':'')+'"'+act('statMeasure',v)+'>'+k+'</button>').join('')+'</div>'
 return ('<div class="page-card bar-block"><div class="line"><h3>'+lx('Aktivität')+'</h3>')+buttons+'</div><div class="bar-graph"><div class="graph-axis"><span>'+nice(max)+'</span><span>'+nice(max*.5)+'</span><span>0</span></div><div class="graph-bars">'+s.items.map((item,i)=>{
  const label=s.unit==='month'?new Date(item.start).toLocaleDateString(numberLocale(),{month:'short',year:'2-digit'}):new Date(item.start).toLocaleDateString(numberLocale(),{day:'2-digit',month:'2-digit'})
  const tip=(s.unit==='day'?date(item.start):date(item.start)+' – '+date(item.to-1))+' · '+nice(item.value)+' · '+item.count+(item.count===1?(' '+lx('Druck')):(' '+lx('Drucke')))
  return '<button type="button"'+act('statInterval',item.start+'|'+item.to,tip)+'><i style="height:'+(item.value?Math.max(2,item.value/max*100):0)+'%"></i>'+(i%skip===0?'<small>'+label+'</small>':'')+'</button>'
 }).join('')+'</div></div></div>'
}
function dateOptions(){
 const devices=deviceNames()
 const selected=filters.range
 const dates=[['7',lx('7 Tage')],['30',lx('30 Tage')],['90',lx('90 Tage')],['365',lx('1 Jahr')],['0',lx('Gesamt')],['custom',lx('Zeitraum …')]]
 const [from,to]=span()
 return ('<select aria-label="'+lx('Drucker')+'" data-f="historyDevice">')+opt('',lx('Alle Drucker'))+[...devices].map(([key,l])=>opt(key,l,filters.device)).join('')+('</select><select aria-label="'+lx('Zeitraum')+'" data-f="historyRange">')+dates.map(([k,n])=>opt(k,k==='custom'&&selected===k?date(from)+' – '+date(to-1):n,selected)).join('')+'</select>'
}
function tableHeader(){
 return ('<div class="line history-controls"><h3>'+lx('Aufträge')+' <small id="job-count"></small></h3><div class="row"><div class="search-entry">')+ic('search',15)+('<input type="search" aria-label="'+lx('Auftrag suchen')+'" placeholder="'+lx('Auftrag suchen')+'" value="')+h(filters.query)+'" data-f="historyQuery"></div>'+
 ('<select data-f="historyStatus" aria-label="'+lx('Status')+'">')+opt('',lx('Alle Ergebnisse'))+[['finished',lx('Erfolgreich')],['errors',lx('Nicht fertig')],['unknown',lx('Ungeklärt')],['printing',lx('Druckt')],['paused',lx('Pausiert')],['missing',lx('Verbrauch offen')],['starred',lx('Favoriten')]].map(([k,l])=>opt(k,l,filters.status)).join('')+'</select>'+
 ('<select data-f="historySort" aria-label="'+lx('Sortierung')+'">')+[['desc',lx('Neueste zuerst')],['asc',lx('Älteste zuerst')],['long',lx('Längste zuerst')],['weight',lx('Meistes Filament')],['cost',lx('Höchste Kosten')]].map(([k,l])=>opt(k,l,filters.sort)).join('')+'</select></div></div>'
}
function row(x){
 const j=x.job
 const pending=x.usage.pending>.499&&!isActive(j)
 const assigned=x.usage.mm>0&&x.usage.pending<.5
 const fallback=!j.mm&&!x.usage.grams
 const review=reviewOf(j)
 const icon=review?.rating?'<span class="history-rating">'+ic('star',12)+review.rating+'</span>':review?ic('notebook-pen',13,'accent')+' ':''
 return '<button type="button" class="history-row"'+act('jobDetail',j.id)+'><span><b class="clip">'+(j.star?ic('star',13,'accent')+' ':'')+icon+h(j.alias||j.file||lx('Druckauftrag'))+'</b><small class="clip">'+h(nameFor(j))+(j.multi?(' '+lx('· Mehrfarbprofil')):'')+'</small></span><span>'+date(j.start,true)+'</span><span>'+label(j.state)+'</span><span>'+time(j.seconds)+'</span><span class="job-use">'+(fallback?'–':estimate(x)+grams(x.total))+(pending?('<i class="needs" data-tip="'+lx('Verbrauch noch nicht vollständig zugeordnet')+'"></i>'):assigned?ic('circle-check',12,'accent'):'')+'</span><span>'+(fallback&&!j.seconds?'–':money(x.operating))+'</span>'+ic('chevron-right',16)+'</button>'
}
function update(){
 if(S.view!=='history')return
 if(filters.tab!=='jobs'){drawJournal();return}
 if(!$('#history-table'))return
 const list=dataset(),a=aggregate(list)
 a.timed=list.filter(x=>x.job.seconds>0).length
 a.estimated=a.estimatedGrams>0
 $('#history-overview').innerHTML=summary(a)+'<div class="history-charts">'+bars(list)+sideChart(a)+'</div>'
 $('#job-count').textContent=' · '+list.length
 const pages=Math.max(1,Math.ceil(list.length/filters.per))
 filters.page=clamp(filters.page,0,pages-1)
 const i=filters.page*filters.per
 const note=a.estimate>.005?lx('≈ Verbrauch ohne Spulenzuordnung wird mit 1,75 mm und 1,24 g/cm³ geschätzt. Die Restmenge bleibt unverändert.'):lx('Kosten basieren auf deinen aktuellen Sätzen und erfassten Materialien.')
 const page='<div class="line history-pages"><small>'+note+'</small><div class="row">'+ib('jobPage','chevron-left',lx('Zurück'),-1,'tiny',filters.page===0)+'<span>'+(filters.page+1)+' / '+pages+'</span>'+ib('jobPage','chevron-right',lx('Weiter'),1,'tiny',filters.page>=pages-1)+'</div></div>'
 $('#history-table').innerHTML=list.length?('<div class="history-row labels"><span>'+lx('Datei und Gerät')+'</span><span>'+lx('Beginn')+'</span><span>'+lx('Ergebnis')+'</span><span>'+lx('Dauer')+'</span><span>Material</span><span>'+lx('Kosten')+'</span><span></span></div>')+list.slice(i,i+filters.per).map(row).join('')+page:empty('history',lx('Keine passenden Aufträge'),lx('Verbinde einen Drucker, ändere den Zeitraum oder trage einen Druck von Hand ein.'),btn('resetHistoryView',lx('Filter löschen'),'rotate-ccw')+btn('addJob',lx('Druck erfassen'),'plus','primary'))
}
function history(){
 if(S.view!=='history')return
 normalize(S.inventory)
 const controls=dateOptions()+ib('offline','usb',lx('Offline-Aufträge und Kopierbelege'),'','outline')+ib('refreshHistory','refresh-cw',lx('Druckerhistorie aktualisieren'),'','outline')+ib('historyMenu','ellipsis',lx('Weitere Optionen'),'','outline')+btn('addJob',lx('Druck erfassen'),'plus','primary')
 const body=('<div class="page-title"><div><h1>'+lx('Druckverlauf')+'</h1></div><div class="row history-picker">')+controls+'</div></div>'+
  (S.config.logJobs===false?hint(lx('Automatische Aufzeichnung ist in den Einstellungen deaktiviert.'),'pause','warn'):'')+
  historyTabs(filters.tab)+(filters.tab==='jobs'?'<div id="history-overview"></div><div class="page-card history-list">'+tableHeader()+'<div id="history-table"></div></div>':'<div id="journal-root"></div>')
 $('#page').innerHTML='<div class="page-wrap history-page">'+body+'</div>'
 update()
}
async function historyTab(value){
 filters.tab=['journal','compare'].includes(value)?value:'jobs'
 if(S.view!=='history')await call('navigate','history')
 else history()
 $('#page').scrollTop=0
}

function booking(x){
 const s=spoolBy(S.inventory,x.spool)
 const saved=x.type&&/^#[a-f0-9]{6}$/i.test(x.color)
 return '<div class="job-material">'+(saved?chip(x.color):ic('spool',20,'dim'))+'<div class="grow"><b class="clip">'+h(s?.name||lx('Frühere Spule'))+'</b><small>'+h(x.method==='auto'?lx('Live erfasst'):x.method==='plan'?lx('Datei · geschätzt'):lx('Manuell zugeordnet'))+' · '+meters(x.mm)+' · '+h(saved?x.type:lx('Materialdaten fehlen'))+'</small></div><b>'+grams(x.grams)+'</b><span>'+(Number.isFinite(x.cost)?money(x.cost):'–')+'</span>'+ib('jumpSpool','arrow-up-right',lx('Spule anzeigen'),x.spool,'tiny',!s)+'</div>'
}
function jobDetail(id){
 const j=index(id)
 if(!j)return
 const x=describeJob(j,{entries:usageIndex(S.inventory).get(j.id)||[]},S.config.rates)
 const u=x.usage
 const pending=u.pending>.499
 const copy=offlineForJob(id),refills=transferForSplit(S.inventory,j)
 const facts=[[lx('Druckdauer'),time(j.seconds,true)],['Material',x.total?estimate(x)+grams(x.total):'–'],[lx('Länge'),j.mm?meters(j.mm):'–'],[lx('Materialkosten'),x.total?money(x.material):'–'],[lx('Strom'),j.seconds?money(x.energy):'–'],[lx('Betrieb'),j.seconds||x.total?money(x.operating):'–']]
 const state=isActive(j)&&S.devices.some(d=>d.id===j.device&&d.status?.online&&d.status?.active&&String(d.status.jobId)===j.ref)
 const description=refills?(lx('Wechselplan mit')+' ')+refills.relay.steps.length+(' '+lx('Restrollen erkannt. Prüfe jede Menge vor der Buchung.')):j.relayBatch?lx('Die verwendeten Restrollen sind einzeln erfasst. Zum Korrigieren die Buchungen im Filamentlager prüfen.'):state?lx('Laufender Auftrag. Die Zuordnung kannst du nach dem Ende vervollständigen.'):isActive(j)?lx('Druckergebnis noch offen. Prüfe den Status und speichere das Ergebnis vor der Zuordnung.'):pending?(lx('Noch')+' ')+meters(u.pending)+(' '+lx('nicht gebucht. Historische Aufträge ändern den Spulenbestand nur nach deiner Zuordnung.')):u.extra>.5?lx('Mehr Material gebucht als vom Gerät gemeldet. Buchungen auf der Spule prüfen.'):j.offline&&x.estimatedGrams>0?grams(x.estimatedGrams)+(' '+lx('stammen aus der Schätzung der Druckdatei. Prüfe die einzelnen Spulenbuchungen.')):j.estimatedMM?lx('Die Buchung beruht auf dem berechneten Verbrauch der bestätigten Einzelspule.'):j.mm?lx('Der erfasste Verbrauch ist vollständig zugeordnet.'):lx('Die Datei enthält keine Verbrauchsangabe. Du kannst einen Wert nachtragen.')
 const body='<div class="line"><p>'+date(j.start,true)+'</p>'+label(j.state)+'</div><div class="grid3 mt20">'+facts.map(([k,v])=>'<div class="metric"><small>'+k+'</small><b>'+v+'</b></div>').join('')+'</div>'+
  '<section class="journal-summary mt20" data-journal-job="'+h(id)+'">'+journalSummary(j)+'</section><div class="row gap8 mt">'+(copy?btn('offline',lx('Zum Kopierbeleg'),'receipt-text','small outline',copy):'')+btn('diagnosis',lx('Druckfehler eingrenzen'),'scan-search','small outline','job@'+id)+'</div>'+comparisonBlock(j)+
  ('<div class="line mt20"><h3>'+lx('Verbrauch')+'</h3>')+(state?btn('navigateNow',lx('Drucker anzeigen'),'printer','small',j.device):!isActive(j)&&(pending||!j.mm)?btn('assignUsage',refills?lx('Restrollen erfassen'):lx('Zuordnen'),'link-2','small',id):'')+'</div>'+
  u.entries.map(booking).join('')+'<div class="mt">'+hint(description,'info',pending?'warn':'')+'</div>'+
  (u.uncovered>.005?'<div class="mt">'+hint(grams(u.uncovered)+(' '+lx('mehr verbraucht als im Bestand verfügbar.')),'triangle-alert','warn')+'</div>':'')+
  '<details class="more-fields mt20" '+(j.note||j.alias?'open':'')+('><summary>'+lx('Bezeichnung und Notizen')+'</summary><div class="mt">')+field(lx('Anzeigename'),'<input name="alias" maxlength="160" placeholder="'+h(j.file||lx('Druckauftrag'))+'" value="'+h(j.alias||'')+'">')+'</div><div class="mt">'+field(lx('Notizen'),'<textarea name="note" rows="3" maxlength="1500">'+h(j.note||'')+'</textarea>')+'</div></details><div class="line mt20">'+toggle('favorite',!!j.star,lx('Als Favorit markieren'))+
  (j.local||!state&&['unknown','printing','paused'].includes(j.state)?('<select class="job-outcome" aria-label="'+lx('Ergebnis')+'" name="result">')+(isActive(j)?opt('',lx('Status behalten')):'')+Object.entries(jobStates).filter(([k])=>!['printing','paused'].includes(k)).map(([k,v])=>opt(k,lx(v),j.state)).join('')+'</select>':'')+'</div>'
 const originalState=j.state
 modal({title:j.alias||j.file||lx('Druckauftrag'),subtitle:nameFor(j),icon:'box',width:638,body,foot:confirmFoot(lx('Speichern')),submit:f=>{
  if(f.get('result')&&j.state!==originalState)throw Error(lx('Das Druckergebnis hat sich inzwischen geändert. Bitte erneut prüfen.'))
  j.alias=String(f.get('alias')).trim();j.note=String(f.get('note')).trim();j.star=f.has('favorite')
  if(f.get('result'))j.state=f.get('result')
  saveSoon();update()
 }})
}
function assignUsage(id,b){
 const job=index(id),available=S.inventory.spools.filter(x=>!x.archived)
 if(!available.length)throw Error(lx('Zuerst eine Spule unter Filament erfassen.'))
 if(isActive(job))throw Error(lx('Druckergebnis zuerst prüfen und speichern.'))
 const u=usageFor(S.inventory,job)
 if(transferForSplit(S.inventory,job)){
  const inv=S.inventory
  b?.closest('dialog')?.close()
  return stockForm(inv,id,{job:id},()=>{
   update()
   saveSoon(true).then(()=>toast(lx('Restrollen dem Druck zugeordnet.'))).catch(e=>toast((lx('Buchung vorhanden. Speichern fehlgeschlagen.')+' ')+err(e),'warn'))
  },true)
 }
 const suggested=proposeSplit(S.inventory,job)
 b?.closest('dialog')?.close()
 let units='m',fromFile=false
 const d=modal({title:lx('Verbrauch zuordnen'),icon:'spool',subtitle:job.alias||job.file,width:575,body:'<div class="line"><b>'+(job.mm?meters(u.pending)+' offen':lx('Verbrauch nachtragen'))+'</b><select class="use-units" name="unit">'+opt('m',lx('Meter'))+opt('g',lx('Gramm'))+'</select></div><div id="allocations"></div>'+(suggested?'<div class="mt"><button type="button" class="btn small soft" id="use-file-plan">'+ic('sparkles',15)+(lx('Anteile aus der Druckdatei vorschlagen')+'</button><div id="split-explanation"></div></div>'):'')+'<div class="line mt">'+btn('allocationRow',lx('Spule ergänzen'),'plus','small')+'<span id="allocation-total"></span></div><div class="mt20">'+hint(lx('Nur noch nicht abgezogene Mengen zuordnen. Das verändert den heutigen Bestand der ausgewählten Spulen. Für einen Mehrfarbdruck lässt sich die Menge aufteilen.'))+'</div>',foot:confirmFoot(lx('Bestand anpassen')),submit:async()=>{
  const values=read()
  const sum=values.reduce((s,v)=>s+v.mm,0)
  if(job.mm>0&&sum>u.pending+.5)throw Error(lx('Die Menge ist größer als der offene Verbrauch.'))
  if(!values.length)throw Error(lx('Mindestens eine Menge eintragen.'))
  let bundles=new Map()
  for(let v of values){
   const sp=spoolBy(S.inventory,v.spool)
   const grams=massFromLength(v.mm,sp.diameter,sp.density)
   bundles.set(sp.id,(bundles.get(sp.id)||0)+grams)
  }
  for(const [id,g] of bundles){
   const sp=spoolBy(S.inventory,id)
   if(g>sp.remaining+.001)throw Error(lx('Bestand von „')+sp.name+lx('“ reicht für diese Menge nicht aus.'))
  }
  const inferred=fromFile&&!job.mm
  reconcile(S.inventory,job,values)
  if(inferred)job.estimatedMM=true
  await saveSoon(true);update();toast(lx('Verbrauch zugeordnet.'))
 }})
 const root=$('#allocations',d)
 function add(prefill=null){
  const n=$$('.allocation-row',root).length
  const i=document.createElement('div')
  i.className='allocation-row'
  i.innerHTML=('<select aria-label="'+lx('Spule auswählen')+'" class="grow" required>')+available.map(a=>opt(a.id,a.name+' · '+grams(a.remaining))).join('')+'</select>'+
    ('<input aria-label="'+lx('Menge')+'" type="number" step="any" min="0" required placeholder="'+lx('Menge')+'" value="')+(!n&&u.pending?+(u.pending/1000).toFixed(6):'')+'">'+
    ('<button type="button" class="ib tiny" aria-label="'+lx('Zeile entfernen')+'">')+ic('x',15)+'</button>'
  $('button',i).onclick=()=>{i.remove();draw()}
  if(prefill?.spool){$('select',i).value=prefill.spool;$('input',i).value=+(prefill.mm/1000).toFixed(7)}
  root.appendChild(i)
  draw()
 }
 function read(){
  return $$('.allocation-row',root).map(el=>{
   const s=spoolBy(S.inventory,$('select',el).value)
   const v=+$('input',el).value
   const mm=(units==='g'?lengthFromMass(v,s.diameter,s.density):v)*1000
   return {spool:s.id,mm}
  }).filter(x=>x.mm>0)
 }
 function draw(){
  const total=read().reduce((s,x)=>s+x.mm,0)
  $('#allocation-total',d).textContent=meters(total)
 }
 $('[name=unit]',d).onchange=e=>{
  for(let row of $$('.allocation-row',d)){
   const s=spoolBy(S.inventory,$('select',row).value)
   const n=$('input',row)
   if(n.value)n.value=+(units==='m'?massFromLength(+n.value*1000,s.diameter,s.density):lengthFromMass(+n.value,s.diameter,s.density)).toFixed(6)
  }
  units=e.target.value;draw()
 }
 root.oninput=draw
 $('[data-a=allocationRow]',d).onclick=()=>add()
 if(suggested)$('#use-file-plan',d).onclick=()=>{
  fromFile=true
  root.innerHTML=''
  $('[name=unit]',d).value=units='m'
  for(const item of suggested)add(item)
  $('#split-explanation',d).innerHTML='<div class="mt">'+hint(job.mm?lx('Verteilt die offene Länge entsprechend der geslicten Datei. Prüfe Spulen und Mengen vor der Buchung.'):lx('Der Drucker hat keine gemessene Länge geliefert. Diese Schätzung stammt aus der geslicten Datei. Vor der Buchung abgleichen.'),'info')+'</div>'
 }
 add()
}
function addJob(){
 const labels=[['finished',lx('Erfolgreich')],['failed',lx('Fehlgeschlagen')],['cancelled',lx('Abgebrochen')],['unfinished',lx('Unvollständig')]]
 const today=new Date()
 const ts=localISO(+today)+'T'+String(today.getHours()).padStart(2,'0')+':'+String(today.getMinutes()).padStart(2,'0')
 const activeSpools=S.inventory.spools.filter(s=>!s.archived)
 const body=field('Name',('<input type="text" name="file" placeholder="'+lx('Druckauftrag')+'" required maxlength="180" autofocus>'))+
 '<div class="grid2 mt">'+field(lx('Drucker'),'<select name="device">'+S.devices.map(d=>opt(d.id,d.name,S.currentDevice?.id)).join('')+opt('manual',lx('Anderes Gerät'))+'</select>')+
 field(lx('Beginn'),'<input type="datetime-local" name="start" required value="'+ts+'">')+'</div><div class="grid3 mt">'+
 field(lx('Dauer'),numberInput('hours',0,0,5000,1,'h','required'))+
 field(lx('Minuten'),numberInput('min',0,0,59,1,'min','required'))+field(lx('Ergebnis'),'<select name="state">'+labels.map(([k,l])=>opt(k,l)).join('')+'</select>')+'</div>'+
 '<div class="grid2 mt">'+field(lx('Verbrauch'),numberInput('qty',0,0,100000,'any','','required'))+field(lx('Einheit'),'<select name="unit">'+opt('m',lx('Meter'))+opt('g',lx('Gramm'))+'</select>')+'</div>'+
 '<div class="mt">'+field(lx('Vom Bestand abbuchen'),'<select name="spool">'+opt('',lx('Keine Buchung'))+activeSpools.map(s=>opt(s.id,s.name+' · '+grams(s.remaining))).join('')+'</select>',lx('Grammangaben ohne Spule werden zu einer Länge mit Ø 1,75 mm und Dichte 1,24 g/cm³ umgerechnet.'))+'</div>'
 let reviewAfter=''
 modal({title:lx('Druck erfassen'),icon:'plus',body:body+('<p class="small mt">'+lx('Dauer und Verbrauch bleiben bei null ohne Angabe.')+'</p><div class="mt20">')+toggle('openJournal',filters.tab==='journal',lx('Anschließend im Tagebuch bewerten'))+'</div>',width:555,foot:confirmFoot(lx('Speichern')),onClose:result=>{
  if(result==='ok'&&reviewAfter)call('journalReview',reviewAfter)
 },submit:f=>{
  const v=Object.fromEntries(f)
  const s=spoolBy(S.inventory,v.spool),at=new Date(v.start).getTime(),name=v.file.trim()
  if(!Number.isFinite(at)||at<1||at>Date.now()+120000||!name)throw Error(lx('Beginn und Bezeichnung prüfen.'))
  const mm=1000*(v.unit==='g'?lengthFromMass(+v.qty,s?.diameter,s?.density):+v.qty)
  const j={id:uid(),device:v.device,deviceName:S.devices.find(x=>x.id===v.device)?.name||lx('Manueller Eintrag'),file:name,start:at,seconds:v.hours*3600+v.min*60,state:v.state,mm,local:true,manualMM:true}
  if(s&&mm>0){
   if(massFromLength(mm,s.diameter,s.density)>s.remaining+.001)throw Error(lx('Restmenge reicht nicht aus.'))
   reconcile(S.inventory,j,[{spool:s.id,mm}])
  }
  S.inventory.jobs.push(j)
  if(f.has('openJournal'))reviewAfter=j.id
  saveSoon()
  resetJournal()
  Object.assign(filters,{query:'',sort:'desc',page:0,status:'',device:'',range:'0'})
  history();toast(lx('Auftrag eingetragen.'))
 }})
}
function chooseRange(){
 const [from,to]=span()
 const body='<div class="grid2">'+field(lx('Von'),'<input type="date" name="from" required value="'+localISO(from||interval(30)[0])+'">')+field(lx('Bis'),'<input type="date" name="to" required value="'+localISO(to-1)+'">')+'</div>'
 modal({title:lx('Zeitraum'),icon:'calendar-days',body,width:430,foot:confirmFoot(),onClose:()=>history(),submit:f=>{
  const start=new Date(f.get('from')+'T00:00:00'),to=new Date(f.get('to')+'T00:00:00')
  if(!(to>=start))throw Error(lx('Enddatum prüfen.'))
  to.setDate(to.getDate()+1)
  Object.assign(filters,{from:+start,to:+to,range:'custom',page:0})
 }})
}
async function refreshHistory(){
 const list=S.devices.filter(d=>d.status?.online&&['creality','moonraker'].includes(d.type)&&(!filters.device||d.id===filters.device))
 if(!list.length)throw Error(lx('Kein verbundener Drucker mit abrufbarem Verlauf.'))
 let n=0,errors=[]
 for(let d of list)try{n+=await fetchHistory(d.id,true)}catch(e){errors.push(d.name+' · '+err(e))}
 history()
 if(errors.length)toast(errors.join(' · '),'warn')
 else toast(n?n+(' '+lx('neue Druckaufträge erfasst.')):lx('Der Verlauf ist aktuell.'))
}
async function exportHistory(){
 const rows=dataset()
 if(!rows.length)throw Error(lx('Die aktuelle Auswahl ist leer.'))
 const header=[lx('Beginn'),lx('Drucker'),lx('Datei'),lx('Bezeichnung'),lx('Status'),lx('Dauer_s'),lx('Laenge_mm'),lx('Verbrauch_g'),lx('Davon_geschaetzt_g'),lx('Gebucht_g'),lx('Betrieb_EUR'),lx('Strom_kWh'),lx('Notiz')]
 const body=rows.map(x=>{
  const j=x.job
  return [new Date(j.start).toISOString(),nameFor(j),j.file,j.alias,lx(jobStates[j.state]),j.seconds||null,j.mm?+j.mm.toFixed(3):null,x.total?+x.total.toFixed(4):null,+x.estimatedGrams.toFixed(4),x.usage.grams,+x.operating.toFixed(4),+x.kWh.toFixed(5),j.note]
 })
 if(await api.saveFile({name:lx('Druckverlauf-')+localISO(Date.now()),format:'csv',data:csv([header,...body])}))toast(lx('Verlauf gespeichert.'))
}
function statsHelp(){
 modal({title:lx('So liest du die Auswertung'),icon:'info',body:'<div class="column">'+hint(lx('Erfolg bezieht sich auf beendete Drucke mit bekanntem Ergebnis. Laufende und ungeklärte Aufträge werden separat ausgewiesen.'))+hint(lx('Meldet das Gerät nur die Filamentlänge, wird der nicht zugeordnete Anteil mit 1,75 mm Durchmesser und 1,24 g/cm³ geschätzt. Zuordnungen verwenden die Werte der Spule zum Buchungszeitpunkt.'))+hint(lx('Betriebskosten umfassen Material, Strom und Maschinenzeit. Für ungebuchtes Material gelten der Standardpreis und die aktuellen Kostensätze. Verbrauch kann auch Spülmaterial enthalten.'))+hint(lx('Ein ≈ vor der Menge kennzeichnet Schätzwerte. Bei Offline-Drucken können einzelne Spulen gewogen und andere mit einem ausdrücklich bestätigten Planwert gebucht sein. Die CSV zählt im Feld Davon_geschaetzt_g nur den geschätzten Anteil.'))+hint(lx('Der K1 kann frühere Aufträge ohne Aufteilung nach Farbe liefern. Die App zieht diese Mengen nur durch deine Zuordnung ab. Ein Druckerwechsel oder eine Unterbrechung kann offene Mengen hinterlassen.'))+'</div>',foot:btn('costDialog',lx('Kostensätze'),'calculator','','manual')+btn('dismiss',lx('Fertig'),'','primary')})
}
function histMenu(v,b){
 const exportAction={jobs:'exportHistory',journal:'exportJournal',compare:'exportComparison'}[filters.tab]
 const open=offlineCount()
 menu(b,menuItem('offline',lx('Offline-Aufträge')+(open?' · '+open:''),'usb')+menuItem('receipts',lx('Übertragungen vergleichen'),'send')+menuItem(exportAction,lx('Auswahl als CSV'),'download')+menuItem('costDialog',lx('Kostensätze ändern'),'calculator','manual')+menuItem('dateRange',lx('Zeitraum festlegen'),'calendar')+menuItem(filters.tab==='jobs'?'statsHelp':'journalHelp',lx('Hinweise zu den Werten'),'info')+menuItem('resetHistoryView',lx('Filter zurücksetzen'),'rotate-ccw'))
}
export function registerHistory(){
 registerJournal({period:span,device:()=>filters.device,tab:()=>filters.tab,show:historyTab,refresh:update})
 use({history,historyTab,jobDetail,addJob,statsHelp,assignUsage,historyMenu:histMenu,dateRange:chooseRange,refreshHistory,exportHistory,
  resetHistoryView:()=>{resetJournal();Object.assign(filters,{range:'0',device:'',status:'',query:'',sort:'desc',page:0});history()},
  statMeasure:v=>{filters.measure=v;update()},
  statInterval:v=>{let [from,to]=v.split('|').map(Number);Object.assign(filters,{range:'custom',from,to,page:0});history()},
  jobPage:v=>{filters.page+=+v;update();$('.history-list').scrollIntoView({block:'start'})},
  jumpSpool:(v,b)=>{b.closest('dialog').close();call('spoolDetail',v)},
  navigateNow:(v,b)=>{b.closest('dialog').close();call('chooseDevice',v);call('navigate','devices')}
 },{
  historyRange:v=>{if(v==='custom')return chooseRange();filters.range=v;filters.page=0;update()},
  historyDevice:v=>{filters.device=v;filters.page=0;update()},
  historyStatus:v=>{filters.status=v;filters.page=0;update()},
  historySort:v=>{filters.sort=v;filters.page=0;update()}
 },{historyQuery:v=>{filters.query=v;filters.page=0;update()}})
 let pending=false
 for(const evt of ['historyLoaded','historyChange','stock'])on(evt,()=>{
  if(pending||S.view!=='history')return
  pending=true
  queueMicrotask(()=>{pending=false;update()})
 })
 on('backup-restored',()=>{resetJournal();Object.assign(filters,{query:'',device:'',status:'',page:0})})
}

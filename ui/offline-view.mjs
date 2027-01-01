import {h,ic,ib,btn,act,tag,opt,empty,chip,date,fmt,grams,money,hint,shortMat,shortProcess} from './base.mjs'
import {jobStates} from '../core/ledger.mjs'
import {hasRelay,usageLines} from '../core/relay-use.mjs'
import {offlineCandidates} from '../core/offline-records.mjs'
import {canCompleteOffline,mayUsePlan} from '../core/offline-usage.mjs'
import {copyStates,plannedCost,offlineTotals} from '../core/offline-report.mjs'

export const weight=n=>Number.isFinite(n)?fmt(n,3)+' g':'–'
export const cash=n=>Number.isFinite(n)?money(n):'–'
export const duration=seconds=>{
 if(!Number.isFinite(seconds)||seconds<=0)return '–'
 const s=Math.round(seconds),h=Math.floor(s/3600),m=Math.floor(s/60)%60
 return [h&&h+' h',m&&m+' min',s%60&&s%60+' s'].filter(Boolean).join(' ')
}
export const stack=(title,sub='',cls='')=>'<span class="of-stack '+cls+'"><b>'+h(title)+'</b>'+(sub?'<small>'+h(sub)+'</small>':'')+'</span>'
export const facts=rows=>'<div class="of-facts">'+rows.map(([k,v,s])=>
 '<div><small>'+h(k)+'</small><b>'+h(v)+'</b>'+(s?'<small>'+h(s)+'</small>':'')+'</div>').join('')+'</div>'
export const statusLabel=state=>tag(Object.hasOwn(jobStates,state)?jobStates[state]:'Unbekannt',
 state==='finished'?'good':['cancelled','failed','unfinished'].includes(state)?'bad':'warn')
const plural=(n,singular,multiple)=>fmt(n,0)+' '+(n===1?singular:multiple)
const title=r=>r.title&&r.title!=='Unbenannt'?r.title:r.filename
const subname=r=>title(r)===r.filename?(r.printer||r.profile||'Profil unbekannt'):r.filename
const detail=v=>number(v)?grams(v):'–'
const number=n=>Number.isFinite(n)&&n>0
export const days=[[0,'Alle Zeiten'],[7,'Letzte 7 Tage'],[30,'Letzte 30 Tage'],[90,'Letzte 90 Tage'],[365,'Letzte 365 Tage']]
const labels=[['','Alle Belege'],['open','Offen'],['printed','Mit Druck'],['unbooked','Verbrauch offen'],['estimated','Mit Schätzung'],['linked','Verknüpft'],['ignored','Zurückgestellt']]
export function toolbar(filters){
 const list=(key,caption,entries)=>'<select data-f="ofFilter" name="'+key+'" aria-label="'+caption+'">'+entries.map(([v,t])=>opt(v,t,filters[key])).join('')+'</select>'
 return '<div class="of-filters"><label class="search">'+ic('search',15)+
  '<input type="search" aria-label="Kopien durchsuchen" placeholder="Name, Filament, Notiz, Prüfsumme …" data-f="ofQuery" maxlength="160" value="'+h(filters.query)+'"></label>'+
  list('filter','Status',labels)+list('format','Format',[['','Alle Formate'],['code','G-Code'],['packet','Druckpaket']])+list('days','Kopierzeitraum',days)+'</div>'
}
export function emptyBook(media){
 return '<section class="of-empty"><div class="of-symbol">'+ic('usb',27)+'</div>'+
  '<h3>Deine erste Kopie auf USB oder Speicherkarte</h3><p>Berechne eine Platte und wähle „Auf Datenträger kopieren“. Hier erscheint der Beleg, sobald die gespeicherte Datei geprüft wurde.</p>'+
  '<div class="of-steps">'+[['layers','Platte slicen'],['file-check','Kopie prüfen'],['clipboard-check','Druck eintragen']].map(([icon,name])=>'<span>'+ic(icon,20)+h(name)+'</span>').join(ic('chevron-right',14))+'</div>'+
  '<small>Ein Kopierbeleg verbraucht kein Filament. Nach dem Druck kannst du das Ergebnis und die tatsächlich verwendeten Spulen ergänzen.</small>'+
  (media?btn('ofMedia','Auf Datenträger kopieren','usb','primary'):'')+'</section>'
}
function copyRow(t){
 const {r,prints:jobs,booked,status}=t
 const swatches=r.usage.slice(0,4).map(l=>l.color?chip(l.color,l.slot,'tiny'):'').join('')
 const file=stack(title(r),subname(r),'of-filename')
 const count=jobs.length&&status!=='check'?plural(jobs.length,'Druck','Drucke'):copyStates[status]
 return '<button type="button" class="of-row"'+act('ofDetail',r.id)+'>'+
  '<span class="of-identity"><i>'+ic(r.format==='packet'?'package':'file-code-2',19)+'</i>'+file+'</span>'+
  stack(date(r.at,true),r.printer||'Profil unbekannt')+
  '<span class="of-colors">'+swatches+(r.usage.length>4?'<small>+'+(r.usage.length-4)+'</small>':'')+'</span>'+
  stack(detail(r.grams),'Geplant')+
  '<span class="of-stack">'+tag(count,status==='printed'?'good':status==='ignored'?'':'warn')+
  '<small>'+h(t.hasOpen?'Verbrauch offen':booked?(t.estimate?'≈ ':'')+detail(booked)+' gebucht':r.lastCheck?.equal===false?'Datei abweichend':'')+'</small></span>'+
  ic('chevron-right',16)+'</button>'
}
export function listing(items,page,size){
 const totals=offlineTotals(items)
 const start=page*size,end=Math.min(items.length,start+size)
 if(!items.length)return empty('search-x','Keine passenden Belege','Ändere die Suche oder die Auswahl.',btn('ofReset','Alle anzeigen','rotate-ccw'))
 return facts([
  ['Kopien',fmt(totals.copies,0),fmt(totals.open,0)+' offen'],
  ['Drucke',fmt(totals.prints,0),totals.prints?fmt(totals.done,0)+' erfolgreich':'Noch kein Eintrag'],
  ['Filament gebucht',detail(totals.grams),totals.estimated?'Davon ≈ '+grams(totals.estimated):totals.partial?fmt(totals.partial,0)+' offen':'Ohne Schätzungen'],
  ['Materialkosten',totals.withCost?money(totals.costs):'–',totals.withCost?'Für '+plural(totals.withCost,'Druck','Drucke'):'Keine Buchung']
 ])+
 '<div class="of-copies">'+items.slice(start,end).map(copyRow).join('')+'</div>'+
 '<div class="line of-index"><small>'+fmt(start+1,0)+'–'+fmt(end,0)+' von '+plural(totals.copies,'Beleg','Belegen')+' · Neueste Kopien zuerst</small>'+
 (items.length>size?'<div class="row gap6">'+ib('ofPage','chevron-left','Vorherige Belege',-1,'',page<=0)+ib('ofPage','chevron-right','Weitere Belege',1,'',end>=items.length)+'</div>':'')+'</div>'
}

function proof(r){
 const check=r.lastCheck
 const valid=Number.isSafeInteger(check?.at)&&check.at>=1e11&&check.at<8640000000000000&&typeof check.equal==='boolean'
 const last=valid?'<p class="of-check '+(check.equal?'':'warn')+'">'+ic(check.equal?'file-check':'triangle-alert',15)+h('Nachprüfung · '+date(check.at,true)+' · '+
  (check.equal?'Ausgewählte Datei stimmte überein.':'Die nachträglich ausgewählte Datei wich ab.'))+'</p>':''
 return '<div class="of-proof"><div class="line"><span class="of-identity"><i>'+ic('file-check',21)+'</i>'+
  stack(r.filename,'Kopie geprüft · '+date(r.at,true)+' · '+fmt(r.bytes,0)+' Byte')+'</span>'+
  btn('ofProof','Datei prüfen','scan-line','small','','Eine Datei auswählen und mit dem Kopierbeleg vergleichen')+'</div>'+
  last+'<details><summary>Prüfsumme der Kopie</summary><code>SHA-256 · '+h(r.sha256)+'</code></details></div>'
}
function plan(r,spools){
 if(r.pellet)return '<div class="of-plan">'+hint('Granulat · Die Spulenverwaltung entfällt für diesen Druck.')+'</div>'
 const relay=hasRelay(r),lines=usageLines(r)
 const rows=lines.map(l=>{
  const s=spools.get(l.spool)
  const name=s?.name?(s.archived?'Archiviert · ':'')+s.name:l.spool?'Frühere Spule':'Spule offen'
  return '<div class="of-plan-row"><div class="of-identity">'+(l.color?chip(l.color,l.slot):ic('spool',18))+
   stack(l.source?'Schicht '+l.from+'–'+l.to:shortMat(l.material)||l.type||'Platz '+l.slot,name)+'</div><span>'+h(number(l.mm)?fmt(l.mm/1000,3)+' m':'–')+'</span>'+
   '<b>'+weight(l.grams)+'</b><span>'+cash(l.grams&&l.price!=null?l.grams*l.price/1000:null)+'</span></div>'
 }).join('')
 const detail=[r.process&&shortProcess(r.process),number(r.nozzle)&&'Düse '+fmt(r.nozzle,2)+' mm',
  number(r.layers)&&fmt(r.layers,0)+' Schichten',r.changes>0&&fmt(r.changes,0)+' Wechsel',r.tandem==='copy'?'Kopiermodus':r.tandem==='mirror'?'Spiegelmodus':''].filter(Boolean)
 if(relay)detail.push(r.relay.command+' · Platz '+r.relay.slot)
 return '<details class="of-plan"'+(lines.length<=4?' open':'')+'><summary>'+(relay?'Restrollen · '+lines.length+' Abschnitte':'Geplantes Material · '+plural(lines.length,'Platz','Plätze'))+'</summary>'+
  '<small>'+h(detail.join(' · '))+'</small>'+(rows?'<div class="of-plan-rows">'+rows+'</div>':'')+
  (relay?'<small>'+weight(r.grams)+' Druckbedarf · '+fmt(r.relay.reserve,2)+' % Reserve bleiben ungebucht. Einlegeverlust von '+weight(r.relay.prime)+' je Wechsel optional.</small>':'')+
  (r.checkChanges?hint('Handwechsel prüfen. Die Mengen je Rolle müssen einzeln angegeben werden.','info'):!mayUsePlan(r)?hint('Die Gesamtmenge lässt sich nicht eindeutig auf alle Plätze aufteilen. Erfasse den Verbrauch mit eigenen Messwerten.','info'):'')+
  '<small>Die Mengen und Materialpreise stammen aus der Planung beim Kopieren. Das ist noch keine Lagerbuchung.</small></details>'
}
function bookedRows(p,spools){
 const parts=p.lines.map(({entry:e,estimated})=>{
  const name=spools.get(e.spool)?.name||'Frühere Spule'
  const method=estimated?'Plan · geschätzt':e.input==='weigh'?'Waage · '+weight(e.before)+' → '+weight(e.after):
   e.input==='m'?'Länge · '+fmt(e.mm/1000,4)+' m':e.method==='auto'?'Live erfasst':'Manuell zugeordnet'
  return '<div class="of-charge"><div class="of-identity">'+(e.color?chip(e.color,e.section||e.slot||''):ic('spool',16))+stack(name,(e.section?'Schicht '+e.fromLayer+'–'+e.toLayer+' · ':'')+method+(e.extra?' inkl. '+weight(e.extra)+' bei Wechsel':''))+'</div>'+
   '<b>'+(estimated?'≈ ':'')+weight(e.grams)+'</b><span>'+cash(e.cost)+'</span></div>'
 })
 if(!parts.length)return ''
 return '<details class="of-bookings"><summary>'+plural(parts.length,'Buchung','Buchungen')+
  (p.estimated?' · davon ≈ '+weight(p.estimated):'')+'</summary>'+parts.join('')+'</details>'
}
function printed(inv,t,p,spools){
 const j=p.job
 const purpose=p.linked?'Verknüpft':j.deviceName||'Offline'
 const dateTime=date(+j.start,true)
 const usage=p.grams?(p.estimated?'≈ ':'')+weight(p.grams)+' · '+cash(p.cost):p.voided?'Buchung zurückgenommen':'Keine Buchung'
 return '<section class="of-print"><div class="line"><div class="of-identity">'+statusLabel(j.state)+
  stack(dateTime+(j.seconds>0?' · '+duration(j.seconds):''),[purpose,p.linked&&j.deviceName].filter(Boolean).join(' · '))+'</div>'+
  '<div class="row wrap">'+stack(usage,p.partial?'Verbrauch offen':'')+
  (t.status!=='check'&&canCompleteOffline(inv,j,t.r)?btn('ofComplete','Verbrauch nachtragen','spool','small',j.id):'')+
  btn('ofJob','Verlauf','history','small',j.id)+
  (p.linked?ib('ofUnlink','unlink','Verknüpfung aufheben',j.id,'tiny'):'')+'</div></div>'+
  (j.alias&&j.alias!==t.r.title?'<p>'+h(j.alias)+'</p>':'')+(j.note?'<p>'+h(j.note)+'</p>':'')+bookedRows(p,spools)+'</section>'
}
function matches(inv,t,index){
 const choices=offlineCandidates(inv,t.r,index)
 if(!choices.length)return ''
 const content=choices.map(({job:j,reason})=>
  '<div class="line"><div class="of-identity">'+statusLabel(j.state)+stack(j.deviceName||j.alias||'Druckauftrag',
   [date(j.start,true),j.seconds>0&&duration(j.seconds),reason].filter(Boolean).join(' · '))+'</div><div class="row gap6">'+
   btn('ofJob','Ansehen','history','small ghost',j.id)+(reason?'':btn('ofLink','Verknüpfen','link-2','small',j.id))+'</div></div>').join('')
 return '<details class="of-matches"'+(choices.some(t=>!t.reason)?' open':'')+'><summary>Mögliche Treffer im Verlauf · '+fmt(choices.length,0)+'</summary>'+
  '<p>Der Dateiname passt. Prüfe Gerät und Zeitpunkt vor dem Verknüpfen. Ein Treffer erzeugt weder einen zweiten Druck noch eine weitere Buchung.</p>'+
  '<div class="of-scroll">'+content+'</div></details>'
}
function conflicts(r,index){
 const broken=new Map(r.links.filter(l=>index.owners.get(l.job)!==r.id).map(l=>[l.job,l.at]))
 if(!broken.size)return hint('Auftragskennungen im Verlauf prüfen. Bei mehrfach vorhandenen Kennungen bitte die Sicherung prüfen.','triangle-alert','warn')
 return '<div class="of-related">'+[...broken].map(([job,at])=>{
  const problem=index.jobs.has(job)?'Druck nicht eindeutig':'Druck fehlt im Verlauf'
  return '<div class="line">'+stack(problem,'Verknüpft · '+date(at,true))+btn('ofUnlink','Verknüpfung aufheben','unlink','small',job)+'</div>'
 }).join('')+'</div>'
}
export function details(inv,t,index){
 const {r,prints,status}=t,spools=new Map(inv.spools.map(s=>[s.id,s]))
 const warnings=[]
 if(t.similar)warnings.push('Dieselbe Prüfsumme steht auf '+plural(t.similar,'weiterem Beleg','weiteren Belegen')+'. Jeden Druck nur einmal erfassen.')
 if(status==='check')warnings.push('Eine Verknüpfung fehlt oder kommt mehrfach vor. Prüfe die vorhandenen Einträge vor einer weiteren Erfassung.')
 if(status==='ignored')warnings.push('Diese Kopie ist zurückgestellt. Du kannst sie zum Erfassen wieder öffnen.')
 const heading='<div class="line of-heading"><h3>'+h(title(r))+'</h3>'+tag(copyStates[status],status==='printed'?'good':status==='open'?'warn':'')+'</div>'
 const planned=facts([['Zeit je Druck · Plan',duration(r.seconds)],['Material · Plan',weight(r.grams)],
  ['Materialkosten · Plan',cash(plannedCost(r))],['Bisher gebucht',t.booked?(t.estimate?'≈ ':'')+weight(t.booked):'–']])
 const summary=prints.length?'<div class="of-prints">'+prints.map(p=>printed(inv,t,p,spools)).join('')+'</div>':
  '<div class="of-wait">'+ic('printer',19)+'<div><b>Noch kein Druck eingetragen</b><p>Erfasse das Ergebnis erst nach dem Druck. Du kannst den Verbrauch später ergänzen.</p></div></div>'
 const notes='<div class="of-notes"><div class="line"><h3>Notiz zur Kopie</h3>'+btn('ofNote',r.note?'Ändern':'Ergänzen','pencil','small ghost')+'</div>'+
  (r.note?'<p>'+h(r.note)+'</p>':'')+'</div>'
 return heading+proof(r)+planned+warnings.map(w=>hint(w,'info','warn')).join('')+plan(r,spools)+
  (status==='check'?conflicts(r,index):status==='ignored'?'':matches(inv,t,index))+
  '<div class="line of-heading"><h3>Drucke · '+prints.length+'</h3><small>'+h(t.cost!=null?'Materialkosten · '+money(t.cost):'')+'</small></div>'+summary+notes
}
export function detailsFoot(t,standalone){
 const back=standalone?btn('ofAll','Alle Belege','arrow-left','ghost'):btn('dismiss','Zurück','arrow-left','ghost')
 const restore=t.status==='ignored'
 const ignore=!t.prints.length&&t.status!=='check'?btn('ofIgnore',restore?'Wieder öffnen':'Zurückstellen',restore?'archive-restore':'archive',restore?'primary':''):''
 const add=!restore&&t.status!=='check'?btn('ofPrint',t.prints.length?'Weiteren Druck erfassen':'Druck erfassen','plus','primary'):''
 return back+'<span class="grow"></span>'+ignore+add
}

import {S,h,ic,chip,field,opt,fmt,grams,date,modal,confirmFoot,uid,$,toast,err,hint,pad} from './base.mjs'
import {localISO} from '../core/stats.mjs'
import {lockedSpools} from '../core/stocktake.mjs'
import {hasRelay,usageLines} from '../core/relay-use.mjs'
import {offlineReceipt} from '../core/offline-records.mjs'
import {offlineAmount,offlineMethods,offlinePrinters,mayUsePlan,canCompleteOffline,sameStock,storageLink,identifiable,
 countedSince,previewOfflinePrint,postOfflinePrint,transferForSplit,previewTransferUsage,postTransferUsage} from '../core/offline-usage.mjs'
import {stack,weight,cash,duration,facts,statusLabel} from './offline-view.mjs'

const dt=t=>{
 const d=new Date(t)
 return localISO(t)+'T'+pad(d.getHours())+':'+pad(d.getMinutes())+':'+pad(d.getSeconds())
}
function localDate(s){
 const t=+new Date(s)
 if(!Number.isFinite(t)||dt(t)!==(s.length===16?s+':00':s))throw Error('Datum und lokale Uhrzeit prüfen.')
 return t
}
const durInputs=[['hours','Stunden',5000],['minutes','Minuten',59],['seconds','Sekunden',59]]
const elapsed=f=>durInputs.reduce((v,[key,,max],i)=>{
 const s=f.get(key)
 if(s&&!/^\d+$/.test(s)||+s>max)throw Error('Druckdauer prüfen.')
 return v+(+s||0)*[3600,60,1][i]
},0)
const ensureInventory=inv=>{if(S.inventory!==inv)throw Error('Daten wurden gewechselt. Kopierbeleg erneut öffnen.')}
const tick=(name,text)=>'<label class="of-accept"><input type="checkbox" required name="'+name+'"><span>'+h(text)+'</span></label>'
const option=(name,label,detail,checked=false)=>'<label class="of-option"><input name="how" type="radio" value="'+name+'"'+(checked?' checked':'')+'>'+stack(label,detail)+'</label>'

function printBody(inv,r){
 const names=offlinePrinters(inv,r,S.devices)
 const current=S.view==='devices'&&S.currentDevice?.type==='storage'?'storage@'+S.currentDevice.id:'profile'
 const namesHTML=names.map(t=>opt(t.value,t.name+' · '+t.from,current)).join('')+opt('custom','Eigener Name …')
 const durations=durInputs.map(([key,title,max])=>field(title,'<input name="'+key+'" type="number" placeholder="–" min="0" max="'+max+'" step="1">')).join('')
 const outcomes=[['','Ergebnis wählen'],['finished','Erfolgreich'],['failed','Fehlgeschlagen'],['cancelled','Abgebrochen'],['unfinished','Unvollständig']]
 const alias=r.title==='Unbenannt'?'':r.title
 const stock=!r.pellet&&inv.spools.some(s=>!s.archived)
 return '<div class="of-band"><div class="of-identity">'+ic('usb',20)+stack(r.filename,'Kopie · '+date(r.at,true))+'</div>'+
  stack('Plan · '+duration(r.seconds)+' · '+weight(r.grams),'Tatsächliche Angaben unten eintragen')+'</div>'+
  '<div class="of-pair">'+field('Ergebnis','<select name="state" required>'+outcomes.map(([k,label])=>opt(k,label)).join('')+'</select>')+
  field('Drucker im Verlauf','<select name="printer">'+namesHTML+'</select>')+'</div>'+
  '<small data-printer-info></small>'+
  '<div data-custom hidden>'+field('Name des Offline-Druckers','<input maxlength="120" name="custom" placeholder="z. B. Werkstatt links">','Der Name bleibt für weitere Drucke dieses Profils verfügbar. Es wird keine Verbindung angelegt.')+'</div>'+
  '<div class="of-pair of-clock">'+field('Tatsächlicher Beginn','<input type="datetime-local" name="start" min="'+dt(r.at-90000)+'" step="1" required>')+
  '<div class="of-duration">'+durations+'</div></div>'+
  '<div class="line of-time-help"><small>Unbekannte Dauer frei lassen. Bei bekanntem Ende kannst du den Beginn aus der Dauer berechnen.</small>'+
  '<button class="btn small" type="button" data-now>'+ic('clock-check',15)+'Jetzt beendet</button></div>'+
  '<details><summary>Bezeichnung und Notizen zum Druck</summary><div class="of-pair">'+
  field('Anzeigename','<input name="alias" maxlength="160" placeholder="'+h(r.filename)+'" value="'+h(alias.slice(0,160))+'">')+
  field('Notiz','<textarea name="note" rows="2" maxlength="1500"></textarea>')+'</div></details>'+
  '<div class="of-pair of-decision">'+option('later','Nur den Druck erfassen','Verbrauch später ergänzen. Das Lager bleibt unverändert.',true)+
  (r.pellet?'<p>Granulat · Dieser Druck wird ohne Spulenbuchung erfasst.</p>':stock?option('charge',hasRelay(r)?'Restrollen eintragen':'Mengen eintragen',hasRelay(r)?r.relay.steps.length+' Abschnitte einzeln prüfen oder wiegen.':'Für jede Spule selbst wiegen, Menge angeben oder Schätzung prüfen.'):
   '<p>Es gibt keine aktive Spule. Lege sie im Filamentlager an und trage die Mengen später nach.</p>')+'</div>'
}

export function printForm(inv,id,done){
 const r=offlineReceipt(inv,id),key=uid()
 const d=modal({title:'Offline-Druck erfassen',subtitle:'Ein Eintrag pro tatsächlichem Druck',icon:'clipboard-plus',width:742,
  cls:'of-dialog of-editor',body:printBody(inv,r),foot:confirmFoot('Weiter','arrow-right'),submit:f=>{
   ensureInventory(inv)
   const input={key,printer:f.get('printer'),custom:f.get('custom'),start:localDate(f.get('start')),seconds:elapsed(f),
    state:f.get('state'),alias:f.get('alias'),note:f.get('note'),stock:false}
   const draft=previewOfflinePrint(inv,id,input,{devices:S.devices})
   const commit=result=>{if(d.open)d.close();done(result)}
   if(f.get('how')==='charge')stockForm(inv,id,input,commit)
   else reviewForm(inv,draft,commit)
   return false
  }})
 const printer=$('[name=printer]',d)
 printer.onchange=()=>{
  const custom=printer.value==='custom'
  $('[data-printer-info]',d).textContent=printer.value.startsWith('storage@')?
   'Die manuell zugeordneten Plätze dieses Druckers werden im nächsten Schritt geprüft.':
   'Dieser Eintrag gehört im Verlauf zu einer eigenen Offline-Gruppe. Es wird keine Verbindung zum Drucker hergestellt.'
  $('[data-custom]',d).hidden=!custom
  $('[name=custom]',d).required=custom
  if(custom)$('[name=custom]',d).focus()
 }
 printer.onchange()
 $('[data-now]',d).onclick=()=>{
  try{
   const seconds=elapsed(new FormData($('form',d)))
   if(seconds<1)throw Error('Zuerst die tatsächliche Dauer eingeben.')
   const start=Date.now()-seconds*1000
   if(start<r.at-90000)throw Error('Der errechnete Beginn liegt vor der Kopie. Dauer prüfen.')
   $('[name=start]',d).value=dt(start)
  }catch(e){toast(err(e),'error')}
 }
}

function decimal(name,label,unit){
 return field(label,'<span class="number"><input type="text" inputmode="decimal" autocomplete="off" name="'+name+
  '" placeholder="–" maxlength="16"><em>'+unit+'</em></span>')
}
function inputs(i,mode,line){
 if(mode==='g'||mode==='m')return decimal('qty'+i,'Verbraucht',mode)
 if(mode==='weigh')return '<div class="of-pair">'+decimal('before'+i,'Brutto vorher','g')+decimal('after'+i,'Brutto nachher','g')+'</div>'
 if(mode==='skip')return '<small>Dieser Platz erhält keine eigene Buchung.</small>'
 return stack('≈ '+weight(line?.grams),'Plangewicht dieser Kopie','of-plan-value')
}
const searchKey=s=>String(s||'').trim().toLocaleLowerCase('de-DE')
function spoolOptions(choices,query,pick){
 const terms=searchKey(query).split(/\s+/).filter(Boolean)
 const found=choices.filter(v=>terms.every(w=>v.terms.includes(w)))
 const list=found.slice(0,60)
 const chosen=pick&&choices.find(v=>v.s.id===pick)
 if(chosen&&!list.includes(chosen))list.unshift(chosen)
 const label=found.length>60?'Erste 60 Treffer · Suche eingrenzen':found.length?'Spule wählen':'Kein Treffer'
 return opt('',label,pick)+list.map(({s,busy})=>{
  const caption=[s.name,s.code,s.type,grams(s.remaining),busy&&'In Benutzung'].filter(Boolean).join(' · ')
  const line=opt(s.id,caption,pick)
  return busy?line.replace('<option ','<option disabled '):line
 }).join('')
}
function warnings(v){
 const notes=[]
 if(v.mismatch)notes.push('Die gewählte Spule weicht von der Planung ab.')
 if(v.changedLink)notes.push('Der heutige Platz ist anders belegt oder wurde erst nach Druckbeginn zugeordnet.')
 if(v.densityGap)notes.push('Dichte der Spule '+fmt(v.density,3)+' g/cm³, geplant '+fmt(v.densityGap,3)+' g/cm³.')
 if(Math.abs(v.scaleGap||0)>.1)
  notes.push('Gewogenes Netto nach dem Druck '+weight(v.after-v.tare)+'. Die Buchung lässt '+weight(v.balance)+' im Lager. Nur die Differenz der Wägungen zählt.')
 if(v.counted)notes.push('Bestand am '+date(v.counted,true)+' erfasst oder korrigiert. Prüfe, ob der Verbrauch darin schon enthalten ist.')
 return notes.length?'<small class="of-warn">'+h(notes.join(' '))+'</small>':''
}
function showCharge(value){
 const mark=value.estimated?'≈ ':''
 return '<div class="line">'+
  '<span class="of-identity">'+chip(value.color)+stack(mark+weight(value.grams)+' · '+cash(value.cost),value.name)+'</span>'+
  '<span class="of-balance">'+weight(value.remaining)+ic('arrow-right',14)+'<b>'+weight(value.balance)+'</b></span></div>'+
  warnings(value)
}
function addStockForm(form,row){
 const {index:i,line,choices,selected,allowed}=row
 const methods=Object.entries(offlineMethods).filter(([k])=>k==='plan'?line&&allowed:k!=='skip'||line)
 const name=line?.source?'Abschnitt '+line.slot+' · Schicht '+line.from+'–'+line.to:line?'Platz '+line.slot+' · '+(line.type||line.material||'Filament'):'Weitere Spule'
 const sub=line?.source?'Platz '+line.source+' · '+weight(line.part)+' Druck'+(line.extra?' · '+weight(line.extra)+' bei Wechsel':'')+(row.notice?' · '+row.notice:''):line?'Plan · '+weight(line.grams)+(row.assignment?' · Heute zugeordnet · '+row.assignment.name+
  (row.newer?' (erst nach Druckbeginn)':''):'')+(row.notice?' · '+row.notice:''):'Zum Beispiel nach einem Rollenwechsel'
 const head='<div class="line"><div class="of-identity">'+(line?.color?chip(line.color,line.slot):ic('spool',18))+stack(name,sub)+'</div>'+
  (line?'':'<button type="button" class="btn small ghost" data-remove>'+ic('x',15)+'Entfernen</button>')+'</div>'
 const spool=field('Spule suchen','<input type="search" maxlength="100" placeholder="Name, Charge oder Code" data-search>')+
  field('Verwendete Spule','<select name="spool'+i+'">'+spoolOptions(choices,'',selected)+'</select>')
 const mode=field('Messart','<select name="mode'+i+'">'+methods.map(([v,label])=>opt(v,label,'g')).join('')+'</select>')
 const d=document.createElement('section')
 d.className='of-slot'
 d.innerHTML=head+'<div class="of-choose">'+spool+'</div><div class="of-measure">'+mode+
  '<div data-amount>'+inputs(i,'g',line)+'</div></div><div class="of-change" aria-live="polite"></div>'
 form.appendChild(d)
 row.element=d
 const search=$('[data-search]',d),choose=$('[name=spool'+i+']',d),method=$('[name=mode'+i+']',d)
 search.oninput=()=>{choose.innerHTML=spoolOptions(choices,search.value,choose.value)}
 row.method=method
 row.read=()=>({slot:line?.slot||0,spool:choose.value,mode:method.value,amount:$('[name=qty'+i+']',d)?.value||'',
  before:$('[name=before'+i+']',d)?.value||'',after:$('[name=after'+i+']',d)?.value||''})
 row.show=()=>{
  const skipped=method.value==='skip'
  $('.of-choose',d).hidden=skipped
  $('[data-amount]',d).innerHTML=inputs(i,method.value,line)
 }
 method.onchange=row.show
}

export function stockForm(inv,id,input,done,network=false){
 const job=input.job&&inv.jobs.find(j=>j.id===input.job)
 const r=network?transferForSplit(inv,job):offlineReceipt(inv,id)
 if(!r||(!network&&input.job&&!canCompleteOffline(inv,job,r)))throw Error('Diesen Verbrauch im Verlauf prüfen.')
 if(r.pellet)throw Error('Granulat lässt sich keiner Spule zuordnen.')
 const state=job?.state||input.state,plan=mayUsePlan(r)&&state==='finished'&&r.usage.some(identifiable)
 const relay=hasRelay(r),lines=usageLines(r)
 const extra=relay&&plan&&r.relay.prime>0?r.relay.prime*(lines.length-1):0
 const busy=lockedSpools(inv,S.devices),spools=inv.spools.filter(s=>!s.archived)
 if(!spools.length)throw Error('Vor dem Nachtrag eine Spule im Filamentlager anlegen.')
 const choices=spools.map(s=>({s,busy:busy.has(s.id),terms:searchKey([s.name,s.type,s.color,s.brand,s.code,s.location,s.lot].join(' '))}))
 const rows=new Map(),initial=new Set()
 let sequence=0
 const callout=r.checkChanges?'Diese Datei enthält Pausen oder einen geänderten Wechselplan. Trage die Messwerte für jede tatsächlich verwendete Spule ein.':relay&&plan?'Der Wechselplan teilt den Druckbedarf auf die Rollen auf. Die Sicherheitsreserve bleibt im Lager. Die Einlegemenge kannst du für Schätzungen zusätzlich berücksichtigen.':plan?'Plangewichte sind Schätzungen. Du entscheidest pro Spule, welche Mengen du übernimmst.':
  state!=='finished'?'Bei einem unvollständigen Druck bleibt die Schätzung der ganzen Platte gesperrt. Wähle für unbenutzte Plätze „Nicht verwendet“.':
  'Plangewichte oder Materialdaten sind unvollständig. Trage die tatsächlich verwendeten Mengen ein.'
 const d=modal({title:job?'Verbrauch nachtragen':'Verwendete Spulen',icon:'spool',subtitle:r.filename,width:810,cls:'of-dialog of-stock',
  body:'<div class="line"><h3>'+(relay?'Restrollen · '+lines.length+' Abschnitte':'Verbrauch je Spule')+'</h3>'+(plan?'<button type="button" class="btn small" data-plan>'+ic('file-input',16)+'Plangewichte einsetzen</button>':'')+'</div>'+
   '<p>'+h(callout)+'</p>'+
   (extra?'<label class="of-accept of-prime"><input type="checkbox" data-prime><span>Einlegeverlust mitschätzen · '+weight(r.relay.prime)+' je Wechsel · maximal '+weight(extra)+'</span></label>':'')+
   '<div class="of-slots"></div>'+
   '<div class="line of-add"><button type="button" class="btn small" data-add>'+ic('plus',15)+'Weitere Spule</button><small>Jede verwendete Rolle nur einmal aufführen.</small></div>'+
   '<details><summary>Wie wird eine Wägung gebucht?</summary><p>Wiege dieselbe Spule vor und nach diesem Druck mit identischer Ausstattung. Nur die Gewichtsdifferenz zählt. Veränderte Lagerbestände separat per Inventur korrigieren. Halte die verbrauchte Menge für einen Auftrag fest, bevor du die Spule erneut nutzt.</p></details>',
  foot:'<span class="of-tally grow" aria-live="polite"></span>'+confirmFoot('Buchung prüfen','clipboard-check'),submit:()=>{
   ensureInventory(inv)
   const values=Array.from(rows.values(),r=>r.read())
   const preview=network?previewTransferUsage:previewOfflinePrint
   const review=preview(inv,id,{...input,stock:true,rows:values,withPrime:!!$('[data-prime]',d)?.checked},{devices:S.devices})
   reviewForm(inv,review,result=>{if(d.open)d.close();done(result)})
   return false
  }})
 const inner=$('.of-slots',d)
 function add(line){
  if(rows.size>=96)throw Error('Bis zu 96 Spulen in einem Druck erfassen.')
  const device=job?.device||(input.printer?.startsWith('storage@')?input.printer.slice(8):'')
  const assignment=line?.source?null:storageLink(inv,r,device,line?.slot,S.devices)
  const newer=assignment&&!(assignment.since<=(job?.start||input.start))
  const pinned=assignment?(newer?null:assignment.spool):line?.spool
  const index=sequence++,ordered=choices.map(item=>({...item,rank:item.busy?3:sameStock(item.s,line)?item.s.id===pinned?0:1:2}))
   .sort((a,b)=>a.rank-b.rank||a.s.name.localeCompare(b.s.name,'de'))
  const best=ordered[0]
  const selected=best?.rank===0&&!initial.has(best.s.id)?best.s.id:''
  const notice=line&&!identifiable(line)?'Materialdaten unvollständig':!pinned||selected?'':busy.has(pinned)?'Spule in Benutzung':
   initial.has(pinned)?'Spule schon ausgewählt':choices.some(v=>v.s.id===pinned)?'Spulendaten weichen ab':'Spule nicht verfügbar'
  if(selected)initial.add(selected)
  const row={index,line,selected,choices:ordered,allowed:plan&&identifiable(line),assignment,newer,notice}
  rows.set(index,row)
  addStockForm(inner,row)
  const remove=$('[data-remove]',row.element)
  if(remove)remove.onclick=()=>{row.element.remove();rows.delete(index);refresh()}
  return row
 }
 const start=job?.start||input.start,counts=countedSince(inv,start)
 function refresh(){
  let grams=0,cost=0,ready=0,changed=false
  const seen=new Set()
  for(const row of rows.values()){
   const v=row.read(),msg=$('.of-change',row.element)
   if(v.amount||v.mode!=='g'||!row.line)changed=true
   if(v.mode==='skip'){msg.innerHTML='';ready++;continue}
   if(!v.spool||v.mode!=='plan'&&!v.amount&&!(v.before&&v.after)){msg.innerHTML='';continue}
   try{
    if(seen.has(v.spool))throw Error('Diese Spule ist schon eingetragen.')
    seen.add(v.spool)
    const s=spools.find(s=>s.id===v.spool)
    const value=offlineAmount(s,v,row.line,{state,plan})
    value.counted=counts.get(s.id)
    if(row.assignment)value.changedLink=row.assignment.spool!==s.id||row.newer
    grams+=value.grams;cost+=value.cost;ready++
    msg.innerHTML=showCharge(value)
   }catch(e){msg.innerHTML='<small class="of-warn">'+h(err(e))+'</small>'}
  }
  const insert=$('[data-plan]',d)
  if(insert)insert.disabled=changed
  $('.of-tally',d).textContent=ready+' / '+rows.size+' geprüft'+(grams?' · '+weight(grams)+' · '+cash(cost):'')
 }
 if(lines.length)for(const l of lines)add(l)
 else add(null)
 refresh()
 inner.oninput=e=>{if(!e.target.matches('select,[data-search]'))refresh()}
 inner.onchange=e=>{if(!e.target.matches('[data-search]'))refresh()}
 $('[data-add]',d).onclick=()=>{
  try{const row=add(null);refresh();$('[data-search]',row.element).focus()}
  catch(e){toast(err(e),'error')}
 }
 const primeControl=$('[data-prime]',d)
 if(primeControl)primeControl.onchange=()=>{
  const next=usageLines(r,primeControl.checked)
  for(const row of rows.values())if(row.line?.source){
   Object.assign(row.line,next[row.line.slot-1])
   if(row.method.value==='plan')row.show()
  }
  refresh()
 }
 if(plan)$('[data-plan]',d).onclick=()=>{
  for(const row of rows.values()){if(row.allowed){row.method.value='plan';row.show()}}
  refresh()
 }
}

function reviewBody(review){
 const {draft:j,charges,skipped,confirm,matches,previous}=review
 const table=charges.map(v=>'<div class="of-confirm-line"><div class="of-identity">'+chip(v.color,v.slot||'')+
  stack(v.name,(v.section?'Schicht '+v.from+'–'+v.to+' · ':'')+(v.mode==='weigh'?weight(v.before)+' → '+weight(v.after):v.mode==='m'?fmt(v.mm/1000,4)+' m':offlineMethods[v.mode])+(v.extra?' inkl. '+weight(v.extra)+' zusätzlich':''))+'</div>'+
  '<b>'+(v.estimated?'≈ ':'')+weight(v.grams)+'</b><span>'+cash(v.cost)+'</span>'+
  '<span class="of-balance">'+weight(v.remaining)+ic('arrow-right',14)+'<b>'+weight(v.balance)+'</b></span>'+warnings(v)+'</div>').join('')
 const recent=[...matches,...previous].sort((a,b)=>b.start-a.start).slice(0,3).map(m=>date(m.start,true)+(m.deviceName?' · '+m.deviceName:''))
 const duplicate=confirm.separate?'<div class="of-related"><b>Weitere Einträge prüfen</b><p>'+h([
  previous.length&&(previous.length===1?'1 früherer Druck zu diesem Beleg':previous.length+' frühere Drucke zu diesem Beleg'),
  matches.length&&(matches.length===1?'1 möglicher Treffer':matches.length+' mögliche Treffer')+' mit passendem Dateinamen oder gleicher Prüfsumme'
 ].filter(Boolean).join(' · '))+'</p>'+recent.map(s=>'<p>'+h(s)+'</p>').join('')+'</div>':''
 const consent=tick('actual',review.edit?'Ich ordne die Mengen dem angezeigten Druck zu.':'Dieser Druck hat tatsächlich stattgefunden.')+
  (confirm.source?tick('source','Drucker, Datei und eingelegte Rollen stimmen mit diesem Auftrag überein. Ich habe den Verbrauch noch nicht an anderer Stelle erfasst.'):'')+
  (confirm.plan?tick('plan','Ich möchte '+weight(review.estimated)+' ausdrücklich als Schätzung vom Lager abbuchen.'):'')+
  (confirm.different?tick('different','Ich habe die von der Planung oder der Wägung abweichenden Spulendaten geprüft.'):'')+
  (confirm.counted?tick('counted','Der Verbrauch wurde bei der späteren Bestandserfassung noch nicht berücksichtigt.'):'')+
  (confirm.proof?tick('proof','Die zuletzt geprüfte Datei wich ab. Ich habe kontrolliert, dass dieser Beleg zum Druck gehört.'):'')+
  (confirm.separate?tick('separate','Dieser Druck und sein Verbrauch wurden nicht bereits an anderer Stelle erfasst.'):'')
 return '<div class="line"><div class="of-identity">'+statusLabel(j.state)+stack(j.alias||j.file,j.deviceName)+'</div>'+stack(date(j.start,true),'Dauer · '+duration(j.seconds))+'</div>'+
  (charges.length?facts([['Eigenangabe',weight(review.measured)],['Schätzung',weight(review.estimated)],['Abbuchung',weight(review.grams)],['Materialkosten',cash(review.cost)]])+
   (review.transfer?hint('Der gespeicherte Auftrag wird ergänzt. '+(review.recorded?'Gerätemeldung '+fmt(review.recorded/1000,3)+' m. ':'')+'Im Verlauf gelten die hier eingetragenen '+fmt(review.mm/1000,3)+' m.'):'')+
   '<div class="of-confirm-stock">'+table+'</div>'+
   (skipped.length?'<small>Ohne eigene Buchung · '+(charges.some(v=>v.section)?'Abschnitt ':'Platz ')+skipped.join(', ')+'</small>':'')+
   hint('Die Buchung verringert den heutigen Bestand. Für eine spätere Korrektur lässt sie sich bei der jeweiligen Spule zurücknehmen.'):
   hint('Der Eintrag erscheint im Verlauf. Das Filamentlager bleibt unverändert. Du kannst den Verbrauch später ergänzen.'))+
  duplicate+'<div class="of-consent">'+consent+'</div>'
}
function reviewForm(inv,review,done){
 modal({title:review.edit?'Nachtrag prüfen':'Druck prüfen',subtitle:'Lokaler Eintrag · Kein Druckauftrag an ein Gerät',
  width:770,icon:'clipboard-check',cls:'of-dialog of-review',body:reviewBody(review),
  foot:confirmFoot(review.edit?'Verbrauch buchen':review.charges.length?'Druck und Verbrauch speichern':'Druck speichern','check'),
  submit:(f,d)=>{
   ensureInventory(inv)
   const accepted=Object.fromEntries(['actual',...Object.keys(review.confirm)].map(k=>[k,f.has(k)]))
   const post=review.transfer?postTransferUsage:postOfflinePrint
   const result=post(inv,review,accepted,{devices:S.devices})
   d.close('ok');done(result)
  }})
}

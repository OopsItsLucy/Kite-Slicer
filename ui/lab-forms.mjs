import {h,ic,ib,btn,field,hint,tag,fmt,money,shortMat,date,time,grams,numberInput} from './base.mjs'
import {miniature} from './miniature.mjs'
import {labKinds} from '../core/lab-plan.mjs'
import {labFindings,labScopes,labSignals,labResultHint,labUsage} from '../core/lab-log.mjs'
import {labIcons,labFacts,labPair,labValue,labNumber,labSelect,labDossier} from './lab-panel.mjs'

const change=x=>x?(x>0?'+':'')+fmt(x,2)+' %':'Referenz'
const size=n=>n==null?'–':grams(n)
const span=n=>n==null?'–':n>=60&&n<3600?time(n)+' '+Math.round(n)%60+' s':time(n)
const controls=(k,title,rows,selected)=>field(title,labSelect(k,rows,selected))
const choices=(values,unit='')=>values.map(n=>[n,fmt(n,2)+unit])
const facts=(p,report)=>labFacts([['Ausgangswert',labValue(p,p.base)],['Testplatten',report.plates??(p.kind==='purge'?p.count:1)],
 ['Material geschätzt',size(report.grams)],['Dauer geschätzt',span(report.seconds)]])
const warnings=list=>list.map(x=>hint(x,'triangle-alert','warn')).join('')
const guide={
 flow:'Die Kerben vorne zeigen die Nummer. Nach dem Abkühlen die Mitte bei seitlichem Licht prüfen. Gesucht ist eine geschlossene, ebene Fläche ohne Lücken oder Wülste.',
 bridge:'Die Kerben auf dem breiten Fuß zeigen die Nummer. Die Unterseite quer zur Lücke vergleichen. Optional den größten Durchhang gegenüber einer geraden Bezugslinie messen.',
 purge:'Jede Probe beim Abnehmen beschriften. Auf der flachen Hälfte liegt eine Schicht der Zielfarbe, gegenüber vier. Farbschleier und Lücken prüfen. Bei durchscheinenden Sorten kann die Grundfarbe sichtbar bleiben.'
}
function explanation(p){
 const c=p.conditions
 if(p.kind==='flow')return 'Ausgangsfluss × relative Stufe. Die Objektwerte enthalten den Prozessfaktor '+fmt(p.scale,5)+'. Deckflächenfaktor '+fmt(+c.top_solid_infill_flow_ratio,5)+' bleibt erhalten.'
 if(p.kind==='bridge')return 'Außenbrücken über '+p.span+' mm. Brückentempo '+labNumber(c.bridge_speed,'mm/s')+' und die Einstellung für dicke Brücken ('+(c.thick_bridges==='1'?'ein':'aus')+') bleiben erhalten.'
 return 'Platz '+p.slot+' → '+p.target+' · Matrixwert × Prozessfaktor '+fmt(p.scale,3)+' ergibt die Sollmenge. Jede Stufe erhält einen eigenen Probeschnitt. Die Gegenrichtung bleibt erhalten.'
}
function overview(p){
 return '<div class="ml-overview">'+labPair(p)+'<small>'+h(p.from.spoolName||'Ohne verknüpfte Spule')+(p.to?' → '+h(p.to.spoolName||'ohne Spule'):'')+'</small></div>'
}
export function planBody(ctx,input){
 const {kind,slot,count,step,target,span}=input,cfg=labKinds[kind]
 const fields=[controls('count','Stufen',choices(cfg.counts),count),controls('step','Schritt zur Referenz',choices(cfg.steps,' %'),step)]
 if(kind==='bridge')fields.push(controls('span','Freie Strecke',choices([12,18,24,30,36],' mm'),span))
 if(kind==='purge'){
  const others=ctx.materials.filter(t=>t.card.slot!==slot).map(({card:t})=>[t.slot,'Platz '+t.slot+' · '+shortMat(t.material)+' · '+t.color])
  fields.unshift(controls('target','Zielfarbe',others.length?others:[['','Kein Zielplatz']],target))
 }
 return '<div class="ml-form-grid">'+fields.join('')+'</div><div class="ml-live" aria-live="polite"></div>'+
 '<small>Die Prüfung rechnet lokal. Sie startet keinen Druck und verändert weder das Projekt noch den Bestand.</small>'
}
export function plannedView(p,result){
 let visual=''
 try{
  const parts=result.parts.map((a,i)=>({points:a.points,color:p.to&&i===1?p.to.color:p.from.color}))
  const url=miniature(parts,{width:920,height:222,direction:p.kind==='bridge'?[.21,-1,.43]:[.22,-1,1.05],layer:+p.conditions.layer_height,margin:1.21,edge:true})
  visual='<img src="'+url+'" alt="Geometrie der Reihe">'
 }catch{visual=ic(labIcons[p.kind],45)}
 const stages=p.rows.map(r=>'<div class="'+(!r.change?'ml-reference':'')+'"><small>'+r.n+' · '+change(r.change)+'</small><b>'+
  labValue(p,r.value)+'</b>'+(p.kind==='purge'?'<small>Soll '+labNumber(r.setting,'mm³',3)+'</small>':'')+'</div>').join('')
 return overview(p)+'<div class="ml-specimen">'+visual+'</div><div class="ml-steps">'+stages+'</div><p>'+h(explanation(p))+'</p>'+
 '<details><summary>Testaufbau und Auswertung</summary><p>'+h(guide[p.kind])+'</p><p>Aktiver Prozess mit zwei Wänden, vier Deckschichten, drei Bodenschichten, 30 % Füllung und gleichgerichteten Deckbahnen. Stützen, Brim, Glätten und automatische Überhangkorrektur sind ausgeschaltet.'+
 (p.kind==='purge'?' Spülen in Stützen und Füllung ist deaktiviert.':'')+'</p></details>'
}

function proofTable(r,report,blocked){
 const p=r.plan,purge=p.kind==='purge',bridge=p.kind==='bridge'
 const [title,unit]=labSignals[report.key]
 const rows=p.rows.map((v,i)=>{
  const o=r.review?.observations[i],selected=v.n===r.review?.selected
  const val=report.values[i],page=r.pages[purge?i:0]
  const state=o?.state?labFindings[p.kind][o.state]:'–'
  const detail=o?.measure!=null?bridge?labNumber(o.measure,'mm')+' Durchhang':fmt(o.measure)+' von 5 Punkten':''
  const series=page.readings?.[i]
  const sub=purge?size(page.grams)+' · '+span(page.seconds):series.lines+' Bahnen · '+labNumber(series.speed,'mm/s',1)
  return '<tr class="'+(selected?'ml-selected':'')+'"><td><b>'+v.n+'</b>'+(selected?ic('check',16):'')+'</td>'+
  '<td><b>'+labValue(p,v.value)+'</b><small>'+change(v.change)+'</small></td>'+
  (purge?'<td>'+labNumber(v.setting,'mm³',3)+'</td>':'')+
  '<td><b>'+labNumber(val,'',purge?2:6)+'</b><small>'+h(sub)+'</small></td>'+
  '<td>'+h(state)+(detail?'<small>'+h(detail)+'</small>':'')+'</td>'+
  (purge?'<td>'+ib('labFile','download','G-Code für Probe '+v.n+' prüfen und speichern',r.uid+'@'+i,'tiny',blocked)+'</td>':'')+'</tr>'
 }).join('')
 return '<div class="ml-table"><table><thead><tr><th>Nr.</th><th>'+(purge?'Matrix':'Faktor')+'</th>'+(purge?'<th>Soll</th>':'')+'<th>'+h(title)+' · '+h(unit)+'</th>'+
 '<th>Befund</th>'+(purge?'<th>G-Code</th>':'')+'</tr></thead><tbody>'+rows+'</tbody></table></div>'
}
function evidenceText(p,report){
 if(p.kind==='purge')return 'Gemessen ist der positive Filamentvorschub '+(report.key==='flush'?'in den markierten Spülabschnitten':'der Zielfarbe am Turm')+' im G-Code. Er enthält profilabhängige Anteile. Die Sollmenge der Matrix ist ein anderer Wert.'
 return 'Der längengewichtete Median zeigt das geplante Extrusionsvolumen pro Millimeter '+(p.kind==='flow'?'der letzten Deckschicht.':'der freien Brückenbahnen.')+' „Bahnen“ zählt die ausgewerteten geraden Abschnitte.'
}
function materialUse(p,pages,spools){
 const {rows,cost}=labUsage(p,pages,spools)
 if(rows.every(x=>x.stock==null&&x.price==null)&&!p.to)return ''
 const short=rows.filter(x=>x.short).map(x=>'Platz '+x.slot+' · Buchstand '+grams(x.stock)+' bei geschätzten '+grams(x.grams)+' Bedarf.')
 const detail=rows.map(({slot,material:t,grams:g,stock,price,cost})=>'<tr><td>'+h(slot+' · '+(t.spoolName||shortMat(t.material)))+'</td>'+
  '<td>'+size(g)+'</td><td>'+size(stock)+'</td><td>'+(price==null?'–':money(price)+'<small>'+h(t.priceSource)+'</small>')+
  '</td><td>'+(cost==null?'–':money(cost))+'</td></tr>').join('')
 return (short.length?hint(short.join(' ')+' Vor einem Druck die verfügbare Menge prüfen.','triangle-alert','warn'):'')+
 '<details><summary>Material je Platz'+(cost==null?'':' · '+money(cost)+' geschätzt')+'</summary>'+
 '<div class="ml-table ml-use"><table><thead><tr><th>Platz</th><th>Bedarf</th><th>Lager aktuell</th><th>Preis je kg</th><th>Materialkosten</th></tr></thead><tbody>'+detail+
 '</tbody></table></div><p>Preis zum Zeitpunkt des Versuchs. Der aktuelle Buchstand berücksichtigt keine weiteren Vormerkungen. Die Prüfung reserviert und verbucht kein Material.</p></details>'
}

export function recordBody(r,report,problem,active,spools){
 const {plan:p,review,changes}=r
 const advice=labResultHint(p,review)
 const target=p.rows.find(x=>x.n===review?.selected)
 const control=r.pages[0].reference
 const channel=r.pages[0].channel
 const ref=control?'<p>'+(p.from.variant?'Referenz am gewählten Einzug':'Einzelfilament als Referenz')+' · '+labNumber(control.actual,'mm³/mm',6)+' im Kontrollschnitt.'+
  (channel?' Probe '+channel.n+' mit eigenem Materialwert auf Platz '+p.slot+' bestätigt.':'')+'</p>':''
 const log=changes.length?'<div class="ml-picked"><b>Übernahmen</b>'+changes.slice().reverse().map(c=>'<div>'+date(c.time,true)+' · '+h(labScopes[c.scope])+
 ' · '+labValue(p,c.before)+' → '+labValue(p,c.after)+(c.profileName?' · '+h(c.profileName):'')+
 (c.confirmation?'<br><small>Kontrollschnitt · '+labNumber(c.confirmation.actual,labSignals[report.key][1],6)+'</small>':'')+'</div>').join('')+'<small>Spätere Projektänderungen bleiben unabhängig vom Protokoll.</small></div>':''
 return overview(p)+facts(p,report)+
 (active?hint('Der zuletzt übernommene Wert ist eingestellt. Für den neuen Ausgangswert eine weitere Reihe prüfen.','circle-check','good'):problem?hint(problem,'triangle-alert','warn'):'')+
 '<div class="line ml-title"><h3>G-Code geprüft</h3>'+tag(p.kind==='purge'?p.slot+' → '+p.target+' · je ein Wechsel':p.count+' unterscheidbare Stufen','good')+'</div>'+
 proofTable(r,report,!!problem)+
 (target?'<div class="ml-picked"><b>Gewählt · Probe '+target.n+' · '+labValue(p,p.base)+' → '+labValue(p,target.value)+'</b>'+
 (target.value===p.base?'<small>Die Referenz entspricht dem Ausgangswert.</small>':'')+'</div>':'')+
 (review?.note?'<p class="ml-note">'+h(review.note)+'</p>':'')+
 (advice?hint(advice):'')+
 '<p>'+h(guide[p.kind])+'</p>'+
 materialUse(p,r.pages,spools)+
 '<details><summary>Nachweis und Druckbedingungen</summary><p>'+h(evidenceText(p,report))+'</p>'+ref+'<p>'+h(explanation(p))+'</p>'+
 labDossier(p.device,p.conditions,p.from)+(p.to?labDossier(p.device,p.conditions,p.to):'')+'</details>'+log+warnings(report.warnings)
}
export function recordFoot(r,problem,refine){
 const p=r.plan,blocked=!!problem,chosen=p.rows.find(row=>row.n===r.review?.selected)
 const apply=chosen&&chosen.value!==p.base
 return ib('labRemove','trash-2','Versuch löschen',r.uid,'red')+btn('labCSV','CSV','download','small',r.uid)+
 btn('labWorksheet','Messblatt','file-text','small',r.uid,'A4-Messblatt mit Probenkarten')+
 '<div class="grow"></div>'+(p.kind==='purge'?'':btn('labFile','G-Code','download','',r.uid+'@0','Geprüfte Testdatei speichern',blocked)+
 btn('labPlate','Projektplatte','plus','',r.uid,'Neue Testplatte zum Projekt hinzufügen',blocked))+
 btn('labRate',r.review?'Befund ändern':'Bewerten','clipboard-check',refine||apply&&!blocked?'':'primary',r.uid)+
 (apply&&!refine?btn('labUse','Übernehmen','check','primary',r.uid,'Wert nach Prüfung übernehmen',blocked):'')+
 (refine?btn('labRefine',p.step>labKinds[p.kind].steps[0]?'Feiner prüfen':'Erneut prüfen','scan-line','primary',r.uid):'')
}
export function ratingBody(r){
 const {plan:p,review}=r,bridge=p.kind==='bridge'
 const choices=[['','Offen'],...Object.entries(labFindings[p.kind])]
 const rows=p.rows.map((x,i)=>{
  const o=review?.observations[i],label=' für Probe '+x.n
  const more='aria-label="Befund'+label+'"'
  const rating=bridge?numberInput('m'+i,o?.measure??'',0,10,'any','mm','aria-label="Durchhang'+label+'"'):
   labSelect('m'+i,[['','–'],[1,'1 · Schwach'],[2,'2'],[3,'3'],[4,'4'],[5,'5 · Sehr gut']],o?.measure,'aria-label="Wertung'+label+'"')
  return '<div class="ml-rating"><b>'+x.n+' · '+labValue(p,x.value)+'</b>'+labSelect('s'+i,choices,o?.state,more)+rating+'</div>'
 }).join('')
 const selected=[['','Noch keine Auswahl'],...p.rows.map(x=>[x.n,'Probe '+x.n+' · '+labValue(p,x.value)])]
 return '<p>'+h(guide[p.kind])+'</p><div class="ml-rating ml-rating-head"><span>Probe</span><span>Befund</span><span>'+(bridge?'Durchhang':'Wertung')+' · optional</span></div>'+rows+
 '<div class="ml-rating-choice">'+controls('selected','Beste gedruckte Probe',selected,review?.selected)+
 '<small>Nur eine Probe mit „'+h(labFindings[p.kind].ok)+'“ lässt sich auswählen. Einträge ändern das Projekt erst nach eigener Bestätigung.</small></div>'+
 field('Notiz','<textarea name="note" rows="3" maxlength="1200" placeholder="Oberfläche, Auffälligkeiten, Bedingungen …">'+h(review?.note)+'</textarea>')
}

export function adoptionBody(plan,change,confirmation){
 const p=plan
 const target=p.kind==='flow'?'Der Materialfluss auf Platz '+p.slot+' gilt für alle Platten im Projekt. Die Zuordnung zur Spule bleibt unverändert.':
  p.kind==='purge'?'Nur der Wert für '+p.slot+' → '+p.target+' ändert sich in der gemeinsamen Spülmatrix. Andere Platten können eigene Spülfaktoren verwenden.':
  p.device.plateId?'Der Brückenfluss ändert sich nur im eigenen Prozess der Ausgangsplatte.':'Der Brückenfluss ändert sich im gemeinsamen Projektprozess. Platten mit eigenem Prozess behalten ihre Werte.'
 return overview(p)+labFacts([['Probe',change.selected],['Vorher',labValue(p,change.before)],['Nachher',labValue(p,change.after)]])+
  hint('Kontrollschnitt bestätigt · '+labSignals[confirmation.key][0]+' · '+labNumber(confirmation.actual,labSignals[confirmation.key][1],6),'circle-check','good')+
  '<p>'+h(target)+'</p>'+hint('Druckvorschauen müssen danach neu berechnet werden. Bereits erzeugte Testplatten mit geänderten Faktoren nicht erneut als Referenz verwenden.','info')+
 (p.kind==='flow'?'<label class="toggle"><input type="checkbox" name="saveProfile"><span></span><b>Zusätzlich als neues Materialprofil sichern</b></label>'+
 '<div class="ml-profile" hidden>'+field('Name','<input name="profileName" maxlength="70" value="'+h((shortMat(p.from.material)+' · '+(p.from.spoolName||p.device.printer)+' · '+fmt(change.after,5)).slice(0,70))+'">','Die Profilkopie bleibt auch nach „Rückgängig“ in der Bibliothek.')+'</div>':'')
}
export function exportBody(p,page,hasPacket,spools){
 return overview(p)+facts(p,{grams:page.grams,seconds:page.seconds,plates:1})+
  (hasPacket?controls('format','Format der Testdatei',[['code','G-Code (.gcode)'],['packet','Druckpaket mit Werkzeugwegen (.gcode.3mf)']],'code'):'')+
  (p.kind==='purge'?'<p>Probe '+(page.index+1)+' · Matrix '+labValue(p,p.rows[page.index].value)+' · Soll '+labNumber(p.rows[page.index].setting,'mm³')+'</p>':'')+
  '<p>'+h(explanation(p))+'</p>'+materialUse(p,[page],spools)+warnings(page.warnings)+
  hint('Drucker, Düse, Bett, Filamentplätze sowie Start- und Wechselabläufe vor dem Einsatz abgleichen. Diese lokale Datei löst keinen Druck aus.','triangle-alert','warn')
}

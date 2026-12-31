import {h,ic,btn,chip,field,opt,fmt,shortMat,shortProcess,hint,err,date} from './base.mjs'
import {localName} from '../core/options.mjs'
import {plateLabel} from './sidebar.mjs'
import {matchesLabMaterial,isLabRecord,labStatus} from '../core/lab-log.mjs'
import {diagnosisPlan,diagnosisGuard} from '../core/diagnosis-plan.mjs'
import {diagnosisCases,diagnosisRoutes} from '../core/diagnosis-cases.mjs'
import {historicalMatch} from '../core/diagnosis-report.mjs'
import {trials} from '../core/calibration.mjs'
import {issues} from '../core/journal.mjs'

export const numberText=(v,u='',d=3)=>v!=null&&v!==''&&Number.isFinite(+v)?fmt(+v,d)+(u?' '+u:''):'–'
const pair=(x,y)=>numberText(x)+' / '+numberText(y,'°C')
const yesNo=v=>v==='1'?'Ein':v==='0'?'Aus':'–'
function display(v,key,unit){
 if(['enable_overhang_speed','reduce_crossing_wall'].includes(key))return yesNo(v)
 if(v!=null&&Number.isFinite(+v))return numberText(+v,unit,5)
 return localName(v,key)||'–'
}
export function parameterName(plan){
 if(plan.metric!=='overhang')return plan.title
 const level=plan.key.match(/overhang_(\d)_4_speed/)?.[1]
 return level==='1'?'Überstand bis 25 %':level?'Überstand '+(+level*25-25)+'–'+(+level*25)+' %':'Tempo nach Überstand'
}
export const settingLabel=(plan,key)=>display(plan[key],plan.key,plan.unit)
const fact=([name,value])=>'<span class="dx-stack"><small>'+h(name)+'</small><b>'+h(value)+'</b></span>'
export const facts=rows=>'<div class="dx-facts">'+rows.map(fact).join('')+'</div>'

export function jobView(st,ctx){
 const r=st.record
 if(!r)return ''
 const match=issues[r.review?.issue],dif=historicalMatch(r,st.receipt,ctx)
 const message=dif?.different.length?'Heute abweichend · '+dif.different.join(', '):
  dif?.sameProfile?'Der Profilbezug passt. Modell und damalige Einzelwerte bleiben offen.':'Einstellungen des damaligen Drucks sind nicht vollständig bekannt.'
 const head='<div class="dx-history dx-old">'+ic('notebook-pen',18)+'<div class="grow"><b>'+h(r.name)+'</b><p>'+
  h([date(r.start),r.device,r.process&&shortProcess(r.process),match].filter(Boolean).join(' · '))+'</p>'+(r.review?.observation?'<p>'+h(r.review.observation)+'</p>':'')+
  (r.review?.next?'<p>Nächster Versuch · '+h(r.review.next)+'</p>':'')+
  '</div><small>Aus dem Verlauf</small></div>'
 if(!st.key)return head
 return '<details class="dx-original"><summary>'+h('Drucktagebuch · '+r.name)+'</summary>'+head+'</details>'+
  '<p class="dx-caution">'+h(message)+' Die Prüfung bezieht sich auf '+(ctx.external?'die geöffnete Datei.':'die heutige Projektplatte.')+'</p>'
}
function projectFacts(ctx,kind,key){
 const q=ctx.current,c=ctx.card
 const as=(k,u)=>numberText(q[k],u)
 const enabled=k=>yesNo(q[k])
 const print=[['Düse im Druck',numberText(c.temp,'°C')],['Leerfahrt',as('travel_speed','mm/s')],['Wände meiden',enabled('reduce_crossing_wall')],['Flussfaktor',numberText(c.flow,'×',5)]]
 switch(kind){
  case 'stringing':return print
  case 'overhang':
   if(key==='support')return [['Stützen',enabled('enable_support')],['Abstand oben',as('support_top_z_distance','mm')],
    ['Kontaktlagen oben',as('support_interface_top_layers')],['Kontaktlinienabstand',as('support_interface_spacing','mm')]]
   return [['Schichthöhe',as('layer_height','mm')],['Überhangtempo',enabled('enable_overhang_speed')],['Brückentempo',as('bridge_speed','mm/s')],['Brückenfluss',as('bridge_flow','×')]]
  case 'adhesion':case 'warp':return [['Düse · Start / Druck',pair(c.firstTemp,c.temp)],['Bett · Start / Druck',pair(c.firstPlate,c.plate)],['Erste Schicht',as('initial_layer_speed','mm/s')],
   ['Haftrand',localName(q.brim_type,'brim_type')||'–']]
  case 'extrusion':return [['Materialfluss',numberText(c.flow,'×',5)],['Limit im Filament',numberText(c.volumetric,'mm³/s')],['Deckschichten',as('top_shell_layers')],['Außenwand',as('outer_wall_speed','mm/s')]]
  case 'seam':return [['Nahtposition',localName(q.seam_position,'seam_position')],['Nahtlücke',q.seam_gap||'–'],['Wände',as('wall_loops')],['Vasenmodus',enabled('spiral_mode')]]
  case 'fit':case 'elephant':return [['Bohrung XY',as('xy_hole_compensation','mm')],['Außenkontur XY',as('xy_contour_compensation','mm')],
   ['Elefantenfuß',as('elefant_foot_compensation','mm')],['Betroffene Lagen',as('elefant_foot_compensation_layers')]]
  case 'color':return [['Filamentplätze',String(ctx.materials.length)],['Spülturm',enabled('enable_prime_tower')],['Spülfaktor',as('flush_multiplier','×')],['Spülen in Füllung',enabled('flush_into_infill')]]
  default:return []
 }
}
function sourceStrip(ctx,st){
 const slots=ctx.external?ctx.tools.map((v,i)=>[i+1,shortMat(v.material)]):ctx.materials.map(({card:c})=>[c.slot,shortMat(c.material)])
 const selector=slots.length<2?'<b>Platz '+st.slot+' · '+h(slots[st.slot-1]?.[1])+'</b>':
  '<select data-f="dxSlot" aria-label="Filamentplatz der Druckhilfe">'+slots.map(([i,name])=>opt(i,'Platz '+i+' · '+name,st.slot)).join('')+'</select>'
 const title=ctx.external?'Geöffnete Druckdatei · '+ctx.name:(ctx.example?'Beispielmodell':'Projektplatte')+' · '+ctx.plate.name
 const surface=['adhesion','warp','elephant'].includes(st.kind)
 const sub=ctx.external?[ctx.cached.stats.printer||'Druckerprofil unbekannt','Nur zur Ansicht']:[ctx.device.printer,numberText(ctx.card.nozzle,'mm'),
  shortProcess(ctx.device.process),surface&&(plateLabel[ctx.device.bed]||ctx.device.bed),ctx.card.spoolName]
 return '<div class="dx-history dx-source">'+chip(ctx.external?ctx.tools[st.slot-1]?.color:ctx.card.color,st.slot)+
  '<div class="grow"><b>'+h(title)+'</b><p>'+h(sub.filter(Boolean).join(' · '))+'</p></div>'+selector+'</div>'
}

function recent(ctx,entries,kind,key){
 let group=kind==='color'?'purge':kind==='extrusion'?'flow':key==='bridge'?'bridge':null
 if(!group||!Array.isArray(entries))return ''
 const r=entries.find(r=>isLabRecord(r)&&r.plan.kind===group&&r.plan.device.id===ctx.device.id&&
   r.plan.device.hardware===ctx.device.hardware&&matchesLabMaterial(r.plan,ctx.card,true))
 if(!r)return ''
 return '<div class="dx-latest"><small>'+h('Letzter passender Laborversuch · '+date(r.time)+' · '+labStatus(r))+'</small>'+
  btn('dxPast','Ansehen','flask-conical','small ghost',r.uid)+'</div>'
}
function fields(ctx,metric,values){
 if(metric==='hole'||metric==='elephant'){
  const hole=metric==='hole'
  const value=(key,title)=>field(title,'<span class="number"><input type="text" inputmode="decimal" autocomplete="off" name="'+key+
   '" value="'+h(values[key]||'')+'" maxlength="14" placeholder="–" data-f="dxDim"><em>mm</em></span>')
  return '<div class="dx-dims">'+value('target',hole?'Soll-Durchmesser':'Breite auf halber Höhe')+value('x',hole?'Ist in X':'Breite ganz unten')+
   (hole?value('y','Ist in Y'):field('Messrichtung','<select name="axis" data-f="dxDim">'+['X','Y'].map(k=>opt(k,k,values.axis||'X')).join('')+'</select>'))+'</div>'+
   '<small>'+(hole?'Eine runde senkrechte Bohrung auf halber Höhe in beiden Richtungen messen.':'In derselben Achse messen. Die Kontur muss unten und mittig die gleiche Sollbreite haben.')+
   ' Nur ein Bauteil und eine Farbe. Maximal 0,2 mm und höchstens eine halbe Düsenbreite pro Seite als Änderung.</small>'
 }
 if(metric==='overhang'&&ctx.current.enable_overhang_speed==='1'){
  const levels=['overhang_4_4_speed','overhang_3_4_speed','overhang_2_4_speed','overhang_1_4_speed'].filter(k=>+ctx.current[k]>5)
  if(levels.length>1)return field('Überstand als Anteil der Linienbreite','<select name="level" data-f="dxDim">'+levels.map(k=>opt(k,
    parameterName({metric,key:k})+' · '+numberText(ctx.current[k],'mm/s'),values.level||levels[0])).join('')+'</select>')
 }
 return ''
}
export function proposal(ctx,st){
 if(ctx.external)return ''
 const metric=diagnosisRoutes[st.key]?.[3]
 const guard=diagnosisGuard(ctx)
 if(guard)return hint(guard,'triangle-alert','warn')
 if(!metric||metric==='purge')return ''
 try{
  const p=diagnosisPlan(ctx,st.kind,st.key,st.values)
  return '<div class="dx-proposal"><div class="grow"><b>'+h(parameterName(p))+'</b><p>'+h(settingLabel(p,'before'))+' '+ic('arrow-right',14)+' <strong>'+h(settingLabel(p,'after'))+'</strong></p></div>'+
   btn('dxCompare','Lokal vergleichen','columns-2','primary')+'</div>'+
   '<p>'+h(p.reason)+'</p><small>Es werden zwei Probeschnitte berechnet. Die vorgeschlagene Änderung betrifft den Prozess der ganzen Vergleichsplatte. Dein Projekt bleibt bis zur ausdrücklichen Übernahme unverändert.</small>'
 }catch(e){return hint(err(e),'info')}
}
export function colorEvidence(ctx,{before:{changes},input},page=0){
 if(!changes?.length)return '<p>Keine gerichteten Werkzeugwechsel erkannt. Prüfe, ob die Farben tatsächlich kombiniert werden oder ein Makro die Auswahl übernimmt.</p>'
 const tools=ctx.external?ctx.tools:ctx.materials.map(x=>x.card)
 const shared=!ctx.external&&ctx.meta.nozzles?.length===1
 const lab=shared&&input.answer==='tint'&&ctx.materials.length>1
 const size=8,pages=Math.ceil(changes.length/size)
 page=Math.max(0,Math.min(pages-1,Math.trunc(page)||0))
 const rows=changes.slice(page*size,(page+1)*size).map(({from,to,first,count,volume,target})=>{
  const pair=from+' → '+to
  return '<tr><td><span class="row gap6">'+chip(tools[from-1]?.color,from)+ic('arrow-right',13)+chip(tools[to-1]?.color,to)+'</span></td>'+
   '<td>'+fmt(count)+'</td><td>'+btn('dxFirst','Schicht '+fmt(first),'layers','small ghost',first,'Zum ersten Wechsel '+pair)+'</td>'+
   (shared?'<td>'+h(numberText(volume,'mm³'))+'</td><td>'+h(numberText(target,'mm³'))+'</td>':'')+
   (lab?'<td>'+(target==null?'–':btn('dxDirection','Spülversuch','flask-conical','small',from+'@'+to,'Im Materiallabor '+pair+' prüfen'))+'</td>':'')+'</tr>'
 }).join('')
 const pager=pages>1?'<div class="line">'+btn('dxPage','Zurück','chevron-left','small',page-1,'Vorherige Richtungen',page===0)+
  '<small>Richtungen · Seite '+(page+1)+' von '+pages+'</small>'+btn('dxPage','Weiter','chevron-right','small',page+1,'Weitere Richtungen',page===pages-1)+'</div>':''
 return '<div class="dx-table"><table><thead><tr><th>Von → zu</th><th>Anzahl</th><th>Erster Wechsel</th>'+
  (shared?'<th>Matrix</th><th>Soll</th>':'')+(lab?'<th>Im Labor</th>':'')+'</tr></thead><tbody>'+rows+'</tbody></table></div>'+pager+
  '<small>'+(ctx.external?'Ohne bearbeitbares Projekt ist die Spülmatrix hier unbekannt.':shared?
   'Sollmenge je Wechsel aus Matrix und Prozessfaktor. Die real ausgespülte Menge ist unbekannt.':
   'Die Spülreihe im Labor setzt eine gemeinsame Düse voraus.')+'</small>'
}
function previews(ctx){
 const stats=ctx.cached?.stats
 if(!stats)return ''
 const layer=ctx.cached.layers?.length||stats.layerCount
 const lines=['Letzte Berechnung',layer&&fmt(layer)+' Schichten',stats.used?.length&&'Plätze '+stats.used.map(i=>i+1).join(', ')]
 return '<small class="dx-cached">'+ic('layers',14)+h(lines.filter(Boolean).join(' · '))+'</small>'
}
function contextCue(ctx,st){
 const q=ctx.current
 if(st.kind==='color'){
  if(ctx.materials.length<2)return 'Das Projekt hat nur einen Filamentplatz. Lege für einen geplanten Farbwechsel zuerst die zweite Farbe an.'
  const targets=ctx.parts.filter(m=>m.settings?.flush_into_objects==='1')
  if(targets.length)return 'Als Spülobjekt markiert · '+targets.map(m=>m.name).slice(0,3).join(', ')+'. Bei diesen Teilen dürfen sich die Farben durch den geplanten Spülweg mischen.'
  if(ctx.meta.nozzles?.length>1)return 'Das Profil enthält mehrere Düsen. Prüfe zuerst, welcher Platz zu welcher Düse gehört. Die Spülreihe setzt einen gemeinsamen Düsenweg voraus.'
  if(st.key==='tint')return '„Bahnen prüfen“ listet die erkannten Wechsel mit Richtung und erster Schicht. Von dort lässt sich die passende Spülreihe öffnen.'
  if(st.key==='thin'&&q.flush_into_infill==='1')return 'In diesem Prozess ist Spülen in der Füllung aktiv. Prüfe die Bahnen direkt unter der betroffenen Oberfläche.'
 }
 if(st.key==='top'&&+q.top_shell_thickness>0)return 'Die Mindestdicke von '+numberText(q.top_shell_thickness,'mm')+
  ' gilt zusätzlich zur Zahl der Deckschichten. Beide Vorgaben können dieselben Bahnen ergeben.'
 if(st.key==='ooze'&&!ctx.card.spool)return 'Diesem Platz ist keine Spule aus dem Lager zugeordnet. Halte die verwendete Rolle für die Wiederholung fest.'
 if(st.key==='rim'&&q.brim_type==='no_brim')return 'Im Prozess ist kein Haftrand eingestellt. Prüfe in Schicht 1 auch individuelle Einstellungen des Bauteils.'
 return ''
}
export function evidence(ctx,st,entries){
 const [title,detail,trial,metric,related]=diagnosisRoutes[st.key]
 const lab=metric==='purge'?'purge':st.key==='bridge'?'bridge':st.key==='top'?'flow':''
 const trialName=trials.find(x=>x.id===trial).title
 const available=!ctx.external&&(trial!=='colors'||ctx.materials.length>1)
 const cue=ctx.external?'':contextCue(ctx,st)
 const actions=(related?btn('dxKind',diagnosisCases[related].title,'arrow-right','small',related):'')+
  (available?btn('dxTrial','Prüfkörper · '+trialName,'wrench','small',trial)+
   (lab&&(lab!=='purge'||ctx.meta.nozzles?.length===1)?btn('dxLab',lab==='purge'?'Spülmenge prüfen':lab==='bridge'?'Brückenfluss prüfen':'Flussfaktor prüfen','flask-conical','small',lab):'')+
   (st.kind==='overhang'?btn('dxOverhang','Überhangvergleich','layers','small'):''):'')
 const information='<section class="dx-panel"><h3>'+h(title)+'</h3><p>'+h(detail)+'</p>'+
  (cue?'<p>'+h(cue)+'</p>':'')+
  (actions?'<div class="row wrap">'+actions+'</div>':'')+(ctx.external?'':recent(ctx,entries,st.kind,st.key))+'</section>'
 const consult=ctx.external?hint('Diese Datei wird getrennt vom Projekt ausgewertet. Für einen Vergleich mit anderen Einstellungen das bearbeitbare Modell öffnen.'):
  fields(ctx,metric,st.values)+'<div class="dx-live" aria-live="polite">'+proposal(ctx,st)+'</div>'
 return information+sourceStrip(ctx,st)+(ctx.external?'':facts(projectFacts(ctx,st.kind,st.key)))+
  (previews(ctx)||'')+consult
}

import {h,ic,fmt,field,numberInput,opt,time} from './base.mjs'
import {minRadius,minNeck,earLimit,earShape} from '../core/ears-shape.mjs'

const mm=v=>fmt(v,2)+' mm'
const area=v=>fmt(v,1)+' mm²'
const grams=v=>fmt(v,2)+' g'
const names={ear:'Haftohr',disc:'Scheibe',tab:'Lasche'}
const views={base:'Ohne Rand',ours:'Eigene',outer:'Außenrand',corners:'Auto-Ohren'}
const delta=(n,d=1)=>(n>0?'+':'')+fmt(n,d)
export const button=(key,label,icon='',value='',cls='btn small',tip='')=>
 '<button type="button" class="'+cls+'" data-ear="'+key+'" data-key="'+h(value)+'"'+
 (tip?' aria-label="'+h(tip)+'" data-tip="'+h(tip)+'"':'')+'>'+ic(icon,16)+h(label)+'</button>'
const tool=(key,icon,tip,value='')=>button(key,'',icon,value,'ib',tip)
const number=(name,label,value,min,max,unit='mm')=>field(label,numberInput(name,Math.round(value*1000)/1000,min,max,'any',unit,'required'))
const pair=(a,b)=>'<div class="ea-two">'+a+b+'</div>'
const row=(label,text)=>'<div class="ea-read"><span>'+h(label)+'</span><b>'+h(text)+'</b></div>'
const cell=(label,text)=>'<span class="ea-cell"><small>'+h(label)+'</small><b>'+h(text)+'</b></span>'
const note=text=>'<p class="ea-note">'+h(text)+'</p>'
export const notice=(text,kind='')=>'<div class="ea-notice '+kind+'">'+ic(kind==='bad'?'triangle-alert':kind==='good'?'circle-check':'info',15)+'<span>'+h(text)+'</span></div>'
const badge=(color,label)=>'<span><i style="background:'+color+'"></i>'+h(label)+'</span>'
const symbols={
 ear:'<path d="M22 8a9 9 0 1 0-9 9v-9z"/><path d="M19 11a5 5 0 1 0-9 3" fill="none"/>',
 disc:'<path d="M22 8a9 9 0 1 0-9 9v-9z"/>',
 tab:'<path d="m19 11-3-3a7 7 0 1 0-5 5l3 3z"/>'
}
function kindButton(key){
 const svg='<svg aria-hidden="true" width="31" height="27" viewBox="-4 -5 33 32" stroke-width="1.5" stroke="currentColor" stroke-linejoin="round"><path d="M13 8h13v13H13z" fill="none" stroke-dasharray="2 2"/><g fill="currentColor" fill-opacity="'+(key==='ear'?'.10':'.35')+'">'+symbols[key]+'</g></svg>'
 return '<button type="button" class="ea-shape" data-ear="kind" data-key="'+key+'">'+svg+h(names[key])+'</button>'
}

export function earsBody(){
 return '<div class="ea-work"><section class="ea-space">'+
 '<div class="ea-bar">'+button('suggest','Ecken finden','sparkles','','btn small soft','Passende Ecken und kleine Bodenflächen vorschlagen')+
 button('snap','Eckenfang','magnet','','btn small ghost','Beim Setzen an die nächste markierte Ecke springen')+
 '<span class="grow"></span>'+tool('undo','undo-2','Rückgängig · Strg + Z')+tool('redo','redo-2','Wiederholen · Strg + Y')+
 '<i></i>'+tool('minus','zoom-out','Verkleinern')+tool('plus','zoom-in','Vergrößern')+tool('fit','scan','Modell einpassen · F')+'</div>'+
 '<div class="ea-stage"><canvas aria-label="Erste Druckschicht. Auf den Außenrand klicken, nummerierte Punkte verschieben oder mit Rechtsklick entfernen." tabindex="0"></canvas>'+
 '<div class="ea-pill"></div><div class="ea-progress" role="status" hidden></div></div>'+
 '<div class="ea-status"></div><div class="ea-views" aria-label="Bahnansichten">'+
 button('view','Entwurf','pencil','edit','ea-choice')+
 Object.entries(views).map(([v,t])=>button('view',t,'',v,'ea-choice')).join('')+'</div>'+
 '<div class="ea-metrics"></div></section>'+
 '<aside class="ea-side"><div class="ea-tabs">'+button('panel','Kontakt','crosshair','input','ea-choice')+button('panel','Vergleich','chart-column','proof','ea-choice')+'</div>'+
 '<div class="ea-errors" role="alert"></div><div class="ea-scroll"></div></aside></div>'
}
export function earsFoot(){
 return '<span class="ea-foot-note"></span><span class="grow"></span>'+button('close','Schließen','','','btn ghost')+
 button('test','Bahnen prüfen','layers-3','','btn')+button('apply','Auf neue Platte','plus','','btn primary')
}
export function statusText(view){
 if(view==='outer'||view==='corners')return badge('#ffc279','Haftfläche')+badge('#74ead1','Punkt erreicht')+badge('#ff9da8','Ausgelassen')
 return view==='edit'?'Außenkante anklicken · Punkt ziehen · Rechtsklick entfernt · Mausrad zoomt':
  badge('#91caec','Modell')+badge('#ffc279','Haftfläche')+badge('#9b91d7','Stütze')+badge('#da8fa6','Turm')
}
export function viewTitle(view,study){
 return (view==='edit'?'Entwurf':views[view]+' · Druckbahnen')+' · Schicht 1 · '+mm(study.settings.first)
}
export function metrics(study,points,design,proof,view){
 const ref=study.reference
 if(ref&&view==='base')return cell('Ohne Rand',grams(ref.summary.grams))+cell('Zeit',time(ref.summary.seconds,true))+
  cell('Bodenfläche','≈ '+area(ref.summary.footprint))
 if(proof?.automatic?.[view]){
  const {summary:q,coverage:c}=proof.automatic[view]
  return cell('Punkte erreicht',c.hits+' / '+c.points.length)+cell('Zusätzliche Fläche','≈ '+area(q.footprint-ref.summary.footprint))+
   cell('Mehrverbrauch',delta(q.grams-ref.summary.grams,2)+' g')
 }
 if(proof)return cell('Zusätzliche Fläche','≈ '+area(proof.area))+cell('Kontakt am Teil','≈ '+mm(proof.contact))+
  cell('Mehrverbrauch',delta(proof.summary.grams-ref.summary.grams,2)+' g')
 return cell('Gesetzte Punkte',points.length+' / '+earLimit)+
  cell('Bodenflächen',study.layout?.islands.length||'–')+
  (design?cell('Entwurfsfläche',area(design.area)):cell('Ohne Rand',ref?grams(ref.summary.grams):'–'))
}

function details(study,proof=false){
 const {first,line}=study.settings
 return '<details class="ea-info"><summary>'+ic('info',15)+'Was ändert die Kopie?</summary>'+
 note('Alle freigegebenen Druckteile erhalten ein eigenes Plattenprofil. Erste Schicht '+mm(first)+' mit '+mm(line)+' Linienbreite. Schichtweise, ohne zusätzlichen Rand, Schürze, Raft, Vasenmodus, raue Oberfläche und XY- oder Elefantenfuß-Korrekturen.')+
 note('Runde Haftohren bleiben Projektpunkte. Scheiben und Laschen sind einlagige Körper ihrer Gruppe. Für die spätere Bearbeitung als Projekt oder 3MF mit Profil speichern.')+
 note('Die Ausgangsplatte bleibt erhalten. Nach Änderungen an Modell, Profil oder Anordnung die Haftung erneut prüfen.')+
 (proof?note('Fläche und Kontaktstrecke werden aus der projizierten Linienbreite geschätzt. Druckzeit und Masse beziehen sich auf die gesamte Platte. Die Haftkraft hängt auch von Material, Druckbett und Temperatur ab.'):'')+
 '</details>'
}

export function inputPanel(study,edit,design){
 const {points,style,selected}=edit,p=points.find(p=>p.id===selected)
 const {kind,r,out,turn,neck,span}=style,{line,native}=study.settings
 const target=p&&study.layout?.islands[p.island],shape=p&&earShape(p)
 const info=p&&design?.items.find(i=>i.point.id===p.id)
 const help=kind==='ear'?'Der Druckkern legt lokale Randbahnen an. Der tatsächliche Außenradius kann leicht abweichen.':
  kind==='disc'?'Eine einlagige Scheibe schließt an die Außenkante an. Geeignet, wenn der Kern ein rundes Ohr auslässt.':
  'Ein schmaler Steg verbindet die Scheibe mit dem Teil. Nach dem Druck am Steg abtrennen.'
 let html=''
 if(points.length){
  html+='<div class="ea-selection"><select name="pick" aria-label="Haftpunkt wählen">'+opt('','Neuer Kontakt',p?.id??'')+
  points.map(q=>opt(q.id,'Nr. '+q.id+' · '+names[q.kind]+' · '+(study.layout?.islands[q.island]?.name||'Teil'),p?.id)).join('')+
  '</select>'+tool('focus','focus','Gewählten Kontakt vergrößern')+tool('remove','trash-2','Kontakt entfernen · Entf')+'</div>'
 }
 if(!p)html+='<section class="ea-intro">'+ic('crosshair',23)+'<div><h3>Außenkante wählen</h3>'+
 note('Klicke auf eine freie Kante oder lass dir mit „Ecken finden“ druckbare Stellen vorschlagen.')+'</div></section>'
 html+='<section><div class="ea-section"><h3>'+(p?'Kontakt '+p.id:'Form')+'</h3>'+
 (p?button('new','Neu','plus','','btn small ghost','Weitere Kontakte mit diesen Werten setzen'):'')+'</div>'+
 '<div class="ea-kinds">'+(native?kindButton('ear'):'')+kindButton('disc')+kindButton('tab')+'</div>'+note(help)+
 pair(number('r','Radius',r,minRadius(line),18),kind==='tab'?number('neck','Stegbreite',neck,minNeck(line),Math.min(12,r*1.45)):number('out','Nach außen',out,0,r*.6))+
 (kind==='tab'?pair(number('span','Steglänge',span,Math.max(.6,line*.95),12),number('turn','Drehung',turn,-35,35,'°')):'')+'</section>'
 if(target){
  html+='<section><div class="ea-section"><h3>Position am Rand</h3><span>'+h(area(target.area))+'</span></div>'+
   pair(number('x','X am Teil',p.x,-50000,50000),number('y','Y am Teil',p.y,-50000,50000))+
   '<div class="ea-nudge">'+button('along','− 1 mm','chevron-left','-1')+button('along','− 0,1','','-0.1')+
   button('along','+ 0,1','','0.1')+button('along','+ 1 mm','chevron-right','1')+'</div>'+
   row('Mitte der Scheibe','X '+fmt(shape.cx,2)+' · Y '+fmt(shape.cy,2))+
   (info?row('Fläche im Entwurf',area(info.area)):'')+
   note('X und Y rasten auf der nächstgelegenen Außenkante ein. Plus bewegt den Kontakt gegen den Uhrzeigersinn.')+'</section>'
 }
 if(points.length)html+='<div class="ea-section">'+button('clear','Alle entfernen','trash-2','','btn small ghost')+
  (points.length>1?button('all','Form für alle','copy','','btn small ghost','Form und Maße an alle Kontakte übertragen'):'')+'</div>'
 const stale=study.reference?.restored?.stale
 if(stale)html+=notice(stale+' gespeicherte Kontakte passen nicht mehr auf die aktuelle erste Schicht. Bitte neu setzen.','bad')
 for(const text of study.notices)html+=notice(text)
 html+=details(study)
 return html
}

export function proofPanel(study,proof,selected,view){
 if(!proof)return '<section class="ea-intro">'+ic('layers-3',22)+'<div><h3>Bahnen vergleichen</h3>'+
 note('Nach dem Prüfen kannst du hier die erste Schicht mit Außenrand und automatisch gesetzten Ohren vergleichen.')+'</div></section>'
 const before=study.reference.summary
 const entries=[['base',before],['ours',proof.summary],['outer',proof.automatic.outer?.summary],['corners',proof.automatic.corners?.summary]]
 let html=notice('Eigene Haftohren an '+proof.checks.length+(proof.checks.length===1?' Stelle':' Stellen')+' verbunden. Zusatzfläche auf Schicht eins begrenzt.','good')+
  '<section><h3>Gesamte Platte</h3><div class="ea-comparison"><div><span>Ansicht</span><span>Masse</span><span>Zeit</span><span>+ mm²</span></div>'+
  entries.filter(([,a])=>a).map(([key,a])=>
   '<button type="button" data-ear="view" data-key="'+key+'" aria-pressed="'+(view===key)+'">'+
   [views[key],grams(a.grams),time(a.seconds,true),key==='base'?'–':fmt(key==='ours'?proof.area:a.footprint-before.footprint,0)].map(t=>'<span>'+h(t)+'</span>').join('')+'</button>').join('')+
  '</div>'+row('Druckweg für eigene Ohren',delta(proof.deltaLength/1000,3)+' m')+
  row('Raster je Kontakt',mm(proof.step))+'</section>'
 const reach=proof.automatic.corners?.coverage||proof.automatic.outer?.coverage
 if(reach){
  html+='<section><h3>Erreichte Kontaktstellen</h3>'
  for(const key of ['outer','corners']){
   const c=proof.automatic[key]?.coverage
   if(c)html+=row(views[key],c.hits+' von '+c.points.length)
  }
  const omitted=proof.automatic.corners?.coverage?.points.filter(x=>!x.hit).map(x=>x.id)||[]
  if(omitted.length)html+=note('Die Auto-Ohren lassen '+(omitted.length===1?'Punkt ':'die Punkte ')+omitted.join(', ')+' aus.')
  html+=note('Geprüft wird der Anschluss an eine Randbahn im Umkreis von '+mm(reach.reach)+' um jeden Punkt. Tippe auf die Vergleichszeile, um die Stellen zu sehen.')+'</section>'
 }
 html+='<section><h3>Verbindung zum Teil</h3><div class="ea-points">'+
 proof.checks.map(q=>'<button type="button" data-ear="inspect" data-key="'+q.id+'" aria-pressed="'+(selected===q.id)+'">'+
 '<b>'+q.id+'</b><span>'+h(names[q.kind])+'</span><span>'+h(mm(q.contact))+'</span><span>'+h(area(q.area))+'</span>'+ic('zoom-in',15)+'</button>').join('')+
 '</div>'+note('Kontaktstrecke und verbundene Zusatzfläche sind Näherungen aus der gedruckten Linienbreite. Punkt anklicken, um die Bahnen zu vergrößern.')+'</section>'
 const outer=proof.automatic.outer?.summary
 if(outer)html+=note(outer.grams>proof.summary.grams?'Deine Wahl spart gegenüber einem 5-mm-Außenrand rund '+grams(outer.grams-proof.summary.grams)+'.':
  'Der 5-mm-Außenrand braucht hier gleich viel oder weniger Material. Prüfe, welche Kanten zusätzliche Auflage brauchen.')
 const corners=proof.automatic.corners?.summary
 if(corners&&corners.adhesion===0)html+=note('Die Automatik hat hier keine Randbahnen erzeugt.')
 for(const text of proof.warnings)html+=notice(text,'bad')
 return html+details(study,true)
}

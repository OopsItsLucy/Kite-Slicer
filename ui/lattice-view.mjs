import {h,ic,fmt,field,numberInput,opt,time} from './base.mjs'
import {latticeBounds,latticeDefaults} from '../core/lattice-profile.mjs'

const mm=v=>fmt(v,2)+' mm'
const area=v=>fmt(v,1)+' mm²'
const grams=v=>fmt(v,2)+' g'
const signed=(v,d=1)=>(v>0?'+':'')+fmt(v,d)
const number=(name,label,value,min,max,unit='mm')=>field(label,numberInput(name,Math.round(value*1e4)/1e4,min,max,'any',unit,'required'))
const note=text=>'<p class="lt-note">'+h(text)+'</p>'
const read=(left,right)=>'<div class="lt-read"><span>'+h(left)+'</span><b>'+h(right)+'</b></div>'
const cell=(label,text,tone='')=>'<span class="lt-cell '+tone+'"><small>'+h(label)+'</small><b>'+h(text)+'</b></span>'
const heading=(label,tail='')=>'<div class="lt-title"><h3>'+h(label)+'</h3>'+tail+'</div>'
const pair=(a,b)=>'<div class="lt-two">'+a+b+'</div>'
const select=(key,values,selected)=>'<select name="'+key+'">'+values.map(([id,text])=>opt(id,text,selected)).join('')+'</select>'
const badge=(color,label)=>'<span><i style="background:'+color+'"></i>'+h(label)+'</span>'
export const notice=(text,tone='')=>'<div class="lt-notice '+tone+'">'+ic(tone==='bad'?'triangle-alert':tone==='good'?'circle-check':'info',16)+'<div>'+h(text)+'</div></div>'
export const button=(key,label,icon='',value='',cls='btn small',tip='')=>
 '<button type="button" class="'+cls+'" data-lattice="'+key+'" data-key="'+h(value)+'"'+
 (tip?' aria-label="'+h(tip)+'" data-tip="'+h(tip)+'"':'')+'>'+ic(icon,16)+h(label)+'</button>'
const tool=(key,icon,tip,value='')=>button(key,'',icon,value,'ib',tip)
const option=(key,value,label,icon='',tip='')=>button(key,label,icon,value,'lt-choice',tip)
const gap='<span class="grow"></span>'
const actions=[
 ['cell','Zellen','hexagon','Zellen durch Anklicken oder Überstreichen umschalten'],
 ['window','Fenster','square-dashed','Arbeitsfenster aufziehen. Nur vollständige Zellen darin werden verwendet'],
 ['box','Schutzfeld','shield','Ein Rechteck für Anschlüsse oder Beschriftungen freihalten'],
 ['circle','Kreis','circle-dashed','Vom Mittelpunkt einen Schutzkreis aufziehen'],
 ['erase','','eraser','Eine Schutzzone löschen']
]
export function latticeBody(){
 return '<div class="lt-work"><section class="lt-space">'+
 '<div class="lt-bar">'+option('view','solid','3D-Modell','box')+option('view','plan','Raster','grid-2x2')+
 option('view','path','Bahnen','layers-3')+gap+tool('undo','undo-2','Rückgängig · Strg + Z')+
 tool('redo','redo-2','Wiederholen · Strg + Y')+'<i></i>'+tool('minus','zoom-out','Verkleinern')+
 tool('plus','zoom-in','Vergrößern')+tool('fit','scan','Einpassen · F')+'</div>'+
 '<div class="lt-stage"><div class="lt-solid"></div><canvas class="lt-canvas" tabindex="0" aria-label="Raster und Schichtbahnen. Zellen anklicken oder Schutzbereiche aufziehen."></canvas>'+
 '<div class="lt-pill"></div><div class="lt-progress" role="status" hidden></div></div>'+
 '<div class="lt-status"></div>'+
 '<div class="lt-actions" data-for="solid">'+option('before','1','Original')+option('before','0','Entwurf')+
 gap+option('orient','front','Fläche','scan')+option('orient','back','Rückseite','flip-horizontal')+option('orient','iso','3D','rotate-3d')+'</div>'+
 '<div class="lt-actions lt-tools" data-for="plan">'+actions.map(([key,text,icon,tip])=>option('tool',key,text,icon,tip)).join('')+gap+tool('clear','rotate-ccw','Arbeitsfenster, Schutzzonen und ausgeschaltete Zellen zurücksetzen')+'</div>'+
 '<div class="lt-actions" data-for="path">'+option('before','1','Vorher')+option('before','0','Leichtbau')+
 tool('step','chevron-left','Vorige Schicht','-1')+'<input type="range" min="0" max="1" step="1" name="layer" aria-label="Schicht">'+
 tool('step','chevron-right','Nächste Schicht','1')+'<label class="lt-layer"><input type="number" step="1" min="1" name="jump" aria-label="Schichtnummer"><span></span></label></div>'+
 '<div class="lt-metrics"></div></section>'+
 '<aside class="lt-side"><div class="lt-tabs">'+option('panel','input','Entwurf','sliders-horizontal')+option('panel','proof','Probeschnitt','chart-column')+
 '</div><div class="lt-errors" role="alert"></div><div class="lt-scroll"></div></aside></div>'
}
export function latticeFoot(){
 return '<span class="lt-foot"></span>'+gap+button('close','Schließen','','','btn ghost')+
 button('test','Bahnen prüfen','layers-3','','btn')+button('apply','Auf neue Platte','plus','','btn primary')
}
export function statusText(view,tool,standing,previous){
 if(view==='path')return badge('#82cfcf','Wände')+badge('#ffc16f','Brücke oder Teilauflage')+badge('#fc7f93','Auflage unklar')+
  (standing?'<span>Oben Höhe wählen</span>':'')
 if(view==='solid')return previous?
  badge('#99ead9','Fläche')+badge('#ffba76','Rückseite geschützt')+badge('#ff8c8c','Innerer Kanal'):
  'Fläche anklicken · Ziehen dreht · Rechts ziehen verschiebt · Mausrad zoomt'
 return ({cell:'Klicken oder über Zellen streichen · Rechts ziehen verschiebt · Mausrad zoomt',
  box:'Rechteck aufziehen · Die orange Zone bleibt frei',window:'Arbeitsfenster aufziehen · Nur ganze Zellen im Fenster bleiben',
  circle:'Mittelpunkt anklicken und Radius aufziehen',erase:'Orange Schutzzone anklicken und entfernen'})[tool]
}
export function latticeMetrics(state){
 const {field,design,result}=state
 const plan=design?.layout
 if(result){
  const r=result
  return cell('Material',signed(r.grams,2)+' g · '+signed(r.percent,1)+' %',r.grams<0?'good':'warn')+
   cell('Zeitänderung',r.seconds?(r.seconds>0?'+':'−')+time(Math.abs(r.seconds),true):'0 s')+
   cell('Öffnungen geprüft',r.proof.valid+' / '+plan.count,r.proof.ok?'good':'warn')
 }
 return cell('Ganze Zellen',plan?fmt(plan.count,0):'–')+
  cell('Wandstärke',field?mm(field.frame.depth):'–')+
  cell('Volumen entfernt',design?.build?fmt(design.build.removed/1000,2)+' cm³':'–')
}
function direction(n){
 const names=['X','Y','Z']
 const at=n.findIndex(v=>Math.abs(v)>.99999)
 if(at>=0)return (n[at]>0?'+':'−')+names[at]
 return fmt(Math.atan2(n[1],n[0])*180/Math.PI,1)+'° XY'
}
function surfaces(state){
 const frame=state.field?.frame
 const sample=state.study.sample?select('sample',[[1,'Stehend'],[0,'Liegend']],+state.study.standing):''
 const faces=state.planes?.faces.map((s,i)=>[s.id,'F'+(i+1)+' · '+direction(s.n)+' · '+fmt(s.w,1)+' × '+mm(s.h)])||[]
 const choices=state.field?.choices.map(s=>[s.id,mm(s.depth)+' · '+area(s.area)])||[]
 const front=select('front',frame?faces:[['','Fläche wählen'],...faces],frame?.id)
 const back=select('back',choices,frame?.back)
 return '<section>'+heading(state.study.sample?'Beispielplatte':'Wand auswählen',sample)+
  (faces.length?'<div class="lt-surfaces">'+field('Vorderseite',front)+(frame?field('Rückseite',back):'')+'</div>':'')+
  (!frame?note('Eine ebene Wand mit paralleler Rückseite wählen. Die Platte darf flach liegen oder senkrecht stehen.'):
  note('Grün markiert die gewählte Fläche. Bohrungen, Kanäle und vorstehende Teile bleiben geschützt.'))+'</section>'
}
const presets=[['balanced','Standard'],['fine','Fein'],['strong','Breite Stege'],['house','Haus']]
function presetStrip(settings,standing,params){
 return '<div class="lt-presets">'+presets.map(([k,label])=>{
  const sample=latticeDefaults(settings,standing,k)
  const on=['kind','width','side','web','rim','roof'].every(n=>params[n]===sample[n])
  const shape=k==='house'?'M-6 7V-2L0-7L6-2V7Z':'M-6-3L0-7L6-3V3L0 7L-6 3Z'
  const scale=k==='fine'?.68:k==='strong'?.79:.98
  const path='<path d="'+shape+'"/>'
  const svg='<svg aria-hidden="true" width="54" height="26" viewBox="-25 -13 50 26" stroke-width="'+(k==='strong'?1.9:1.3)+'" stroke="currentColor" fill="currentColor" fill-opacity=".09" stroke-linejoin="round"><g transform="scale('+scale+')">'+
   [-16,0,16].map(x=>'<g transform="translate('+x+' 0)">'+path+'</g>').join('')+
   (k==='fine'?[-8,8].map(x=>'<g transform="translate('+x+' 13)">'+path+'</g><g transform="translate('+x+' -13)">'+path+'</g>').join(''):'')+'</g></svg>'
  return '<button type="button" data-lattice="preset" data-key="'+k+'" class="lt-preset" aria-pressed="'+on+'">'+svg+h(label)+'</button>'
 }).join('')+'</div>'
}
function gridSection(state){
 const {field:f,edit,design,study}=state
 const p=edit.request.params,standing=f.frame.standing
 const min=latticeBounds(study.settings,standing)
 const grid=design?.layout.grid
 return '<section>'+heading('Zellform',button('optimize','Versatz suchen','sparkles','','btn small soft','64 Rasterpositionen vergleichen und möglichst viele vollständige Zellen behalten'))+
  presetStrip(study.settings,standing,p)+
  pair(number('width','Zellbreite',p.width,min.width,65),number('side','Gerade Seitenlänge',p.side,min.side,80))+
  pair(number('web','Stegbreite',p.web,min.web,35),number('rim','Randabstand',p.rim,min.rim,65))+
  pair(number('roof','Dachneigung',p.roof,min.roof,70,'°'),standing?
   '<div class="lt-estimate"><span>Linienüberdeckung</span><b>'+(grid?fmt(100*grid.overlap,0)+' %':'–')+'</b></div>':
   number('turn','Drehung',p.turn,-180,180,'°'))+
  (standing?note('Dach ab '+min.roof+'° zur Waagerechten. Die Überdeckung ist ein geometrischer Richtwert.'):note('Die Drehung ändert das Muster innerhalb der Schutzbereiche.'))+
  '<details class="lt-details" data-open="offset"><summary>Rasterversatz und Maße</summary>'+
  pair(number('shiftX','Versatz U',p.shiftX,-100,100,'%'),number('shiftY','Versatz V',p.shiftY,-100,100,'%'))+
  (grid?read('Rasterabstand U × V',fmt(grid.dx,2)+' × '+mm(grid.dy))+read('Kleinster Steg',design.layout.spacing==null?'–':mm(design.layout.spacing)):'')+
  note('Versatz in Prozent des Rasterabstands. Form- und Rasteränderungen schalten alle Einzelzellen wieder ein. Schutzbereiche bleiben erhalten.')+'</details></section>'
}
function regions(state){
 const {edit,guard:i}=state
 const {guards,window,omitted}=edit.request
 const selected=i===-1?window:guards[i]
 const entries=[...(window?[[-1,'Arbeitsfenster']]:[]),...guards.map((g,i)=>[i,'S'+(i+1)+' · '+(g.circle?'Schutzkreis':'Schutzfeld')])]
 const title=heading('Bereiche freihalten',button('view','Zeichnen','square-pen','plan'))
 const coords=selected?(selected.circle?
  pair(number('gx','Mitte U',selected.x,-9999,9999),number('gy','Mitte V',selected.y,-9999,9999))+
   number('gr','Radius',selected.r,.1,9999):
  pair(number('gx','Links U',selected.x,-9999,9999),number('gy','Unten V',selected.y,-9999,9999))+
  pair(number('gw','Breite',selected.X-selected.x,.1,9999),number('gh','Höhe',selected.Y-selected.y,.1,9999))):''
 return '<section>'+title+note('Im Raster ganze Zellen ausschalten, ein Fenster aufziehen oder Platz für Schrauben und Anschlüsse reservieren.')+
  (entries.length?'<div class="lt-pick">'+select('guard',entries,i)+tool('remove','trash-2','Markierten Bereich entfernen')+'</div>'+coords+
  note('U verläuft nach rechts, V nach oben. Der Ursprung liegt in der Mitte der umschließenden Fläche.'):'')+
  (omitted.length?button('restore','Alle Zellen einschalten','rotate-ccw'):'')+'</section>'
}
export function latticeInputs(state){
 const {study,field:f}=state
 const {line,layer}=study.settings
 return surfaces(state)+(f&&state.edit?gridSection(state)+regions(state)+
  '<section>'+heading('Bauteil und Prozess')+
  read('Gemeinsame Fläche',area(f.common))+read('Verdeckte Hohlräume',area(f.voidArea))+
  read('Nach Abzug der Hindernisse',area(f.available))+read('Nach Rand und Schutzfeldern',state.design?area(state.design.layout.area):'–')+
  read('Schicht · Außenlinie',mm(layer)+' · '+mm(line))+
  note('Beide Probeschnitte verwenden dieselbe Schichthöhe und dasselbe Filament in Platz '+study.slot+'. Stützen, Rand und Maßkorrekturen sind aus.')+
  note('Auf die neue Platte kommt nur dieses Teil. Bemalung, lokale Einstellungen und Schichtaktionen bleiben auf dem Original.')+'</section>':'')
}
function compareTable(state){
 const {before:a,after:b}=state.result
 const rows=[['Verbrauch',grams(a.grams),grams(b.grams)],['Druckzeit',time(a.seconds,true),time(b.seconds,true)],
  ['Längste Brücke',mm(a.longest),mm(b.longest)],['Ohne klare Auflage',mm(a.loose),mm(b.loose)],
  ['Längste freie Strecke',mm(a.longestLoose),mm(b.longestLoose)],['Kritische Fläche',area(a.unsupported),area(b.unsupported)]]
 return '<div class="lt-compare"><div><span>Gesamtes Teil</span><span>Vorher</span><span>Leichtbau</span></div>'+
  rows.map(([l,x,y])=>'<div><span>'+h(l)+'</span><b>'+h(x)+'</b><b>'+h(y)+'</b></div>').join('')+'</div>'
}
export function latticeResults(state){
 const r=state.result,q=r.proof
 const msg=r.grams<0?fmt(-r.grams,2)+' g weniger Filament':r.grams>0?grams(r.grams)+' Mehrverbrauch':'Gleicher Materialbedarf'
 const difference=r.seconds===0?'gleich lange':time(Math.abs(r.seconds),true)+(r.seconds>0?' länger':' kürzer')
 const checks=q.ok?fmt(q.checked,0)+' innere Querschnitte frei, beide Seiten mit Wandbahnen.':
  q.valid+' von '+q.cells.length+' Öffnungen bestätigt. '+q.blocked+' blockierte Querschnitte, '+q.missing+' mit fehlender Seitenbahn.'
 return '<section>'+heading(msg)+note('Druckzeit '+difference+' · '+fmt(r.before.layers,0)+' Schichten')+
  compareTable(state)+(r.grams>=0?notice('Zusätzliche Außenwände können mehr wiegen als die entfernte Füllung. Größere Zellen testen.','bad'):'')+
  (r.risk>.1?notice('Kritische Fläche steigt um etwa '+area(r.risk)+'. Steilere Dächer oder größere Stege testen.','bad'):'')+
  (r.after.worst!=null?button('worst','Auffälligste Schicht zeigen','scan-line'):'')+'</section>'+
  '<section>'+heading('Druckwege der Öffnungen')+notice(checks,q.ok?'good':'bad')+
  '<div class="lt-pick">'+select('opening',q.cells.map((c,i)=>[c.id,'Zelle '+(i+1)+' · '+c.checked+' Querschnitte'+(c.failures||c.checked<2?' · prüfen':'')]),state.focus)+tool('focus','scan','Zur gewählten Zelle springen')+'</div>'+
  note('Je Schicht wird das Innere mit 0,8 Linienbreiten Rand geprüft. Spitzen unter 3,2 Linienbreiten bleiben ausgenommen.')+
  note('Auflagewerte sind Näherungen für das ganze Bauteil. Die kritische Fläche umfasst freie Strecken und Brücken über '+mm(r.after.maxSpan)+' bei '+mm(r.after.grid)+' Rasterweite.')+
  '</section><section>'+heading('Vor dem Druck')+
  note('Öffnungen schwächen das Bauteil. Lastpfade, Kühlung und Bettkontakt selbst beurteilen. Die Prüfung berechnet keine Festigkeit.')+
  note('Nur das Einzelteil wird kopiert. Für beide Varianten gelten feste Schichthöhen, keine Stützen, kein Rand und keine Maßkorrekturen. Lokale Einstellungen, Bemalung und Schichtaktionen bleiben auf dem Original.')+
  r.warnings.map(s=>notice(s,'bad')).join('')+'</section>'
}

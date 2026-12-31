import {h,ic,fmt,field,numberInput,opt,time,btn,grams} from './base.mjs'
import {braceSelection,remainingBraces} from '../core/braces-edit.mjs'

const mm=v=>fmt(v,2)+' mm'
const area=v=>fmt(v,2)+' mm²'
const row=(label,text)=>'<div class="br-read"><span>'+h(label)+'</span><b>'+h(text)+'</b></div>'
const cell=(label,text,cls='')=>'<span class="br-cell '+cls+'"><small>'+h(label)+'</small><b>'+h(text)+'</b></span>'
const cells=body=>'<div class="br-cells">'+body+'</div>'
const headline=label=>'<h3>'+h(label)+'</h3>'
const note=text=>'<p class="br-note">'+h(text)+'</p>'
export const button=(key,label,icon='',value='',cls='btn small',tip='',disabled=false)=>
 '<button type="button" class="'+cls+'" data-br="'+key+'" data-key="'+h(value)+'"'+
 (tip?' aria-label="'+h(tip)+'" data-tip="'+h(tip)+'"':'')+(disabled?' disabled':'')+'>'+ic(icon,16)+h(label)+'</button>'
const tool=(key,icon,tip,value='',disabled=false)=>button(key,'',icon,value,'ib',tip,disabled)
const choice=(name,label,opts,value)=>'<select name="'+name+'" aria-label="'+h(label)+'">'+opts.map(([k,t])=>opt(k,t,value)).join('')+'</select>'
const number=(name,label,value,min,max,unit='mm')=>field(label,numberInput(name,Math.round(value*1000)/1000,min,max,'any',unit,'required'))
const pair=(a,b)=>'<div class="br-fields">'+a+b+'</div>'
const actions=(...buttons)=>'<div class="br-actions">'+buttons.join('')+'</div>'
const segment=(key,items,cls='br-segment')=>'<div class="'+cls+'">'+items.map(([v,t,i,tip])=>button(key,t,i,v,'br-choice',tip)).join('')+'</div>'
export const notice=(text,kind='')=>'<div class="br-note-box '+kind+'">'+ic(kind==='bad'?'triangle-alert':kind==='good'?'circle-check':'info',15)+'<span>'+h(text)+'</span></div>'
const cameras=[['underside','Schräg unten'],['bottom','Unterseite'],['front','Vorne'],['side','Rechts'],['upper','Schräg oben'],['top','Oberseite']]
const methods=[['new','Neuer Punkt','plus','Auf eine freie Unterseite klicken'],['move','Verschieben','move','Den aktiven Kontakt neu setzen'],['foot','Fuß setzen','target','Position auf dem Druckbett wählen'],['branch','Verzweigen','git-fork','Punkt am selben Stamm anlegen']]
const tabs=[['point','Kontakt','crosshair'],['stem','Stamm','git-branch'],['proof','Vergleich','chart-column']]

export function bracesBody(){
 return '<div class="br-work"><section class="br-space"><div class="br-bar">'+
  segment('view',[['scene','Modell','box'],['lens','Bahnlupe','scan-line','Echte Auflagebahnen nach dem Probeschnitt']])+
  '<span class="grow"></span><div class="br-camera">'+choice('camera','Blickrichtung',cameras,'underside')+
  tool('fit','maximize-2','Ansicht einpassen · F')+tool('ghost','eye','Bauteil durchscheinend anzeigen')+
  tool('risk','layers-3','Freie Bahnen der Ausgangslage zeigen')+'</div>'+
  '<div class="br-lens-tools" hidden>'+tool('fit','maximize-2','Bahnlupe zurücksetzen')+'</div></div>'+
  '<div class="br-stage"><div class="br-world"></div><canvas class="br-lens" hidden aria-label="Gedruckte Bahnen im Bereich der Auflage"></canvas>'+
  '<div class="br-overlay"></div><div class="br-pill"></div><div class="br-hud"></div>'+
  '<div class="br-progress" role="status" hidden></div></div>'+
  '<div class="br-scene-foot"><div class="br-modebar">'+segment('mode',methods)+
  '<span class="grow"></span>'+tool('undo','undo-2','Letzte Änderung zurücknehmen')+
  tool('redo','redo-2','Änderung wiederholen')+'</div><div class="br-status"></div></div>'+
  '<div class="br-lens-foot" hidden>'+segment('lens',[['both','Deckung'],['cap','Auflage'],['model','Unterseite'],['before','Ohne Stützen']])+
  '<div class="br-lens-legend"></div></div><div class="br-metrics"></div></section>'+
  '<aside class="br-side">'+segment('tab',tabs,'br-tabs')+
  '<div class="br-pick"></div><div class="br-errors" aria-live="polite"></div><div class="br-caution" role="note"></div><div class="br-scroll"></div></aside></div>'
}
export function bracesFoot(){
 return '<label class="br-auto"><input type="checkbox" name="with-auto" checked>Automatik mitprüfen</label>'+
  '<span class="br-note-foot grow"></span>'+btn('dismiss','Schließen')+
  button('test','Bahnen prüfen','layers-3','','btn soft')+button('apply','Kopie anlegen','copy-plus','','btn primary')
}

export function selectionBar(edit){
 const {contacts,point}=braceSelection(edit)
 if(!point)return ''
 return choice('contact','Aktiver Stützpunkt',contacts.map(p=>[p.id,'P'+p.id+' · '+({bridge:'Steg',pin:'Spitze',pad:'Teller'}[p.shape])+' · Z '+mm(p.z)]),point.id)+
  tool('focus','focus','Auf diesen Punkt zoomen')+tool('remove','trash-2','Diesen Punkt entfernen · Entf')+tool('clear','rotate-ccw','Alle Punkte entfernen')
}

function processInfo(study){
 const {settings:s}=study
 return '<details class="br-info"><summary>'+ic('layers',15)+'Prozess der Kopie</summary>'+
 row('Schicht / Anfang',mm(s.layer)+' / '+mm(s.first))+row('Düse / Linie',mm(s.nozzle)+' / '+mm(s.line))+
 row('Filament der Stützen','Platz '+study.slot)+
 note('Feste Höhe, schichtweise, ohne automatische Stützen, Rand, Floß, Spiralmodus oder XY-Korrektur. Alle Körper bleiben als Gruppe zusammen.')+
 note('Bemalung für Farbe und Naht bleibt erhalten. Lokale Einstellungen, Stützmalerei, Schichtaktionen und eigene Turmposition bleiben beim Original.')+
 note('Die Projektion schätzt die Auflage mit Luftspalt. Material, Kühlung, Durchhang und Ablösbarkeit am Druck prüfen.')+'</details>'
}

export function welcome(study){
 const ref=study.reference
 const intro='<div class="br-intro">'+ic('crosshair',23)+'<div>'+headline('Unterseite wählen')+
 note('Modell durch Ziehen drehen. Klicke unter einen Ausleger oder eine Brücke, um einen Kontakt zu setzen.')+'</div></div>'
 let body=(study.stale?notice('Gespeicherte Stützpunkte passen nicht mehr zur Auswahl. Alle ausgewählten Teile werden als neue Ausgangsgruppe geprüft.','bad'):'')+intro
 if(ref){
  const n=ref.suggestions.length
  if(n)body+='<section class="br-suggest">'+headline('Aus den Druckbahnen')+note('Die markierten Stellen haben freie Bahnen und Platz für einen Fuß. Übernimm einen Vorschlag im Modell oder alle zusammen.')+
   button('suggest',n===1?'Vorschlag übernehmen':n+' Vorschläge übernehmen','sparkles','','btn soft')+'</section>'
  else body+=note('Kein eindeutiger Vorschlag. Bei Bedarf einen Punkt manuell setzen.')
  body+='<section>'+headline('Ohne Stützen')+row('Längste Brücke',mm(ref.summary.longest))+row('Einseitig frei',mm(ref.summary.longestLoose))+
   row('Material / Zeit',grams(ref.summary.grams)+' · '+time(ref.summary.seconds))+'</section>'
 }else body+=note('Zuerst werden die Schichten auf einer temporären Kopie mit deinem Druckprofil geprüft.')
 return body+processInfo(study)
}

function coordinateInputs(prefix,origin,label){
 return pair(number(prefix+'x',label+' X',origin.x,-100000,100000),number(prefix+'y',label+' Y',origin.y,-100000,100000))
}
export function pointPanel(study,edit,layout){
 const {settings:s}=edit,{point:p,family}=braceSelection(edit)
 const t=layout?.tips.find(t=>t.id===p.id)
 const choices=[['pin','Spitze','cone','Kleine punktuelle Auflage'],['pad','Teller','circle-dot','Breitere kreisförmige Auflage'],['bridge','Steg','minus','Längliche Auflage quer zu den Bahnen']]
 let body=(study.rescaled?notice('Düse oder Schichtprofil haben sich geändert. Maße und Luftspalt prüfen.'):'')+headline('Auflage')+segment('shape',choices)
 if(p.shape==='bridge'){
  const manual=p.turn!==null
  body+=pair(number('span','Länge',p.span,4.7*s.line,28),
   field('Richtung',choice('angle-mode','Richtung',[[0,t?.contour?'Höhenlinie':'Quer zur Bahn'],[1,'Eigener Winkel']],+manual)))
  if(manual)body+=number('turn','Winkel zur X-Achse',p.turn,-360,360,'°')
  else if(t)body+=row('Drehung zur X-Achse',fmt(t.head.turn,2)+'°')
 }
 body+=coordinateInputs('p',p,'Kontakt')
 body+=field('Luftspalt für alle Punkte',choice('gap','Freie Schichten',[1,2,3].map(n=>[n,n+(n===1?' freie Schicht':' freie Schichten')+' · '+mm(s.layer*n)]),s.gap))
 if(t){
  body+='<section class="br-match">'+headline('Tatsächliche Schichten')+
   row('Letzte Auflage','S'+(t.top+1)+' · Z '+mm(t.topZ))+
   row('Erste Modellbahn','S'+(t.target+1)+' · Z '+mm(t.targetZ))+
   row('Abstand zum Netz',mm(t.delta))+
   (t.reduced?row('Breite an Schräge',mm(t.head.r*2)):'')+
   note(t.lowered?'Auflage an die tiefer liegende Flanke angepasst.':'Die Höhe der freien Schichten wird zwischen Auflagenoberseite und Bahnboden gemessen.')+'</section>'
 }
 const extra=remainingBraces(edit,study.reference?.suggestions).length
 return body+actions(button('tab','Stamm '+family.id+' bearbeiten','git-branch','stem','btn small outline'))+
  (extra?button('suggest',extra===1?'Weiteren Vorschlag ergänzen':extra+' weitere Vorschläge ergänzen','sparkles','','btn small soft'):'')+processInfo(study)
}

export function stemPanel(study,edit,layout){
 const {family:f,point:p,buddy}=braceSelection(edit)
 const t=layout?.trees.find(t=>t.id===f.id),s=edit.settings
 const styles=[['round','Rund','cylinder','Kreisförmiger Stamm'],['rib','Rippe','triangle-right','Drei tragende Außenrippen'],['hollow','Hohl','circle-dashed','Breitere Wand mit offener Unterseite']]
 let body=headline('Stamm '+f.id+' · '+f.contacts.map(p=>'P'+p.id).join(' + '))+segment('style',styles)
 body+=coordinateInputs('b',f.base,'Fuß')+
  actions(button('center','Mittig','align-horizontal-justify-center'),button('mode','Auf Bett setzen','target','foot'))
 if(t)body+=row('Größte Neigung',fmt(t.tilt)+'° ab Lot')+row('Kleinster Netzabstand',mm(t.clearance))
 if(t?.compact)body+=note('Kompakter Fuß für niedrige Unterseiten. Zwei volle Schichten bilden die Fußplatte.')
 if(f.contacts.length>1){
  body+='<section class="br-fork">'+row('Verzweigung',t?mm(t.join)+' hoch':fmt(f.fork)+' %')+
  '<input type="range" min="0" max="100" step="1" value="'+f.fork+'" name="fork" aria-label="Verzweigung im verfügbaren Höhenbereich">'+
  actions(button('split','P'+p.id+' abtrennen','split'),button('mode','Ast ergänzen','git-fork','branch'))+'</section>'
 }
 if(buddy){
  const others=edit.families.filter(a=>a!==f&&a.contacts.length+f.contacts.length<=6)
  body+=actions(choice('buddy','Mit welchem Stamm verbinden',others.map(a=>[a.id,'Stamm '+a.id+' · '+a.contacts.map(p=>'P'+p.id).join(', ')]),buddy.id),
    button('join','Verbinden','git-merge'))
 }
 body+='<section>'+headline('Durchmesser für alle Stämme')+
 '<div class="br-triple">'+number('foot','Fuß',s.foot,1,80)+number('stem','Stamm',s.stem,1,35)+number('neck','Hals',s.neck,.3,15)+'</div>'+
 note('Der schmale Hals sitzt unter der Auflage. Dickere Stämme und größere Füße brauchen mehr Platz.')+
 button('restore','Profilmaße','rotate-ccw','','btn small ghost')+'</section>'
 return body+processInfo(study)
}

const scoreRow=(name,summary,on=false)=>'<div class="br-score'+(on?' active':'')+'"><b>'+h(name)+'</b>'+
 '<span>'+mm(summary.longest)+'</span><span>'+mm(summary.longestLoose)+'</span><span>'+grams(summary.grams)+'</span></div>'
export function concern(study,proof){
 const base=study.reference.summary,after=proof.summary
 if(after.longestLoose>base.longestLoose+.35||after.loose>base.loose+Math.max(3,base.loose*.04))
  return 'Einseitig freie Abschnitte nehmen zu. Prüfe Richtung und Länge der Auflagen.'
 if(after.longest>base.longest+.65)
  return 'Die längste beidseitige Brücke wächst. Prüfe die übrigen freien Stellen.'
 if(proof.automatic&&after.grams>=proof.automatic.grams&&after.longestLoose>=proof.automatic.longestLoose&&after.longest>=proof.automatic.longest)
  return 'Die Automatik braucht hier höchstens gleich viel Material und erreicht kürzere oder gleich lange freie Abschnitte.'
 return ''
}
export function proofPanel(study,edit,proof){
 const before=study.reference?.summary
 if(!proof)return headline('Bahnen vergleichen')+note('Der Probeschnitt prüft den Weg vom Fuß bis zur letzten gedruckten Spitze und misst den Luftspalt für jeden Kontakt.')+
  note('Auf Wunsch werden zusätzlich automatische Stützen ab dem Druckbett mit 45° geprüft.')+
  button('test','Bahnen prüfen','layers-3','','btn soft')+processInfo(study)
 const {summary:a,automatic:auto}=proof
 const {point:p}=braceSelection(edit)
 const check=proof.checks.find(c=>c.id===p?.id)
 let body=headline('Gesamtes Bauteil')+
  '<div class="br-board"><div class="br-score labels"><span>Variante</span><span>Brücke</span><span>Einseitig</span><span>Masse</span></div>'+
  scoreRow('Ohne',before)+scoreRow('Punkte',a,true)+(auto?scoreRow('Auto',auto):'')+'</div>'+
  note('Längster freier Abschnitt mit Auflage an beiden oder an einem Ende. Geringere Werte sind günstiger.')+
  row('Zeit ohne / Punkte',time(before.seconds)+' / '+time(a.seconds))+
  row('Einseitig frei gesamt',mm(before.loose)+' → '+mm(a.loose))+
  row('Differenz zur Basis',(a.extra>0?'+':'')+grams(a.extra))
 if(auto){
  body+=row('Zeit mit Automatik',time(auto.seconds))+
   row(a.grams<=auto.grams?'Ersparnis zur Automatik':'Mehr als Automatik',grams(Math.abs(auto.grams-a.grams)))
 }
 if(proof.issue)body+=notice('Automatik konnte nicht geprüft werden. '+proof.issue,'bad')
 body+=notice('Alle Kontakte sind bis zur letzten Bahn verbunden. Zusammen bieten sie '+area(a.area)+' zusätzliche projizierte Auflage.','good')
 if(check){
  body+='<section class="br-match">'+headline('Punkt '+p.id+' · Schicht '+(check.top+1)+' → '+(check.target+1))+
   row('Zusätzliche Auflage',area(check.area))+
   row('Anteil am Kopf',fmt(check.ratio*100)+' %')+
   row('Geprüfter Luftspalt',mm(check.gap))+
   button('view','Bahnen ansehen','scan-line','lens','btn small soft')+'</section>'
 }
 body+=note('Die Projektion zeigt keine mechanische Festigkeit. Durchhang und Ablösbarkeit hängen auch von Material, Lüfter und Temperatur ab.')
 if(proof.warnings.length)body+='<details class="br-info"><summary>Hinweise aus dem Schnitt</summary>'+proof.warnings.map(note).join('')+'</details>'
 return body+processInfo(study)
}

export function metrics(study,edit,layout,proof){
 const {settings:s}=edit,{contacts}=braceSelection(edit)
 if(proof)return cells(cell('Zusätzliche Auflage',area(proof.summary.area),'plus')+
  cell('Brücke',mm(study.reference.summary.longest)+' → '+mm(proof.summary.longest))+
  cell('Gesamtmasse',grams(proof.summary.grams)))
 if(layout)return cells(cell('Stämme / Kontakte',layout.trees.length+' / '+layout.tips.length)+
  cell('Luftspalt',mm(s.gap*s.layer))+cell('Stützvolumen',fmt(layout.volume/1000,2)+' cm³'))
 return cells(cell('Anfang / Schicht',mm(s.first)+' / '+mm(s.layer))+
  cell('Linienbreite',mm(s.line))+cell('Kontakte',contacts.length+' von 24'))
}

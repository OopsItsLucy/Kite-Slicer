import {lx} from './language.mjs'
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
export function bracesBody(){
 const cameras=[['underside',lx('Schräg unten')],['bottom',lx('Unterseite')],['front',lx('Vorne')],['side',lx('Rechts')],['upper',lx('Schräg oben')],['top',lx('Oberseite')]]
 const methods=[['new',lx('Neuer Punkt'),'plus',lx('Auf eine freie Unterseite klicken')],['move',lx('Verschieben'),'move',lx('Den aktiven Kontakt neu setzen')],['foot',lx('Fuß setzen'),'target',lx('Position auf dem Druckbett wählen')],['branch',lx('Verzweigen'),'git-fork',lx('Punkt am selben Stamm anlegen')]]
 const tabs=[['point',lx('Kontakt'),'crosshair'],['stem',lx('Stamm'),'git-branch'],['proof',lx('Vergleich'),'chart-column']]
 return '<div class="br-work"><section class="br-space"><div class="br-bar">'+
  segment('view',[['scene',lx('Modell'),'box'],['lens',lx('Bahnlupe'),'scan-line',lx('Echte Auflagebahnen nach dem Probeschnitt')]])+
  '<span class="grow"></span><div class="br-camera">'+choice('camera',lx('Blickrichtung'),cameras,'underside')+
  tool('fit','maximize-2',lx('Ansicht einpassen · F'))+tool('ghost','eye',lx('Bauteil durchscheinend anzeigen'))+
  tool('risk','layers-3',lx('Freie Bahnen der Ausgangslage zeigen'))+'</div>'+
  '<div class="br-lens-tools" hidden>'+tool('fit','maximize-2',lx('Bahnlupe zurücksetzen'))+'</div></div>'+
  ('<div class="br-stage"><div class="br-world"></div><canvas class="br-lens" hidden aria-label="'+lx('Gedruckte Bahnen im Bereich der Auflage')+'"></canvas>')+
  '<div class="br-overlay"></div><div class="br-pill"></div><div class="br-hud"></div>'+
  '<div class="br-progress" role="status" hidden></div></div>'+
  '<div class="br-scene-foot"><div class="br-modebar">'+segment('mode',methods)+
  '<span class="grow"></span>'+tool('undo','undo-2',lx('Letzte Änderung zurücknehmen'))+
  tool('redo','redo-2',lx('Änderung wiederholen'))+'</div><div class="br-status"></div></div>'+
  '<div class="br-lens-foot" hidden>'+segment('lens',[['both',lx('Deckung')],['cap',lx('Auflage')],['model',lx('Unterseite')],['before',lx('Ohne Stützen')]])+
  '<div class="br-lens-legend"></div></div><div class="br-metrics"></div></section>'+
  '<aside class="br-side">'+segment('tab',tabs,'br-tabs')+
  '<div class="br-pick"></div><div class="br-errors" aria-live="polite"></div><div class="br-caution" role="note"></div><div class="br-scroll"></div></aside></div>'
}
export function bracesFoot(){
 return ('<label class="br-auto"><input type="checkbox" name="with-auto" checked>'+lx('Automatik mitprüfen')+'</label>')+
  '<span class="br-note-foot grow"></span>'+btn('dismiss',lx('Schließen'))+
  button('test',lx('Bahnen prüfen'),'layers-3','','btn soft')+button('apply',lx('Kopie anlegen'),'copy-plus','','btn primary')
}

export function selectionBar(edit){
 const {contacts,point}=braceSelection(edit)
 if(!point)return ''
 return choice('contact',lx('Aktiver Stützpunkt'),contacts.map(p=>[p.id,'P'+p.id+' · '+({bridge:lx('Steg'),pin:lx('Spitze'),pad:lx('Teller')}[p.shape])+' · Z '+mm(p.z)]),point.id)+
  tool('focus','focus',lx('Auf diesen Punkt zoomen'))+tool('remove','trash-2',lx('Diesen Punkt entfernen · Entf'))+tool('clear','rotate-ccw',lx('Alle Punkte entfernen'))
}

function processInfo(study){
 const {settings:s}=study
 return '<details class="br-info"><summary>'+ic('layers',15)+(lx('Prozess der Kopie')+'</summary>')+
 row(lx('Schicht / Anfang'),mm(s.layer)+' / '+mm(s.first))+row(lx('Düse / Linie'),mm(s.nozzle)+' / '+mm(s.line))+
 row(lx('Filament der Stützen'),(lx('Platz')+' ')+study.slot)+
 note(lx('Feste Höhe, schichtweise, ohne automatische Stützen, Rand, Floß, Spiralmodus oder XY-Korrektur. Alle Körper bleiben als Gruppe zusammen.'))+
 note(lx('Bemalung für Farbe und Naht bleibt erhalten. Lokale Einstellungen, Stützmalerei, Schichtaktionen und eigene Turmposition bleiben beim Original.'))+
 note(lx('Die Projektion schätzt die Auflage mit Luftspalt. Material, Kühlung, Durchhang und Ablösbarkeit am Druck prüfen.'))+'</details>'
}

export function welcome(study){
 const ref=study.reference
 const intro='<div class="br-intro">'+ic('crosshair',23)+'<div>'+headline(lx('Unterseite wählen'))+
 note(lx('Modell durch Ziehen drehen. Klicke unter einen Ausleger oder eine Brücke, um einen Kontakt zu setzen.'))+'</div></div>'
 let body=(study.stale?notice(lx('Gespeicherte Stützpunkte passen nicht mehr zur Auswahl. Alle ausgewählten Teile werden als neue Ausgangsgruppe geprüft.'),'bad'):'')+intro
 if(ref){
  const n=ref.suggestions.length
  if(n)body+='<section class="br-suggest">'+headline(lx('Aus den Druckbahnen'))+note(lx('Die markierten Stellen haben freie Bahnen und Platz für einen Fuß. Übernimm einen Vorschlag im Modell oder alle zusammen.'))+
   button('suggest',n===1?lx('Vorschlag übernehmen'):n+(' '+lx('Vorschläge übernehmen')),'sparkles','','btn soft')+'</section>'
  else body+=note(lx('Kein eindeutiger Vorschlag. Bei Bedarf einen Punkt manuell setzen.'))
  body+='<section>'+headline(lx('Ohne Stützen'))+row(lx('Längste Brücke'),mm(ref.summary.longest))+row(lx('Einseitig frei'),mm(ref.summary.longestLoose))+
   row(lx('Material / Zeit'),grams(ref.summary.grams)+' · '+time(ref.summary.seconds))+'</section>'
 }else body+=note(lx('Zuerst werden die Schichten auf einer temporären Kopie mit deinem Druckprofil geprüft.'))
 return body+processInfo(study)
}

function coordinateInputs(prefix,origin,label){
 return pair(number(prefix+'x',label+' X',origin.x,-100000,100000),number(prefix+'y',label+' Y',origin.y,-100000,100000))
}
export function pointPanel(study,edit,layout){
 const {settings:s}=edit,{point:p,family}=braceSelection(edit)
 const t=layout?.tips.find(t=>t.id===p.id)
 const choices=[['pin',lx('Spitze'),'cone',lx('Kleine punktuelle Auflage')],['pad',lx('Teller'),'circle-dot',lx('Breitere kreisförmige Auflage')],['bridge',lx('Steg'),'minus',lx('Längliche Auflage quer zu den Bahnen')]]
 let body=(study.rescaled?notice(lx('Düse oder Schichtprofil haben sich geändert. Maße und Luftspalt prüfen.')):'')+headline(lx('Auflage'))+segment('shape',choices)
 if(p.shape==='bridge'){
  const manual=p.turn!==null
  body+=pair(number('span',lx('Länge'),p.span,4.7*s.line,28),
   field(lx('Richtung'),choice('angle-mode',lx('Richtung'),[[0,t?.contour?lx('Höhenlinie'):lx('Quer zur Bahn')],[1,lx('Eigener Winkel')]],+manual)))
  if(manual)body+=number('turn',lx('Winkel zur X-Achse'),p.turn,-360,360,'°')
  else if(t)body+=row(lx('Drehung zur X-Achse'),fmt(t.head.turn,2)+'°')
 }
 body+=coordinateInputs('p',p,lx('Kontakt'))
 body+=field(lx('Luftspalt für alle Punkte'),choice('gap',lx('Freie Schichten'),[1,2,3].map(n=>[n,n+(n===1?(' '+lx('freie Schicht')):(' '+lx('freie Schichten')))+' · '+mm(s.layer*n)]),s.gap))
 if(t){
  body+='<section class="br-match">'+headline(lx('Tatsächliche Schichten'))+
   row(lx('Letzte Auflage'),'S'+(t.top+1)+' · Z '+mm(t.topZ))+
   row(lx('Erste Modellbahn'),'S'+(t.target+1)+' · Z '+mm(t.targetZ))+
   row(lx('Abstand zum Netz'),mm(t.delta))+
   (t.reduced?row(lx('Breite an Schräge'),mm(t.head.r*2)):'')+
   note(t.lowered?lx('Auflage an die tiefer liegende Flanke angepasst.'):lx('Die Höhe der freien Schichten wird zwischen Auflagenoberseite und Bahnboden gemessen.'))+'</section>'
 }
 const extra=remainingBraces(edit,study.reference?.suggestions).length
 return body+actions(button('tab',(lx('Stamm')+' ')+family.id+' bearbeiten','git-branch','stem','btn small outline'))+
  (extra?button('suggest',extra===1?lx('Weiteren Vorschlag ergänzen'):extra+(' '+lx('weitere Vorschläge ergänzen')),'sparkles','','btn small soft'):'')+processInfo(study)
}

export function stemPanel(study,edit,layout){
 const {family:f,point:p,buddy}=braceSelection(edit)
 const t=layout?.trees.find(t=>t.id===f.id),s=edit.settings
 const styles=[['round',lx('Rund'),'cylinder',lx('Kreisförmiger Stamm')],['rib',lx('Rippe'),'triangle-right',lx('Drei tragende Außenrippen')],['hollow',lx('Hohl'),'circle-dashed',lx('Breitere Wand mit offener Unterseite')]]
 let body=headline((lx('Stamm')+' ')+f.id+' · '+f.contacts.map(p=>'P'+p.id).join(' + '))+segment('style',styles)
 body+=coordinateInputs('b',f.base,lx('Fuß'))+
  actions(button('center',lx('Mittig'),'align-horizontal-justify-center'),button('mode',lx('Auf Bett setzen'),'target','foot'))
 if(t)body+=row(lx('Größte Neigung'),fmt(t.tilt)+lx('° ab Lot'))+row(lx('Kleinster Netzabstand'),mm(t.clearance))
 if(t?.compact)body+=note(lx('Kompakter Fuß für niedrige Unterseiten. Zwei volle Schichten bilden die Fußplatte.'))
 if(f.contacts.length>1){
  body+='<section class="br-fork">'+row(lx('Verzweigung'),t?mm(t.join)+' hoch':fmt(f.fork)+' %')+
  '<input type="range" min="0" max="100" step="1" value="'+f.fork+('" name="fork" aria-label="'+lx('Verzweigung im verfügbaren Höhenbereich')+'">')+
  actions(button('split','P'+p.id+' abtrennen','split'),button('mode',lx('Ast ergänzen'),'git-fork','branch'))+'</section>'
 }
 if(buddy){
  const others=edit.families.filter(a=>a!==f&&a.contacts.length+f.contacts.length<=6)
  body+=actions(choice('buddy',lx('Mit welchem Stamm verbinden'),others.map(a=>[a.id,(lx('Stamm')+' ')+a.id+' · '+a.contacts.map(p=>'P'+p.id).join(', ')]),buddy.id),
    button('join',lx('Verbinden'),'git-merge'))
 }
 body+='<section>'+headline(lx('Durchmesser für alle Stämme'))+
 '<div class="br-triple">'+number('foot',lx('Fuß'),s.foot,1,80)+number('stem',lx('Stamm'),s.stem,1,35)+number('neck',lx('Hals'),s.neck,.3,15)+'</div>'+
 note(lx('Der schmale Hals sitzt unter der Auflage. Dickere Stämme und größere Füße brauchen mehr Platz.'))+
 button('restore',lx('Profilmaße'),'rotate-ccw','','btn small ghost')+'</section>'
 return body+processInfo(study)
}

const scoreRow=(name,summary,on=false)=>'<div class="br-score'+(on?' active':'')+'"><b>'+h(name)+'</b>'+
 '<span>'+mm(summary.longest)+'</span><span>'+mm(summary.longestLoose)+'</span><span>'+grams(summary.grams)+'</span></div>'
export function concern(study,proof){
 const base=study.reference.summary,after=proof.summary
 if(after.longestLoose>base.longestLoose+.35||after.loose>base.loose+Math.max(3,base.loose*.04))
  return lx('Einseitig freie Abschnitte nehmen zu. Prüfe Richtung und Länge der Auflagen.')
 if(after.longest>base.longest+.65)
  return lx('Die längste beidseitige Brücke wächst. Prüfe die übrigen freien Stellen.')
 if(proof.automatic&&after.grams>=proof.automatic.grams&&after.longestLoose>=proof.automatic.longestLoose&&after.longest>=proof.automatic.longest)
  return lx('Die Automatik braucht hier höchstens gleich viel Material und erreicht kürzere oder gleich lange freie Abschnitte.')
 return ''
}
export function proofPanel(study,edit,proof){
 const before=study.reference?.summary
 if(!proof)return headline(lx('Bahnen vergleichen'))+note(lx('Der Probeschnitt prüft den Weg vom Fuß bis zur letzten gedruckten Spitze und misst den Luftspalt für jeden Kontakt.'))+
  note(lx('Auf Wunsch werden zusätzlich automatische Stützen ab dem Druckbett mit 45° geprüft.'))+
  button('test',lx('Bahnen prüfen'),'layers-3','','btn soft')+processInfo(study)
 const {summary:a,automatic:auto}=proof
 const {point:p}=braceSelection(edit)
 const check=proof.checks.find(c=>c.id===p?.id)
 let body=headline(lx('Gesamtes Bauteil'))+
  ('<div class="br-board"><div class="br-score labels"><span>'+lx('Variante')+'</span><span>'+lx('Brücke')+'</span><span>'+lx('Einseitig')+'</span><span>'+lx('Masse')+'</span></div>')+
  scoreRow(lx('Ohne'),before)+scoreRow(lx('Punkte'),a,true)+(auto?scoreRow('Auto',auto):'')+'</div>'+
  note(lx('Längster freier Abschnitt mit Auflage an beiden oder an einem Ende. Geringere Werte sind günstiger.'))+
  row(lx('Zeit ohne / Punkte'),time(before.seconds)+' / '+time(a.seconds))+
  row(lx('Einseitig frei gesamt'),mm(before.loose)+' → '+mm(a.loose))+
  row(lx('Differenz zur Basis'),(a.extra>0?'+':'')+grams(a.extra))
 if(auto){
  body+=row(lx('Zeit mit Automatik'),time(auto.seconds))+
   row(a.grams<=auto.grams?lx('Ersparnis zur Automatik'):lx('Mehr als Automatik'),grams(Math.abs(auto.grams-a.grams)))
 }
 if(proof.issue)body+=notice((lx('Automatik konnte nicht geprüft werden.')+' ')+proof.issue,'bad')
 body+=notice((lx('Alle Kontakte sind bis zur letzten Bahn verbunden. Zusammen bieten sie')+' ')+area(a.area)+(' '+lx('zusätzliche projizierte Auflage.')),'good')
 if(check){
  body+='<section class="br-match">'+headline((lx('Punkt')+' ')+p.id+(' '+lx('· Schicht')+' ')+(check.top+1)+' → '+(check.target+1))+
   row(lx('Zusätzliche Auflage'),area(check.area))+
   row(lx('Anteil am Kopf'),fmt(check.ratio*100)+' %')+
   row(lx('Geprüfter Luftspalt'),mm(check.gap))+
   button('view',lx('Bahnen ansehen'),'scan-line','lens','btn small soft')+'</section>'
 }
 body+=note(lx('Die Projektion zeigt keine mechanische Festigkeit. Durchhang und Ablösbarkeit hängen auch von Material, Lüfter und Temperatur ab.'))
 if(proof.warnings.length)body+=('<details class="br-info"><summary>'+lx('Hinweise aus dem Schnitt')+'</summary>')+proof.warnings.map(note).join('')+'</details>'
 return body+processInfo(study)
}

export function metrics(study,edit,layout,proof){
 const {settings:s}=edit,{contacts}=braceSelection(edit)
 if(proof)return cells(cell(lx('Zusätzliche Auflage'),area(proof.summary.area),'plus')+
  cell(lx('Brücke'),mm(study.reference.summary.longest)+' → '+mm(proof.summary.longest))+
  cell(lx('Gesamtmasse'),grams(proof.summary.grams)))
 if(layout)return cells(cell(lx('Stämme / Kontakte'),layout.trees.length+' / '+layout.tips.length)+
  cell(lx('Luftspalt'),mm(s.gap*s.layer))+cell(lx('Stützvolumen'),fmt(layout.volume/1000,2)+' cm³'))
 return cells(cell(lx('Anfang / Schicht'),mm(s.first)+' / '+mm(s.layer))+
  cell(lx('Linienbreite'),mm(s.line))+cell(lx('Kontakte'),contacts.length+(' '+lx('von 24'))))
}

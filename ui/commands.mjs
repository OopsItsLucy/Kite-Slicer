import {S,api,$,$$,uid,h,ic,ib,btn,act,opt,field,hint,tag,numberInput,modal,confirmFoot,submitBtn,ask,clone,clamp,fmt,chip,shortMat,shortProcess,run,use,call,toast,saveSoon,color,err,empty,date,on} from './base.mjs'
import {select,activeProcess,process,edit,canUndo,canRedo} from './document.mjs'
import {navigate,modeLabels} from './shell.mjs'
import {displayPrinter} from './sidebar.mjs'
import {groups,options,localName} from '../core/options.mjs'
import {lx,isEnglish} from './language.mjs'
import {commandText} from '../core/command-english.mjs'
import {trials} from '../core/calibration.mjs'
const mac=/Mac/.test(navigator.platform)
const mod=mac?'⌘':'Strg'
const shortcuts=[
 ['Projekt',[
  ['Ctrl+Shift+J','workspaces','Arbeitsplätze anpassen','panels-top-left'],['Ctrl+J','toolbox','Werkzeugkasten öffnen','layout-grid'],['Ctrl+K','search','Suche und Befehle','search'],['Ctrl+O','open','Datei öffnen','folder-open'],['Ctrl+L','library','Bibliothek öffnen','library-big'],['Ctrl+Shift+L','librarySave','In Bibliothek aufnehmen','book-plus'],['Ctrl+N','new','Neues Projekt','file-plus-2'],['Ctrl+S','save','Projekt speichern','save'],['Ctrl+R','slice','Platte slicen','layers-3'],['Ctrl+Shift+R','slice','Alle Platten slicen','layers','all'],['Ctrl+E','export','G-Code speichern','download'],['Ctrl+Shift+E','printMedia','Auf Datenträger kopieren','usb'],['Ctrl+,','preferences','Einstellungen','settings-2'],['F1','help','Hilfe öffnen','circle-help'],['Ctrl+F1','handbook','Handbuch durchsuchen','book-open'],['Ctrl+Shift+P','printers','Druckerprofil wählen','printer']
 ]],
 ['Vorbereiten',[
  ['Ctrl+Z','undo','Rückgängig','undo-2'],['Ctrl+Shift+Z','redo','Wiederherstellen','redo-2'],['Ctrl+Y','redo','Wiederherstellen','redo-2'],['Ctrl+A','selectAll','Alle auswählen','box-select'],['Ctrl+C','copy','Auswahl kopieren','copy'],['Ctrl+V','paste','Einfügen','clipboard'],['Ctrl+D','duplicate','Duplizieren','copy-plus'],['Ctrl+G','group','Gruppieren','group'],['Ctrl+Shift+G','ungroup','Gruppe auflösen','ungroup'],['Delete','delete','Auswahl löschen','trash-2'],['F2','renameModel','Objekt umbenennen','pencil'],['A','arrange','Automatisch anordnen','layout-grid'],['Shift+A','nest','Platten optimieren …','panels-top-left'],['B','objectList','Objektliste zeigen','list-tree'],['L','addPlate','Neue Platte anlegen','plus'],['O','guideOverhang','Überhänge prüfen','triangle-right'],['G','ground','Auf das Druckbett setzen','arrow-down-to-line'],['Ctrl+F','search','Einstellung suchen','search','settings']
 ]],
 ['Werkzeuge',[
  ['Escape','tool','Auswahlwerkzeug','mouse-pointer-2','select'],['M','tool','Verschieben','move','move'],['R','tool','Drehen','rotate-3d','rotate'],['S','tool','Skalieren','scaling','scale'],['F','tool','Auf Fläche legen','flip-vertical-2','lay'],['C','tool','Schneiden','scissors','cut'],['P','tool','Bemalen','paintbrush','paint'],['V','tool','Variable Schichthöhen','chart-spline','layers'],['D','tool','Messen','ruler','measure'],['T','tool','Oberfläche beschriften','type','stamp']
 ]],
 ['Ansicht',[
  ['Home','camera','Gesamte Platte zeigen','box','home'],['Z','camera','Auf Auswahl zoomen','scan','focus'],['1','camera','Vorderansicht','arrow-up-to-line','front'],['2','camera','Draufsicht','arrow-down-to-line','top'],['3','camera','Isometrische Ansicht','box','iso'],['4','camera','Seitenansicht','panel-right','right']
 ]],
 ['Vorschau',[
  ['Space','play','Wiedergabe starten oder pausieren','play'],['ArrowUp','layerDelta','Nächste Schicht','chevron-up',1],['ArrowDown','layerDelta','Vorherige Schicht','chevron-down',-1],['ArrowRight','stepDelta','Nächste Bewegung','skip-forward',1],['ArrowLeft','stepDelta','Vorherige Bewegung','skip-back',-1],['PageUp','layerDelta','Zehn Schichten vor','chevrons-up',10],['PageDown','layerDelta','Zehn Schichten zurück','chevrons-down',-10],['Ctrl+Home','firstLayer','Erste Schicht','arrow-down-to-line'],['Ctrl+End','lastLayer','Letzte Schicht','arrow-up-to-line'],['Ctrl+F','textSearch','G-Code durchsuchen','file-code-2'],['Escape','navigate','Zurück zur Bearbeitung','arrow-left','prepare']
 ]]
]
const labels={Ctrl:mod,Shift:mac?'⇧':'Umschalt',Alt:mac?'⌥':'Alt',Space:'Leertaste',Delete:'Entf',Escape:'Esc',Home:'Pos1',End:'Ende',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',PageUp:'Bild ↑',PageDown:'Bild ↓'}
const binding=(key,split=false)=>key.split('+').map(k=>split?'<kbd>'+h(lx(labels[k]||k))+'</kbd>':lx(labels[k]||k)).join(split||mac?'':'+')
const records=shortcuts.flatMap(([section,items])=>items.map(([key,id,title,icon,value])=>({section,key,id,title,icon,value})))
const any=new Set(['Projekt','Seiten','Allgemein'])
const selected=new Set(['copy','duplicate','group','ungroup','delete','renameModel','ground','pattern','inspectMesh','objectSettings','boolean','toCenter','movePlate','orient','fit','joints','precision'])
function availability(r){
 if(['exportJournal','exportComparison','exportTrend','journalReview'].includes(r.id)&&S.view!=='history')return false
 if(['nest','export3MF','export3MFOptions'].includes(r.id)&&!S.plates.some(p=>p.models.some(m=>m.printable&&m.role==='part')))return false
 if(['bores','lattice','ledges'].includes(r.id)&&!r.value&&S.chosen.length!==1&&S.models.length!==1)return false
 if(r.id==='librarySave'&&!S.plates.some(p=>p.models.length))return false
 if(r.id==='undo'&&!canUndo()||r.id==='redo'&&!canRedo())return false
 if(r.section==='Vorschau'&&S.view!=='preview')return false
 if(['slice','exportSTL','arrange','tool','orient','analysis','guideOverhang','compare'].includes(r.id)&&!S.models.length&&!(r.id==='slice'&&r.value==='all'))return false
 if(r.id==='printMedia'&&(S.view==='preview'?S.preview?.external:!S.previews.has(S.plate.id)))return false
 if(r.id==='export'&&!S.previews.has(S.plate.id)&&S.view!=='preview')return false
 if(r.id==='boolean'&&S.chosen.length<2)return false
 if(r.id==='group'&&S.chosen.length<2)return false
 if(selected.has(r.id)&&!S.chosen.length&&S.models.length!==1)return false
 return true
}
async function execute(r){
 if(S.working)return
 if(!availability(r)){toast('Zuerst ein passendes Objekt oder eine Druckplatte auswählen.','info');return}
 call('recentTool',r)
 if(!any.has(r.section)&&!['Drucker'].includes(r.section)&&r.section!=='Vorschau'&&!(r.section==='Ansicht'&&S.view==='preview'))await navigate('prepare')
 if(selected.has(r.id)&&!S.chosen.length&&S.models.length===1)select(S.models)
 if(r.id==='tool'&&r.value==='select'&&S.tool==='select')select([])
 if(r.id==='renameModel')return call('renameModel',S.picked?.id)
 if(r.id==='trial'){await navigate('workshop');return call('trial',r.value)}
 if(r.id==='chooseObject'){select([r.value]);return call('camera','focus')}
 if(r.id==='jumpPlate')return call('switchPlate',r.value)
 if(r.id==='material'&&r.value==null)return call('material',S.slot)
 return call(r.id,...(r.value!=null?[r.value]:[]))
}
function newCommand(id,title,icon,section='Vorbereiten',value,keywords=''){
 return {id,title,icon,section,value,keywords}
}
const destinations=[['home','Startseite','house'],['prepare','Vorbereiten','box'],['preview','Vorschau','layers-3'],['devices','Drucker und Kamera','printer'],['filaments','Filament und Spulen','spool'],['history','Druckverlauf und Statistik','chart-no-axes-combined'],['workshop','Werkstatt und Kalibrierung','wrench']]
const extra=[
 newCommand('systemTest','Systemtest','scan-line','Allgemein',undefined,'Programm Diagnose Rechenmodule Probeschnitt Installation testen prüfen'),
 newCommand('handbook','English quick start','book-open','Allgemein','ENGLISH','Englisch Einstieg Einführung internationale Hilfe english guide'),
 newCommand('tours','Geführte Rundgänge','compass','Allgemein',undefined,'Tour anfangen Einführung erster Druck lernen Einstieg Tutorials'),
 newCommand('addStation','Drucker ohne Netzwerk einrichten','usb','Seiten',undefined,'Neuer Drucker hinzufügen USB Stick Speicherkarte Anycubic Kobra Datenträger'),
 newCommand('addNetwork','Netzwerkdrucker hinzufügen','wifi','Seiten',undefined,'Verbindung IP Adresse Drucker Kamera Moonraker OctoPrint Creality PrusaLink LAN Elegoo Centauri Carbon CANVAS Duet RepRapFirmware DSF SBC'),
 newCommand('offline','Offline-Aufträge','usb','Seiten',undefined,'Datenträger Speicherkarte USB Stick kopieren Drucke Druckverlauf Verbrauch Beleg'),
 newCommand('diagnosis','Druckhilfe öffnen','scan-search','Seiten',undefined,'Druckfehler beheben Stringing Haftung Elefantenfuß Naht Unterextrusion Warping Überhänge Farben Fehlersuche'),
 newCommand('materialLab','Materiallabor öffnen','flask-conical','Seiten',undefined,'Flussfaktor Brückenfluss Kalibrierung Farben Spülmenge Spulen'),
 newCommand('comparePrinters','Drucker vergleichen','columns-2','Allgemein',undefined,'Auswahl Druckerfinder Zeit Verbrauch Filament passende Drucker Bauraum Vergleich Profile'),
 newCommand('renamePrinter','Drucker umbenennen','pencil','Allgemein',undefined,'Namen ändern Anzeigename Gerät Spitzname Druckerbild eigenes Foto Kürzel Bild ändern'),
 newCommand('hardware','Druckerprofil und Probeschnitt','printer','Allgemein',undefined,'Temperatur Material Bauraum Düse Schichthöhen testen'),
 newCommand('historyTab','Drucktagebuch öffnen','notebook-pen','Seiten','journal','Verlauf Ergebnisse Fehler bewerten Qualität'),
 newCommand('historyTab','Drucke und Materialien auswerten','chart-column','Seiten','compare','Statistik Vergleich Zeitreihe Verbrauch'),
 newCommand('exportJournal','Drucktagebuch als CSV speichern','download','Allgemein',undefined,'Auswahl Export Verlauf'),
 newCommand('exportComparison','Auswertung als CSV speichern','download','Allgemein',undefined,'Auswahl Export Verlauf'),
 newCommand('exportTrend','Zeitreihe als CSV speichern','download','Allgemein',undefined,'Auswahl Export Verlauf'),
 newCommand('archive','Druckplan, Aufträge und ZIP','list-checks','Projekt',undefined,'Zeitplan Stapel Export Auftrag mehrere Platten'),
 newCommand('lattice','Leichtbau öffnen','hexagon','Vorbereiten',undefined,'Waben Gitter Durchbrüche erproben Gewicht sparen'),
 newCommand('lattice','Leichtbau testen','hexagon','Vorbereiten','sample','Waben Gitter Überhang Platte Probe Durchbrüche'),
 newCommand('lattice','Leichtbau flach testen','hexagon','Vorbereiten','flat','Waagerechte Waben Gitter Überhang Platte Probe'),
 newCommand('ears','Haftohren setzen','circle-plus','Vorbereiten',undefined,'Haftung Mausohr Abreißlasche Brim Elefantenfuß Rand'),
 newCommand('ears','Haftohren testen','box','Vorbereiten','sample','Haftung erste Schicht Mausohr Rand Lasche Probe'),
 newCommand('braces','Abreißstützen setzen','git-fork','Vorbereiten',undefined,'Überhang Stützpunkt Brücke Steg manuell'),
 newCommand('braces','Abreißstützen testen','box','Vorbereiten','sample','Brücken Überhänge Probe Stütze'),
 newCommand('bridges','Brücken optimieren','move-diagonal-2','Vorbereiten',undefined,'Richtung Winkel Brückenwinkel Brückenrichtung Stützen Spannweite Fäden Auflage'),
 newCommand('bridges','Brücken testen','move-diagonal-2','Vorbereiten','corner','L-Kanal Winkelkanal Kreuzkanal Drei Fenster Probe ohne Stützen'),
 newCommand('bridges','Brücken je Bauteil','layers','Vorbereiten','parts','Unabhängig eigene Winkel Brückenwinkel getrennt mehrere Teile parallel Kanäle'),
 newCommand('bridgeSample','Brückenprobe','ruler','Allgemein',undefined,'Fünf Spannweiten drucken messen Werkstatt Durchhang Messbuch Winkel kalibrieren'),
 newCommand('bridges','Zwei Winkelkanäle testen','layers','Vorbereiten','pair','Brücken je Bauteil Probe Winkel gedreht'),
 newCommand('ledges','Selbsttragende Schrägen','triangle-right','Vorbereiten',undefined,'Überhang ohne Stützen Stützmaterial Rippen Fase Ausleger Flansch'),
 newCommand('ledges','Schrägen testen','triangle-right','Vorbereiten','shelf','Probe Ausleger Überhänge supportfrei Halter'),
 newCommand('ledges','Flansch testen','circle-dot','Vorbereiten','flange','Schräge runde Kante Probe Überhang ohne Stützen'),
 newCommand('bores','Bohrungen ohne Stützen','drill','Vorbereiten',undefined,'Überhang Schraube Gewinde Senkung Dach Tropfen Kante Loch'),
 newCommand('bores','Bohrungsprobe öffnen','box','Vorbereiten','mixed','Überhänge waagerechte Bohrung Brücken Testkörper'),
 newCommand('bores','Probe mit waagerechter Bohrung','circle','Vorbereiten','roof','Überhang Brücke Tropfen Testkörper Dach'),
 newCommand('bores','Probe mit Schraubensenkung','circle-dot','Vorbereiten','step','Brücken Stufen Senkung Testkörper'),
 newCommand('precision','Präzise messen','ruler','Vorbereiten','measure','Abstand Bohrungen Radius Durchmesser'),
 newCommand('precision','Winkel messen','triangle-right','Vorbereiten','angle','Achse Fläche Punkte'),
 newCommand('precision','Wanddicke messen','ruler','Vorbereiten','wall','Stärke Dicke'),
 newCommand('precision','Teile ausrichten','move-3d','Vorbereiten','align','Montage Bohrung Achse Abstand'),
 newCommand('joints','Schnitt und Verbinder','scissors','Vorbereiten',undefined,'Schneiden Winkel Trennen Passstift Magnettaschen Zapfen Dübel Stütze'),
 newCommand('colorSteps','Farbwechsel sparen','layers-3','Vorbereiten',undefined,'Farbflächen Spülturm sparen Anhänger AMS CFS manuell Pausen Schichtung'),
 newCommand('badgeExample','Kite-Anhänger einfügen','layers-3','Vorbereiten',undefined,'Mehrfarbig Schlüsselanhänger Beispiel Logo Farbtest'),
 newCommand('studyOverhang','Überhangvarianten testen','columns-2','Vorbereiten',undefined,'Überhänge Auflage Stützen G-Code vergleichen'),
 newCommand('imprint','Schichtlupe','microscope','Vorschau',undefined,'Abstand messen QR-Code lesen Bahnen Unterseite Bild PNG'),
 newCommand('restRolls','Restrollen kombinieren','spool','Vorschau',undefined,'Farbwechsel Materialreste Restspulen Restfilament mehrere Rollen nachladen Nachfüllen Handwechsel Pause'),
 newCommand('reach','Reicht die Spule?','spool','Vorschau',undefined,'Restmenge Reichweite Verbrauch Reserve Wechsel Schicht Filament'),
 newCommand('analyzeBearing','Auflage und Brücken prüfen','layers-2','Vorschau'),
 newCommand('eventsLog','Druckerhinweise anzeigen','bell','Drucker'),
 newCommand('notifications','Benachrichtigungen und Ruhezeit','bell-ring','Drucker'),
 newCommand('openDesk','Druckmonitor auf dem Schreibtisch öffnen','monitor','Drucker'),
 newCommand('photoRelief','Farbrelief aus Bild','image-plus','Vorbereiten',undefined,'Foto Lithophanie Licht Schichtfarben Motiv'),
 newCommand('cad','Kite CAD · Entwurf erstellen','drafting-compass','Vorbereiten',undefined,'CAD Skizze Gehäuse konstruieren Schraube Halter'),
 newCommand('cad','Zahnradpaar konstruieren','cog','Vorbereiten','pair','Evolvente Modul Getriebe Zähne Zahnrad'),
 newCommand('cad','Stirnrad konstruieren','cog','Vorbereiten','gear','Evolvente Modul Zähne Zahnrad'),
 newCommand('plaque','Schilder, Gravur und Serien erstellen','tags','Vorbereiten'),
 newCommand('plaque','QR-Schild erstellen','qr-code','Vorbereiten','qr'),
 newCommand('stockTab','Materialplan und Bestandsprognose','chart-no-axes-combined','Seiten','supply','Lager Filament Bedarf Vorrat Nachkauf pro Farbe'),
 newCommand('stockTab','Spulenbestand','spool','Seiten','rolls','Lager Mengen'),
 newCommand('materialBook','Materialbuch','book-open','Seiten',undefined,'Vorlagen Chargen Sorten Datenblatt Hersteller Filament'),
 newCommand('storageCare','Spulenpflege','warehouse','Seiten',undefined,'Prüfen Feuchte Lager Luftfeuchtigkeit Filament Trocknung'),
 newCommand('storageRound','Messrunde im Lager','droplets','Seiten',undefined,'relative Feuchte Lagerung Temperatur messen'),
 newCommand('stocktake','Inventur · mehrere Spulen wiegen','scale','Seiten',undefined,'Lager Menge Restgewicht CSV'),
 newCommand('supplyShopping','Einkaufsliste für Filament','shopping-cart','Seiten',undefined,'Lager Rollen Nachkauf'),
 newCommand('supplyOrders','Drucke für den Materialplan wählen','list-checks','Seiten'),
 newCommand('deviceShelf','Druckerspeicher und Dateien','hard-drive','Seiten'),
 newCommand('reels','Zeitraffer und Kameraaufnahmen','film','Drucker'),
 newCommand('cameraPin','Druckerkamera anheften oder lösen','pin','Drucker'),
 newCommand('receipts','Übertragene Druckdateien vergleichen','send','Verlauf'),
 newCommand('channels','Filamentplätze einrichten und sortieren','palette','Material'),
 newCommand('newMachine','Eigenen Drucker einrichten','printer','Drucker'),
 newCommand('importMachine','Druckerprofil laden','upload','Drucker'),
 ...destinations.map(([v,label,i])=>newCommand('navigate',label,i,'Seiten',v)),
 ...Object.entries(modeLabels).map(([v,label])=>newCommand('mode','Modus · '+label,'sliders-horizontal','Vorbereiten',v)),
 ...[
  ['preflight','Druckplatte prüfen','scan'],['compare','Druckprofile vergleichen','columns-2'],['plateNote','Notiz zur Platte','notebook-pen'],['duplicatePlate','Platte duplizieren','copy'],['arrangeAll','Auf Platten verteilen','panels-top-left'],['processScope','Profil für diese Platte','layers-2'],
  ['examples','Beispielmodelle','library'],['relief','Bild als Relief','image'],['orient','Ausrichtung optimieren','scan-line'],['inspectMesh','Netz prüfen und reparieren','scan'],['pattern','Mehrfach anordnen','grid-2x2'],['objectSettings','Objekt und Höhenbereiche einstellen','sliders-horizontal'],['boolean','Körper kombinieren und abziehen','combine'],['toCenter','Modell zentrieren','locate-fixed'],['fit','In Bauraum einpassen','maximize-2'],['movePlate','Auf andere Platte verschieben','panels-top-left'],['analysis','Überhänge einfärben','triangle-right'],
  ['reassign','Filamente neu zuordnen und Farben abgleichen','palette'],
  ['optimizeMaterial','Material sparen und Druckvarianten vergleichen','repeat-2'],
  ['diffProcess','Profiländerungen anzeigen','columns-2'],['material','Material und Temperatur bearbeiten','thermometer'],['machineEdit','Drucker anpassen','printer'],['flushDialog','Spülmatrix bearbeiten','grid-3x3'],['towerDialog','Spülturm verschieben','move'],['syncColors','Filamentbelegung vom Drucker übernehmen','refresh-cw'],['manageProcesses','Eigene Druckprofile','book-marked'],['saveProcess','Druckprofil speichern','bookmark-plus'],['importSettings','Druckprofil importieren','upload'],['importOrca','OrcaSlicer-Profile importieren','folder-open'],['exportSettings','Druckprofil exportieren','download'],
  ['export3MF','3MF-Projekt speichern …','package'],['export3MFOptions','3MF zum Teilen …','share-2'],['exportSTL','Modell als STL speichern','box'],['layerActions','Schichtaktionen und Farbwechsel','list-plus','Vorschau']
 ].map(x=>newCommand(...x)),
 ...[['snapshot','Bildschirmfoto','image'],['backup','Datensicherung erstellen','archive'],['restoreBackup','Datensicherung wiederherstellen','archive-restore'],['costDialog','Druckkosten berechnen','calculator'],['keyHelp','Tastenkürzel','keyboard'],['welcome','Einführung wiederholen','party-popper'],['updates','Nach Updates suchen','refresh-cw'],['about','Über Kite Slicer und Lizenzen','info']].map(x=>newCommand(...x,'Allgemein')),
 ...[['cube','Quader','box'],['sphere','Kugel','circle'],['cylinder','Zylinder','cylinder'],['torus','Ring','torus'],['text','Text','type'],['ripple','Spiralbecher','cylinder'],['gear','Zahnrad','cog'],['tray','Ablageschale','square']].map(([v,t,i])=>newCommand('shape',t+' einfügen',i,'Formen',v)),
 ...trials.map(t=>newCommand('trial',t.title+' testen','wrench','Allgemein',t.id,'Werkstatt Kalibrierung '+t.info))
]
const synonyms={'library':'bibliothek','sammlung':'bibliothek','support':'stütz','hotend':'düse','nozzle':'düse','speed':'geschwindigkeit','materialfluss':'fluss','filament':'material','overhang':'überhang','bridge':'brücke','infill':'füllung','layer':'schicht','ams':'filament','cfs':'filament','wand':'kontur','live':'kamera','history':'verlauf','turm':'spülturm','farbe':'filament','lager':'spulen','shortcuts':'tastenkürzel','qualität':'fein','stl':'datei'}
const norm=s=>String(s).toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/ß/g,'ss').replace(/[_-]/g,' ')
function journalCommands(){
 if(S.view!=='history')return []
 const ids=new Set($$('#page [data-a="journalReview"]').map(b=>b.dataset.v).filter(Boolean))
 if(!ids.size)return []
 const jobs=new Map(S.inventory.jobs.filter(j=>ids.has(j.id)).map(j=>[j.id,j]))
 return [...ids].map(id=>jobs.get(id)).filter(Boolean).map(j=>newCommand('journalReview','Bewerten · '+(j.file||j.name||'Druck'),'star','Allgemein',j.id,'Drucktagebuch Qualität Ergebnis Notiz'))
}
function search(type=''){
 const values=options(S.meta.engine),q=process()
 const commands=[
  ...extra,...records.filter(r=>!['search','delete'].includes(r.id)&&r.key!=='Ctrl+Y'),
  ...journalCommands(),
  ...S.models.map(m=>newCommand('chooseObject',m.name,'box','Objekte',m.id)),
  ...S.plates.map((p,i)=>newCommand('jumpPlate',p.name,'layers','Druckplatten',i)),
  ...values.all.filter(o=>o.section!=='multi'||S.meta.cap>1).map(o=>newCommand('revealSetting',o.label,'sliders-horizontal','Einstellung',o.key,o.key+' '+o.sub+' '+o.desc+' '+groups.find(g=>g.id===o.section)?.label))
 ].filter(r=>type==='settings'?r.section==='Einstellung':availability(r))
 for(const item of commands){
  const translation=commandText(item)
  item.english=translation.title
  item.alternate=norm(translation.title)
  item.terms=norm(translation.terms)
  item.text=norm(item.title)
  item.match=norm(item.section+' '+(item.key||call('toolKeyText',item)||'')+' '+(item.keywords||''))
 }
 let english=S.config.commandEnglish??S.config.language==='en'
 const dialog=modal({title:type==='settings'?(english?'Search settings':'Einstellung finden'):(english?'Search':'Suche'),icon:'search',width:702,cls:'palette',body:'<div class="palette-find">'+ic('search',21)+'<input autofocus type="search" aria-label="Suche" autocomplete="off" spellcheck="false"><div class="command-lang" role="group" aria-label="Sprache der Suche · Search language"><button type="button" data-search-lang="de" title="Befehle auf Deutsch">DE</button><button type="button" data-search-lang="en" title="Search in English">EN</button></div>'+ib('dismiss','x',lx('Schließen'))+'</div><div class="palette-list" role="listbox" aria-label="Ergebnisse"></div><div class="palette-guide"><kbd>↑</kbd><kbd>↓</kbd><span data-search-select></span><kbd>↵</kbd><span data-search-open></span><span class="grow"></span><small></small></div>'})
 const input=$('.palette-find input',dialog),list=$('.palette-list',dialog)
 let result=[],index=0
 const describe=r=>{
  if(r.key)return '<kbd>'+h(english&&!mac?r.key:binding(r.key))+'</kbd>'
  if(r.section==='Einstellung'){
   const k=r.value,v=q[k],o=values.byKey[k]
   return '<span class="current-value clip">'+h(o.kind==='bool'?v==='1'?(english?'On':'An'):(english?'Off':'Aus'):(english?String(v??''):localName(v,k))+(o.unit&&o.unit!=='%'&&!String(v).endsWith('%')?' '+o.unit:''))+'</span>'
  }
  return ic('corner-down-left',15)
 }
 function update(){
  const raw=input.value.trim().toLowerCase(),parts=raw.split(/\s+/).filter(Boolean).map(x=>[norm(x),...(synonyms[x]?[norm(synonyms[x])]:[])])
  const candidates=[]
  for(let r of commands){
   let weight=0
   for(let [key,alias] of parts){
    const primary=english&&r.alternate?r.alternate:r.text
    const secondary=english?r.text:r.alternate
    const rank=primary===key?40:primary.startsWith(key)?18:primary.includes(key)?12:secondary===key?20:secondary.includes(key)?10:alias&&r.text.includes(alias)?9:r.match.includes(key)?6:r.terms.includes(key)?5:alias&&r.match.includes(alias)?3:0
    if(!rank){weight=-1;break}
    weight+=rank
   }
   if(weight>=0)candidates.push({r,weight})
  }
  candidates.sort((a,b)=>b.weight-a.weight)
  result=candidates.slice(0,100).map(v=>v.r)
  index=0
  list.innerHTML=result.map((r,i)=>{
   const translated=english&&r.english
   const title=translated||r.title
   const category=translated?r.title:english?(r.id==='chooseObject'?'Object':r.id==='jumpPlate'?'Plate':r.id==='journalReview'?'Review':''):r.section==='Einstellung'?values.byKey[r.value].sub:r.section
   return '<button type="button" class="palette-result" role="option" aria-selected="'+(i===0)+'" data-idx="'+i+'" title="'+h(title+(category?' · '+category:''))+'">'+ic(r.icon,17)+'<strong class="clip">'+h(title)+'</strong><span class="clip"'+(translated?' lang="de"':'')+'>'+h(category)+'</span>'+describe(r)+'</button>'
  }).join('')||(english?empty('search','No matches','Try a different command or setting.'):empty('search','Keine Treffer','Versuche einen anderen Begriff.'))
  $('.palette-guide small',dialog).textContent=(result.length<candidates.length?result.length+(english?' of ':' von '):'')+candidates.length+(english?(candidates.length===1?' result':' results'):' Treffer')
  list.scrollTop=0
 }
 const choose=i=>{
  if(!result[i])return
  dialog.close()
  run('performCommand',result[i])
 }
 function language(){
  dialog.lang=english?'en':'de'
  input.placeholder=english?(type==='settings'?'Search settings':'Search commands, settings and objects'):(type==='settings'?'Einstellung, Kategorie oder Begriff':'Befehl, Einstellung oder Objekt suchen')
  input.setAttribute('aria-label',english?'Search':'Suche')
  list.setAttribute('aria-label',english?'Results':'Ergebnisse')
  $('[data-search-select]',dialog).textContent=english?'Select':'Auswählen'
  $('[data-search-open]',dialog).textContent=english?'Open':'Öffnen'
  for(const node of $$('[data-search-lang]',dialog))node.setAttribute('aria-pressed',String(node.dataset.searchLang===(english?'en':'de')))
 }
 for(const node of $$('[data-search-lang]',dialog))node.onclick=()=>{
  english=node.dataset.searchLang==='en'
  S.config.commandEnglish=english;saveSoon()
  language();update();input.focus()
 }
 language()
 input.oninput=update
 dialog.addEventListener('keydown',e=>{
  if(e.isComposing)return
  if(e.key==='Escape'){e.preventDefault();dialog.close();return}
  if(e.target.closest('[data-search-lang]')||!result.length)return
  if(e.key==='Enter'){e.preventDefault();choose(index)}
  if(['ArrowDown','ArrowUp','PageDown','PageUp'].includes(e.key)){
   e.preventDefault()
   list.children[index]?.setAttribute('aria-selected','false')
   index=(index+({ArrowDown:1,ArrowUp:-1,PageDown:8,PageUp:-8})[e.key]+result.length*10)%result.length
   list.children[index]?.setAttribute('aria-selected','true');list.children[index]?.scrollIntoView({block:'nearest'})
  }
 })
 list.onclick=e=>{let b=e.target.closest('button[data-idx]');if(b)choose(+b.dataset.idx)}
 update()
}
function keyHelp(){
 const cards=(call('toolKeys')||'')+shortcuts.map(([title,items])=>'<section><h3>'+lx(title)+'</h3>'+items.map(([key,id,label,icon,value])=>'<div class="line"><span>'+h(isEnglish()?commandText({id,value}).title||lx(label):label)+'</span><span class="row gap4">'+binding(key,true)+'</span></div>').join('')+'</section>').join('')
 modal({title:lx('Tastenkürzel'),icon:'keyboard',subtitle:lx('In Textfeldern gelten die gewohnten Eingabebefehle.'),body:'<div class="key-guide">'+cards+'</div>',width:815,foot:btn('dismiss',lx('Schließen'),'','primary')})
}
function keydown(e){
 if(!S.meta||e.defaultPrevented||e.isComposing||$('dialog[open]')||$('.pop-menu'))return
 if(e.target.closest?.('input,textarea,select,[contenteditable=true]')){
  if(e.key==='Escape')e.target.blur()
  return
 }
 if(S.working){if(e.key==='Escape')run('abortWork');return}
 if(e.key==='Enter'||e.target.closest?.('button')&&e.key===' '&&e.target.matches(':focus-visible')&&S.view!=='preview')return
 if(S.renderer?.press||S.renderer?.trans?.dragging)return
 const v=e.key===' '?'Space':e.key==='Backspace'?'Delete':e.key.length===1?e.key.toUpperCase():e.key
 const key=(e.ctrlKey||e.metaKey?'Ctrl+':'')+(e.altKey?'Alt+':'')+(e.shiftKey?'Shift+':'')+v
 if(mac&&e.metaKey&&['Ctrl+O','Ctrl+N','Ctrl+S','Ctrl+E'].includes(key))return
 const item=call('assignedTool',key)||records.find(r=>r.key===key&&(r.section==='Projekt'||r.section==='Vorschau'&&S.view==='preview'||r.section==='Ansicht'&&['prepare','preview'].includes(S.view)||S.view==='prepare'&&r.section!=='Vorschau'))
 if(!item)return
 e.preventDefault()
 if(e.repeat&&!['stepDelta','layerDelta','undo','redo'].includes(item.id))return
 run('performCommand',item)
}
export function registerCommands(){
 use({toolCommands:()=>[...extra,...records],canCommand:availability,bindingText:binding,search,keyHelp,performCommand:execute,nativeCommand:id=>{
  if(!$('dialog[open]')&&!S.working&&(id==='updates'||records.some(r=>r.id===id)))return call(id)
 }})
 window.addEventListener('keydown',keydown)
}

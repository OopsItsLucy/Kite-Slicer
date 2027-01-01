import {commandText} from './command-english.mjs'

// Public, stable command identifiers. Neither settings nor imports contain executable commands.
export const toolKey=r=>r.id+(r.value==null?'':'/'+r.value)
const sections=[
 ['shape','Modelle & Schrift','shapes','sky',[
 ['open','Datei öffnen','Modelle, Projekte oder G-Code laden.','3MF stl obj amf ply svg step iges glb off importieren'],
 ['library','Bibliothek','Gespeicherte Baugruppen wiederverwenden.'],
 ['librarySave','In Bibliothek ablegen','Teile für andere Projekte aufheben.'],
 ['colorSteps','Farbwechsel sparen','Gleich hohe oder gestufte Farbflächen am eigenen Modell vergleichen.','Farbstufen Handwechsel Konturen Schlüsselanhänger AMS CFS Spülturm'],
 ['badgeExample','Kite-Anhänger','Geprägtes Beispiel für bis zu vier Farben.','Schlüsselanhänger Logo Farbtest'],
 ['cad','Kite CAD','Skizzen, Gehäuse, Adapter und Halter mit veränderbaren Maßen zeichnen.','zeichnen CAD Skizze konstruieren'],
 ['cad/pair','Zahnradpaar','Zähne, Modul, Spiel und Achsabstand prüfen.','Zahnrad Getriebe Evolvente'],
 ['cad/gear','Stirnrad','Zahnrad mit einstellbarer Nabe und Bohrung konstruieren.','Zahnrad Evolvente Welle'],
 ['examples','Beispielmodelle','Mit einer fertigen Form beginnen.'],
 ['plaque','Schilder und Serien','Gravierte oder erhabene Beschriftung.','nummerieren nummernschild laser'],
 ['plaque/qr','QR-Schild','Text oder Link als QR-Code drucken.'],
 ['shape/text','3D-Text','Einen freistehenden Schriftzug anlegen.','schrift'],
 ['tool/stamp','Oberfläche beschriften','Text direkt auf einem Modell platzieren.','gravur prägen emboss logo'],
 ['photoRelief','Farbrelief','Ein Foto in farbige Schichten aufteilen.','lithophanie lithophane hueforge'],
 ['relief','Höhenrelief','Helligkeit im Bild in Höhe übersetzen.','bild foto lithophanie graustufen'],
 ['shape/cube','Quader','Rechteckigen Grundkörper einfügen.','würfel box'],
 ['shape/cylinder','Zylinder','Runden Grundkörper einfügen.'],
 ['shape/sphere','Kugel','Eine Kugel auf die Platte legen.'],
 ['shape/torus','Ring','Eine geschlossene Ringform einfügen.'],
 ['shape/gear','Zahnrad','Ein Zahnrad mit Bohrung erzeugen.'],
 ['shape/tray','Ablageschale','Eine kleine offene Schale erzeugen.'],
 ['shape/ripple','Spiralbecher','Eine gewellte Gefäßform erzeugen.']
 ]],
 ['edit','Messen & Bearbeiten','ruler','purple',[
 ['precision/measure','Präzise messen','Abstände, Bohrungen und Radien prüfen.','lineal durchmesser maß'],
 ['precision/angle','Winkel','Winkel an Kanten und Flächen ablesen.'],
 ['precision/wall','Wanddicke','Stärke an einer Oberfläche messen.','wandstärke dünn'],
 ['precision/align','Teile ausrichten','Flächen und Achsen zueinander setzen.','zentrieren'],
 ['joints','Schnitt mit Verbindern','Passstifte und Magnettaschen planen.','dübel pins schneiden'],
 ['tool/cut','Schneiden','Ein Modell an einer Ebene aufteilen.'],
 ['boolean','Körper kombinieren','Vereinigen, schneiden oder abziehen.','negativ boole differenz union'],
 ['inspectMesh','Netz prüfen','Fehlerhafte Dreiecke finden und reparieren.','mesh lücken stl fix'],
 ['objectSettings','Lokale Einstellungen','Werte für ein Teil oder einen Höhenbereich.','modifikator modifier'],
 ['tool/move','Verschieben','Position auf der Platte verändern.'],
 ['tool/rotate','Drehen','Drehung um die drei Raumachsen.'],
 ['tool/scale','Skalieren','Größe und Proportionen ändern.','maßstab'],
 ['fit','In Bauraum einpassen','Gewähltes Objekt passend skalieren.'],
 ['tool/lay','Auf Fläche legen','Die Unterseite des Modells auswählen.'],
 ['ground','Aufs Druckbett setzen','Abstand zum Druckbett auf null setzen.'],
 ['toCenter','Zentrieren','Das Modell zur Bettmitte bewegen.']
 ]],
 ['support','Überhang & Haftung','triangle-right','warm',[
 ['bridges','Brücken optimieren','Verschiedene Richtungen auf derselben Geometrie berechnen.','winkel spannweite auflage'],
 ['bridges/corner','Probe · Brücken testen','Brücken über einem Winkelkanal vergleichen.','demo kreuzkanal fenster l-kanal'],
 ['bridges/parts','Brücken je Bauteil','Eigene Winkel je Teil messen und als ganze Platte prüfen.','getrennte brücken unabhängige winkel'],
 ['bridgeSample','Brückenprobe','Fünf Spannweiten drucken und bewerten.','Durchhang Brücken Winkel Kalibrierung Messbuch'],
 ['bridges/pair','Probe · Zwei Winkelkanäle','Zwei gedrehte Bauteile mit getrennten Winkeln vergleichen.','beispiel brückenrichtung'],
 ['ledges','Selbsttragende Schrägen','Flansche und Überhänge mit Schrägen oder Rippen ergänzen.','überhang stützfrei fase ausleger'],
 ['bores','Bohrungen ohne Stützen','Die Oberkante als druckbares Dach formen.','supportfrei stützfrei schrauben senkung teardrop'],
 ['braces','Abreißstützen','Stege gezielt unter einer Brücke platzieren.','support brücken steg'],
 ['ears','Haftohren','Die erste Schicht an Ecken verbreitern.','mouse ears warping brim ecken löst sich'],
 ['lattice','Leichtbau','Öffnungen mit definierten Stegen setzen.','waben gitter lochblech'],
 ['guideOverhang','Überhang prüfen','Steile Bereiche am Modell untersuchen.','stützen frei überhänge'],
 ['orient','Ausrichtung optimieren','Eine geeignete Druckseite suchen.','lage wenig support stützen'],
 ['studyOverhang','Überhänge vergleichen','Varianten slicen und Druckwege vergleichen.','support ohne stützen brücken'],
 ['analyzeBearing','Auflage und Brücken','Freie Bahnen im G-Code entdecken.','support überhang luft'],
 ['ledges/shelf','Probe · Ausleger','Stützen und selbsttragende Schrägen vergleichen.','demo überhang rippen'],
 ['ledges/flange','Probe · Flansch','Eine Schräge um einen hohlen Schaft legen.','demo überhang flansch'],
 ['bores/roof','Probe · Querbohrung','Am Beispielteil das Dach ausprobieren.','demo loch überhang'],
 ['bores/step','Probe · Schraubensenkung','Eine Senkung schrittweise abstützen.','demo überhang'],
 ['bores/mixed','Probe · Bohrungen','Mehrere Öffnungen am Muster prüfen.','demo überhang'],
 ['braces/sample','Probe · Abreißstützen','Eine lange Brücke gezielt entlasten.','demo stützen abreißstützen testen'],
 ['ears/sample','Probe · Haftohren','Eigene und automatische Ecken vergleichen.','demo warping testen'],
 ['lattice/sample','Probe · Leichtbau','Waben setzen und die Ersparnis prüfen.','demo gitter testen']
 ]],
 ['paint','Farbe & Material','palette','bad',[
 ['tool/paint','Bemalen','Farbe, Stützen und Nähte auftragen.','pinsel support malen seams'],
 ['channels','Filamentplätze','Reihenfolge und Belegung ändern.','multicolor CFS AMS MMU'],
 ['syncColors','Farben übernehmen','Gemeldete Spulen am Drucker auslesen.','CFS CANVAS Filament synchronisieren'],
 ['reassign','Farben abgleichen','Filamente auf andere Plätze übertragen.','multicolor wechsel zuordnen'],
 ['flushDialog','Spülmatrix','Spülvolumen je Farbwechsel einstellen.','flush purge abfall ams cfs'],
 ['towerDialog','Spülturm','Den Turm auf der Platte platzieren.','purge tower abfall'],
 ['optimizeMaterial','Material sparen','Verbrauch mehrerer Varianten vergleichen.','abfall recycle purge wechseln'],
 ['material','Filament einstellen','Temperatur, Fluss und Kühlung bearbeiten.','material'],
 ['layerActions','Schichtaktionen','Pausen und Farbwechsel einplanen.','wechseln manuell M600 höhe']
 ]],
 ['plate','Platte & Vorschau','layers-3','sky',[
 ['preflight','Druckplatte prüfen','Abstände und Profil vor dem Slicen prüfen.','warnungen bauraum'],
 ['nest','Platten optimieren','Teile auf mehrere Platten verteilen.','nesting packen auto'],
 ['arrange','Automatisch anordnen','Die aktuelle Platte aufräumen.','packen'],
 ['pattern','Mehrfach anordnen','Kopien in einem Muster platzieren.','array duplizieren'],
 ['movePlate','Auf Platte verschieben','Die Auswahl einer anderen Platte zuweisen.'],
 ['processScope','Profil je Platte','Eigene Einstellungen für eine Platte.'],
 ['plateNote','Plattennotiz','Hinweise zur Fertigung festhalten.'],
 ['duplicatePlate','Platte duplizieren','Mit einer Kopie weiterarbeiten.'],
 ['addPlate','Neue Platte','Eine weitere Druckfläche hinzufügen.'],
 ['slice','Platte slicen','Druckwege der aktiven Platte berechnen.','schneiden gcode'],
 ['slice/all','Alle Platten slicen','Druckwege für das Projekt berechnen.'],
 ['restRolls','Restrollen kombinieren','Mehrere passende Spulen mit Wechselpausen einplanen.','Reichweite Filament Wechsel Restspulen Reserve'],
 ['reach','Reicht die Spule?','Restmenge und Verbrauch je Schicht vergleichen.','Reichweite Filament Wechsel Reserve'],
 ['imprint','Schichtlupe','Druckbahnen messen und QR-Codes prüfen.','schicht unterseite druckwege'],
 ['textSearch','Im G-Code suchen','Befehle in der Vorschau finden.','gcode'],
 ['costDialog','Druckkosten','Zeit, Filament und Strom kalkulieren.','kostenrechner preis'],
 ['printMedia','Auf Datenträger kopieren','G-Code mit Prüfsumme ablegen.','USB SD Karte Stick Anycubic Kobra'],
 ['export','G-Code speichern','Eine geslicte Platte als Datei sichern.','gcode'],
 ['export3MFOptions','3MF teilen','Das Projekt für den Austausch verpacken.'],
 ['exportSTL','Als STL speichern','Die Geometrie als Netz exportieren.'],
 ['snapshot','Bildschirmfoto','Die aktuelle Ansicht als Bild sichern.','screenshot png']
 ]],
 ['quality','Qualität & Kalibrierung','scan-search','accent',[
 ['handbook/ENGLISH','English quick start','Read setup instructions and try Kite in English.','Englisch Einstieg Tutorial Hilfe'],
 ['handbook','Handbuch','Alle Anleitungen lokal lesen und durchsuchen.','hilfe lesen lesezeichen tutorial lernen'],
 ['systemTest','Systemtest','Beide Rechenmodule mit einem Testkörper prüfen.','diagnose installation test prüfen software'],
 ['tours','Geführte Rundgänge','Schritt für Schritt durch Kite.','Einführung erster Druck Einstieg Tutorials'],
 ['diagnosis','Druckhilfe','Fehler eingrenzen und Maßnahmen finden.','hilfe problem strings qualität druckfehler'],
 ['materialLab','Materiallabor','Fluss und Farbwechsel kalibrieren.','kalibrierung spülen'],
 ['compare','Druckprofile vergleichen','Zeit, Verbrauch und Schichten abwägen.','geschwindigkeit'],
 ['tool/layers','Variable Schichthöhen','Rundungen und Schrägen feiner auflösen.','adaptive layer höhe'],
 ['manageProcesses','Eigene Druckprofile','Presets verwalten und auswählen.'],
 ['saveProcess','Profil speichern','Die aktuellen Druckwerte übernehmen.'],
 ['diffProcess','Profiländerungen','Abweichungen von der Vorlage prüfen.'],
 ['importSettings','Druckprofil laden','Gespeicherte Einstellungen importieren.'],
 ['exportSettings','Druckprofil exportieren','Eigene Einstellungen als Datei sichern.']
 ]],
 ['printer','Drucker & Kamera','printer','sky',[
 ['comparePrinters','Drucker vergleichen','Eine Geometrie auf bis zu vier Druckern slicen.','Druckerfinder Profil Zeit Bauraum Verbrauch'],
 ['renamePrinter','Drucker umbenennen','Einen eigenen Namen in Kite vergeben.','Name ändern Anzeigename Gerät'],
 ['printers','Druckerprofil wählen','Hersteller, Modell und Düse wechseln.','Anycubic Kobra K1 Bambu Prusa Elegoo'],
 ['hardware','Profil testen','Bauraum und Probeschnitt kontrollieren.','drucker nozzle'],
 ['newMachine','Eigener Drucker','Von einer passenden Vorlage ausgehen.','benutzerdefiniert eigenes profil'],
 ['machineEdit','Maschine anpassen','Abmessungen und Startbefehle bearbeiten.','g-code drucker ändern'],
 ['importMachine','Druckerprofil laden','Ein eigenes Maschinenprofil importieren.'],
 ['addStation','Drucker ohne Netzwerk','USB oder Speicherkarte einrichten.','Anycubic Kobra 2 Pro Offline Kamera'],
 ['addNetwork','Netzwerkdrucker','Ein Gerät im Heimnetz einrichten.','lan verbinden'],
 ['navigate/devices','Drucker und Kamera','Status und Livebild aufrufen.','fernbedienung'],
 ['openDesk','Druckmonitor','Die Drucker im eigenen Fenster sehen.','kamera live'],
 ['cameraPin','Kamera anheften','Beim Vorbereiten das Livebild sehen.'],
 ['reels','Aufnahmen','Zeitraffer und Kamerabilder ansehen.','kamera video'],
 ['deviceShelf','Druckerspeicher','Druckdateien am Gerät durchsuchen.','lan'],
 ['receipts','Übertragungen','Übertragene Druckdateien vergleichen.'],
 ['notifications','Meldungen und Ruhezeit','Hinweise und stille Stunden festlegen.']
 ]],
 ['spool','Spulen & Verlauf','spool','purple',[
 ['stockTab/rolls','Spulenbestand','Restmenge, Farbe und Platz verfolgen.','filament lager'],
 ['materialBook','Materialbuch','Sorten, Datenblätter und Chargen pflegen.','Filament Rollen Hersteller'],
 ['storageCare','Spulenpflege','Fällige Prüfungen und Messverlauf.','feuchte luft trocknen'],
 ['storageRound','Messrunde','Lagerwerte für mehrere Rollen erfassen.','feuchtigkeit'],
 ['stocktake','Inventur','Mehrere Rollen wiegen und korrigieren.','waage spulen leergewicht'],
 ['stockTab/supply','Materialplan','Bestand und voraussichtlichen Bedarf prüfen.','prognose rollen'],
 ['supplyOrders','Drucke auswählen','Geplante Aufträge zum Bedarf zählen.'],
 ['supplyShopping','Einkaufsliste','Fehlmengen nach Material und Farbe.'],
 ['offline','Offline-Aufträge','Kopien, Druckstatus und Verbrauch zuordnen.','usb druckhistorie'],
 ['historyTab/journal','Drucktagebuch','Ergebnisse festhalten und bewerten.','statistik print history'],
 ['historyTab/compare','Statistik','Materialien und Drucke auswerten.','verlauf history diagramm'],
 ['backup','Datensicherung','Eigene Profile und Bestände sichern.','backup']
 ]]
]
export const groups=sections.map(([key,title,icon,tone])=>({key,title,icon,tone}))

export const defaultPins=['bores','ears','tool/paint','precision/measure','diagnosis','stockTab/rolls']
export const maxPins=24
export const maxRecent=12
export const maxCustom=36
export const recommendations=['bores/roof','ears/sample','braces/sample','photoRelief','plaque/qr','materialBook','lattice/sample','diagnosis','joints']
const norm=s=>String(s??'').toLowerCase().replace(/([aou])e/g,'$1').normalize('NFD')
 .replace(/\p{Diacritic}/gu,'').replace(/ß/g,'ss').replace(/[^a-z0-9]+/g,' ').trim()
export function makeCatalog(records){
 const commands=new Map(records.map(r=>[toolKey(r),r]))
 const result=[]
 for(const [key,title,icon,tone,entries] of sections){
  const group={key,title,icon,tone}
  const attach=(id,name,detail,tags)=>{
   const cmd=commands.get(id)
   if(!cmd)return
   result.push({id,cmd,title:name,detail,group,label:norm(name),index:norm([name,cmd.title,detail,tags,cmd.keywords,title,commandText(cmd).terms].join(' '))})
  }
  for(const entry of entries)attach(...entry)
  if(key==='quality')for(const [id,r] of commands){
   if(r.id==='trial')attach(id,r.title.replace(/ testen$/,''),r.keywords.replace(/^Werkstatt Kalibrierung /,''),'Werkstatt Test Kalibrierung')
  }
 }
 return result
}
const alias={
 ams:'multicolor',mmu:'multicolor',cfs:'cfs',abspeichern:'speichern',mass:'messen',nozzle:'duse',history:'verlauf',slicer:'slicen',support:'stutz',supports:'stutz',overhang:'uberhang',overhangs:'uberhang',layer:'schicht',free:'frei',brim:'haftohren',bearbeiten:'andern',bridging:'bruck',bridge:'bruck',laser:'gravur',hole:'bohrung',print:'druck',wall:'wand',spool:'spule',paint:'bemalen',split:'schneid',camera:'kamera',color:'farb'
}
function singleEdit(x,y){
 if(x.length<5||Math.abs(x.length-y.length)>1)return false
 if(y.length>x.length)return singleEdit(y,x)
 let j=0,k=0
 while(j<x.length&&x[j]===y[j])j++
 while(k<y.length-j&&y[y.length-1-k]===x[x.length-1-k])k++
 return j+k>=x.length-1||x.length===y.length&&j+k===x.length-2&&x[j]===y[j+1]&&x[j+1]===y[j]
}
// Respect the curated order for empty queries. A direct title hit always wins over a fuzzy tag.
export function filterCatalog(rows,query,group='',pins=[]){
 const q=norm(String(query||'').slice(0,120)),words=q.split(' ').filter(Boolean).slice(0,10)
 const filtered=rows.filter(x=>!group||group===x.group.key)
 if(!words.length)return filtered
 const scored=[]
 for(const x of filtered){
  let score=x.label===q?150:x.label.startsWith(q)?64:x.label.includes(q)?36:0
  for(const word of words){
   const other=Object.hasOwn(alias,word)?alias[word]:''
   if(x.label.split(' ').includes(word))score+=20
   else if(x.label.includes(word))score+=15
   else if(x.index.split(' ').includes(word))score+=13
   else if((word.length>=4||x.index.split(' ').some(k=>k.startsWith(word)))&&x.index.includes(word))score+=9
   else if(other&&x.index.includes(other))score+=6
   else if(x.index.split(' ').some(k=>singleEdit(word,k)))score+=1
   else {score=-1;break}
  }
  if(score>=0)scored.push({x,score:score+(pins.includes(x.id)?2:0)})
 }
 return scored.sort((a,b)=>b.score-a.score).map(v=>v.x)
}
const forbiddenKeys=new Set(['Ctrl+Shift+Q','Ctrl+Shift+T','Ctrl+Shift+W','Ctrl+Shift+I','Ctrl+Shift+C','Ctrl+Shift+V','Ctrl+Shift+M','Ctrl+Shift+F'])
export function keyIssue(key,defaultKeys,toolbox,id){
 if(typeof key!=='string'||!/^Ctrl\+(?:[0-9]|Shift\+[A-Z])$/.test(key))return 'Wähle Strg und eine Ziffer oder Strg, Umschalt und einen Buchstaben.'
 if(defaultKeys.has(key)||forbiddenKeys.has(key))return 'Diese Kombination ist reserviert.'
 if(Object.entries(toolbox.bindings).some(([who,k])=>who!==id&&k===key))return 'Ein anderes Werkzeug verwendet dieses Kürzel.'
 if(Object.keys(toolbox.bindings).length>=maxCustom&&!Object.hasOwn(toolbox.bindings,id))return 'Löse zuerst ein anderes Kürzel.'
 return ''
}
export function normalizeTools(data,ids,defaultKeys){
 const set=ids instanceof Set?ids:new Set(ids)
 const list=(value,defaultList,limit)=>[...new Set((Array.isArray(value)?value.slice(0,limit*3):defaultList)
   .filter(id=>typeof id==='string'&&set.has(id)))].slice(0,limit)
 const state={pins:list(data?.pins,defaultPins,maxPins),recent:list(data?.recent,[],maxRecent),show:data?.show!==false,bindings:{}}
 // Walk known IDs only. Neither inherited object properties nor imported actions get a binding.
 const bindings=data?.bindings
 if(bindings&&typeof bindings==='object'&&!Array.isArray(bindings)){
  for(const id of set)if(Object.hasOwn(bindings,id)&&!keyIssue(bindings[id],defaultKeys,state,id))state.bindings[id]=bindings[id]
 }
 return state
}
export function moveTool(pins,id,index){
 if(!pins.includes(id)||!Number.isInteger(index))return pins
 const next=pins.filter(t=>t!==id)
 next.splice(Math.max(0,Math.min(next.length,index)),0,id)
 return next
}
export function rememberTool(state,id){
 return {...state,recent:[id,...state.recent.filter(x=>x!==id)].slice(0,maxRecent)}
}

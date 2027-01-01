import {$,$$,S,api,ic,ib,btn,act,tag,field,hint,modal,h,fmt,run,call,use,saveSoon,toast,empty} from './base.mjs'
import {handbook} from './handbook.mjs'
import {topicDocs} from '../core/handbook.mjs'
import {systemTest} from './checkup.mjs'
import {navigate} from './shell.mjs'
import {displayPrinter} from './sidebar.mjs'
import {options} from '../core/options.mjs'

const topics=[
 {id:'start',icon:'compass',title:'Erster Druck',lead:'Vom Modell zur geprüften Druckdatei',items:[
  ['Profil prüfen','Wähle in der Seitenleiste den Drucker, die montierte Düse und die tatsächlich verwendete Platte. Beim Wechsel der Düsengröße ändern sich auch die passenden Prozesse. Prüfe bei einem eigenen Drucker zusätzlich Bauraum und Firmware.','Drucker auswählen','printers'],
  ['Arbeitsplätze','Mit Strg+Umschalt+J oder über das Kite-Menü legst du eigene Ansichten mit Werkzeugen, Schnellzugriffen und Farben an. Ein Zeitplan schaltet auf Wunsch in den Nachtmodus. Geteilte Ansichten enthalten keine Drucker oder Modelle.','Arbeitsplätze','workspaces'],
  ['Werkzeugkasten','Öffne über das Kachelsymbol oder Strg+J die Werkzeuge. Die drei Proben unter „Für dich“ lassen dein Modell unverändert. Mit dem Stern merkst du dir Werkzeuge. Unter „Favoriten“ legst du die Reihenfolge fest. Eigene Tastenkürzel kannst du über die kleine Tastatur am Werkzeug vergeben.','Werkzeugkasten','toolbox'],
  ['Modell auflegen','Öffne eine Datei oder ziehe sie in das Fenster. Das Startbeispiel wird beim ersten Import ersetzt. Der Linksklick wählt ein Teil. Drehe mit der linken Maustaste auf freier Fläche, verschiebe die Ansicht mit der rechten und zoome mit dem Rad.','Modell öffnen','open'],
  ['Material und Qualität','Klicke auf einen Filamentplatz. Farbe und Kunststoff müssen zur echten Spule passen. Wähle im einfachen Modus ein Ziel. Unter „Fortgeschritten“ und „Experte“ findest du die einzelnen Einstellungen.','Modus Einfach','mode','easy'],
  ['Vorschau prüfen','„Platte slicen“ erzeugt die Druckbahnen. Prüfe die erste Schicht, die Temperatur, freie Flächen unter Überhängen und den Platz für den Spülturm. Speichere die Druckdatei nur für den passenden Drucker.','Platte prüfen','preflight']
 ]},
 {id:'machine',icon:'printer',title:'Eigener Drucker',lead:'Eine Vorlage an die Werkstatt anpassen',items:[
  ['Vor dem Wechsel testen','Das Infosymbol an jeder Druckerkarte öffnet Bauraum, Temperaturgrenzen und Mehrfarboptionen. Mit „Höhen vergleichen“ schneidet die App denselben kleinen Testkörper mit deinem Material für jede hinterlegte Schichthöhe einmal. Die Einstellungen der Probe bleiben vom Projekt getrennt.','Profil und Probeschnitt','hardware'],
  ['Eigener Name und Druckerbild','Über den Stift neben „Drucker“ kannst du den Namen, ein farbiges Kürzel oder ein eigenes Foto wählen. Bei mehreren Geräten desselben Typs hilft der Anzeigename in der Druckersuche.','Drucker umbenennen','renamePrinter'],
  ['Welche Maschine passt?','Wähle zwei bis vier Drucker. Vergleiche Druckzeit, Materialbedarf und frei hängende Bahnen mit deinem Modell oder mit einem Beispiel. Du kannst einzelne Ergebnisse als 3MF speichern.','Drucker vergleichen','comparePrinters'],
  ['Vorlage wählen','Unter „Eigener Drucker“ wählst du die Firmware und eine passende Düse. Bei einem vorhandenen Modell öffnet das Einstellsymbol neben dem Druckernamen die Variante. Aus einem Modell mit Herstellerprofil kannst du die Druckfläche nur verkleinern.','Drucker einrichten','newMachine'],
  ['Druckfläche festlegen','Bei generischen Vorlagen kannst du Bettform, Höhe und Ursprung ändern. In der Mitte ist X und Y gleich null und es gibt auch negative Koordinaten. Sperrflächen halten die Druckbahnen z. B. von Klammern frei. Prüfe Startmakros, die Größe des Druckkopfs und Leerfahrten zusätzlich.','Variante bearbeiten','machineEdit'],
  ['Profil prüfen','Wähle die tatsächlich verwendete Startsequenz. „Profil testen“ berechnet einen kleinen, seitlich versetzten Würfel mit dem ersten Filament. Das Ergebnis vergleicht Breite und Lage seiner Bahnen mit den eingegebenen Maßen. Der Test kann weder die Firmware noch die reale Mechanik prüfen.'],
  ['Variante mitnehmen','Mit geändertem Namen speicherst du eine zweite Variante. Bei öffentlichen Vorlagen kannst du die Einstellungen als JSON-Datei exportieren und später wieder prüfen. Der Export enthält Material und Prozess, keine Netzverbindung oder Spulennummern.','Druckerprofil laden','importMachine']
 ]},
 {id:'objects',icon:'box',title:'Modell bearbeiten',lead:'Auswählen, ausrichten und kombinieren',items:[
  ['Ein Teil oder eine Baugruppe','Mit Umschalt wählst du mehrere Objekte aus. Alt wählt ein einzelnes Teil innerhalb einer Gruppe. Ein Rechtsklick öffnet das Objektmenü. Die Objektliste zeigt auch ausgeblendete Teile. Ausblenden allein nimmt ein Teil nicht aus dem Druck.','Objektliste zeigen','objectList'],
  ['Exakte Maße','Wähle ein Objekt und dann Verschieben, Drehen oder Skalieren. Du kannst direkt am Modell ziehen oder Zahlen eingeben. Beim Messen rastet Umschalt am nächsten Eckpunkt ein. „Auf Fläche legen“ richtet die angeklickte Fläche nach unten aus.','Messen','tool','measure'],
  ['Präzise messen','Wähle Kanten, Punkte, Flächen oder die Achsen von Bohrungen. Im Messwerkzeug prüfst du Abstände und Wandstärken oder richtest zwei Teile an passenden Bezügen aus.','Messwerkzeug','precision','measure'],
  ['Modelle mit Funktion','Ein negatives Teil schneidet Material aus der zugehörigen Gruppe. Modifikatoren ändern Einstellungen in der Schnittmenge. Mit „Körper kombinieren“ kannst du die Geometrie dauerhaft vereinigen, abziehen oder schneiden. Prüfe das Ergebnis in der Vorschau.'],
  ['Bibliothek','Sichere eine Auswahl, eine Platte oder ein ganzes Projekt für später. In der Bibliothek findest du die gespeicherten Versionen wieder. Über das Projektmenü kannst du jederzeit etwas aufnehmen.','Bibliothek öffnen','library'],
  ['3MF weitergeben','Wähle über „3MF zum Teilen“ eine oder mehrere Platten. Ohne Profil enthält die Datei Formen, Namen und Markierungen. Entferne persönliche Beschriftungen im Modell selbst. Sichere eine bearbeitbare Fassung zusätzlich als Kite-Projekt.','3MF zum Teilen','export3MFOptions'],
  ['Mehrere Platten','Verteile eine Serie automatisch oder nutze das Plus an der Plattenleiste. Über das Plattenmenü kannst du für jede Platte einen eigenen Prozess abzweigen. Filament, Gerät und Spülmatrix gelten im ganzen Projekt.','Prozess für die Platte','processScope']
 ]},
 {id:'joint',icon:'scissors',title:'Teilen und verbinden',lead:'Überhänge und Nähte vor dem Schnitt vergleichen',items:[
  ['Schnittfläche wählen','Wähle ein einzelnes Druckteil aus. Lege die Achse, die Höhe und zwei Neigungswinkel fest oder probiere eine vorgeschlagene Fläche. Die Schnittansicht und die 3D-Montage zeigen, welche Bereiche erhalten bleiben.','Schnitt und Verbinder','joints'],
  ['Passung und Taschen','Lose Stifte, feste Zapfen und Vertiefungen verbinden die Hälften. Bei runden Stiften ist das Spiel die Differenz der Durchmesser. Die Restwand schützt die Flanken und den Boden des Lochs. Teste die Passung zuerst mit einem kleinen Muster und dem vorgesehenen Material.','Passung testen','trial','fit'],
  ['Positionen korrigieren','Ziehe die Markierungen auf dem Querschnitt. Mit Umschalt rastet die Bewegung in Millimetern ein. Bei Konflikten mit Hohlräumen, Kanten oder anderen Verbindern musst du die Lage, Größe oder Anzahl ändern. Prüfe bei Magneten die Polung vor dem Einsetzen.'],
  ['Drucklagen vergleichen','Lass das Teil einzeln in der bestehenden und einer gedrehten Lage und dann mit Schnitt berechnen. Achte auf Brücken, freie Abschnitte, Zeit und Filament. Das Ergebnis bewertet die erkannten Bahnen ohne Festigkeitsprüfung. Beim Übernehmen einer Vergleichsvariante bleibt das Original erhalten.']
 ]},
 {id:'label',icon:'type',title:'Schrift und Schilder',lead:'Von der Kontur bis zur persönlichen Serie',items:[
  ['Auf die Oberfläche schreiben','Drücke T und klicke direkt auf das Modell. Wähle eine ebene Fläche, „Oberfläche folgen“ für eine Wölbung oder „Rund um Z“ für einen aufrechten Zylinder. Der Radius 0 nutzt die Modellmitte. Prüfe bei dünnen Wänden, dass die Gravur innen genug Material lässt.'],
  ['Erhaben, graviert oder bündig','Wähle für eine farbige Einlage zwei verschiedene Filamentplätze. Verschiebe und drehe das Motiv in der Vorschau. Die getrennte Darstellung zeigt dir die Form beider Körper. Eigene TTF-, OTF- und gefüllte SVG-Dateien lassen sich lokal öffnen.','Schild gestalten','plaque'],
  ['Eine Serie anlegen','Eine Zeile pro Schild erzeugt bis zu 48 Einzelstücke. „Nummerieren“ ersetzt {Nr} in einer Vorlage durch die jeweilige Zahl. Reicht der Platz nicht, kommen weitere Platten dazu. Im Projekt kannst du jedes Schild mit eingebauter Schrift später wieder bearbeiten.'],
  ['QR-Codes testen','Nimm eine helle Grundfarbe und ein dunkles Motiv. Lass ringsum vier Module frei. Slice die Platte und öffne in der Vorschau das Mikroskop. Die Schichtlupe liest die sichtbaren Bahnen in mehreren Auflösungen. Prüfe den ersten Druck zusätzlich mit einer Kamera.','QR-Schild erstellen','plaque','qr'],
  ['Spulenanhänger','Unter Filament findest du im Menü einer Spule das Etikett. „3D-Anhänger“ bereitet die lokale Spulen-ID und eine lesbare Kurzform vor. Im Projekt bleiben bearbeitbare Inhalte als Text gespeichert. Gib Projekte nur mit Motiven weiter, die du teilen möchtest.','Zum Bestand','navigate','filaments']
 ]},
 {id:'plan',icon:'list-checks',title:'Druckplan',lead:'Material und Zeit für eine ganze Serie',items:[
  ['Drucken über USB oder Speicherkarte','Du kannst einen Drucker auch ohne Netzwerk speichern. Wähle das Profil und die Zahl der Filamentplätze. Verknüpfe die Spulen in der Druckeransicht. Mit „Ins Projekt übernehmen“ überträgst du Material und Farben in das passende Projekt. Nach dem Slicen kopiert „Datenträger“ die Datei und prüft das Ergebnis.','Drucker einrichten','addStation'],
  ['Druck ohne Netzwerk erfassen','Die Offline-Aufträge enthalten einen Beleg für jede geprüfte Kopie. Wähle den Beleg aus und erfasse erst nach dem tatsächlichen Druck Laufzeit, Ergebnis und Filament. Wenn der Auftrag im Verlauf bereits vorhanden ist, verknüpfe ihn mit dem Beleg.','Offline-Aufträge','offline'],
  ['USB-Stick oder Speicherkarte','Wähle die berechneten Platten im Druckplan aus. „Datenträger“ versieht die Kopien mit kurzen Namen in geplanter Reihenfolge. Die App liest jede Datei zurück und vergleicht sie mit dem Probeschnitt. Warte vor dem Auswerfen auf die Bestätigung. Eine Kopie startet keinen Druck und bucht kein Material ab.','Druckplan öffnen','archive'],
  ['Auswahl eingrenzen','Öffne den Druckplan über die Plattenleiste. Wähle die benötigten Platten und lass fehlende Vorschauen berechnen. Eine Änderung am Projekt kann Vorschauen ungültig machen.','Druckplan öffnen','archive'],
  ['Reihenfolge und Uhrzeiten','Plane den ersten Start, die Zeit für jeden Bettwechsel und bei Bedarf ein Startzeitfenster. Der Plan gilt für einen Drucker. Ein Druck darf im Modell über das Zeitfenster hinaus laufen. Der nächste Start rückt dann ins nächste Fenster.'],
  ['Material prüfen','Die Übersicht addiert den Bedarf je Filamentplatz. Verbundene Spulen werden inklusive Reserve auf Fehlmengen geprüft. Bei den Zeiten sind Aufheizen, Abkühlen und Bedienung je nach Geräteprofil nur teilweise berücksichtigt.'],
  ['Ausgeben oder vormerken','Das ZIP enthält die ausgewählten Druckdateien mit einer CSV-Übersicht. Die Vorschau im Arbeitsspeicher wird bei einem Neustart neu berechnet. Vorgemerkte Aufträge bleiben lokal erhalten. Jeder Druck wird manuell gestartet.']
 ]},
 {id:'overhang',icon:'triangle-right',title:'Ohne Stützen',lead:'Freie Flächen gezielt beurteilen',items:[
  ['Ausrichten','Suche zuerst eine Orientierung mit breiter Auflage und wenigen problematischen Unterseiten. Die farbige Analyse bewertet den Winkel ab der Vertikalen. Ein waagerechtes Dach entspricht 90°.','Analyse öffnen','guideOverhang'],
  ['Freie Kanten und Flansche','Unter „Selbsttragende Schrägen“ kannst du eine Auskragung von der Wand aus schrittweise verbreitern. Die Schräge oder die Rippen bleiben am Teil. Vergleiche Druckbahnen, Verbrauch und Freiraum zuerst an einer Probe.','Schrägen testen','ledges','shelf'],
  ['Waagerechte Bohrungen','Wähle ein Modell und öffne „Bohrungen ohne Stützen“ im Rechtsklickmenü. Die Kopie erhält über dem ursprünglichen Durchmesser ein Dach. Je steiler das Dach, desto stärker überlappen die einzelnen Schichten. Prüfe Restwand und Passung. „Varianten testen“ wertet die berechneten Bahnen der Entwürfe aus.','Bohrungsprobe öffnen','bores','roof'],
  ['Senkungen von unten','Zwei versetzte Brücken über der Senkung können den Durchgang für eine Schraube offen halten. Die erste Lage verkleinert die Auflage des Kopfes. Prüfe die Festigkeit und lasse Lage und Schichthöhe der Kopie unverändert.','Senkung ausprobieren','bores','step'],
  ['Brücke oder Überhang','Eine Brücke kann an beiden Enden aufliegen. Ein einseitiger Überhang braucht genügend Kontakt zur vorherigen Schicht. Kurze Brücken direkt zwischen zwei festen Rändern sind oft günstiger als ein frei auskragender Rand.'],
  ['Material testen','Drucke die Winkel- und Brückenmuster mit der vorgesehenen Spule und Schichthöhe. Trage saubere Grenzwerte ins Messbuch ein. Erst ein eigener Test zeigt, welche Winkel und Spannweiten dein Aufbau verträgt.','Überhänge testen','trial','slope'],
  ['Leichtbau mit Waben','Für eine ebene Platte oder eine stehende Wand kannst du Öffnungen setzen und Bereiche aussparen. Vergleiche Druckzeit, Gewicht und die geslicten Stege. Die Kopie kommt auf eine eigene Platte. Die verbleibende Belastbarkeit musst du gesondert beurteilen.','Leichtbau testen','lattice','sample'],
  ['Haftohren und Abreißlaschen','Sieh dir die erste Schicht an. Setze Haftohren oder Laschen an einzelne Außenkanten. Vergleiche die Kontaktfläche und den Materialbedarf mit einem umlaufenden Rand und automatisch gesetzten Ohren.','Haftohren testen','ears','sample'],
  ['Einzelne Stützpunkte','Setze unter langen Brücken oder frei endenden Kanten einzelne Stege. Vergleiche die freie Länge und den Materialbedarf im Probeschnitt. Zu wenig Luft erschwert das Ablösen, zu viel Luft verringert den Halt.','Abreißstützen testen','braces','sample'],
  ['Strategie wählen','Probiere langsamere Überhänge und zusätzliche Wandlinien. Die Option zur Formanpassung kann Maße und Konturen ändern. Kontrolliere sie an Bohrungen und Passflächen. Bei frei beginnenden Inseln lieber neu ausrichten, teilen oder lokal stützen.','Profile vergleichen','compare']
 ]},
 {id:'multi',icon:'palette',title:'Mehrfarbig',lead:'Plätze, Wechsel und Spülturm',items:[
  ['Malen und korrigieren','Wähle ein Objekt und drücke P. Links malst du, rechts löschst du. Alt nimmt eine vorhandene Markierung auf. Unter „Insel füllen“ bleibt die Farbe auf den verbundenen Bereich begrenzt. Die Werkzeuge funktionieren auch mit Stütz- und Nahtmarkierungen.','Bemalen','tool','paint'],
  ['Farbrelief aus Bild','Starte mit dem eingebauten Motiv oder einem Foto. Wähle die Farbdarstellung und den Bildausschnitt. Die Schichtfolge wechselt das gesamte Filament auf festgelegten Höhen. Farbflächen im Bild können mehrere Wechsel je Schicht erfordern. Die Lichtansicht ist eine Schätzung.','Farbrelief erstellen','photoRelief'],
  ['Schablone und Farbbänder','Öffne im Malwerkzeug eine Schablone. Probiere einen Schriftzug, ein Lasso oder ein eigenes Bild. Ordne die Farben verfügbaren Plätzen zu. Prüfe bei verdeckten Flächen die 3D-Ansicht und nach dem Slicen die tatsächlichen Wechsel. Sehr kleine Details können schmaler als eine Druckbahn sein.'],
  ['Filamentplätze einrichten','Über das Palettensymbol wählst du die Platzanzahl sowie Material, Farbe und Spule. Bei unterstützten Vorlagen sind bis zu vier Einheiten mit je vier Plätzen möglich. Verwende nur die tatsächlich montierte Ausstattung. Das Würfelsymbol markiert Plätze, die im Projekt verwendet werden.','Plätze einrichten','channels'],
  ['Plätze verschieben','Die Pfeile verschieben das Filament zusammen mit Bauteilen, Pinselmarkierungen, Höhenwechseln und gespeicherten Spülwerten. Vor dem Entfernen verwendeter Plätze bekommst du einen Hinweis. Kontrolliere danach die reale Zuordnung am Gerät.'],
  ['Wechsel auswerten','Öffne nach dem Slicen in der Vorbereitung die Spülmatrix. Markierte Felder zeigen die auf dieser Platte verwendeten Wechsel. Die Schätzung multipliziert die Wechselzahl mit den Volumina und dem Prozessfaktor. Zum Vergleich der ganzen Druckdatei mit Spülturm und Filamentresten erneut slicen.'],
  ['Farbabgleich','Wähle die Filamente deines Projekts oder den aktuellen Gerätestand. Beim Import kannst du auch die Farben der Datei mit lokalen Materialprofilen verwenden. Die App sucht passende Plätze über Materialtyp und Farbabstand. Kontrolliere Glanz, Transparenz und Zusammensetzung an deiner Spule.','Farben zuordnen','reassign'],
  ['Mit weniger Wechseln drucken','„Material sparen“ berechnet mehrere Varianten und vergleicht den Bedarf je Satz. Unabhängige Bauteile kannst du nach Farben aufteilen. Bei mehreren identischen Sätzen lohnt sich oft eine gemeinsame Platte. Die Summe für die gesamte Serie steht unter der Tabelle.','Varianten vergleichen','optimizeMaterial'],
  ['Spülobjekt','Wähle ein separates Teil aus, bei dem eine zufällige Farbmischung akzeptabel ist. Diese Einstellung findest du auch direkt am Objekt. Verwende dieselbe Filamentart und dasselbe Materialprofil in allen Plätzen. Bei durchscheinenden Wänden ist auch eine mehrfarbige Füllung von außen sichtbar.'],
  ['Platznummern','Ordne jedem Filamentplatz ein echtes Material zu. In der Druckdatei beginnt die Zählung oft mit T0 für Platz 1. Bei unterstützten Geräten kannst du die Belegung vom Drucker übernehmen. Die sichtbare Farbe allein identifiziert eine Spule nicht zuverlässig.','Material bearbeiten','material'],
  ['Farbe auftragen','Markiere ein Bauteil. Im Malwerkzeug wählst du den Platz und verwendest den Pinsel oder eine zusammenhängende Fläche. Links malt, rechts löscht. Mit Strg und der linken Maustaste drehst du die Ansicht. Das Werkzeug setzt auch Stütz- und Nahtmarkierungen.','Malwerkzeug','tool','paint'],
  ['Restrollen kombinieren','Öffne nach dem Slicen eines einfarbigen Modells „Reicht die Spule?“ und wähle „Restrollen kombinieren“. Plane passende Restmengen aus dem Bestand oder trage eigene Werte ein. Prüfe den neuen Pausenplan vor einem Handwechsel.'],
  ['Wechsel nach Höhe','Für eine horizontale Farbgrenze slice zuerst das einfarbige Modell. Am Schichtregler setzt das Plus einen Wechsel oder eine Pause. Nach der Neuberechnung findest du die tatsächlichen Wechsel bei den Schichtaktionen.'],
  ['Spülen','Die Matrix legt das Spülvolumen pro Farbpaar fest. Dunkel nach hell kann mehr benötigen als die Gegenrichtung. Kontrolliere Zuordnung, Turm, gemischte Drucktemperaturen und Filamentmenge. Gerätespezifische Zuführung und Fernsteuerung hängen von der Firmware ab.','Spülmatrix öffnen','flushDialog']
 ]},
 {id:'paths',icon:'layers-3',title:'Vorschau',lead:'Den Weg der Düse nachvollziehen',items:[
  ['Schichtlupe','Mit dem Mikroskop prüfst du eine einzelne Schicht. Zoome mit dem Rad, ziehe das Bild oder miss per Lineal zwischen zwei Punkten. Die Ansicht von unten spiegelt die Y-Achse. Das Breitenexperiment und die Schätzung aus dem Materialfluss wirken nur im Bild. Mit „Schicht anzeigen“ springst du in der Vorschau dorthin.'],
  ['Druckpakete','Beim Öffnen eines 3MF mit eingebetteten Bahnen entscheidest du zwischen der fertigen Druckvorschau und dem bearbeitbaren Modell. Fremde Bahnen kannst du ansehen. Für eine Übertragung an deinen Drucker musst du das Modell mit deinem eigenen Profil slicen.'],
  ['Wechsel und Material','Klicke in der Vorschau auf die Anzahl der Filamentwechsel. Eine Liste zeigt dir Wechselrichtung und Anzahl. Ein Klick springt direkt zum ersten Wechsel des ausgewählten Paars. Die Gewichte für Bauteil, Spülturm und Hilfsbahnen werden aus der Extrusion geschätzt.'],
  ['Filtern','Die Legende trennt Wände, Füllung, Brücken, Stützen und weitere Bahnen. Wähle Material, Tempo, Temperatur oder Durchfluss, um das Druckprogramm zu kontrollieren. Die Anzeige beschreibt Sollwerte im G-Code.'],
  ['Abspielen','Mit dem rechten Schieberegler wählst du die Schicht. Die Pfeiltasten nach oben und unten wechseln die Schicht, nach links und rechts jeweils eine Bewegung. Die Leertaste spielt ab oder pausiert.'],
  ['Schichtaktionen','Die Aktion gilt bei der nächsten verfügbaren Schichthöhe. Temperaturwechsel brauchen ein einzelnes geeignetes Hotend und ein eindeutiges Material. Mit einer Temperaturstufe wartet das Gerät nicht auf das Erreichen des Zielwerts.','Temperaturturm','trial','temp'],
  ['Zeit und Kosten','Material, Laufzeit und Kosten sind Schätzungen. Strompreis, Leistungsaufnahme und Maschinenkosten kannst du im Kostenrechner hinterlegen. Eine importierte G-Code-Datei lässt sich analysieren. Die Übertragung ist für hier berechnete Aufträge vorgesehen.','Kostenrechner','costDialog']
 ]},
 {id:'devices',icon:'printer',title:'Drucker und Kamera',lead:'Geräte im lokalen Netz',items:[
  ['Druckerspeicher','„Dateien“ öffnet den Speicher des gewählten Geräts. Suche nach Namen, Material oder Farbe. Beim K1 zeigt der CFS-Abgleich die frühere Zuordnung und einen Vorschlag für die aktuelle Belegung. Prüfe vor jedem Druck jede echte Spule.','Dateien ansehen','deviceShelf'],
  ['Bestand für frühere Drucke','Mit „Bedarf je Farbe lesen“ wertest du eine gespeicherte G-Code-Datei aus. Bei passender Spulenverknüpfung wird der Bedarf einschließlich Reserve mit dem Rest verglichen. Das Lesen ändert keinen Bestand. Über „Schichten ansehen“ öffnest du die Bahnen.'],
  ['Plan und Druckverlauf','Nach der Bestätigung einer Übertragung ordnet die App Aufträge mit demselben Dateinamen auf dem Zielgerät zu. Die Detailansicht zeigt die geplante und gemeldete Länge und Dauer. Bei erfolgreichen Drucken kannst du fehlende Buchungen nach den berechneten Anteilen aufteilen.','Übertragungen ansehen','receipts'],
  ['Laufzeit aus Erfahrung','Nach mindestens drei erkannten erfolgreichen Drucken zeigt die Vorschau zusätzlich eine Schätzung für das verbundene Gerät. Sie nutzt den Median der Zeitverhältnisse der letzten passenden Drucke. Starke Abweichungen und erkannte Pausen werden ausgelassen.'],
  ['PrusaLink','Nutze Benutzername und Passwort des Geräts oder bei unterstützter Firmware den API-Schlüssel. Die App nutzt die lokale Schnittstelle v1. Einzelbilder lassen sich in festen Abständen laden. Schicke keine Zugangsdaten über fremde Netzwerke. Ein Drucker ohne Verbrauchsmessung kann nur Schätzungen liefern.'],
  ['Verbinden','Wähle den Verbindungstyp und die lokale IPv4-Adresse. Richte eine Kamera nur mit dem passenden Stream ein. Nutze das in einem vertrauenswürdigen lokalen Netz. Eine reine Druckervorlage stellt noch keine Netzwerkverbindung her.','Geräte öffnen','navigate','devices'],
  ['Druckmonitor','Das kleine Fenster kann über anderen Programmen bleiben. Aktiviere die Kamera dort separat. Sie verwendet denselben lokalen Bildzugang wie die Geräteansicht. Mit dem Pfeil wechselst du zu Kite.','Monitor öffnen','openDesk'],
  ['Glocke und Ruhezeit','Die Glocke sammelt Statuswechsel in dieser Sitzung. Welche davon sofort erscheinen und ob du auch außerhalb der App kurze Hinweise sehen möchtest, legst du selbst fest. Die Ruhezeit unterdrückt diese Hinweise.','Hinweise einrichten','notifications'],
  ['Kamera anheften','Mit der Stecknadel unter dem Kamerabild bleibt das Bild in anderen Bereichen sichtbar. Ziehe am Titel oder verwende die Pfeiltasten. Die untere Ecke verändert die Größe. Das Fenster wird beim nächsten Programmstart nicht automatisch geöffnet.'],
  ['Zeitraffer','Starte die Aufnahme unter dem Kamerabild. Wähle einen festen Abstand oder bei laufenden Drucken mit Schichtmeldung die neu erkannten Schichten. Die Kamera speichert keine Bilder rückwirkend. Das Gerät fährt für die Aufnahme keine zusätzlichen Positionen an. Bleibt ein Bild aus, können Schichten fehlen.'],
  ['Lokales Album','Bilder bleiben auf diesem Computer, auch wenn du die Verbindung löschst. Sie sind von der Datensicherung getrennt. Wähle im Album den ersten und letzten Frame und speichere den Ausschnitt als WebM oder als ZIP mit Bildfolge.','Album öffnen','reels'],
  ['Wenn das Bild fehlt','Prüfe, ob die Kamera am Gerät aktiv ist und die lokale Adresse stimmt. Eine Kamera kann separat offline sein. Status und Messwerte sind nur bei laufender Verbindung aktuell.'],
  ['Datei übergeben','Prüfe vor der Übertragung den Gerätenamen, das zugeordnete Druckerprofil und die Datei. Die Warteliste speichert Aufträge lokal. Das Übertragen legt eine Datei am unterstützten Ziel ab. Der Druck startet danach am Gerät.'],
  ['Druck überwachen','Die App fragt vor Steuereingriffen noch einmal nach. Warte auf die Rückmeldung des Druckers. Wenn die Anzeige verzögert ist oder der Druck unsicher wirkt, prüfe die Maschine direkt.']
 ]},
 {id:'stock',icon:'spool',title:'Filament und Verlauf',lead:'Nachvollziehbare Bestände führen',items:[
  ['Drucktagebuch','Bewerte einen abgeschlossenen Druck und ergänze die Fehler, die dir am Bauteil aufgefallen sind. Über „Nächsten Druck bewerten“ arbeitest du die noch offenen Einträge der Reihe nach durch.','Tagebuch öffnen','historyTab','journal'],
  ['Auswertung','Vergleiche Drucker und Materialien für denselben Zeitraum. Klicke in der Zeitreihe auf einen Tag, um die zugehörigen Drucke zu prüfen. Die Bewertung bezieht sich auf die von dir beurteilten Teile. Über die CSV-Ausgabe kannst du die gefilterten Daten sichern.','Auswertung öffnen','historyTab','compare'],
  ['Druckfehler eingrenzen','Wähle in der Druckhilfe zuerst, was du am Bauteil siehst. Die Rückfragen helfen bei der Auswahl einer passenden Probe. Über den Verlauf kannst du auch mit einem früheren Druck einsteigen.','Druckhilfe öffnen','diagnosis'],
  ['Materiallabor','Öffne das Labor aus der Werkstatt oder direkt über die Detailansicht einer Spule. Vergleiche kleine Testteile, bevor du Werte für Fluss und Farbwechsel übernimmst. Beurteile das gedruckte Ergebnis bei gleichem Material, derselben Düse und derselben Temperatur.','Materiallabor öffnen','materialLab'],
  ['Materialplan','Wähle Drucke und einen Zeitraum. Der Plan prüft die verfügbaren Mengen und ob einzelne Rollen den Bedarf pro Platz abdecken. Eine Zielmenge und eine Lieferzeit helfen dir bei der Einkaufsliste.','Materialplan öffnen','stockTab','supply'],
  ['Sorten und Chargen','Im Materialbuch hinterlegst du Hersteller, Sorte und Angaben aus dem Datenblatt. Verknüpfe vorhandene Rollen oder lege mehrere zusammen an. Die Angaben dienen als Referenz. Die Druckeinstellungen bleiben unverändert.','Materialbuch','materialBook'],
  ['Lagerung im Blick','Spulenpflege zeigt die Messungen und fälligen Prüfungen deiner Rollen. In einer Messrunde kannst du die Werte für mehrere Spulen zusammen erfassen.','Spulenpflege','storageCare'],
  ['Mehrere Spulen wiegen','Nutze die Inventur, um gemessene Netto- oder Bruttogewichte zu prüfen und gemeinsam zu buchen. Für Bruttowerte braucht jede Rolle ihr Leergewicht. Spulen im laufenden Einsatz bleiben gesperrt.','Inventur','stocktake'],
  ['Spule registrieren','Hinterlege Material, Farbe, Masse und auf Wunsch den Preis. Bei einer angebrochenen Rolle wiegst du sie und ziehst das Leergewicht des Spulenkörpers ab. Über das Etikett lässt sich die Rolle später wiederfinden.','Spulen öffnen','navigate','filaments'],
  ['Mit dem Gerät verbinden','Verknüpfe die Spule mit dem realen Platz. Für die automatische Buchung werden verwertbare, aufeinanderfolgende Messungen bei bekanntem Platz benötigt. Wechsle beim Umstecken auch die Zuordnung in der App.'],
  ['Restbestand korrigieren','Mengen aus gemeldeter Länge, Durchmesser und Dichte sind Schätzungen. Wenn Messwerte fehlen, der Platz wechselt oder die App geschlossen war, können Anteile offen bleiben. Wiege nach und ordne offene Mengen im Verlauf zu.'],
  ['Historie auswerten','Importierte alte Drucke belasten keine heute eingelegten Spulen. Im Detail eines Auftrags kannst du Material nachtragen. Statistiken berücksichtigen den ausgewählten Zeitraum und die tatsächlich verfügbaren Aufträge.','Verlauf öffnen','navigate','history']
 ]},
 {id:'data',icon:'folder-lock',title:'Speichern und Teilen',lead:'Projekt, Druckdatei und lokale Daten',items:[
  ['Projektdatei','Das Format .slicer speichert Platten, Modelle, Malbereiche, Schichtaktionen und die Prozesse. Mit 3MF teilst du eine bearbeitbare Platte. STL enthält Geometrie ohne Filament- oder Druckeinstellungen.'],
  ['G-Code','Druckdateien können Maschinenbefehle enthalten. Prüfe Herkunft und Zuordnung. Öffne fremde Dateien zuerst in der Vorschau und verwende für deinen Drucker passende Profile. Ein erfolgreiches Slicen ersetzt keine Prüfung an der Maschine.'],
  ['Sicherung','Sichere lokale Daten vor einem Wechsel des Rechners. Projektdateien und Druckdateien separat ablegen. Ein lokales Backup kann Materialnamen, Kosten und Auftragsnamen enthalten.','Sicherung erstellen','backup'],
  ['Öffentlich teilen','Prüfe Namen, Maschinenangaben und Kommentare vor dem Weitergeben. Private Einstellungen, Exportdateien und Geräteadressen gehören nicht in ein öffentliches Quellcodearchiv.','Über Kite Slicer','about']
 ]}
]
function help(topic=''){
 let first=topic||({preview:'paths',workshop:'overhang',devices:'devices',filaments:'stock',history:'stock'})[S.view]||'start'
 let d=modal({title:'Kurzanleitung',subtitle:'Du kannst jeden Schritt direkt in der App ausprobieren.',icon:'book-open',cls:'guide',width:906,body:'<div class="guide-layout"><nav class="guide-nav"></nav><div class="guide-body"></div></div>',foot:btn('guideJump','Handbuch','book-open','soft','handbook')+btn('guideJump','Rundgänge','compass','soft','tours')+btn('guideJump','Einführung','compass','ghost','welcome')+btn('guideJump','Tastenkürzel','keyboard','ghost','keyHelp')+'<span class="grow"></span>'+btn('guideJump','Suche öffnen','search','','search')+btn('dismiss','Fertig','','primary')})
 function render(key){
  const current=topics.find(t=>t.id===key)||topics[0]
  $('[data-v="handbook"],[data-v^="handbook|"]',d).dataset.v='handbook|'+(topicDocs[current.id]||'EINSTIEG')
  $('.guide-nav',d).innerHTML=topics.map(t=>'<button type="button" class="'+(current===t?'active':'')+'" data-topic="'+t.id+'">'+ic(t.icon,17)+h(t.title)+'</button>').join('')
  const body=$('.guide-body',d)
  body.innerHTML='<h2>'+h(current.lead)+'</h2>'+current.items.map(([title,text,label,a,value],i)=>'<section><span class="guide-idx">'+(i+1)+'</span><div><h3>'+h(title)+'</h3><p>'+h(text)+'</p>'+(label?btn('guideJump',label,'arrow-up-right','small',a+(value?'|'+value:'')):'')+'</div></section>').join('')
  body.scrollTop=0
 }
 $('.guide-nav',d).onclick=e=>{const b=e.target.closest('button');if(b)render(b.dataset.topic)}
 render(first)
}
function about(){
 const n=S.boot.catalog.filter(x=>!x.block),vendors=new Set(n.map(x=>x.v))
 const exact=options(S.meta.engine).all.length
 modal({title:'Über Kite Slicer',width:615,cls:'about-dialog',body:'<div class="about-brand"><img src="/assets/mark.svg" alt="" width="62"><div><h2>Kite Slicer</h2><p>Version '+h(S.boot.version)+' · Vorschau</p></div></div>'+
 '<div class="summary-pills"><div><strong>'+fmt(n.length,0)+'</strong><small>Geräteprofile</small></div><div><strong>'+vendors.size+'</strong><small>Profilgruppen</small></div><div><strong>'+exact+'</strong><small>Prozessoptionen¹</small></div></div>'+
 '<p class="copy">¹ Für '+h(displayPrinter())+'. Die Zahl berücksichtigt auch inaktive Optionen. Ein Profil kann eine Düsengröße oder Ausstattungsvariante bezeichnen. Die Unterstützung im lokalen Netz und der physische Druck sind gesondert zu prüfen.</p>'+
 '<hr><h3>Open Source</h3><p class="copy">Die Anwendung und ihre eigenen Komponenten stehen unter der GNU Affero General Public License, Version 3. Die eingebetteten Rechenmodule, Profile, Schriftarten und Bibliotheken behalten ihre jeweiligen Lizenzen.</p>'+
 '<div class="row">'+btn('legal','Lizenz lesen','file-text','','license')+btn('legal','Komponenten und Hinweise','package','','credits')+'</div>',
 foot:btn('guideJump','Anleitung','book-open','ghost','help')+btn('guideJump','Systemtest','scan-line','soft','systemTest')+'<span class="grow"></span>'+btn('dismiss','Schließen','','primary')})
}
async function legal(v){
 const res=await fetch(v==='license'?'/license.md':'/assets/credits.md')
 if(!res.ok)throw Error('Lizenzhinweis im Programmpaket fehlt.')
 const text=await res.text()
 modal({title:v==='license'?'GNU AGPL 3.0':'Komponenten und Hinweise',width:770,icon:'file-text',body:'<pre class="legal-text">'+h(text)+'</pre>',foot:btn('dismiss','Schließen','','primary')})
}
async function guideJump(value,b){
 const [id,v]=value.split('|')
 b.closest('dialog').close()
 if(id==='handbook')return call(id,v)
 if(['keyHelp','search','welcome','tours','workspaces','toolbox','about','backup','help','costDialog','deviceShelf','stocktake','systemTest'].includes(id))return call(id)
 return call('performCommand',{id,value:v,section:id==='trial'||id==='navigate'?'Allgemein':'Vorbereiten'})
}
export function registerGuide(){use({help,about,guideJump,legal,systemTest,handbook})}

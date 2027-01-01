# Haftohren und Abreißlaschen

Wenn an einem großen Gehäuse immer eine Ecke hochkommt, lohnt sich zusätzliche Auflage genau an dieser Ecke. Auch ein kleiner, einzeln stehender Fuß lässt sich so verbreitern. Die Draufsicht zeigt den Boden des Modells, seine Aussparungen und die tatsächlichen Bahnen der ersten Schicht.

## Einstieg

1. Öffne in der Vorbereitung das Kontextmenü eines Modells und wähle **Haftohren setzen**. Dieselbe Aktion findest du über die Befehlssuche. Mit **Haftohren testen** in der Suche oder im Abschnitt zu Überhängen der Hilfe öffnest du eine Winkelplatte mit drei Bohrungen und einem kleinen Distanzfuß.
2. Warte auf die erste Schicht **Ohne Rand**. Die App verwendet eine temporäre Kopie der freigegebenen Druckteile. Eine laufende Berechnung lässt sich abbrechen. Escape schließt das Fenster.
3. Klicke in **Entwurf** auf eine äußere Kante. Mit **Eckenfang** rasten Kontakte an markierten Ecken ein. **Ecken finden** schlägt freie Stellen vor, beginnend mit kleinen Bodenflächen und spitzen Ecken. Die Vorschläge lassen sich einzeln verändern.
4. Ziehe einen nummerierten Punkt an eine andere Stelle. Mit **X am Teil** und **Y am Teil** wählst du eine nahe Außenkante. Die Pfeile verschieben den Kontakt um 0,1 oder 1 mm entlang des Umfangs. Positive Schritte laufen gegen den Uhrzeigersinn.
5. Mit dem Mausrad zoomst du zum Mauszeiger. Ziehen auf einem freien Bereich, mit der mittleren Maustaste oder mit gedrückter Umschalttaste verschiebt die Ansicht. **F** passt die Teile ein. Die Lupe neben der Auswahl vergrößert den aktiven Kontakt.
6. Rechtsklick auf ein Ohr oder die Entf-Taste entfernt es. Die Pfeiltasten in der oberen Werkzeugleiste und die üblichen Tastenkürzel machen lokale Änderungen rückgängig oder wiederholen sie.
7. Wähle **Bahnen prüfen**. Öffne eine Zeile im Vergleich oder unten die entsprechende Ansicht. Ein Klick auf eine Zeile unter **Verbindung zum Teil** vergrößert den tatsächlichen Anschluss am Modell.
8. **Auf neue Platte** legt die geprüfte Fassung mit eigenem Prozessprofil ab. Die Ausgangsplatte bleibt erhalten. Der gesamte Vorgang lässt sich im Hauptfenster rückgängig machen.

## Welche Form passt?

| Form | Konstruktion | Typischer Einsatz |
|---|---|---|
| Haftohr | Der Druckkern legt lokale Randbahnen um einen Punkt an. Die äußere Kontur ergibt sich aus der tatsächlichen Linienbreite und Anzahl der Bahnen. | Einzelne Ecken, leichte Demontage, große Fläche an wenigen Stellen |
| Scheibe | Eine geschlossene, exakt eine Anfangsschicht hohe Geometrie füllt die freie Fläche neben dem Modell. | Wenn der Druckkern eine Stelle auslässt oder die Außenform genauer vorgegeben werden soll |
| Lasche | Eine außen liegende Scheibe hängt an einem schmalen Steg. Breite, Länge und Richtung sind einstellbar. | Kleine, gut erreichbare Trennstelle am Bauteil |

**Radius** bezeichnet den Sollradius in Millimetern. **Nach außen** versetzt die Kreismitte entlang der äußeren Normalen um bis zu 60 % des Radius. Eine Lasche lässt sich um bis zu 35° in beide Richtungen drehen. Ein zu dünner oder abgeschnittener Steg verhindert die Freigabe. Ein größerer Steg kann mehr Halt geben und zugleich schwerer abzulösen sein.

Alle drei Formen sind auf derselben Platte kombinierbar. **Form für alle** überträgt die Maße des aktuellen Kontakts nur dann, wenn die anderen Positionen weiterhin ausreichend Platz haben. Sind Ecken zu dicht beieinander, verkleinere den Radius, verschiebe einen Kontakt oder entferne ihn.

## Was die Prüfung misst

Die Berechnung läuft lokal. Sie sendet keine Datei an einen Drucker.

- Die erste Kontur entsteht aus einem Schnitt durch geschlossene Netze auf halber Höhe der ersten Schicht. Zusätzliche Schnitte an Ober- und Unterseite erkennen verbreiterte Bohrungen. Scheiben und Laschen werden gegen die Projektion des gesamten ersten Schichtvolumens beschnitten. Das Werkzeug prüft die tatsächliche Bettform, Sperrbereiche, andere Bodenflächen, benachbarte Teile, weitere Ohren sowie Platz für Stützen und den Spülturm.
- An der gewählten Stelle muss bereits eine gedruckte Wand verlaufen. Bei einer sehr feinen Spitze kann der Kern die Außenwand auslassen. Wähle dann eine etwas breitere Stelle.
- Die eigene Variante wird neu geschnitten. Extrusionswege mit ihrer Linienbreite ergeben ein Raster der belegten Fläche. Die Prüfung sucht vom ursprünglichen Modell aus nach der zusammenhängenden Zusatzfläche. Leere oder abgetrennte Bereiche, Lücken an der Wand und zusätzliche Bahnen in der zweiten Schicht führen bei relevanten Abweichungen zur Ablehnung. Das pro Kontakt verwendete Raster steht im Vergleich.
- Die **Kontaktstrecke** in mm schätzt, auf welcher Länge die neue Fläche die ursprüngliche Außenkante beidseitig mit Extrusionsmaterial verbindet. Die **zusätzliche Fläche** in mm² schätzt die zusammenhängende neue Auflage. Bei den Vergleichsvarianten ist es die Differenz der belegten Gesamtfläche der ersten Schicht.
- Die Prüfung kontrolliert zusätzlich kurze Strecken quer durch die Extrusionsbahnen am Übergang. So kann sie auch eine Lücke entdecken, die zwischen zwei benachbarten Rasterpunkten liegt.
- **Ohne Rand**, **Eigene**, **Außenrand** mit 5 mm Breite und **Auto-Ohren** werden separat geschnitten. Material und Zeit gelten für die gesamte Platte. Die Automatik kann weniger Material verbrauchen oder gar keine Ohren setzen. Vergleiche deshalb auch die Positionen. Falls eine automatische Vergleichsvariante nicht geschnitten werden kann, erscheint ein Hinweis.
- **Erreichte Kontaktstellen** zeigt, an welchen deiner Punkte Außenrand und Automatik tatsächlich eine Verbindung erzeugen. Die grün markierten Stellen haben innerhalb von zwei Linienbreiten um den Punkt eine Verbindung über mindestens 55 % einer Linienbreite. Rosa markierte Punkte erfüllen diese Bedingung nicht. Bei einer Änderung des Entwurfs wird die Zuordnung erneut berechnet.
- Im Entwurf siehst du die geplante Außenkontur. In den Bahnansichten ist das Modell blau, zusätzliche Haftfläche orange, Stützmaterial violett und der Turm rosa. Die Farben unterscheiden die Funktion der Bahnen. Die tatsächlichen Filamentplätze siehst du in der regulären Druckvorschau.

Die Werte sind Näherungen aus Schichtgeometrie und G-Code. Sie messen weder Haftkraft noch Verzug. Material, erste Schichthöhe, Bettoberfläche, Temperatur und Kühlung beeinflussen das reale Ergebnis. Überprüfe die endgültige Druckvorschau und erprobe bei kritischen Bauteilen die erste Schicht am vorgesehenen Material.

## Bearbeiten, speichern und übertragen

Die Kopie übernimmt alle druckbaren Teile, auch ausgeblendete Teile. Sie macht diese sichtbar. Von der Druckfreigabe ausgeschlossene Teile bleiben auf der Ausgangsplatte. Farben, Nahtmarkierungen, Stützmalerei, Filamentplätze, Schichtaktionen und kompatible Objektwerte bleiben erhalten. Die Kopie verwendet den gewählten Anfangsschichtwert und eine feste Anfangslinienbreite. Sie druckt schichtweise ohne weiteren Rand, Schürze, Raft, Vasenmodus, raue Oberfläche sowie XY- und Elefantenfuß-Korrekturen. Die Referenz verwendet dieselben Vorgaben.

Öffne **Haftohren setzen** auf der Kopie erneut, um die Kontakte weiterzubearbeiten. Über **Alle entfernen** und **Kopie ohne Haftohren** erhältst du wieder eine Fassung ohne lokale Haftmittel. Die ursprüngliche Platte mit ihren ursprünglichen Prozesseinstellungen ist weiterhin verfügbar.

Für die vollständige Rundreise eignen sich das Projektformat und **3MF mit Profil**. Native Haftohren liegen im 3MF als objektbezogene Randpunkte in `Metadata/brim_ear_points.txt`. Das Projekt enthält zusätzlich die bearbeitbaren Parameter. Die eingebetteten Kerne unterscheiden bei ihren Koordinaten zwischen einem einzelnen Volumen und einer Baugruppe. Die Zuordnung wird beim Export für jede Platte neu aufgebaut. Geometrieformate wie STL und die 3MF-Ausgabe ohne Profil können die zusätzlichen Scheiben und Laschen als Körper mitnehmen. Reine Randpunkte sind darin nicht enthalten. Andere 3MF-Leser unterstützen diese Daten unterschiedlich.

Bei der Aufnahme in die lokale Bibliothek bleibt die Zuordnung auch mit neuen Gruppenkennungen erhalten. Beim Einfügen auf eine neue Platte **Prozess der Vorlage übernehmen** aktivieren. Verwende dieselbe Düse und 100 % Maßstab. Verschieben, Drehen in der Plattenebene und Spiegeln können anhand geometrischer Referenzpunkte nachvollzogen werden. Nach Skalierung, Kippen, Ersetzen oder Entfernen eines Körpers sowie nach Änderungen des Anfangsprofils die Positionen erneut prüfen. Eine verwaiste Lasche benötigt ihr druckbares Basisteil. Stelle die Gruppe wieder her oder entferne die Lasche.

## Grenzen und reproduzierbare digitale Prüfung

Das Werkzeug ist auf bis zu 32 Kontakte, 180 Druckteile und 600.000 Dreiecke ausgelegt. Stark unterteilte Bodenflächen und sehr umfangreiche Bahnprogramme haben zusätzliche Speichergrenzen. Aussparungen und Modifikatoren zuerst als geschlossene Bauteile aufbereiten. Die im Modell vorhandenen Bohrungen bleiben bei der Bearbeitung frei.

Die folgenden Werte stammen aus lokalen digitalen Schnitten des mitgelieferten Beispiels. Der Mischfall setzt vier Kontakte mit 7 mm Radius, davon zwei native Ohren, eine Scheibe und eine Lasche. Die Gesamtmasse ist eine Schätzung des jeweiligen Druckprofils. Die Spalten zeigen Ergebnisse für 0,4-mm-Düsen.

| Profil | Erste Schicht | Ohne Rand | Außenrand | Auto-Ohren | Mischfall | Zusätzliche Auflage im Mischfall |
|---|---:|---:|---:|---:|---:|---:|
| Creality K1 | 0,20 mm | 6,65 g | 6,96 g | 6,69 g | 6,76 g | ca. 461 mm² |
| Anycubic Kobra 2 Pro | 0,24 mm | 7,53 g | 7,90 g | 7,57 g | 7,67 g | ca. 482 mm² |
| Bambu Lab A1 | 0,20 mm | 7,02 g | 7,35 g | 7,06 g | 7,14 g | ca. 481 mm² |
| Prusa MK4S | 0,20 mm | 7,08 g | 7,41 g | 7,12 g | 7,20 g | ca. 484 mm² |

Bei allen vier Profilen erreichte der umlaufende Rand vier von vier gewählten Stellen. Die automatischen Ohren erreichten drei von vier. Eine dritte Möglichkeit ist ein eigener, kleinerer Satz von Kontakten, wenn vor allem der lose Distanzfuß zusätzliche Auflage braucht.

## Lokale Tests

Die automatisierten Tests prüfen auch gezielt unterbrochene Bahnen, versehentliche zweite Schichten, falsche Objektzuordnung, Bohrungen, Sperrflächen, Profilwechsel, Archiv und Bibliothek. Der optionale Integrationstest benötigt den lokal konfigurierten Profilbestand und beide Druckkerne.

```sh
node --test test/ears-geometry.test.cjs test/ears-proof.test.cjs test/ears-record.test.cjs
node test/ears-native.cjs
node test/ears-native.cjs "BBL/Bambu Lab A1 0.4 nozzle" "Prusa/Prusa MK4S 0.4 nozzle"
```

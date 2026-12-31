# Materiallabor

Unter **Werkstatt → Materiallabor** prüfst du eine konkrete Kombination aus Filament, Druckerprofil, Düse und Prozess. Im Reiter **Prüfkörper** bleiben die einzelnen Werkstattmodelle verfügbar. Das **Messbuch** nimmt auch eigene Messungen auf.

Eine Laborreihe besteht aus einer lokalen Rechenprüfung und deiner späteren Bewertung der gedruckten Proben. „G-Code geprüft“ bestätigt, dass die erzeugten Bahnen auf den veränderten Parameter reagieren. Ob die Oberfläche gut ist, die Brücke hält oder der Farbwechsel sauber gelingt, lässt sich erst am echten Druck beurteilen.

## Erster Durchlauf

1. Wähle in der Vorbereitung den Drucker, die Düse, die passende Platte und ein geeignetes Filamentprofil. Prüfe für Mehrfarbdruck die reale Belegung aller Plätze. Du kannst im Lager auch eine Spule öffnen und dort **Materiallabor** wählen.
2. Prüfe im Labor den ausgewählten Platz und sein **Datenblatt**. Die Ansicht zeigt die Werte des Profils einschließlich deiner Änderungen. Temperaturen für die erste Schicht und den weiteren Druck sind getrennt. Bei verknüpfter Spule erscheinen Name, Marke, Spulencode und Charge. Bei „Pressure Advance“ erscheint nur eine explizite Vorgabe am Filamentplatz. Die tatsächliche Einstellung der Firmware wird nicht ausgelesen.
3. Wähle **Flussfaktor**, **Brückenfluss** oder **Spülmenge**. Die Vorschau zeigt die Proben, die Stufen und den bisherigen Wert als Referenz. Die Schrittweite ist immer relativ zu dieser Referenz.
4. Mit **Lokal prüfen** werden die Körper aufgebaut und tatsächlich geschnitten. Du kannst den Vorgang abbrechen. Erst eine vollständig bestätigte Reihe landet im lokalen Verlauf.
5. Öffne **Messblatt** für ein A4-Blatt mit Schreibzeilen und abtrennbaren Karten. Du kannst es als SVG sichern. Die Karten tragen die gleiche Kurzkennung wie das Blatt und die Nummer der jeweiligen Probe.
6. Erzeuge eine **Projektplatte** für Fluss oder Brücke oder speichere mit **G-Code** eine erneut geprüfte lokale Datei. Die Spülreihe hat einen eigenen Download pro Stufe. Wenn der verwendete Rechenkern ein Druckpaket mit Werkzeugwegen bereitstellt, lässt sich im Dateidialog auch `.gcode.3mf` auswählen.
7. Kontrolliere vor dem Einsatz die Druckdatei und die Zuordnung zur Maschine. Prüfe insbesondere Düse, Druckfläche, Filamentplätze, Startablauf und Farbwechsel. Das Labor überträgt keine Dateien an einen Drucker und startet keinen Druck.
8. Öffne nach dem Druck den Versuch und wähle **Bewerten**. Du kannst einzelne Ergebnisse offenlassen oder nur eine Notiz speichern. Die Wahl der besten Probe setzt einen positiven Befund für genau diese Probe voraus.
9. **Übernehmen** lässt einen unabhängigen Kontrollschnitt rechnen. Danach zeigt der Dialog den bisherigen Wert, den neuen Wert und den Geltungsbereich. Erst **Im Projekt übernehmen** ändert das Projekt. Bei Wahl der Referenz bleibt der Ausgangswert erhalten.

## Welche Reihe passt?

| Reihe | Stufen | Schritt zur Referenz | Geändert wird |
| --- | --- | --- | --- |
| Flussfaktor | 3, 5 oder 7 | 0,5 %, 1 %, 2 % oder 3 % | Flussfaktor des ausgewählten Filamentplatzes |
| Brückenfluss | 3 oder 5 | 2 %, 4 %, 6 % oder 8 % | Flussfaktor für äußere Brücken im ursprünglichen Prozess |
| Spülmenge | 3 oder 5 | 5 %, 10 %, 15 % oder 20 % | Eine gerichtete Zelle der Spülmatrix |

Bei fünf Stufen und 2 % Schritt ergeben sich −4 %, −2 %, Referenz, +2 % und +4 %. Unzulässige Kombinationen werden vor der Berechnung gemeldet. Die Anzahl und die Schrittweite lassen sich dann anpassen. Eine Stufe wird nie still an einen Grenzwert verschoben.

### Flussfaktor

Die Kerben an der Vorderseite zeigen die Probennummer. Vergleiche nach dem Abkühlen die Mitte aller Plättchen unter demselben flachen Lichteinfall. Fehlendes Material kann kleine Lücken hinterlassen. Überschuss kann Material auf der Oberfläche aufschieben. Unterschiedliche Filamente und selbst einzelne Spulen können sich anders verhalten. [Prusa zum Kalibrieren des Extrusionsmultiplikators](https://help.prusa3d.com/article/extrusion-multiplier-calibration_2257).

Beispiel mit einem bisherigen Materialfluss von 0,95 und einer Stufe von +2 %.

- Der Kandidat für das Material beträgt 0,95 × 1,02 = **0,969**.
- Die Testplatte setzt den übergeordneten Druckfaktor auf 1. Jedes Objekt erhält den ursprünglichen Prozessfaktor mal seinen relativen Stufenfaktor. Bei einem ursprünglichen Prozessfaktor von 1,04 trägt das Objekt also 1,04 × 1,02 = **1,0608**.
- Der Faktor für die Deckfläche bleibt erhalten. Der Wert am Objekt und der spätere Materialwert erfüllen verschiedene Aufgaben. Die Faktoren für Material, Objekt und Deckfläche wirken gemeinsam. [OrcaSlicer zu Flussfaktoren für Wände und Oberflächen](https://github.com/OrcaSlicer/OrcaSlicer/wiki/quality_settings_wall_and_surfaces).

Der Laborprozess nutzt zwei Wände, vier obere und drei untere Schichten, 30 % Füllung und gleichgerichtete obere Bahnen. Stützen, Brim, Glätten, Vasenmodus und automatische Überhangkorrektur sind ausgeschaltet. Auf dünnen Proben können sich die massiven Deck- und Bodenschichten berühren. Zusätzliche automatische Flusskorrekturen am Gerät können das Ergebnis beeinflussen. Halte die Bedingungen während der gesamten Reihe gleich. [OrcaSlicer zur Bewertung von Flussproben](https://github.com/OrcaSlicer/OrcaSlicer/wiki/flow_ratio_calib).

Beim Übernehmen ändert sich der Materialfluss für diesen Platz im gesamten Projekt. Die Spulenverknüpfung bleibt erhalten. Optional lässt sich eine **neue Profilkopie** anlegen. Vorhandene Bibliotheksprofile werden nicht überschrieben. Nach einer Übernahme beginnt **Feiner prüfen** mit dem übernommenen Wert und der nächstkleineren Schrittweite.

### Brückenfluss

Jede Probe besitzt einen freien Abschnitt zwischen zwei Füßen. Die Spannweite kann 12, 18, 24, 30 oder 36 mm betragen. Die Kerben oben auf dem breiteren Fuß zeigen die Nummer. Beurteile die freie Unterseite. Du kannst den größten Durchhang gegenüber einer geraden Bezugslinie in Millimetern eintragen. Eine gemessene Null bleibt von einem leeren Feld unterscheidbar.

Der Versuch variiert den äußeren Brückenfluss. Brückentempo und die Einstellung für dicke Brücken bleiben erhalten. Die Bahnzahl kann sich mit dem Flussfaktor ändern. Eine Brücke mit zwei Auflagen ist ein anderer Testfall als ein einseitig auskragender Überhang. Das Ergebnis gilt für den geprüften Aufbau. [OrcaSlicer zu freien Brücken, Strangdicke und Fluss](https://github.com/OrcaSlicer/OrcaSlicer/wiki/quality_settings_bridging).

Besitzt die Ausgangsplatte einen eigenen Prozess, wird nur dort der Wert für äußere Brücken geändert. Andernfalls gilt der Wert für den gemeinsamen Projektprozess. Die erzeugte Laborplatte behält ihren eigenen Prüfprozess.

### Spülmenge

Für eine Reihe brauchst du zwei unterschiedliche Farben desselben Materialtyps und Durchmessers an einer gemeinsamen Düse. Um einen Temperaturwechsel als zusätzliche Variable auszuschließen, müssen die Düsentemperaturen beider Filamente pro Phase übereinstimmen. Unterschiedliche Farben können in den beiden Richtungen verschiedene Mengen erfordern. In der Düse verbleibendes Material wird schrittweise durch das nachfolgende Filament verdrängt. [Prusa zu Farbwechseln und Spülvolumen](https://help.prusa3d.com/article/purging-volumes-mmu_125097).

Jede Stufe hat eine eigene Platte mit genau einem Wechsel. Die Grundfarbe liegt unten. Eine Hälfte erhält eine Lage der Zielfarbe und die andere vier. Beschrifte die Proben beim Abnehmen. Vergleiche Farbschleier und Lücken. Bei durchscheinenden Materialien kann die Farbe des Untergrunds auch nach einem sauberen Wechsel sichtbar sein.

- **Matrix** ist der Ausgangswert für die Richtung von A nach B in mm³.
- **Sollmenge** ist der Matrixwert multipliziert mit dem Spülfaktor des ausgewählten Prozesses.
- **Spülabschnitte** zeigen den positiven Filamentvorschub in gekennzeichneten Spülabschnitten des G-Codes in Millimetern.
- **Zielfarbe am Turm** zeigt alternativ den Vorschub der Zielfarbe für erkannte Turmbahnen in Millimetern. Das schließt profilabhängige Anteile am Turm ein.

Die beiden letzten Anzeigen dienen zum Vergleich der Bewegungen. Eine Länge in mm und ein Volumen in mm³ sind verschiedene Größen. Eine reine Änderung von Kommentaren, Prozentsätzen oder Summen im Dateikopf reicht nicht für eine Bestätigung.

Während des Tests erhält jeder Probeschnitt eine eigene Kopie der Matrix. Erst eine bestätigte Übernahme ändert die eine Zelle im Projekt. Die Gegenrichtung und alle übrigen Zellen bleiben erhalten. Andere Platten können einen anderen Prozessfaktor verwenden. Da die Spülmatrix für das Projekt gemeinsam ist, wird für die einzelnen Versuchsstufen jeweils die separat geprüfte Datei angeboten.

## Was die Rechenprüfung erfasst

- Für Fluss und Brücke werden die extrudierten Abschnitte über Position, Filamentplatz und Linienart dem jeweiligen Körper zugeordnet. Beim Flusstest zählt die letzte Deckschicht. Bei der Brücke zählen freie Querbahnen. Kurze Übergangsstücke gehen nicht in die Messung ein.
- Der Nachweis in **mm³/mm** ist der nach Weglänge gewichtete Median des geplanten Volumens je Millimeter Bahn. Das Programm teilt dazu den aus den Extrusionsbewegungen abgeleiteten Volumenstrom durch das Bahntempo. Schätzungen von Dauer und Gewicht sind davon getrennt.
- Die Stufen müssen in der richtigen Reihenfolge unterscheidbar sein und zum angeforderten Faktor passen. Eine weitere Rechnung entfernt die Objektmodifikatoren und prüft die Referenz mit dem ausgewählten Material. Ist der Einzug oder die Düse abweichend, bleibt dafür der ursprüngliche Platz erhalten.
- In Mehrplatzprojekten prüft das Labor beim Flusstest zusätzlich die höchste Stufe mit einem echten Materialwert auf dem ausgewählten Platz. Das erkennt Fälle, in denen eine Einstellung im Dateikopf erscheint, aber die falschen Bahnen steuert.
- Für die Spülreihe verlangt das Labor je Platte genau den angeforderten Wechsel und vergleichbare Materialwege am eigentlichen Testkörper. Die Spülextrusion oder die Turmextrusion der Zielfarbe muss zwischen den Stufen messbar zunehmen.
- Vor einer Übernahme prüft das Labor den gewählten Kandidaten mit dem tatsächlichen Material- oder Prozesswert anstelle der Objektmodifikatoren. Für die Spülmenge wiederholt es die gewählte Stufe. Eine abweichende Rechnung sperrt die Änderung.

Wenn die Gerätesoftware die Spülung intern über Makros regelt, kann dem G-Code ein auswertbarer Nachweis fehlen. Bei den geprüften Standardprofilen des K1 und der Kobra 3 ließ sich im Versuch keine eindeutige Änderung der Spülbahnen bestätigen. Bei K1 CFS-C und MK4 MMU3 ließen sich Turmbahnen vergleichen, beim A1 die gekennzeichneten Spülabschnitte. Das sind Beobachtungen an den getesteten Rechenkernen und Profilen. Sie sagen nichts über eine tatsächlich verbaute Materialeinheit oder das Druckergebnis am Gerät aus.

## Verlauf, Kosten und Datenschutz

Die Versuchsreihe speichert Druckerprofil und Hardwarevariante, Düse, Druckplatte, Prozess, Materialwerte, Farbplätze, verknüpfte Spulen, Charge, Stufen und den rechnerischen Nachweis lokal. Bewertete Proben, Notizen und bestätigte Übernahmen erscheinen mit Vorher- und Nachherwerten. Bedienaktionen lassen sich im Projekt rückgängig machen. Eine separat angelegte Bibliothekskopie und der historische Übernahmevermerk bleiben dabei erhalten.

**Material je Platz** zeigt die geschätzte Menge und, wenn hinterlegt, den Preis der Spule oder die ausdrückliche Preisangabe am Filamentplatz zum Zeitpunkt der Rechnung. Der aktuelle Buchstand stammt aus dem Lager. Er berücksichtigt keine weiteren Vormerkungen. Ohne eindeutige Zuordnung werden die Mengen einer Mehrfarbplatte nicht aufgeteilt. Die Berechnung reserviert und verbucht kein Filament. Für die tatsächliche Bestandsführung siehe [Lager und Materialplanung](LAGER.md).

Im Verlauf kannst du nach Drucker und Filament, verknüpfter Spule, Versuchsart und noch offener Auswahl filtern. Die Zuordnung zum Drucker und Filament beachtet die Düse und gegebenenfalls die Materialvariante am jeweiligen Einzug. Das Datenblatt ordnet zusätzlich nach Spule und Charge zu. Bei einer Spülreihe sind die Proben über beide beteiligten Farben auffindbar. Bei älteren Messbucheinträgen fehlen manche dieser Angaben. Solche Einträge sind deshalb gesondert aufgeführt.

Der CSV-Export enthält eine Zeile pro Stufe. Bei einer gemeinsamen Testplatte stehen Gewicht und Dauer nur in der ersten Zeile dieser Platte. Zeitpunkte sind in UTC angegeben, Dauern in Sekunden. Das Messblatt und der CSV-Export können Spulennamen, Chargen und persönliche Notizen enthalten. Prüfe diese Angaben vor dem Teilen.

Gespeicherte Messungen bleiben lesbar, wenn der Projektstand später abweicht. Vor einem erneuten Dateiexport, einer Projektplatte oder einer Übernahme werden die entscheidenden Werte neu aus dem aktiven Profil gebildet. Bei abweichender Düse, Belegung oder inzwischen geändertem Ausgangswert wählst du den ursprünglichen Stand oder prüfst eine neue Reihe. Alte Testplatten und ihre Stufenwerte gelten nur für die damaligen Bedingungen.

## Lokale Tests

Die automatisierten Funktionstests laufen mit `node --test test/lab.test.cjs`. Mit installierten öffentlichen Profilen und Rechenkernen führt `node --test test/lab-native.cjs` zusätzliche echte Schnitte aus. Diese Suite arbeitet mit einem leeren lokalen Profilpfad und synthetischen Testkörpern. Sie benötigt keinen angeschlossenen Drucker.

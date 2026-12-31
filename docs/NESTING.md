# Platten optimieren

Mit **Umschalt + A** oder **Platten optimieren …** im Plattenmenü öffnest du den Vergleich. Die schnelle automatische Anordnung bleibt über **A** erreichbar. Bis du **Anordnung übernehmen** wählst, bleiben die offenen Druckplatten unverändert.

## Ein Beispiel mit zwei Winkeln

Zwei flache L-Teile mit je 180 × 190 mm passen nebeneinander gedreht auf ein 220 × 220 mm großes Bett, wenn ihre Schenkel schmal genug sind. Lege zum Ausprobieren einen Winkel auf jede Platte und wähle **Alle belegten Platten**. Mit einem Winkelschritt von 90° kann das zweite Teil um 180° gedreht werden. In der Vorschau siehst du die verbleibenden Freiräume und die neue Plattenzahl.

Die Suche nutzt auch durchgehende Öffnungen. Ein kleineres Teil lässt sich etwa in der Bohrung eines großen Zahnrads platzieren. Die Projektion berücksichtigt alle Höhen eines Modells. Ein Boden oder Deckel schließt die Fläche für weitere Teile.

## Einen Vorschlag erstellen

1. **Bereich wählen.** Du kannst die aktive Platte, eine Auswahl auf dieser Platte oder alle belegten Platten einbeziehen. Bei einer Auswahl bleiben andere Bauteile an ihrer Position. Ein Schloss an einem Teil fixiert seine gesamte Baugruppe.
2. **Aufteilung festlegen.** Standardmäßig sucht das Programm eine Lösung mit möglichst wenigen Platten. Mit **Materialprofile trennen** bleiben unterschiedliche Materialkombinationen getrennt. **Farbplätze trennen** unterscheidet auch gleichartige Filamente auf verschiedenen Plätzen. Ein mehrfarbiges Teil bleibt immer vollständig.
3. **Abstände und Winkel wählen.** Der Abstand gilt zwischen Baugruppen, der Rand zwischen der Baugruppe und der Bettkante oder einer Sperrfläche. Beide Werte sind in Millimetern angegeben. Ohne Abstand können sich Teile beim Drucken verbinden. Der eigene Winkelschritt reicht von 1° bis 180° in Zehntelgradschritten. Die Ausrichtung an langen Kanten ergänzt passende Winkel für schräg liegende Modelle.
4. **Serien planen.** Bei zwei beweglichen Baugruppen und einem gesperrten Halter erzeugen zwölf Sätze insgesamt 25 Baugruppen. Der Halter bleibt einmal vorhanden. Eine Auswahl bestimmt, welche beweglichen Baugruppen zum Satz gehören.
5. **Vergleichen.** Wechsle links und rechts unabhängig zwischen den Platten. Bewege den Zeiger über ein Teil oder wähle es mit der Tabulatortaste, um Namen, Position und Drehung zu sehen. Schraffuren markieren fixierte Teile. Rot zeigt Sperrflächen, ein gestricheltes Feld den geschätzten Spülturm.
6. **Optional lokal slicen.** Mit **Probeschnitt** berechnest du die gezeigte Zielplatte oder alle vorgeschlagenen Platten. Du erhältst Schichtzahl oder Plattenzahl, geschätzte Druckzeit, Filamentbedarf und gegebenenfalls Filamentwechsel. Der Probeschnitt nutzt die lokalen Druckprofile. Es entsteht kein Druckauftrag und kein Eintrag in der Warteschlange.
7. **Übernehmen oder schließen.** Mit **Anordnung übernehmen** wird der vollständige Vorschlag als ein Arbeitsschritt übernommen. **Strg + Z** unter Windows oder **⌘ + Z** unter macOS stellt den vorherigen Zustand wieder her. Beim Schließen ohne Übernahme bleibt das Projekt unverändert.

Der Dialog merkt sich nach dem Übernehmen die Suchoptionen. Die Anzahl der Sätze beginnt beim nächsten Mal wieder bei eins. Die Suche läuft getrennt von der Oberfläche. Du kannst sie stoppen und nach einer Änderung erneut starten.

## Was die Zahlen bedeuten

Die **Flächenbelegung** beschreibt, wie viel der verfügbaren Druckfläche die Bauteile in der Draufsicht bedecken. Die Berechnung berücksichtigt den tatsächlichen Bettumriss und zieht gesperrte Bereiche ab. Bei der Ausgangslage zählen überlappende Flächen einmal. Für mehrere Platten wird die gesamte belegte Fläche durch die gesamte verfügbare Fläche geteilt. Spültürme werden separat gezählt. Ihre Größe verändert den Prozentwert der Bauteile daher nicht.

Die Plattenzahl bezieht sich auf die einbezogenen, druckbaren Baugruppen. Leere und unbeteiligte Platten bleiben im Projekt. Objekte mit deaktivierter Druckfreigabe bleiben auf ihrer Ausgangsplatte, sofern sie keiner bewegten Baugruppe angehören. Ausgeblendete Teile mit aktiver Druckfreigabe werden berücksichtigt.

**Baugruppen bleiben starr.** Modifikatoren, Aussparungen, Hilfsvolumen, Farbmarkierungen und Höhenbereiche bewegen sich mit ihrem Bauteil. Die Suche ändert die Drehung um die Hochachse und setzt bewegliche Baugruppen auf das Bett. Sie verändert weder Maßstab noch Druckorientierung zur Hochachse.

**Prozessbindungen bleiben erhalten.** Modelle auf Platten mit unterschiedlichen Prozesswerten oder Profilbindungen werden getrennt geplant. Notizen und manuelle Turmpositionen binden eine Platte an ihre eigenen Modelle. Platten mit Schichtaktionen, Kalibrierungen oder Spülobjekten werden jeweils zusammengehalten. Für eine Kopienserie dieser Platten stehen die eigenen Plattenfunktionen zur Verfügung.

## Reserven und Grenzen

- Ein fester Brim einschließlich Objektabstand, die Raft-Erweiterung und gegebenenfalls der Rand von Baumstützen vergrößern die Platzreserve. Ein gemeinsamer Skirt vergrößert den Rand zum Bett. Bei einem eigenen Skirt je Objekt wächst auch der Abstand zwischen den Teilen.
- Unter **Weitere Optionen** kannst du die Reserve für einen automatischen Brim anpassen. Voreingestellt sind 5 mm je Seite. Die tatsächliche Breite hängt vom Slicen ab. Stützen und zusätzliche Skirt-Bahnen können ebenfalls mehr Platz benötigen. Hinweise zur Berechnung finden sich in der [Brim-Implementierung von OrcaSlicer](https://github.com/OrcaSlicer/OrcaSlicer/blob/v2.5.5/src/libslic3r/Brim.cpp).
- Beim objektweisen Druck verwendet die Suche eine konvexe Außenhülle und die im Maschinenprofil hinterlegten Abstände des Druckkopfs. Fehlende Angaben oder ein Objekt an der Höhenbegrenzung von Querträger oder Deckel führen zu einer eigenen Platte. Reihenfolge, Fahrwege und Kopffreiheit müssen vor dem Druck anhand der tatsächlichen Maschine geprüft werden. Die zugehörigen Prüfungen sind in [OrcaSlicer Print.cpp](https://github.com/OrcaSlicer/OrcaSlicer/blob/v2.5.5/src/libslic3r/Print.cpp) beschrieben.
- Der Spülturm erhält eine rechteckige Reserve außerhalb der umschließenden Rechtecke der Bauteile. Bei automatischer Platzierung kann der Vorschlag eine neue Position fixieren. Kontrolliere die tatsächlichen Bahnen nach dem Slicen.
- Bei den getesteten Creality-K1-Varianten mit 0,4-mm-Düse fließen die belegten Farbplätze und die dünnste vorgesehene Schicht in die Turmschätzung ein. Die CFS-C-Variante spült zusätzliches Material auf die Platte. Deshalb nutzt die Berechnung auch die Spülmatrix, die Richtung der Farbwechsel und den Spülfaktor. Zwei belegte Plätze bei vier geladenen Farben können deutlich weniger Platz brauchen als vier verschiedene Farben auf derselben Schicht. Die Schätzung ist auf lokale Testläufe abgestimmt. Das Profil und die zugrunde liegende Unterscheidung sind in der [K1-CFS-C-Vorlage](https://github.com/CrealityOfficial/CrealityPrint/blob/master/resources/profiles/Creality/machine/Creality%20K1_CFS-C%200.4%20nozzle.json) und in [CrealityPrint Print.cpp](https://github.com/CrealityOfficial/CrealityPrint/blob/master/src/libslic3r/Print.cpp) einsehbar.
- Die grüne Abstandsprüfung gilt für die Modellumrisse und die in der Planung berücksichtigten Reserven. Unbekannte Fahrwege, gerätespezifische Makros und sämtliche tatsächlich erzeugten Stützbahnen lassen sich daraus nicht ableiten. Bei einem fehlgeschlagenen Probeschnitt bleibt die Übernahme für diesen Vorschlag gesperrt. Prüfe die Meldung, passe die Abstände oder den Prozess an und berechne neu.

## Hinweise für große Projekte

Der Suchaufwand bestimmt, ob eine, zwei oder drei Reihenfolgen geprüft werden. Kleinere Winkelschritte kosten mehr Zeit. Bei komplexen Umrissen verwendet die Suche bei Bedarf eine nach außen vereinfachte Form oder eine konvexe Hülle. Die abschließende Abstandsprüfung arbeitet mit den ursprünglichen Projektionen. Ein geometrisch mögliches Ergebnis kann bei begrenztem Suchaufwand unentdeckt bleiben.

Pro Durchgang sind bis zu 1.000 Sätze und 3.000 Baugruppen vorgesehen. Pro Platte gelten maximal 2.000 Einzelvolumen und 2,2 Millionen druckbare Dreiecke. Für ein Projekt gelten maximal 200 Platten und 12 Millionen Dreiecke. Bei großen Serien kann deshalb eine weitere Platte nötig werden, auch wenn auf der vorherigen noch Fläche frei ist.

Die Suche nutzt die lokale [Manifold-Bibliothek für ebene Querschnitte](https://manifoldcad.org/docs/html/classmanifold_1_1_cross_section.html). Für jedes Paar möglicher Drehungen berechnet sie die Bereiche, in denen eine Verschiebung zu Überlappungen führen würde. Wiederholte Formen können diese Ergebnisse gemeinsam nutzen. Eine zweite Prüfung vergleicht Originalflächen und Kantenabstände. Die Bestätigung für ineinandergreifende Teile bleibt nur für die unveränderte Geometrie im laufenden Projekt gültig. Nach einem Bearbeitungsschritt, einer Wiederherstellung oder einem erneuten Öffnen können wieder vorsorgliche Hinweise zu überlappenden Rechtecken erscheinen.

## Tests

Die portablen Tests erzeugen alle Modelle im Arbeitsspeicher. Sie umfassen unter anderem eine Serie mit 750 Kopien, gebogene Bohrungen, L-Formen, runde Betten, Sperrflächen, Farbgruppen, automatische und feste Türme sowie Veränderungen nach einer Prüfung.

```sh
node --test test/nest.test.cjs test/tower-clearance.test.cjs
```

Die folgenden Integrationstests benötigen den lokalen Profilbestand und die eingebetteten Rechenkerne. Sie slicen synthetische Modelle und prüfen die entstandenen Bahnen. Für die erweiterte Vergleichsreihe über zehn K1-Varianten setze die Umgebungsvariable `SLICER_TOWER_MATRIX` auf `1`. Es findet keine Verbindung zu einem Drucker statt.

```sh
node --test test/nest.integration.cjs test/tower-clearance.integration.cjs
```

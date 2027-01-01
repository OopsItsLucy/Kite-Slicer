# Mehrere Druckplatten in einer 3MF-Datei

**3MF-Projekt speichern …** schreibt die druckbaren Objekte aller gewählten Platten in eine Datei. Bei einer einzigen Platte öffnet sich direkt der Speicherdialog. Für eine Auswahl oder eine Weitergabe ohne Profil gibt es **3MF zum Teilen …**.

## Material pro Platte

Wähle eine Druckplatte und öffne das Filament am gewünschten Platz. Bei mehreren Platten stehen **Nur diese Platte** und **Für alle Platten** zur Auswahl. Die erste Option trennt die Materialauswahl dieser Platte vom Projekt. Die zweite setzt den gewählten Platz auf allen Platten. Andere Plätze behalten ihre Belegung.

Beispiel mit Gehäuse und Deckel. Wähle auf Platte 1 eine PLA-Spule. Wähle auf Platte 2 mit **Nur diese Platte** PETG. Prüfe nach dem Slicen für beide Platten Temperatur, Masse und Spulenzuordnung. Bei einem manuellen Materialwechsel musst du die passende Spule vor dem jeweiligen Druck laden.

Das Projekt verwendet dieselbe Drucker- und Düsenvariante sowie die gleiche Anzahl von Plätzen für alle Platten. So bleiben die Materialnummern für Bemalungen gültig. Speichere das Projekt als **.slicer**, wenn du auch die lokale Spulenzuordnung behalten möchtest.

Die **Bibliothek** übernimmt beim Speichern einer Auswahl oder einer Platte deren aktuelle Materialien. Bei einem ganzen Projekt bleiben auch abweichende Farben, Materialien und Spülmengen pro Platte erhalten. Die Bibliothek lässt lokale Spulen und Preise weg. Beim Einfügen in ein anderes Projekt kannst du die Plätze neu zuordnen.

### Material per plate

Select a plate, open the desired filament slot and choose **This plate only** or **All plates**. The second option changes only the selected slot on all plates. Profiles, colours, spool assignment and temperature overrides can differ across plates. The printer, nozzle and slot count are shared. Check the material in the physical printer before each job. Save a **.slicer** project for local spool assignments.

The **Library** saves the active materials for a single part or plate. A whole project keeps the individual plate colours, materials and purge volumes. Local spools and prices stay private. Check the slot mapping when inserting parts into another project.

## Speichern und weitergeben

1. Gib den Platten eindeutige Namen. Die aktive Platte liefert das Titelbild, sofern sie ausgewählt ist. Sonst dient die erste ausgewählte Platte als Titel.
2. Wähle die gewünschten Platten aus. **Nur aktive** und **Alle** ändern die Auswahl auf einmal. Leere Platten und von der Ausgabe ausgeschlossene Objekte entfallen.
3. Entscheide, ob die Datei das Druckprofil und die Schichtaktionen enthalten soll. Beim Teilen ist diese Option zunächst ausgeschaltet.
4. Vorschaubilder sind optional. Ist die Bildausgabe allgemein deaktiviert, werden auch im 3MF keine Bilder erzeugt.

| Inhalt | Mit Profil | Ohne Profil |
| --- | --- | --- |
| Geometrie, Baugruppen, Namen, Positionen, Farben | Ja | Ja |
| Farb-, Naht- und Stützmarkierungen, auch auf Teilflächen | Ja | Ja |
| Modifikatorformen, Aussparungen und Stützbereiche | Ja | Ja |
| Eigene Objektwerte und Höhenbereiche | Ja | Nein |
| Grundprofil, eigene Prozesse je Platte, variable Schichthöhen | Ja | Nein |
| Filamentvorlagen, Materialwerte, Spülmatrix, manuelle Turmpositionen | Ja | Nein |
| Pausen, Werkzeugwechsel und geprüfte Temperaturstufen | Ja | Nein |
| Geräteverbindungen, Spulenzuordnungen, Preise, Notizen und Verlauf | Nein | Nein |

**Vor einer Veröffentlichung** bleiben Platten- und Objektnamen sowie Abmessungen der Druckfläche sichtbar. Mit Profil stehen zusätzlich die Namen der Drucker-, Material- und Prozessvorlagen in der Datei. Gib vertraulichen Objekten vor dem Speichern neutrale Namen.

Das 3MF enthält die transformierten Dreiecksnetze. Mit **Projekt speichern** im Format `.slicer` bleiben auch die lokalen Bearbeitungsdaten erhalten, beispielsweise Skalierung, Drehwinkel, ausgeblendete Teile, Notizen und Spulenbezüge. Bewahre dieses Format als Arbeitskopie auf.

## Öffnen

Nach dem Einlesen eines mehrplattigen Projekts zeigt Kite eine Auswahl mit Namen, Bildern, Bauteilanzahl und Schichtaktionen. Die Auswahl darf auch aus einzelnen, nicht aufeinanderfolgenden Platten bestehen.

- **Projekt mit gespeichertem Profil** ist verfügbar, wenn die lokale Druckervorlage vorhanden ist. Die ausgewählten Platten behalten ihre relativen und absoluten Positionen. Gemeinsame Prozesswerte bleiben an das Grundprofil gebunden. Abweichende Platten behalten ihren eigenen Prozess. Die App fragt vor dem Ersetzen ungespeicherter Arbeit nach.
- **Neue Platten im aktuellen Projekt** ergänzt die Auswahl, ohne belegte Platten umzuräumen. Du kannst jede Platte als Ganzes zentrieren oder ihre Positionen übernehmen. Der Farbabgleich bezieht auch Plätze ein, die ausschließlich in einem Filamentwechsel vorkommen. Übertragbare Prozesswerte und Geschwindigkeiten lassen sich getrennt prüfen. **Rückgängig** entfernt die Ergänzung in einem Schritt.

Beim Ergänzen sind Schichtaktionen zunächst ausgeschaltet. Pausen und Filamentwechsel lassen sich gezielt einschalten. Temperaturstufen setzen das gespeicherte Profil voraus. Bei anderer Düse, anderem Material oder Änderungen an der Plattenform müssen die Werte vor dem Slicen zum tatsächlichen Gerät passen.

## Kompatibilität und Grenzen

3MF Core beschreibt einen gemeinsamen Baukoordinatenraum. Slicer schreibt pro Baugruppe ein Build-Element mit Transformation, eine Materialtabelle und Standardfarben für ganze Dreiecke. Die Anordnung folgt dem Plattenraster von OrcaSlicer 2.5.5. Das Raster hat so viele Spalten wie die aufgerundete Quadratwurzel der Plattenzahl. Der Abstand beträgt in X und negativer Y-Richtung jeweils das 1,2-Fache der entsprechenden Bettabmessung. Siehe die [3MF-Kernspezifikation](https://github.com/3MFConsortium/spec_core/blob/master/3MF%20Core%20Specification.md), die [Spaltenberechnung](https://github.com/OrcaSlicer/OrcaSlicer/blob/v2.5.5/src/slic3r/GUI/PartPlate.hpp) und die [Berechnung der Plattenpositionen](https://github.com/OrcaSlicer/OrcaSlicer/blob/v2.5.5/src/slic3r/GUI/PartPlate.cpp).

Die Zuordnung erfolgt nach Platten-, Objekt- und Instanznummer. Eigene Dateien speichern die genaue Verschiebung zusätzlich im versionierten Austauschdatensatz `Metadata/studio.json`. Bei Fremddateien mit Bettmaßen wird die Rasterverschiebung nur zurückgenommen, wenn die Bauteile dadurch besser auf die lokale Druckfläche passen. Fehlen die Maße, empfiehlt sich die Zentrierung. Die Zuordnung von Schichtaktionen und die zusätzlichen Projektdateien orientieren sich am [3MF-Import und -Export von OrcaSlicer](https://github.com/OrcaSlicer/OrcaSlicer/blob/v2.5.5/src/libslic3r/Format/bbs_3mf.cpp).

Allgemeine 3MF-Betrachter können alle Platten nebeneinander oder Modifikatoren als Vollkörper anzeigen. Die erweiterte Projektstruktur und Detailmarkierungen sind anwendungsabhängig. Mehrere Prozessvorlagen lassen sich außerhalb von Kite Slicer nur über die unterstützten Objekt- und Plattenwerte abbilden. Sehr große Projekte können die Plattengrenze anderer Programme überschreiten. Slicer akzeptiert bis zu 200 Platten, 2.000 Teile, 8,5 Millionen Dreiecke insgesamt und höchstens 214 MB pro Öffnung. Je Einzelteil gelten 2 Millionen Dreiecke. Sehr große XML-Netze können die Grenze früher erreichen.

Unterstützt werden auch interne Komponentenverweise der [3MF-Produktionserweiterung](https://github.com/3MFConsortium/spec_production/blob/master/3MF%20Production%20Extension.md) und einfache Farbgruppen der [Materialerweiterung](https://github.com/3MFConsortium/spec_materials/blob/master/3MF%20Materials%20Extension.md). Unbekannte optionale Angaben bleiben unberücksichtigt. Bei einer fehlenden empfohlenen Erweiterung fragt die App nach. Unbekannte erforderliche Erweiterungen sowie zwingend benötigte Texturen oder Farbverläufe stoppen den Import.

### Trennung von Projekt und Druckdatei

Ein exportiertes Projekt enthält keine berechneten Werkzeugwege. Start-, Ende-, Pausen- und Wechselmakros stammen beim erneuten Slicen aus der lokalen Druckervorlage. Für relative Extrusion enthält die kompatible Projektkonfiguration die feste Rückstellung `G92 E0`. Sie wird unabhängig von eingelesenen Makros erzeugt. Ohne Profil entfällt auch diese Zeile. Eingebettete Skripte und freie Schichtbefehle werden beim Projektimport verworfen.

Bereits geslicte Druckpakete mit `.gcode.3mf` bieten die separate Bahnenvorschau. Beim Lesen prüft die App ZIP-Verzeichnis und CRC-Prüfsummen der angeforderten Dateien. Die Prüfsumme erkennt Übertragungsfehler und gibt keine Auskunft über die Herkunft der Datei. Geometrie und Werkzeugwege werden getrennt geladen.

## Entwicklung und Tests

Die portablen Tests erzeugen alle Druckprofile und Geometrien zur Laufzeit. Sie prüfen unter anderem ein Fünfplattenprojekt, unbekannte Erweiterungen, ältere Projektversionen, eine absichtlich veränderte Datei, manuelle Spültürme und nachträglich abweichende Prozessbindungen.

```sh
node --test test/multiplate.test.cjs test/interchange.test.cjs test/paths.test.cjs
```

Der zusätzliche Integrationstest benötigt den lokal bereitgestellten Profilbestand sowie beide eingebetteten Rechenkerne. Er verwendet ausschließlich synthetische Körper und Standardvorlagen. Er prüft drei Platten für den MK4 und den K1 mit CFS-C sowie den Rückimport eines von der Engine erzeugten Mehrplattenpakets. Es findet keine Verbindung zu einem Drucker statt.

```sh
node --test test/multiplate.integration.cjs
```

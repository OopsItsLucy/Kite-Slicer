# Farbwechsel sparen

Ein farbiges Schild hat oft mehrere erhabene Felder auf einem einfarbigen Träger. Wenn auf jeder Höhe mehrere Farben nebeneinander liegen, wechselt ein Ein-Düsen-System häufig das Filament. **Farbwechsel sparen** vergleicht den normalen Aufbau mit einer dünneren Farbschicht und einem stufenförmigen Aufbau. Alle Varianten werden vor dem Einfügen mit dem gewählten Druckprofil berechnet.

## Einen ersten Vergleich erstellen

1. Wähle Drucker, Düse und ein Profil mit fester Schichthöhe. Für automatische Wechsel richte die Grundfarbe und mindestens zwei weitere Filamentplätze ein. Die Farben müssen zur tatsächlichen Belegung passen. Mit nur einem Filamentplatz kannst du Wechsel von Hand planen.
2. Öffne unter **Vorbereiten → Filament → ⋯** den Eintrag **Farbwechsel sparen**. Alternativ über **Strg+K** oder **⌘K** danach suchen.
3. Probiere den **Kite-Anhänger** oder eine eigene Baugruppe auf einer separaten Druckplatte. Über **Schichten trennen** erkennst du, welche Farbe unter welcher Fläche liegt. Diese auseinandergezogene Ansicht ändert die Druckdatei nicht.
4. Lege die Deckschichten fest. Die Pfeile verschieben die Farben von unten nach oben. Bei Oberflächen mit sehr hellen, dunklen oder durchscheinenden Materialien zuerst die Deckkraft erproben.
5. Wähle **Varianten slicen**. Das Ergebnis enthält Änderungen, Gesamtgewicht, einen Näherungswert für den Turm und die Druckzeit. Der Turm ist bereits im Gesamtgewicht enthalten. Unklare Anteile sind mit einem Strich gekennzeichnet.
6. Wähle eine Variante, exportiere bei Bedarf den CSV-Vergleich und füge die Kopie ein. Auf einer belegten Platte bleibt das Original erhalten. Schichtplan und Hinweise stehen in der Plattennotiz. Slice die neue Platte und prüfe das Ergebnis nochmals in der Vorschau.

## Die Varianten

| Variante | Farbe | Geometrie |
| --- | --- | --- |
| Original | Jeder Aufsatz hat auf seiner ganzen Höhe dieselbe Farbe. | Unverändert |
| Gleiche Höhe | Die Grundfarbe füllt den unteren Bereich. Nur die gewählten Deckschichten sind farbig. | Außenmaße und Höhen bleiben gleich. Die Grundfarbe kann durchscheinen. |
| Farbstufen | Jede Farbschicht bildet den Untergrund für die darüberliegenden Farben. An den Seiten bleiben Streifen sichtbar. | Einzelne Aufsätze enden früher. Nur die letzte Farbe erreicht die ursprüngliche Höhe. |

**Spülfolge vorschlagen** berücksichtigt die Richtung jedes Übergangs in der Spülmatrix, beginnend mit der Grundfarbe. Für bis zu acht Aufsatzfarben sucht Kite die Reihenfolge mit dem kleinsten Summenwert vor dem Multiplikator. Die Reihenfolge verändert auch die Höhen. Der Vorschlag senkt keine Spülmenge in den Einstellungen. Prüfe danach erneut die Slicer-Schätzung. Das tatsächliche Ergebnis hängt unter anderem von Turm, Drucker, Filament und Aufheizphasen ab.

## Beispiel mit vier Farben

Die folgenden Zahlen stammen aus dem mitgelieferten Profil für den Creality K1 mit CFS-C, 0,4-mm-Düse, 0,20-mm-Schichten und zwei Deckschichten je Farbe. Der Anhänger wurde mit denselben Materialien und auf derselben Position berechnet.

| Aufbau | Wechsel | Gesamt | Davon Turm, geschätzt |
| --- | ---: | ---: | ---: |
| Volle Farbe | 13 | 19,23 g | 12,99 g |
| Gleiche Höhe | 5 | 14,82 g | 8,58 g |
| Farbstufen | 3 | 12,83 g | 6,81 g |
| Farbstufen mit neuer Reihenfolge | 3 | 12,69 g | 6,66 g |

Beim letzten Beispiel erreichen die drei Aufsatzfarben Höhen von 2,8, 3,2 und 3,6 mm. Die Einsparung umfasst auch die geringere Modellhöhe einzelner Aufsätze. Der Test belegt keine gleichbleibende Festigkeit oder Deckkraft. Prüfe Maße und Toleranzen für jedes Funktionsteil.

## Vier Farben mit einem Filamentplatz

Bei nur einem Filamentplatz plant Kite je Aufsatz eine andere Farbe. Klicke auf die Farbfelder, um den Wechselplan zu beschriften. Die Vorschau zeigt die beabsichtigte Farbe. Jede Schicht verwendet denselben physischen Filamentplatz. Bestätige Pausen nur, wenn der Drucker sie unterstützt und du beim Druck wechseln kannst.

Beim **Anycubic Kobra 2 Pro** mit 0,16 mm und 0,24 mm erster Schicht lagen die drei Pausen im Test vor Schicht 17, 19 und 21. Der Vergleich prüft, ob der erzeugte G-Code die Pausen wirklich an den geplanten Stellen enthält. Wie die Maschine parkt und den Druck fortsetzt, hängt von der Firmware ab. Wartezeiten und das Spülen von Hand sind in der Schätzung nicht enthalten.

## Voraussetzungen und Grenzen

* Die Grundplatte berührt das Bett. Zwei bis 48 gleich hohe aufgesetzte Teile haben waagerechte Deckflächen, senkrechte Seiten und vollen Kontakt zum Träger. Offene Netze, überlappende Aufsätze, Schrägen und überstehende Formen sind ungeeignet.
* Der Test gilt für die gesamte aktive Platte als eine Baugruppe. Bemalung, Modifikatoren, abweichende Objekteinstellungen, Höhenbereiche, variable Schichten, zusätzliche Pausen und Sonderstützen vorher auf einer eigenen Kopie auflösen. Der Spülturm wird für die Vergleichsplatte automatisch platziert.
* Bei Handwechseln sind bis zu acht Aufsätze möglich. Bei automatischer Belegung dürfen mehrere getrennte Aufsätze denselben Platz verwenden. Alle zu diesem Platz gehörenden Flächen enden auf gleicher Höhe.
* An einer exakten halben Schichthöhe können die beiden Seiten einer Schnittfläche unterschiedlich gerundet werden. Kite kennzeichnet eine zusätzliche oberste Schicht und prüft deren tatsächliche Objektfarbe. Die Vorschau und der Export enthalten dann die gemessene Schichtzahl.
* Bei geänderter Geometrie, Schichthöhe, Temperatur oder Filamentbelegung erneut vergleichen. Weder der Test noch das Einfügen startet einen Druck.

## Reproduzierbarer Test

Mit `node tools/badge.cjs Kite-Farbvarianten.3mf` kannst du aus den gebauten Standardprofilen ein Beispiel mit drei Platten erzeugen. Das Werkzeug liest die Datei vor der Ausgabe zurück und prüft Positionen, Farben und Platten. Es schreibt weder Druckbefehle noch ein Druckerprofil in das Projekt.

Für die Vergleichswerte aus der Tabelle starte mit einem leeren Projekt, dem Standardprofil **Creality K1 CFS-C** mit 0,4-mm-Düse, 0,20 mm Standard und vier PLA-Plätzen. Öffne alle drei Platten, behalte die Positionen auf dem Druckbett bei und verwende die Dateifarben. Slice die Platten einzeln. Auf der dritten Platte liegen die Farben bereits in der optimierten Reihenfolge. Das Beispiel lässt sich auch auf anderen Druckern öffnen. Prüfe dabei die Platzbelegung, da die Datei keine Anweisungen zum manuellen Wechsel enthält.

Mit installierten Entwicklungsressourcen führt `node tools/color-matrix.cjs` den digitalen Vergleich durch. `--match=Anycubic` beschränkt die Auswahl. Mit `--report=auswertung.ndjson` lässt sich ein neuer lokaler Bericht erstellen. Der Test verwendet nur die öffentlichen Profile und den generierten Anhänger.

Die Windows-Prüfung umfasste 65 Standardprofile für vier Plätze mit 0,4-mm-Düse und drei Varianten pro Profil. Für den Kobra 2 Pro kamen zwei Varianten bei sechs Schichthöhen hinzu. Alle 207 Berechnungen bestanden die digitalen Prüfungen. Die Tests schalten keine Hardware frei.

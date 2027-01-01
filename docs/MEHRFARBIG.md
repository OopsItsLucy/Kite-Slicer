# Filamentplätze, Düsen und gekoppelter Druck

Unter [Farbwechsel sparen](FARBSTUFEN.md) findest du den Schichtvergleich für Schilder und Anhänger mit und ohne automatischen Filamentwechsler.

## Ein neues Projekt anlegen

1. Stelle zuerst den tatsächlichen Drucker und die Düse ein. Prüfe, welche Zusatzausstattung an deinem Gerät installiert ist. Ein Profil kann mehr Plätze anbieten als an deinem Drucker vorhanden sind.
2. Trage unter **Filament** für jeden verwendeten Platz die Sorte und die Farbe ein. Verknüpfe eine Spule aus dem Lager, wenn du den Vorrat einplanen willst. Für das Material ist die Zuordnung zum richtigen Extruder entscheidend. Ein Bowden-Einzug und ein Direktantrieb können unterschiedliche Werte brauchen.
3. Weise ganze Teile oder bemalte Bereiche zu. Prüfe das Resultat in der Vorschau mit dem Farbschema für Filament. Schalte einzelne Plätze aus, um feine Einlagen und ungewollte Wechsel zu finden.
4. Überprüfe für den tatsächlichen Druck die Reihenfolge am Gerät. Bedenke die erste verwendete Farbe, die möglichen Spülmengen und einen eventuell benötigten Turm. Die App kann den Zustand eines nicht verbundenen Geräts nicht ermitteln.
5. Lege für Kalibrierungen eine eigene Probe an. Das [Materiallabor](MATERIALLABOR.md) überprüft, ob die erwartete Änderung in den Bahnen ankommt. Entscheide erst nach einer physischen Probe, welche Werte du übernehmen willst.

## Was sich in 0.13 geändert hat

Bei 0.12 konnten Aufträge mit mehreren Materialien über den eingebauten Orca-Rechenkern für verschiedene Plätze denselben Flusswert verwenden. Davon betroffen waren unter anderem die Testfälle Kobra 3, A1 und MK4 mit MMU3. **Berechne solche Aufträge neu**, auch wenn eine ältere Datei im Druckerspeicher oder in der Warteliste liegt. Ein Einzelfilamentauftrag auf dem Kobra 2 Pro hat nur einen Platz.

Die App trägt jetzt die laufende Nummer für jede Materialspalte explizit ein. Bei mehreren physischen Düsen wird die Zuordnung in der Plattenbeschreibung gespeichert. Die Endkontrolle vergleicht die Zuordnung im erzeugten G-Code mit den gewünschten Werten. Bei der Auswahl einer Düsenvariante prüft der Profilimport auch die zur Düse gehörende Zeile im Prozessprofil.

### Zwei Teile gleichzeitig mit IDEX

In den erkannten Kopier- und Spiegelprofilen von RatRig V-Core 4 IDEX und Volumic IDRE führt die Firmware beide Köpfe synchron. Für die Kopie wird ein baulich geeigneter Drucker mit der zum Startmakro passenden Einrichtung vorausgesetzt. Wähle diese Profile nur, wenn der Kopier- oder Spiegelmodus am Gerät eingerichtet und der Weg beider Köpfe frei ist.

- Wähle im einzigen Filamentplatz über **Spule am zweiten Druckkopf** eine zweite physische Spule mit passender Sorte und passendem Durchmesser. Beide Köpfe teilen sich die Einstellungen. Farben können abweichen.
- Die Dateivorschau zeigt die eine programmierte Bahn. Bei passendem Profilnamen und passendem Startmakro rechnet die App mit zwei Verbrauchsmengen, jeweils mit eigenem Rollenpreis. Die geschätzte Zeit bleibt die Dauer eines Durchlaufs.
- Ein Test mit dem EXO42 im Spiegelmodus ergab je 9,62 g, insgesamt 19,24 g in rund 56 Minuten. Das sind Planwerte. Eine Einzelvorschau kann die mechanische Aufteilung des zweiten Arbeitsbereichs nicht prüfen.

### Sonderfälle

- Für den [Adventurer 3](https://en.fss.flashforge.com/10000/software/e1bc9c105b1f9983ae67f1f94e47690b.pdf#page=9) ist ein Filamentplatz vorgesehen.
- Der [Neptune 2D](https://github.com/Ultimaker/Cura/blob/main/resources/definitions/elegoo_neptune_2D.def.json) verwendet zwei Einzüge zur gemeinsamen Düse. Die Vorschau erfordert bei Wechseln einen Turm, prüft die Lade- und Entladeabschnitte und die Reihenfolge von [Aufheizen](https://marlinfw.org/docs/gcode/M109.html) und erstem Vorschub. Die tatsächliche Wechselstrecke muss zur konkreten Zuführung passen. Das Verhalten der Firmware ist ungetestet.
- Bei manchen Mehrdüsenprofilen mit absoluten Extrusionswerten ist der Spülturm gesperrt. Prüfe den Austrag beim Wechsel und die Parkposition beider Köpfe.
- Siehe auch die Angaben zu [Kobra und ACE](ANYCUBIC.md) und die [Herstellerinformationen zum K3](https://wiki.creality.com/en/k3-flagship-series/k3/faq).

## Tests auf dem Rechner

`node tools/check-tools.cjs --extended` erzeugt Körper gleicher Größe mit zwei zugewiesenen Materialien. Die zweite Probe soll bei gleichen Bahnen fünf Prozent mehr Volumen pro Wegstrecke erhalten. Das Skript misst diesen Unterschied an den Außenwänden oberhalb der ersten Schicht und überprüft die Lage und Nummer der verwendeten Werkzeuge. Für größere Systeme wiederholt es den Versuch mit erstem und letztem Platz. Kopier- und Spiegelprofile erhalten einen eigenen Test für die Verbrauchsschätzung.

Bei 0.14 bestanden unter Windows 596 Fälle in 388 Profilvarianten, darunter 30 für synchronisierte Druckköpfe. `node --test test/tools-native.cjs` untersucht zusätzlich vier gleichzeitig eingesetzte Filamente mit verschiedenen Flusswerten. Diese Tests erzeugen lokale Dateien. Drucker, Wechselmechanik, Spülqualität, Bauhöhe des echten Turms und reale Flusskalibrierungen wurden damit nicht getestet.

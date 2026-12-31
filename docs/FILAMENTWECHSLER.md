# Mehrfarbdruck mit einer Düse

IFS, CANVAS, CFS nano und QIDI BOX führen mehrere Filamente nacheinander durch dieselbe Düse. Die App startet bei allen hier beschriebenen Profilen mit **einem Filamentplatz**. Zusätzliche Plätze richtest du für dein Projekt ein. Die Zahl auf der Druckerkarte gibt an, was mit passender Ausstattung möglich ist.

## So bereitest du den ersten Auftrag vor

1. **Drucker und Düse wählen.** Vergleiche die vollständige Modellbezeichnung mit dem Typenschild. Öffne das Infosymbol der Druckerkarte. Dort siehst du die Temperaturgrenzen und den Hinweis zum passenden Wechsler. Der **Probeschnitt** berechnet einen Testwürfel mit einem Filament.
2. **Zuführung klären.** Für eine einzelne externe Rolle lässt du es bei einem Platz. Beim Mehrfarbdruck prüfst du vorab Wechsler, Verteiler, Firmware und die tatsächliche Belegung nach der Anleitung deines Modells.
3. **Filamentplätze einrichten.** Öffne das Palettensymbol neben dem Material oder suche nach **Filamentplätze einrichten und sortieren**. Wähle die vorhandene Zahl an Plätzen. Ordne jedem Eingang das passende Materialprofil und seine Farbe zu. Kontrolliere nach dem Umsortieren die Zuordnungen der Modelle und aller Schichtwechsel.
4. **Teile zuordnen.** Lege die Farbe je Teil fest, bemale einzelne Flächen oder füge einen Filamentwechsel auf einer bestimmten Schicht ein. Für Stützen kannst du dem Stützkörper und den Kontaktflächen unterschiedliche Plätze zuweisen. Achte auf verträgliche Temperaturen, Haftung und Trennbarkeit der Materialien.
5. **Slicen und prüfen.** Kontrolliere in der Vorschau die erste Schicht, die verwendeten Plätze, jede Farbgrenze und den Platz für den Spülturm. Bei neuen Kombinationen hilft ein kleiner Testkörper. Die tatsächlich erforderliche Spülmenge hängt unter anderem von Material und Farbfolge ab.
6. **Ausgabe bestätigen.** Bei mehr als einem eingerichteten Platz zeigt die App vor der Ausgabe den benötigten Wechsler. Bestätige erst nach dem Abgleich mit deiner Maschine. Mit **Zurück** brichst du die Ausgabe ab. Ein vorgemerkter Auftrag wird bei erneuter Ausgabe wieder geprüft.

**Beispiel mit Lücken** · Du brauchst am AD5X nur die Rollen in Eingang 2 und 4. Richte alle vier Plätze in der Reihenfolge am IFS ein und weise den beiden Teilen Platz 2 und 4 zu. Der G-Code verwendet dafür die Werkzeugnummern `T1` und `T3`, weil ab null gezählt wird. Leere Zwischenpositionen verschieben die Zuordnung nicht. Auch ein einzelnes Teil auf Platz 4 braucht die richtige Zuführung und deshalb die Bestätigung. [Flashforge erklärt die feste Reihenfolge beim G-Code-Export.](https://www.flashforge.com/a/docs/ad5x/multi-color-printing)

## Modelle und Grenzen

Die Temperaturen sind Obergrenzen der Vorlage in °C, jeweils Düse und Heizbett. Das konkrete Material, die verbaute Düse und die gewählte Druckplatte können niedrigere Werte erfordern. Die Tabelle nennt die im Katalog enthaltenen Düsengrößen in mm. Die Hardware muss zur gewählten Größe passen.

| Modell und Herstellerangaben | Wechsler | Plätze bis | Düsengrößen | Düse / Bett |
| --- | --- | ---: | --- | ---: |
| [Flashforge AD5X](https://wiki.flashforge.com/resource/pictures/ad5x_picture/ad5x_introduction/ad5x_user_guide_%28cn%2Ben%29.pdf#page=7) | IFS | 4 | 0,25 · 0,4 · 0,6 · 0,8 | 300 / 110 |
| [Elegoo Centauri Carbon](https://www.elegoo.com/products/centauri-carbon) | CANVAS für Centauri Carbon | 4 | 0,2 · 0,4 · 0,6 · 0,8 | 320 / 110 |
| [Elegoo Centauri 2](https://www.elegoo.com/products/centauri-2) und [Centauri Carbon 2](https://www.elegoo.com/products/centauri-carbon-2) | CANVAS für die zweite Serie | 4 | 0,2 · 0,4 · 0,6 · 0,8 | 350 / 110 |
| [Creality Ender-3 V3 Neo](https://wiki.creality.com/en/ender-series/ender-3-v3-neo/FAQ) und [V3 Mega](https://wiki.creality.com/en/ender-series/ender-3-v3-mega/FAQ) | CFS nano | 4 | 0,4 · 0,6 · 0,8 | 300 / 100 |
| [QIDI Q2](https://qidi3d.com/pages/qidi-q2-techspecs), [Q2C](https://qidi3d.com/pages/qidi-q2c-techspecs), [X-Plus 4](https://qidi3d.com/pages/qidi-plus-4-techspecs), [X-Max 4](https://qidi3d.com/pages/qidi-max4-techspecs) und [X-Plus 5](https://qidi3d.com/pages/qidi-plus5-techspecs) | QIDI BOX mit passendem Ausbau | 16 | 0,2 · 0,4 · 0,6 · 0,8 | 370 / 120 |
| [MakeBuddy Smart5](https://qidi3d.com/products/smart5), im Katalog **Qidi X-Smart 5** | eine optionale QIDI BOX | 4 | 0,2 · 0,4 · 0,6 · 0,8 | 300 / 80 |

- **IFS** · Die Reihenfolge der Eingänge ist bei G-Code fest. Der AD5X hat eine eigene Vorlage. Die Freigabe gilt ausschließlich für diesen Flashforge-Drucker. [IFS-Anleitung](https://wiki.flashforge.com/en/ad5x/manual/print_via_orca_flashforge)
- **CANVAS** · Vergleiche das Zubehör genau. Für den [ursprünglichen Centauri Carbon](https://www.elegoo.com/products/canvas-for-centauri-carbon) und für die [Centauri-2-Serie](https://global.elegoo.com/products/canvas-for-centauri-carbon-2-centauri-2-series) gibt es unterschiedliche Sets. Der ursprüngliche Centauri ohne Carbon behält einen Platz.
- **CFS nano** · Die sechs Vorlagen gelten für V3 Neo und V3 Mega. Der ältere Ender-3 Neo, SE, KE und Plus sind andere Geräte. Im Zweifelsfall Modellzusatz und Zubehör anhand des [Creality-Vergleichs](https://www.creality.com/blog/ender-3-v3-mega-vs-neo) abgleichen.
- **QIDI BOX** · Eine Box hat vier Eingänge. Platz 5 benötigt zwei Boxen, Platz 9 drei und Platz 13 vier. Prüfe [Modellkompatibilität und Nachrüstsatz](https://qidi3d.com/products/qidi-box) sowie [Verteiler und Verkabelung](https://qidi3d.com/products/qidi-box-expansion-kit). Für den Smart5 ist hier eine Box vorgesehen.

## Wenn die App ein Material beanstandet

**Temperaturen** · Düse und Bett werden für die erste Schicht und den weiteren Druck geprüft. Fehlen Betttemperaturen, wähle die tatsächlich vorhandene Oberfläche mit passender Vorlage. Einige Herstellersequenzen laden oder spülen mit der oberen Temperaturgrenze des Materials. Beispiel Smart5 mit UltraPA-CF25 im mitgelieferten Profilpaket. Trotz 300 °C Drucktemperatur verlangt die Ladephase 320 °C. Damit überschreitet sie die 300-°C-Grenze des Druckers. Wähle ein geeignetes anderes Materialprofil. Eine niedrigere Drucktemperatur allein löst diesen Konflikt nicht.

**Flexible Materialien** · Verwende für weiches TPU, TPE und vergleichbare Sorten den vom Gerätehersteller vorgesehenen einzelnen Materialweg. Bei mehreren Plätzen lässt die App eindeutig gekennzeichnetes hartes TPU im Bereich 64D bis 75D für IFS und 64D für die QIDI BOX zu. Prüfe die konkrete Spule. Ein allgemeines TPU-Profil genügt dafür nicht. [Flashforge-Materialangaben](https://www.flashforge.com/products/flashforge-ad5x-3d-printer) · [Elegoo-Hinweise zur TPU-Zuführung](https://wiki.elegoo.com/en/faq/centauri-carbon-2-combo) · [Creality-Zuführung](https://www.creality.com/blog/ender-3-v3-mega-vs-neo)

**QIDI-Sonderfälle** · QIDI PAHT-CF und als Glow gekennzeichnete Sorten blockiert die App für mehrere Plätze. Bei Silk-Filamenten kann die Verträglichkeit je nach Sorte variieren. Lösliche Materialien wie PVA und BVOH müssen für die vorgesehene Zuführung geeignet und trocken sein. Feuchtigkeit, Abrieb und Spulenmaße kann der Slicer aus dem Profilnamen nicht erkennen. [QIDI-Materialhinweise](https://qidi3d.com/blogs/news/qidi-box-guide-multi-color-filament-system)

## Was der digitale Test abdeckt

Die App verwendet die mitgelieferten Maschinenprofile mit ihren jeweiligen Lade- und Wechselabläufen. Für einen Platz bleiben herstellerspezifische Startbefehle und gegebenenfalls die Auswahl von `T0` erhalten. Es findet kein Wechsel auf einen anderen Platz statt. Bei mehreren Plätzen prüft sie die Werkzeugnummern und je nach System die angekündigten Wechsel, Entladefolge und bekannte Temperaturbefehle. Die Abschätzung des Spülturms berücksichtigt unter anderem aktive Plätze, Düse, Schichthöhe und Rand. Für die endgültige Prüfung zählen die tatsächlich berechneten Bahnen.

Alle 46 Düsenvarianten der zwölf Modelle wurden mit erzeugten Testkörpern lokal geschnitten. Die 20 Varianten mit bis zu 16 Eingängen durchliefen zusätzlich einen Test mit 16 verschiedenen Plätzen gleichzeitig. Weitere Fälle decken Lücken in der Belegung, Stützmaterial, vollflächige Bemalung, Schichtwechsel, gedrehte Spültürme und eine einzelne externe Rolle ab. Die Prüfung umfasst die Software und ihre erzeugten Dateien. **An realen Druckern fanden keine Testdrucke statt.** Die App ermittelt hier weder den eingebauten Wechsler noch die Firmware oder die tatsächliche Belegung automatisch. Das Einrichten der Plätze startet keinen Druck und öffnet keine Geräteverbindung.

Im geprüften Profilpaket gab es 1.810 Kombinationen aus Druckervariante und Material. Auf der jeweils voreingestellten Oberfläche fielen 52 bereits im Einzelbetrieb bei den Temperaturprüfungen auf. Für 147 weitere war ein einzelner Platz erforderlich. Die verbleibenden 1.611 bestanden die Vorprüfung für vier Plätze. Eine bestandene Vorprüfung sagt nichts über reale Materialhaftung oder die Eignung einer konkreten Spule aus.

**Für die Entwicklung** · [Portable Tests](../test/feeds.test.cjs) und [Integrationstests mit den eingebauten Engines](../test/feeds.integration.cjs) prüfen die [Zuordnung und Grenzen](../core/feeds-policy.mjs), die [Dateiprüfung](../core/feeds-code.mjs) und die [Turmreserve](../core/feeds-tower.mjs). Gegenprüfungen der Herstellerprofile erfolgten anhand von [Flashforge](https://github.com/FlashForge/Orca-Flashforge/blob/c45cc8216c184574c36873314ae7caea67c7a1ad/resources/profiles/Flashforge/machine/Flashforge%20AD5X%200.4%20nozzle.json), [Elegoo](https://github.com/ElegooOfficial/ElegooSlicer/tree/2d507e39a96ab9562b35d06b23ef5df8fe613297/resources/profiles/Elegoo/machine), [Creality](https://github.com/CrealityOfficial/CrealityPrint/tree/30c4bd91f8834d3a63662c320a17539e511fdd9a/resources/profiles/Creality/machine) und [QIDI](https://github.com/QIDITECH/QIDIStudio/tree/75478ed9937960818a81debeffef76e30096a7db/resources/profiles).

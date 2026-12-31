# Farbrelief aus Bild

Verwandle eine Zeichnung oder ein Foto in eine geschlossene Platte mit erhabener Oberfläche. Unter **Vorbereiten** findest du im Menü für neue Formen **Farbrelief aus Bild …**. Du kannst den Namen auch in der Befehlssuche eingeben.

## Ein erster Druckentwurf

1. Wähle den Drucker und richte im Projekt die Filamentplätze ein. Für den ersten Versuch eignen sich vier deutlich unterschiedliche Farben von dunkel bis hell. Mit nur einem Filamentplatz sind ein einfarbiges Relief und manuelle Wechsel möglich.
2. Öffne das Farbrelief. Das integrierte Beispiel **Abend am See** lässt sich sofort ausprobieren. Über **Eigenes Bild öffnen** wählst du eine lokale Datei. Auch Ablegen mit der Maus und Einfügen eines Bilds aus der Zwischenablage funktionieren.
3. Stelle unter **Bild** die Gesamtbreite und den Ausschnitt ein. Kontrolliere ihn links unter **Vorlage**.
4. Überprüfe unter **Aufbau** den Sockel, die Reliefhöhe, das Bildraster und den Rahmen. Öffne **Höhenbild**. Hellere Bereiche sind höher.
5. Öffne **Farben** und wähle den passenden Modus. Bei **Farbwechsel nach Schicht** kannst du mit **Nach Bild** einen Vorschlag für die Wechsel erhalten.
6. Prüfe in **3D** die Oberfläche und bewege den Schichtregler am unteren Rand. Klicke auf eine Farbe unter der Ansicht, um zur ersten Schicht des Abschnitts zu springen. **Alle** zeigt das vollständige Relief.
7. Übernimm das Relief und slice die Platte. Kontrolliere die tatsächlichen Bahnen, die Zahl der Filamentwechsel oder Pausen und die Zuordnung zum Drucker. Kleine Bereiche können in der Druckvorschau zusammenfallen.

## Welcher Farbmodus passt?

| Modus | Im Projekt | Geeignet für |
| --- | --- | --- |
| Einfarbig | Ein Bauteil auf dem gewählten Platz | Fotos mit Gegenlicht, geprägte Strukturen |
| Farbwechsel nach Schicht | Ein Bauteil und eine Folge von Wechseln oder Pausen für die gesamte Platte | Bilder aus Farbschichten mit wenigen Wechseln |
| Bildfarben zuordnen | Ein Bauteil mit bearbeitbaren Farbmarkierungen an der Oberfläche | Grafiken mit klaren Farbbereichen an derselben Höhe |

Für **Bildfarben zuordnen** und automatische Schichtwechsel werden mehrere eingerichtete Filamentplätze benötigt. Überprüfe, welche Plätze am Gerät tatsächlich verfügbar und geladen sind. In der 3D-Vorschau stehen die eingestellten Farben für deine Filamente. Materialmischung, Glanz und Deckkraft können den Eindruck am fertigen Teil verändern.

### Farbwechsel nach Schicht

Jede Zeile enthält die erste Schicht eines Abschnitts, das Filament und die geschätzte Halbwertsdicke für die Lichtansicht. Die erste Zeile beginnt immer bei 1. Du kannst zwei bis 16 Abschnitte anlegen und denselben Platz mehrfach verwenden.

- **Farbgrenzen ziehen** verschiebt einen Wechsel in ganzen Schichten. Die Griffe bleiben zwischen den benachbarten Wechseln. Du kannst die Startschicht auch eingeben oder den Griff mit der Tastatur auswählen. Pfeiltasten ändern die Grenze um eine Schicht, Bild auf und Bild ab um fünf. Pos1 und Ende gehen bis zur nächsten Grenze.
- Die Säulen zeigen, wie viele Bildzellen auf der jeweiligen Schicht enden. Der Prozentwert am Griff bezieht sich auf den gesamten zugehörigen Abschnitt. Der Rahmen zählt nicht mit.
- **Nach Bild** verteilt die vorhandenen Bildhöhen so, dass die Abschnitte möglichst ähnlich große Bildanteile erhalten. Hat ein Motiv weniger verschiedene Höhen als Abschnitte, reduziere die Zahl der Farben oder erhöhe die Reliefschichten. Bei einer großen Fläche derselben Höhe können die sichtbaren Anteile stark unterschiedlich bleiben.
- **Gleiche Höhe** verteilt die Grenzen gleichmäßig auf die verfügbaren Reliefhöhen. Der erste Abschnitt enthält normalerweise auch den Sockel.
- **Umkehren** kehrt die Farbfolge um. **Nach Helligkeit** ordnet die Farben von dunkel nach hell. Die Startschichten bleiben bei beiden Aktionen erhalten.

Ein Beispiel mit 0,24 mm erster Schicht und 0,20 mm weiteren Schichten ergibt bei einem Wechsel ab Schicht 4 eine Aktionshöhe von 0,84 mm. Die Höhe für Schicht *n* berechnet sich aus der ersten Schicht plus *(n − 1)* weiteren Schichten. Beginnen zwei aufeinanderfolgende automatische Abschnitte mit demselben Filament, entfällt der überflüssige Wechsel. Oberhalb der tatsächlich erreichten Modellhöhe werden keine Aktionen erzeugt.

**Pausen zum Handwechsel** verwendet für den gesamten Druck einen einzigen Filamentplatz. Du wählst die geplanten Farben für die Vorschau. Die Platte erhält Pausen und die Farbfolge als Notiz. Alle Abschnitte verwenden das Profil des gewählten Platzes. Kontrolliere vor der Ausgabe, ob die Pausen im geslicten Ergebnis erscheinen und dein Drucker sie unterstützt.

### Bildfarben zuordnen

Das Programm fasst ähnliche Farben aus der Vorlage in bis zu acht Gruppen zusammen. Überprüfe die vorgeschlagenen Filamentplätze und korrigiere sie bei Bedarf. Mehrere Bildfarben können denselben Platz nutzen. **Neu zuordnen** erstellt die Vorschläge erneut und setzt die Zuordnungen und individuellen Höhen zurück. Die Prozentangaben beziehen sich auf die einbezogenen Pixel des geladenen Bildes vor dem Zuschnitt.

Aktiviere für Schilder und grafische Motive **Höhe je Bildfarbe festlegen**. Bei 0 % liegt die Farbe auf dem Sockel, bei 100 % auf der maximalen Reliefhöhe. Die Werte ersetzen die Helligkeitskurve. Glättung kann an einer Farbgrenze Zwischenhöhen erzeugen. Wähle **Glättung → Aus**, wenn du klare Stufen möchtest.

Der Grundkörper und der Rahmen nutzen das gewählte Grundfilament. Die Bildfarben werden auf die oberen Dreiecke gemalt. Du kannst sie nach dem Einfügen unter [Malen](MALEN.md) weiterbearbeiten. Mehrere Farben auf derselben Schicht können viele Wechsel und einen erhöhten Spülbedarf verursachen.

## Bildausschnitt und Geometrie

Die Gesamtbreite umfasst den Rahmen. Die zweite Abmessung ergibt sich aus dem Seitenverhältnis des Bildausschnitts und der Rahmenbreite. Zoomen, Verschieben, Drehen um 90° und Spiegeln sind kombinierbar. **Zurücksetzen** im Bereich **Bild** setzt Ausrichtung, Ausschnitt und Tonwerte zurück.

**Tonwerte spreizen** nutzt die hellsten und dunkelsten sichtbaren Bildpunkte des Ausschnitts als Grenzen. Mit Kontrast, Helligkeit und Gamma steuerst du die Höhenverteilung. **Dunkle Stellen höher** eignet sich besonders für die Hinterleuchtung. Transparente Bereiche liegen auf dem Sockel. Halbtransparente Pixel tragen anteilig zur Höhe bei.

Der Sockel ist eine durchgehende Platte. Die Reliefschichten geben den zusätzlichen Höhenbereich an. Der Rahmen kann bis zur Maximalhöhe reichen, auf Sockelhöhe bleiben oder eine eigene Zahl von Schichten erhalten. Eine Rahmenbreite von 0 entfernt den Rahmen.

Das Bildraster gibt den gewünschten Abstand zwischen Bildzellen an. Ein feines Raster erzeugt mehr Dreiecke. Unter **Vorlage** stehen die tatsächlichen Abmessungen einer Zelle. Um den Speicherbedarf zu begrenzen, werden maximal 420 Zellen je Richtung berechnet. Die Auflösung der Düse und die gewählte Linienbreite bestimmen mit, welche Details erhalten bleiben.

## Durchlicht einschätzen

**Lichtbild** zeigt eine Schätzung für eine gleichmäßige Hinterleuchtung. Der Regler darunter ändert nur die Helligkeit der Vorschau. Die **Halbwertsdicke** in Millimetern beschreibt, bei welcher Materialstärke ungefähr die Hälfte der Lichtstärke übrig bleibt. Ein dünner Probedruck mit mehreren Materialstärken hilft beim Schätzen.

Die Berechnung verwendet eine exponentielle Abschwächung pro Abschnitt und eine grobe Farbtönung aus den hinterlegten Filamentfarben. Im Modus **Bildfarben zuordnen** nimmt sie das Grundfilament im Sockel und die jeweilige Bildfarbe darüber an. Tatsächliche Bahnen, Pigmente, Hohlräume und die Lichtquelle können das Ergebnis deutlich verändern.

**Höhen für Durchlicht anpassen** ändert die erzeugte Geometrie. Die Tonwerte werden innerhalb der verfügbaren Schichten an die geschätzte Lichtdurchlässigkeit angepasst. Mit dieser Option kann eine Änderung der Halbwertsdicke auch die Höhenverteilung verschieben. Kontrolliere anschließend die Schichtgrenzen erneut.

## Speichern und weiterarbeiten

Bei einer belegten Druckplatte erhält das Relief eine neue Platte. Auf einer freien Platte werden die Schichthöhen, gegebenenfalls die 100-prozentige Füllung und die Wechsel direkt dort hinterlegt. Andere Platten behalten ihren Prozess. Die Vorschau im Dialog ist ein geometrischer Schnitt. Die tatsächlich gedruckten Bahnen entstehen beim Slicen.

Speichere das Projekt als **.slicer**. Geometrie, bearbeitbare Bemalung, Plattenprozess, Wechsel und Notiz bleiben erhalten. Die ursprüngliche Bilddatei und die Einstellungen des Bilddialogs werden dabei nicht mitgespeichert. Bewahre die Vorlage für eine neue Berechnung separat auf. Das Motiv bleibt in Geometrie und Bemalung sichtbar. Objekt- und Plattenname können den Dateinamen enthalten.

Ein späterer Wechsel des Profils, eine Skalierung in Z oder Änderungen der Schichthöhe können die Zuordnung von Höhe und Farbe verändern. Die Aktionen beziehen sich auf feste Höhen der gesamten Platte. Überprüfe sie nach solchen Änderungen in der Druckvorschau.

Das Programm verarbeitet PNG, JPG, WebP und BMP lokal. Die Datei darf bis zu 48 MB und das Bild bis zu 96 Megapixel groß sein. Für den Dialog wird eine Arbeitskopie mit bis zu 1024 Pixeln an der längsten Seite berechnet.

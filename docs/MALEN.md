# Farben, Stützen und Nähte malen

Wähle unter **Vorbereiten** ein Bauteil und öffne **Malen** mit **P**. Die drei Register bearbeiten voneinander unabhängige Markierungen. Eine Farbe kann also auch auf einem Bereich liegen, an dem du eine Naht verhindern möchtest.

## In einer Minute zum mehrfarbigen Modell

1. Wähle dein Druckerprofil und richte über **Filament** die benötigten Plätze ein. Die Zahlen im Malwerkzeug entsprechen den Plätzen im aktiven Projekt. Kontrolliere vor der Ausgabe die tatsächliche Zuordnung im Filamentwechsler.
2. Wähle einen Platz und fahre mit **Fläche füllen** über das Modell. Die schraffierte Vorschau zeigt den Bereich für den nächsten Klick. Ein kleiner Kantenwinkel begrenzt die Füllung auf fast ebene Flächen.
3. Öffne **Schablone**, wähle **Schriftzug** und gib deinen Text ein. Positioniere ihn im Modell und prüfe das Ergebnis über **3D prüfen**. **Motiv anwenden** übernimmt die angezeigte Bemalung.
4. Slice die Platte. Wähle in der Druckvorschau das Farbschema **Filament** und kontrolliere die Außenwände und Deckbahnen Schicht für Schicht. In der Druckübersicht siehst du Materialbedarf und Filamentwechsel.

Eine einzelne Spule reicht zum Markieren von Stützen und Nähten. Für verschiedenfarbige Bahnen in derselben Schicht brauchst du passende Filamentplätze, ein geeignetes Profil und einen dazu eingerichteten Drucker.

## Direkt auf der Oberfläche arbeiten

| Bedienung | Wirkung |
| --- | --- |
| Links klicken oder mit dem Pinsel ziehen | Aktive Farbe oder Markierung auftragen |
| Rechts klicken oder ziehen | Aktuelle Markierung entfernen |
| Alt bzw. Option und Klick | Tatsächliche Farbe oder Markierung unter dem Zeiger aufnehmen |
| Strg bzw. ⌘ und Ziehen | Ansicht drehen |
| Strg bzw. ⌘ und Z | Den letzten Pinselstrich oder eine übernommene Vorschau rückgängig machen |

**Pinsel** verbindet die aufeinanderfolgenden Punkte eines Strichs. Der Radius lässt sich per Regler oder Zahl in Millimetern einstellen. **Feine Kanten** unterteilt große Dreiecke am Rand des Pinsels. Schalte die Option aus, um ganze Dreiecke einzufärben. **Vorne** schränkt den Strich auf ähnlich ausgerichtete Flächen ein. Bei engen, hohlen Bauteilen kann der Pinsel dennoch mehrere nahe Oberflächen berühren.

**Spiegeln** setzt an jeder gewählten Achse zusätzlich einen gespiegelten Pinsel an. Die Spiegelebenen verlaufen durch die Mitte der aktuellen Bauteilabmessungen und richten sich nach den Achsen der Druckplatte. Mit X und Y erzeugst du bis zu vier symmetrische Striche. Ein Spiegelpunkt färbt nur Material innerhalb des Pinselradius ein.

**Fläche füllen** folgt gemeinsamen Dreieckskanten, solange sich die Neigung zwischen benachbarten Flächen innerhalb des gewählten Winkels ändert. Eine sanft gekrümmte Oberfläche kann so vollständig ausgewählt werden. Mit **Farbgrenzen beachten** endet die Auswahl zusätzlich an abweichenden Farben oder Markierungen.

**Insel füllen** folgt einer zusammenhängenden Farbe über Kanten hinweg. Das funktioniert auch mit einem Motiv mitten in einem großen Dreieck. Bereiche, die nur einen Eckpunkt teilen, bleiben getrennt. Unbemalte Bereiche zeigen die Grundfarbe des Bauteils und gehören bei der Farbauswahl zur selben Insel wie eine direkt aufgetragene Grundfarbe. Die Anzeige nennt die betroffene Oberfläche in mm².

**Höhenband** setzt ein umlaufendes Band mittig auf die Höhe des Zeigers. **Z-Bereich** erlaubt zwei absolute Grenzen in Millimetern über dem Druckbett. **Dreieck** ersetzt eine komplette Dreiecksfläche mit allen Farbdetails. **Pipette** nimmt die Markierung auf und kehrt danach zum vorherigen Werkzeug zurück.

## Muster, Schrift und eigene Bilder

Die Werkzeuge im unteren Bereich arbeiten auf den ausgewählten sichtbaren, entsperrten Bauteilen. Ohne Auswahl werden alle bearbeitbaren Bauteile der Platte berücksichtigt. In den großen Dialogen kannst du mit **Vorher** und **Vorschau** vergleichen. **Zurück** verwirft die Vorschau. Die Übernahme ergibt einen einzigen Schritt im Bearbeitungsverlauf.

### Bänder gestalten

- Wähle X, Y, Z oder eine schräge Ausrichtung. Bei einer schrägen Richtung werden die Abstände entlang der geneigten Achse gemessen.
- Stelle Anfang, Ende und Wiederholungen ein. Das Symbol neben den Grenzen umfasst die gesamte Auswahl.
- Ordne jedem Band einen Platz oder eine Markierung zu. **Grundfarbe** beziehungsweise **Löschen** entfernt Markierungen. **Unverändert** erhält die vorherige Bemalung.
- Mit **Einpassen** sind die Breiten Verhältnisse. Bei zwei Bändern mit Gewichten 1 und 3 über 20 mm und zwei Wiederholungen entstehen abwechselnd 2,5 und 7,5 mm breite Streifen. Ziehe die weißen Griffe im Muster, um benachbarte Breiten zu verändern.
- Ohne **Einpassen** gelten feste Millimetermaße. Die Obergrenze schneidet überstehende Muster ab. Die Option **Umkehren** kehrt die Laufrichtung um.

Die Bänder beschreiben die Oberfläche. Einen Wechsel des gesamten Filaments ab einer Schicht richtest du in der Druckvorschau ein.

### Schablonen platzieren

Wähle Rechteck, Ellipse, Stern, Herz, Schriftzug, Lasso, Bild oder SVG. Im Farbregister kannst du auch einen QR-Code aufmalen. Die feste Ansicht erlaubt die Platzierung in sechs Blickrichtungen. Verschiebe das Motiv mit der Maus, ziehe eine Ecke für die Größe oder drehe den oberen Griff. Mit gedrückter Umschalttaste rastet der Drehgriff alle 15° ein. Die Kette koppelt Breite und Höhe. Der Versatz in der Ansicht wird von der Mitte der Auswahl gemessen.

Beim **Lasso** hältst du die Maustaste während des Zeichnens gedrückt. Das Programm schließt die Kontur beim Loslassen. Du kannst sie danach wie jedes andere Motiv verschieben, drehen und skalieren.

Für einen **Schriftzug** sind bis zu sechs Zeilen und 180 Zeichen möglich. Verwende eine mitgelieferte Schrift oder öffne über das Ordnersymbol eine lokale TTF- oder OTF-Datei. Unter **SVG-Grafik** kannst du ein eigenständiges Motiv mit gefüllten Konturen öffnen. Die gefüllten Bereiche erhalten die gewählte Farbe oder Markierung. Löcher bleiben frei. Konturen ohne Füllung, eingebettete Bilder und externe Verweise sind für diese Schablone ungeeignet. Beide Dateitypen kannst du auch auf das jeweilige Feld ziehen.

| Projektion | Geeignet für |
| --- | --- |
| Nur sichtbare Flächen | Eine Aufschrift auf der vordersten Oberfläche. Andere ausgewählte Bauteile können das Motiv verdecken. |
| Auch verdeckte Vorderseiten | Dieselbe Markierung auf mehreren nach vorn gerichteten Oberflächen hintereinander |
| Durch das gesamte Modell | Vorder- und Rückseiten innerhalb der Projektion |

### Ein Logo Filamenten zuordnen

Öffne unter **Schablone → Bild oder Logo** eine PNG-, JPG-, WebP- oder BMP-Datei. Du kannst sie auch auf das Bildfeld ziehen oder aus der Zwischenablage einfügen. Die Berechnung läuft lokal. Ein PNG mit freigestelltem Hintergrund eignet sich besonders gut.

1. Wähle bis zu acht Bildfarben. Die Prozentzahlen beziehen sich auf die einbezogenen Bildpunkte.
2. Kontrolliere die vorgeschlagenen Filamentplätze. Bei genügend Plätzen schlägt das Programm für jede erkannte Farbe einen eigenen Platz vor. Bei weniger Plätzen können mehrere Farben denselben Platz verwenden.
3. Setze einen Hintergrund auf **Unverändert** oder verwende **Rand auslassen** für die häufigste sichtbare Randfarbe. Mit der Mindestdeckkraft steuerst du, welche halbtransparenten Bildpunkte berücksichtigt werden. Ganz transparente Bildpunkte werden immer ausgespart.
4. Wähle ein Bildraster passend zur geplanten Linienbreite und prüfe das Ergebnis in 3D. Pro Rasterzelle gewinnt die Zuordnung mit der größten Bildfläche. Die Rasterung verwendet bis zu 384 Zellen je Richtung und höchstens die verfügbare Bildauflösung.

Feine Schrift, eng benachbarte Farben und kleine Bildpunkte können in den geslicten Bahnen zusammenfallen. Beurteile vor dem Drucken die tatsächlichen Bahnen und den Spülbedarf.

Wenn das Foto selbst die Form des Bauteils bestimmen soll, verwende [Farbrelief aus Bild](FARBRELIEF.md).

### Einen QR-Code aufmalen und prüfen

1. Wähle im Register **Farbe** die **Schablone → QR-Code** und eine möglichst ebene Fläche. Ein dunkles Filament auf einem hellen Hintergrund ist ein guter Ausgangspunkt. Der gedruckte Code kann ausgelesen werden. Lass vertrauliche Angaben weg.
2. Gib einen kurzen Inhalt ein und wähle die Fehlerkorrektur. Die Gesamtbreite enthält vier Module Rand auf jeder Seite. Breite und Höhe bleiben gekoppelt. Die angezeigte Modulgröße hilft beim Abstimmen auf die Linienbreite.
3. Wähle für den Hintergrund einen Platz, die Grundfarbe des Bauteils oder **Unverändert**. Die letzte Option lässt vorhandene Markierungen auch in den Zwischenräumen und am Rand stehen.
4. **Code prüfen** versucht, die tatsächliche gerenderte Bemalung ohne Hilfslinien zu lesen. Nur wenn der gelesene Inhalt der Eingabe entspricht, meldet der Dialog Erfolg. Bei Problemen helfen mehr Breite, weniger Inhalt, höherer Kontrast oder ein freier Rand.
5. Übernimm das Motiv, slice die Platte und prüfe eine sichtbare Deckschicht unter **Schichtlupe → QR-Code prüfen**. Die Schichtlupe verwendet die erzeugten Filamentbahnen. Ein Test am fertigen Druck bleibt sinnvoll.

## Markierungen korrigieren

**Bereinigen** sucht zusammenhängende Inseln bis zur angegebenen Oberfläche. Die Farbe mit der längsten gemeinsamen Kante zu größeren Nachbarn gewinnt. Ein Nachbar muss über der eingestellten Grenzfläche liegen. Dadurch tauschen zwei kleine Flecken ihre Farben nicht versehentlich. Freistehende Teile bleiben erhalten. Unbemalte Bereiche sind standardmäßig geschützt und können bewusst einbezogen werden.

**Ersetzen** tauscht oder ersetzt eine Markierung auf allen ausgewählten Teilen einschließlich fein unterteilter Flächen. **Unbemalte Flächen schützen** belässt die Grundfarbe des Bauteils auf frei gebliebenen Bereichen. Die Filamentzuweisung des Bauteils bleibt bestehen.

**Löschen** am unteren Rand entfernt ausschließlich das aktive Register für die Auswahl. Andere Markierungen bleiben bestehen.

## Stützen und Nähte

Im Register **Stützen** bedeutet Grün **Erzwingen**, Rot **Sperren**. Beim ersten Erzwingen wird bei ausgeschalteten Stützen der manuelle Stützmodus aktiviert. Kontrolliere die tatsächlichen Stützen und Kontaktflächen nach dem Slicen.

Mit **Überhang** wählst du abwärts gerichtete Flächen aus. Die Vorschau zeigt die Auswahl von unten. Mit **Unterseite** wechselst du zur senkrechten Ansicht.

- Die Neigung wird von der Senkrechten aus gemessen. 90° erfasst nur waagerechte Unterseiten. Kleinere Werte nehmen geneigte Flächen hinzu.
- **Über Z** schließt die Untergrenze aus, **Bis Z** schließt die Obergrenze ein. **Ab zweiter Schicht** setzt die Untergrenze auf die Höhe der ersten Schicht im aktiven Prozess. An den Grenzen werden schräg verlaufende Flächen für die Bemalung unterteilt.
- Die Mindestfläche bezieht sich auf zusammenhängende Bereiche innerhalb der Höhenbegrenzung. Zwei Flächen, die erst unterhalb der Untergrenze zusammentreffen, zählen getrennt. Der Dialog nennt die ausgewählten und gefundenen Bereiche, die Oberfläche und die Summe der waagerechten Projektionen. Überlappungen können in der Draufsicht mehrfach zählen.
- **Markierungen schützen** behält bereits bemalte Teilflächen des gewählten Registers bei. Durch Löschen kannst du diese Markierungen gezielt entfernen. In der Fußzeile siehst du die Fläche, die sich beim Übernehmen tatsächlich ändert.

Eine geometrisch ausgewählte Unterseite kann beispielsweise eine Brücke sein. Prüfe deshalb nach dem Slicen, wie das Profil mit dem Überhang umgeht.

Im Register **Naht** bedeutet Grün **Bevorzugen**, Rot **Sperren**. Die Engine wählt eine mögliche Nahtposition unter Berücksichtigung der Geometrie und des Prozessprofils. Eine Markierung ist ein Eingriff in die Platzierung, keine Garantie für einen bestimmten Punkt auf jeder Schicht.

## Daten und Grenzen

Die Bemalung bleibt im Projekt als bearbeitbare Oberflächenmarkierung erhalten. Die Engine erhält die farbigen Unterteilungen direkt in der 3MF-Dreiecksstruktur. Für erneutes Bearbeiten das Projekt speichern. Eine einfache STL-Datei enthält keine Filament-, Naht- oder Stützmarkierungen.

Sehr dichte Modelle und kleine Muster benötigen mehr Speicher. Für die Inselauswahl sind bis zu 600.000 Ausgangsdreiecke und 1,2 Millionen Unterflächen vorgesehen. Die Dialogvorschau verarbeitet bis zu 900.000 Ausgangsdreiecke und 1,4 Millionen Unterflächen. Ein Bandmuster darf bis zu 32 Einträge und insgesamt 128 Bänder haben. Wenn eine Grenze erreicht wird, hilft eine gröbere Oberflächenauflösung, ein gröberes Bildraster oder eine kleinere Auswahl.

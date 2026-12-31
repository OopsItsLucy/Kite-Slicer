# Bohrungen ohne Stützen

## Erste Probe

1. Öffne mit Strg + K die „Probe mit waagerechter Bohrung“. Auf dem Mac verwende ⌘ + K.
2. Drehe das Teil mit der Maus. Die orange Linie zeichnet den ursprünglichen Öffnungsrand nach. Die grüne Fläche zeigt den Materialabtrag an der Decke. Mit „Querschnitt“ siehst du die Form mit Maßangaben.
3. Gib die gewünschte Restwand ein. Eine Breite von null bei „Kurze Brücke“ ergibt ein spitzes Dach. Für die abgeflachte Variante wähle beispielsweise 0,8 mm.
4. Öffne „Varianten testen“. Der Rechner vergleicht das Original, die aktuelle Auswahl und weitere Konturen mit demselben Prozess. Liegt eine brauchbare Variante vor, kannst du sie über den kleinen Pfeil ansehen.
5. Übernimm eine Kopie und kontrolliere das Ergebnis in der Schichtvorschau. Für eine belastbare Aussage zur Passung brauchst du eine physische Probe.

Alternativ wählst du ein einzelnes Bauteil und öffnest „Bohrungen ohne Stützen“ im Kontextmenü. Die Analyse erkennt runde, innere Zylinder mit geschlossenen Rändern und mindestens zwölf Segmenten. Dazu muss die Achse horizontal liegen. Für Schraubensenkungen wird eine andere Konstruktion verwendet. Sie erfordert eine vertikale Bohrung oberhalb einer breiteren Sackbohrung mit ebener Schulter auf der Unterseite.

## Was ändert sich?

Ein spitzes oder abgeflachtes Dach ersetzt einen Teil des oberen Kreisbogens. Seine Geraden sind tangential zu einem Kreis, der den Rand der Öffnung umschließt. Das Werkzeug trägt Material ab. Der originale freie Querschnitt bleibt zugänglich. Die effektive Auflage eines Lagers im oberen Bereich und der Halt eines Gewindes können entsprechend abnehmen. Die Änderung eignet sich vor allem für lose Durchführungen. Funktionsflächen vor dem Fertigen gesondert beurteilen.

Die Neigung α wird ab der Waagerechten gemessen. Bei Schichthöhe h beträgt der seitliche Versatz ungefähr h / tan(α). Der Vorschlag zielt auf eine Überdeckung von 55 Prozent der eingestellten Außenwandbreite. Breitere Linien und feinere Schichten erlauben eine flachere Neigung. Die Tabelle wertet die tatsächlich berechneten Bahnen mit den gewählten Wand- und Geschwindigkeitswerten aus.

Eine Schraubensenkung erhält in der ersten Deckenlage einen Schlitz, in der zweiten eine quadratische Öffnung und darüber die bestehende Rundung. Das vergrößert die obere Aussparung in zwei Stufen. Drehe den Schlitz, um die tragenden Stege anders anzuordnen. Die eingezeichnete Brückenrichtung beschreibt die Konstruktion. Wandgenerator und Füllmuster können die reale Bahnrichtung verändern. Die Berührungsfläche des Schraubenkopfes wird kleiner. Anpressdruck, Festigkeit und die Auflage unter Last lassen sich durch diese Berechnung nicht bestimmen.

## Was wird kontrolliert?

Das Programm erzeugt eine dreidimensionale Hülle um das vorgesehene Dach bzw. die neue Stufendecke. Es zieht das vorhandene Material von dieser Prüfhülle ab. Eine Lücke oberhalb der numerischen Toleranz verhindert den Schnitt. Damit fallen auch dünne Decken, verborgene Hohlräume oder Konflikte mit einer bereits bearbeiteten Öffnung auf. Die Restwand bezieht sich auf den geprüften Bereich. Ein blinder Grund wird nicht überfahren. Das Programm prüft anschließend das Dreiecksnetz der Kopie auf offene Kanten, gegensätzliche Orientierung, unzulässige Verbindungen und Volumenfehler.

Bohrungen mit kegeligem Verlauf, offenen Rändern oder einer geneigten Achse werden ausgelassen. Verdeckte oder nur teilweise erkennbare Kreise können fehlen. Bei mehreren Treffern lassen sich bis zu 60 gleichzeitig auswählen. Es werden nur die als möglich ausgewiesenen Änderungen übernommen. Wähle die einzelne Zeile, um die Begründung eines Konflikts zu sehen.

Die Kopie hat einen eigenen Prozess mit fester Schichthöhe, ohne Floß, automatische Stützen, Vasenmodus oder weitere automatische Überhangkorrekturen. Das Original behält die Bemalung, lokalen Modifikatoren und Schichtaktionen. Richte eine Konstruktion mit Stufendecke bei einer geänderten Schichthöhe oder Lage neu ein. Bei der Übernahme einer einzelnen Geometrie in andere Projekte die Hinweise der Platte beachten.

## Was bedeuten die Ergebnisse?

„Einseitig frei“ gibt die Länge des längsten zusammenhängenden Abschnitts ohne beidseitige Auflage an. „Brücke“ nennt die längste erkannte Strecke mit Auflage an beiden Enden. Die Werte umfassen das gesamte Prüfteil. Der Vergleich sortiert zuerst nach dem längsten einseitig freien Abschnitt, dann nach der gesamten freien Länge und der längsten Brücke. Weitere Kriterien sind Zeit und Masse. Auch das Original kann vorne liegen. Null bedeutet, dass die Analyse keinen entsprechenden Abschnitt aufgelöst hat. Kühlung, Durchhang, Haftung, Festigkeit und die Genauigkeit der gedruckten Teile werden nicht simuliert.

Ein reproduzierbarer Versuch verwendet eine waagerechte 14-mm-Bohrung in einem 18 mm tiefen Prüfteil mit 0,2 mm Schichthöhe, 48 Grad Dachneigung und 0,8 mm Abflachung. Auf dem Windows-Testsystem sank die längste einseitig freie Strecke beim Kobra 2 Pro von 17,58 auf 0,32 mm, beim K1 von 17,58 auf 0 mm. Beim Kobra 2 Pro ergab die senkrechte Schraubensenkung je nach Richtung dagegen auch ungünstigere Werte. Die Zahlen sind digitale Vergleiche der jeweiligen Vorlage.

## Lokale Tests

Die portablen Geometrietests laufen mit `node --test test/bores.test.cjs`. Der Vergleich mit den enthaltenen Rechenkernen läuft mit `node --test test/bores.integration.cjs` nach Einrichtung der Entwicklerversion. Beide arbeiten rein lokal mit erzeugten Prüfkörpern.

# Leichtbau mit Waben und Fünfecken

**Ziel** ist eine leichtere, flache oder aufrecht stehende Platte mit kontrollierten Öffnungen. Dafür braucht Kite eine ebene äußere Fläche, eine parallele Rückseite und durchgehendes Material dazwischen. Die Prüfung umfasst die Geometrie und die erzeugten Druckbahnen. Sie berechnet keine mechanische Festigkeit.

## Am Beispiel anfangen

1. Öffne **Strg+K → Leichtbau testen**. Für eine liegende Probe suche nach **Leichtbau flach testen**. Am eigenen Modell wählst du ein einzelnes sichtbares, geschlossenes Druckteil und öffnest über das Kontextmenü **Leichtbau**.
2. Wähle im 3D-Modell die Fläche. Prüfe die hervorgehobene Rückseite und die Tiefe. Die Fläche muss horizontal oder senkrecht zur Platte stehen.
3. Wähle Waben oder eine Hausform. Passe Breite, geraden Anteil, Dachwinkel, Stege und Rand an. **Raster** zeigt die Öffnungen in der Ebene. Eine Versatzsuche kann zusätzliche vollständige Zellen finden.
4. Grenze die Bearbeitung mit einem Fenster ein, schütze Befestigungsflächen oder schalte einzelne Zellen aus. Lege den Versatz vor der manuellen Abwahl fest. Eine Verschiebung würde die Kennungen der Zellen verändern.
5. **Bahnen prüfen** berechnet die ungeschnittene und die bearbeitete Variante mit denselben Vergleichswerten. Kontrolliere Material, Zeit, längste Brücke und freie Bahnen. Wähle eine Zelle und durchlaufe die Schichten im Schnitt.
6. Bei bestandener Prüfung erzeugt **Auf neue Platte** eine Kopie des Einzelteils mit eigenem Prozess. Das Original bleibt erhalten. Die Plattennotiz enthält Maße und Ergebnisse. Slice die neue Platte vor der Ausgabe erneut und kontrolliere das Resultat.

## Grenzen

- Der verfügbare Bereich entsteht aus der Überlappung von Vorder- und Rückseite. Verdeckte Kanäle, Vorsprünge, vorhandene Durchbrüche und Ränder schränken ihn ein. Öffnungen werden vollständig gesetzt. Die Software verwirft getrennte Restkörper, unerwartete Änderungen am Außenausmaß und Abweichungen zwischen berechnetem und abgetragenem Volumen.
- Es sind höchstens 320 Öffnungen gleichzeitig möglich. Bei sehr großen oder komplizierten Teilen begrenze das Arbeitsfenster. Eine Versatzsuche maximiert die Zahl vollständiger Zellen im untersuchten Raster. Das Ergebnis ist kein Gewichtsoptimum.
- Für den Vergleich gelten feste Schichthöhen, keine Stützen, kein Rand, keine automatische Überhangkorrektur und keine XY-Maßkorrektur. Lokale Einstellungen, Bemalung und Schichtaktionen bleiben auf dem Original. Vergleichswerte beziehen sich auf das einzelne Teil. Nach Änderungen des Materials oder Prozesses ist erneut zu prüfen.
- Pro auswertbarer Schicht prüft Kite einen inneren Querschnitt und die Wandbahnen beiderseits. Sehr schmale Spitzen und ein Sicherheitsabstand zur Kontur bleiben ausgenommen. Eine offene Innenfläche im G-Code garantiert keine fehlerfreie Brücke am echten Gerät. Zusätzliche Wände können Zeit und Material kosten. Die Anzeige macht auch ungünstige Änderungen sichtbar.

## Digitale Kontrolle

Die stehende Montageplatte mit Querkanal ergab in einem Test mit dem **Anycubic Kobra 2 Pro**, 0,4-mm-Düse und 0,16-mm-Schichten nach der Versatzsuche 18 offene Waben. Die geschätzte Masse sank von 15,28 g auf 12,30 g. Die Zeit stieg von 58 min 18 s auf 1 h 2 min 14 s. 1.489 innere Querschnitte bestanden die Prüfung. Die kritische Fläche stieg von 19,7 auf 23,1 mm². Diese Werte stammen aus den erzeugten Bahnen. Material, Profil und Bauteil ändern sie.

## Lokale Tests

Die reproduzierbaren Tests stehen in `test/lattice.test.cjs` und `test/lattice.integration.cjs`. Sie prüfen unter anderem liegende und stehende Teile auf dem K1 und Kobra 2 Pro und verwenden den unbearbeiteten Körper als Gegenprobe.

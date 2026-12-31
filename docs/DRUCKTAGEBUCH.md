# Drucktagebuch und Auswertung

Unter **Verlauf** teilen sich die Reiter **Aufträge**, **Tagebuch** und **Auswertung** dieselbe Geräte- und Zeitraumwahl. Maßgeblich ist der Druckbeginn in deiner Ortszeit.

**Aufträge** zeigt auch laufende Drucke. Ein Auftrag öffnet die Details mit zugeordneten Filamentmengen, vorhandenen Schätzungen und dem Tagebuch. Bei offenen Mengen prüfst du hier, ob eine Zuordnung notwendig ist.

**Tagebuch** enthält deine Beobachtungen. Die Eingaben bleiben beim jeweiligen Druck im lokalen Verlauf und werden mit diesem gesichert. Eine Bewertung ändert weder das gemeldete Druckergebnis noch den Spulenbestand.

**Auswertung** vergleicht beendete Aufträge mit bekanntem Ergebnis. Laufende und ungeklärte Drucke sind separat ausgewiesen.

## Einen Versuch dokumentieren

1. Wähle im Tagebuch **Bewerten** oder in den Auftragsdetails **Eintrag anlegen**.
2. Vergib bei Bedarf ein bis fünf Sterne und beurteile die Nutzbarkeit. Ein technisch abgeschlossener Druck kann trotzdem Nacharbeit benötigen oder Ausschuss sein.
3. Wähle bei Auffälligkeiten einen Hauptgrund und die Phase, in der du das Problem bemerkt hast. Mit einem Hauptgrund pro Druck bleiben die Häufigkeiten nachvollziehbar.
4. Halte in **Beobachtung** fest, was du siehst. Unter **Beim nächsten Versuch** kannst du eine Änderung für den nächsten Test festlegen. Bis zu acht durch Kommas getrennte Stichwörter helfen später bei der Suche.
5. Trage bei Bedarf die verworfene Menge in Gramm und die Zeit für Nacharbeit in Minuten ein. Eine Null ist eine ausdrückliche Angabe. Leere Felder bleiben unbekannt. Die Ausschussmenge wird nicht zusätzlich vom Filamentbestand abgezogen.
6. **Speichern und weiter** öffnet den nächsten beendeten Druck ohne Eintrag in der ausgewählten Liste. Beim Bearbeiten kannst du einen einzelnen Tagebucheintrag auch entfernen. Auftrag, Auftragsnotiz und Filamentbuchungen bleiben dabei erhalten.

Beim manuellen Erfassen eines Drucks kannst du das Tagebuch anschließend direkt öffnen. Eine Abbuchung erfolgt in diesem Fall nur, wenn du beim Erfassen eine Spule und einen Verbrauch gewählt hast. Unbekannte Druckzeiten oder Mengen kannst du auf null belassen. In den Auswertungen bleiben sie dann ohne Angabe.

## Zwei Versuche vergleichen

Öffne den späteren Druck und wähle **Vergleichsdruck → Verknüpfen**. Suche nach einem früheren Auftrag oder dessen Drucker. Ein gleichlautender Dateiname erzeugt keine automatische Verknüpfung.

**Mit früherem Versuch vergleichen** zeigt beide Einträge nebeneinander. In der Auswertung steht bei verknüpften Versuchen die Differenz zum früheren Druck. Ein positiver Zeitwert bedeutet längere Druckdauer, ein negativer Materialwert weniger Filament. Für die Sterne müssen beide Drucke beurteilt sein. Für den Grammvergleich brauchen beide eine vollständige Materialzuordnung. Fehlende Werte erscheinen als Strich.

Für gezielte Versuche eignen sich dasselbe Bauteil und dieselbe Ausrichtung mit jeweils einer dokumentierten Änderung. Der frühere Vergleichsdruck darf auch vor dem ausgewählten Zeitraum liegen. Es zählt der Beginn des Folgedrucks.

## Was die Zahlen bedeuten

| Wert | Berechnung |
| --- | --- |
| Abschlussquote | Fertige Drucke geteilt durch alle beendeten Drucke mit Ergebnis. Fehlgeschlagene, abgebrochene und unvollständige Drucke zählen als nicht fertig. |
| Druckqualität | Durchschnitt der tatsächlich vergebenen Sterne. Fehlende Bewertungen senken den Durchschnitt nicht. |
| Nutzbarkeit | Separate Beurteilung als direkt nutzbar, Nacharbeit oder Ausschuss. Unbeurteilte Teile bleiben getrennt. |
| Druckdauer | Summe der bekannten Druckzeiten. Der Median je Druck ist der mittlere Wert der sortierten Zeiten. |
| Zeitabweichung | Median der prozentualen Abweichung zur zugeordneten Druckdatei bei fertigen Drucken mit bekannten Zeiten und ohne vermerkte Pause. |
| Zugeordnetes Filament | Live erfasste und manuell zugeordnete Mengen. Dateischätzungen, offene Längen und Stornos sind darin nicht enthalten. |
| Materialkosten | Gespeicherte Kosten der zugeordneten Mengen. Strom, Maschinenzeit und offene Preisangaben bleiben separat. |
| Verworfenes Filament | Summe deiner Mengenangaben im Tagebuch. Aus einem Fehldruck wird keine pauschale Ausschussmenge abgeleitet. |
| Nacharbeit | Summe deiner Minutenangaben. Diese Zeit verändert die vom Gerät gemeldete Druckdauer nicht. |

Die Auswertung nach **Drucker**, **Material** oder **Druckprofil** zählt jeden Auftrag genau einmal. Eine Zeile öffnet die zugehörigen Aufträge und den Vergleich zur Vorperiode.

Ein vollständig zugeordneter Druck mit PLA und PETG steht bei den Materialgruppen einmal unter der Kombination **PETG + PLA**. In der separaten Anzeige **Verbrauch nach Material** fließen die jeweiligen Gramm in PLA und PETG ein. Zwei Farben desselben Materialtyps bilden eine Materialgruppe. Für die historische Zuordnung sind die beim Verbrauch gespeicherten Materialdaten entscheidend. Ältere Buchungen ohne diese Daten werden separat ausgewiesen. Für den Profilvergleich ist eine eindeutig zugeordnete Druckdatei erforderlich.

Bei einem festen Zeitraum umfasst die Vorperiode ebenso viele lokale Kalendertage unmittelbar davor. Wenn heute enthalten ist, endet der Vergleich jeweils zur selben Uhrzeit. Die Differenz zweier Abschlussquoten wird in Prozentpunkten angezeigt. Bei **Gesamt** gibt es keine Vorperiode.

## Entwicklungen erkennen

Unter **Auswertung → Entwicklung** wechselst du zwischen Abschlussquote, Qualität, Zahl der nicht fertigen Drucke, Druckdauer und zugeordnetem Filament. Das Diagramm berücksichtigt die gewählten Drucker- und Materialfilter. Jeder Druck gehört zu genau einem Abschnitt. Bei einem Druck über Mitternacht zählt der Tag des Beginns.

- Bis 31 Tage wird jeder Kalendertag gezeigt. Bis 168 Tage fasst ein Balken jeweils sieben Tage ab dem ersten gewählten Tag zusammen. Längere Zeiträume zeigen Monate oder mehrere Monate je Balken.
- Ein grauer Punkt zeigt eine Lücke, etwa einen Tag ohne Qualitätsbewertungen. Ein farbiger Strich auf der Grundlinie zeigt einen bekannten Nullwert, etwa keinen abgebrochenen Druck an einem Tag mit abgeschlossenen Aufträgen.
- Halte den Mauszeiger über einen Balken, um Zeitraum, Wert und Zahl der zugrunde liegenden Drucke zu sehen. Ein Klick öffnet diese Aufträge mit den Kennzahlen des Abschnitts und seiner Vorperiode. Prüfe bei Vergleichen den ersten und letzten Balken. Beide können kürzere Zeitabschnitte umfassen.

**Häufige Hinweise** zeigt ausschließlich von dir gewählte Hauptgründe. Die Vorschläge unter **Nächste Schritte** orientieren sich an diesen Einträgen, offenen Zuordnungen oder wiederholten Zeitabweichungen. Unterschiedliche Bauteile, Prozessprofile und kleine Stichproben können einen Vergleich stark beeinflussen.

## CSV und Datenpflege

- Im **Tagebuch** exportiert **Auswahl als CSV** einzelne Drucke mit Beurteilungen, Anmerkungen und Mengen. Die Zeitstempel im Export sind als UTC gekennzeichnet.
- In der **Auswertung** enthält die CSV eine Zeile je ausgewählter Vergleichsgruppe, unter anderem mit Fallzahlen, Sekunden, Gramm, offenen Millimetern, Kosten und den bekannten Vorperiodenwerten.
- Über das Downloadsymbol bei **Entwicklung** exportierst du alle Kennzahlen der Zeitreihe mit einer Zeile pro Abschnitt. Der Export enthält auch Abschnitte ohne Aufträge. Felder ohne Daten bleiben leer.
- Im Reiter **Aufträge** kann der Gesamtverbrauch auch eine Schätzung für nicht zugeordnete Länge enthalten. Die Betriebskosten dort berücksichtigen die hinterlegten Kostensätze. Diese Angaben können deshalb von den reinen Materialkosten der Auswertung abweichen.

Die [Anleitung zum Filamentlager](LAGER.md) beschreibt den Materialplan, die Einzelbuchungen und die Inventur.

# Reicht die Spule?

Öffne nach **Platte slicen** in der Vorschau **Reicht die Spule?**. Bei mehreren Farben siehst du jede verwendete Spule getrennt. Wähle eine Karte und bewege den Regler unter der Kurve. Du siehst nach jeder Schicht die verbrauchte und die voraussichtlich übrige Menge. Ein negativer Saldo zeigt, wie viel Material fehlen würde.

* Mit einer verbundenen Spule beginnt die Rechnung bei der hinterlegten Restmenge. Verwenden zwei Plätze dieselbe Spule, zählt ihr Bedarf zusammen.
* Ohne Zuordnung kannst du eine Restmenge eingeben. Ziehe bei einer gewogenen Rolle zuerst das Leergewicht des Spulenkörpers ab.
* Der Test mit anderen Mengen ändert weder den Lagerbestand noch die Spulenzuordnung. Beim Schließen gehen die Testwerte verloren.
* Die Reserve ist ein Aufschlag auf den Bedarf. Für einen Druck mit 80 g und 10 % Reserve planen wir 88 g ein. Die Anzeige zeigt getrennt, wann der Sicherheitspuffer unterschritten und wann die Spule rechnerisch leer würde.
* **Schicht zeigen** springt zur gewählten Schicht. Mit dem CSV-Export erhältst du pro Schicht mit Materialeinsatz die Zeit, Höhe, Einzelmenge, Summe und den Saldo für die gewählte Karte.

## Ein Beispiel zum Nachvollziehen

1. Wähle den Anycubic Kobra 2 Pro mit 0,4-mm-Düse und dem 0,16-mm-Optimal-Profil. Lade das Beispiel **Zahnrad** mit den Vorgabewerten und slice die Platte.
2. Trage 4,2 g und 10 % Reserve ein. Im Test mit dem mitgelieferten PLA-Profil ergaben sich 49 Schichten und 7,39 g Bedarf. Mit Puffer wäre ein Wechsel vor Schicht 30 sinnvoll. Ohne Puffer reicht die Testmenge bis vor Schicht 34.
3. Über **Aktion vor Schicht 30** öffnest du den Dialog zur Planung. Wähle eine unterstützte Aktion, übernimm sie bewusst und kontrolliere das neue Ergebnis in der Vorschau. Die konkrete Umsetzung hängt von Drucker, Profil und Firmware ab. Ein automatischer Folgespulenwechsel im Gerät ist eine eigene Funktion.
4. Eine externe Druckdatei bleibt unverändert. Im Spiralmodus, bei gekoppelten Köpfen, bei nicht eindeutigen Höhen und bei einer bereits vorhandenen Aktion an derselben Stelle ist der direkte Vorschlag gesperrt. Geht die Rolle schon in der ersten Schicht zur Neige, lege vorher eine andere ein.

## Warum es eine Schätzung bleibt

Kite wertet die positiven Vorschübe nach Ausgleich der Rückzüge je Schicht und Filament aus. Dazu gehören die im Druckprogramm erkennbaren Spülbewegungen. Die Verteilung wird pro Filament auf die ausgewiesene Gesamtmasse abgestimmt. Fehlt diese, berechnet Kite eine Näherung aus Länge, Durchmesser und Dichte. Nicht zuordenbare Restmengen bekommen keine scheinbar genaue Schichtangabe.

Der reale Verbrauch hängt auch von Startsequenzen, versteckten Maschinenmakros, Spülvorgängen, der Filamentstärke und der tatsächlichen Restmenge ab. Zeiten sind Näherungen. Prüfe Restgewicht, Reserve und Firmware vor dem Druck. Der Dialog sendet keine Befehle und löst keine Lagerbuchung aus.

## Restrollen kombinieren

Sobald die Vorschau für genau ein Filament vorliegt, wähle **Restrollen kombinieren** im Dialog **Reicht die Spule?**. Du kannst die Funktion in der Vorschau auch über **Strg+K** suchen. Ein Wechsel erfolgt von Hand, jeweils zwischen zwei Schichten. Prüfe vorab, ob sich das Filament bei einer Pause an deinem Gerät wechseln lässt.

1. Wähle eine Rolle aus dem Bestand oder gib eine eigene Testmenge ein. Bis zu acht Rollen sind möglich. Die kleine Farbfläche ändert bei eigenen Rollen die Vorschaufarbe.
2. Gleiche Kunststoff, Durchmesser, Dichte und die Eignung für das gewählte Druckprofil ab. Aus dem Bestand erscheinen nur passende Rollen mit Restmenge. Archivierte und anderweitig zugeordnete Rollen entfallen. Materialzusätze, Drucktemperatur und Haftung musst du selbst beurteilen.
3. Lege eine Reserve in Prozent und bei Bedarf **Extra je Wechsel in g** fest. Dieser Zuschlag gilt für jede weitere Rolle, etwa für Material beim Einfädeln. Der tatsächliche Aufwand hängt vom Gerät ab.
4. **Möglichst wenige Wechsel** prüft unterschiedliche Reihenfolgen. Kite versucht zuerst, möglichst viele ganze Schichten zu drucken. Bei gleicher Reichweite gewinnt die Lösung mit weniger Wechseln, danach die mit der kleinsten Summe geladener Restmengen. Über die Pfeile legst du die Reihenfolge selbst fest. **Mit der obersten Rolle beginnen** bindet die erste Rolle.
5. Die 3D-Ansicht färbt die Bahnen nach dem Plan. Ziehe den Regler oder klicke einen Abschnitt an. Grau markiert ungedeckte Schichten. Falls eine Schicht für alle verbleibenden Rollen zu viel Material benötigt, zeigt Kite, wie viel eine zusätzliche Rolle für den offenen Teil enthalten müsste.
6. Über **CSV** speicherst du den Plan mit Rollennamen, Wechselhöhen, Gewichten und geschätzten Zeiten. Wartezeiten an der Maschine sind unbekannt. Die Datei enthält die gewählten Namen. Prüfe sie vor einer Weitergabe.

**Pausen testen** berechnet eine Kopie mit den vorgesehenen Pausen und vergleicht den neuen G-Code mit der ersten Berechnung. Anzahl, Schichten, Höhen und Verbrauch müssen passen. Der Pausenbefehl muss vor dem ersten erkannten Materialauftrag der jeweiligen Schicht stehen. Bei fehlender Unterstützung bleibt der Plan als Orientierung verfügbar. Für externe Druckdateien, Spiralmodus, objektweisen Druck, Kalibrierungen und Platten mit vorhandenen Aktionen gibt es keine Pausenkopie.

Erst nach erfolgreichem Test und deiner Bestätigung legt **Kopie anlegen** die neue Platte an. Der Wechselplan steht in ihrer Notiz. Das Original bleibt erhalten. Slice die Kopie erneut und kontrolliere die Pausen in der Vorschau. Die Farben im Plan veranschaulichen den Handwechsel. Es gibt keine automatische Ansteuerung eines Wechslers oder Änderung der Temperatur.

## Beispiel mit drei Restrollen

Beim Zahnrad auf dem Kobra 2 Pro aus dem Beispiel oben kannst du **dreimal 3,2 g**, **10 %** Reserve und **0,25 g** pro Wechsel ausprobieren. Der Test mit den mitgelieferten Profilen plant Pausen vor Schicht 20 und 44. Das entspricht Z 3,28 und 7,12 mm. Beide M600-Befehle wurden im G-Code erkannt. Die Testmengen sind ein Rechenbeispiel. Die wirklich benötigte Länge beim Einlegen einer Spule kann deutlich abweichen.

Der Plan verändert keine Bestände. Falls die Live-Erfassung läuft, gilt jeweils die am Drucker zugeordnete Spule. Prüfe diese Zuordnung bei jedem Wechsel und gleiche das Restgewicht hinterher unter [Filament](LAGER.md) ab.

## Mehrfarbiger Testkörper

Über **Strg+K → Kite-Anhänger einfügen** bekommst du eine Grundplatte mit Öse und drei erhabenen Feldern. Richte vorher die gewünschten Filamentplätze ein. Die Felder nutzen bis zu vier Plätze, mit einem Platz wird alles einfarbig. Prüfe den Platz für den Spülturm und den Mehrverbrauch, besonders auf Systemen, die das Spülmaterial auf die Platte drucken. Das Modell hat eine Höhe von 3,6 mm. Die vier Teile gehören zu einer Gruppe.

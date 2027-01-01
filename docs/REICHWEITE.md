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

## Warum die Pausenprüfung je Drucker anders ausfällt

Kite liest den Pausenbefehl aus der gewählten Druckervorlage und prüft seine Position im neu erzeugten G-Code. Das belegt, welchen Befehl die Datei enthält. Wie deine Firmware die Pause ausführt und wie der Druck wieder anläuft, lässt sich erst am konkreten Gerät beobachten. Prüfe das mit einem kleinen beaufsichtigten Versuch, bevor du eine lange Platte mit mehreren Wechseln planst.

- **M226** gilt im Test nur für passende RepRapFirmware-Profile als Pause. Unter Marlin steht derselbe Befehl für das Warten auf ein Signal. [Duet3D](https://docs.duet3d.com/User_manual/Reference/Gcodes/M226) · [Marlin](https://marlinfw.org/docs/gcode/M226.html)
- **M2000** berücksichtigt Kite nur für passende Raise3D-Profile. [RaiseTouch](https://support.raise3d.com/ideaMaker/5-1-3-12-other-15-1390.html)
- **M400 U1** zählt im Wechseltest nur bei Bambu-Profilen mit dieser Vorgabe. Ein normales M400 kann auch das Ende der aktuellen Bewegungen abwarten. [Bambu-Druckervorlage](https://github.com/bambulab/BambuStudio/blob/master/resources/profiles/BBL/machine/fdm_bbl_3dp_001_common.json) · [Marlin](https://marlinfw.org/docs/gcode/M400.html)
- Beim Centauri 2, Centauri Carbon und Centauri Carbon 2 sperrt die Prüfung für CANVAS einen manuellen **M600** in der Pausenkopie. Du kannst die benötigten Mengen im Plan ansehen.
- Fehlt ein eindeutiger Befehl, bleibt die Planung verfügbar. Kite setzt keinen selbst gewählten Ersatz in die Datei ein. Das gilt auch für mehrteilige Makros, deren Wirkung die Prüfung nicht sicher erkennen kann.

Im Windows-Test der 479 aktivierten 0,4-mm-Serienprofile enthielt die neu berechnete Datei in 406 Fällen die Pausen an den vorgesehenen Stellen. Für 73 Profile blieb der Versuch ohne bestätigte Pausenkopie. Der Test umfasste PAUSE, M601, M25, M600, M0, M400 U1, M2000 und M226.

## Beispiel mit drei Restrollen

Beim Zahnrad auf dem Kobra 2 Pro aus dem Beispiel oben kannst du **dreimal 3,2 g**, **10 %** Reserve und **0,25 g** pro Wechsel ausprobieren. Der Test mit den mitgelieferten Profilen plant Pausen vor Schicht 20 und 44. Das entspricht Z 3,28 und 7,12 mm. Beide M600-Befehle wurden im G-Code erkannt. Die Testmengen sind ein Rechenbeispiel. Die wirklich benötigte Länge beim Einlegen einer Spule kann deutlich abweichen.

## Die verwendeten Restrollen im Verlauf erfassen

Planen, Slicen und Kopieren verändern den Bestand nicht. Wenn du einen lokal gespeicherten Wechselplan für den späteren Druck behalten möchtest, gehe folgendermaßen vor.

1. Wähle im Restrollenfenster möglichst die echten Spulen aus dem Lager. Du kannst auch mit Testmengen rechnen und die Spulen bei der späteren Buchung zuordnen.
2. Prüfe die Pausen und erstelle eine Kopie. Slice diese Kopie im selben geöffneten Projekt. Kite vergleicht dabei den Prozess, die Schichten, den Materialverlauf und alle Pausen erneut mit der ersten Berechnung.
3. Über **Restrollen · Abschnitte sichern** in der Vorschau öffnest du die Kopie auf Datenträger. Ein Zielordner genügt auch für einen lokalen Test. Nach dem Kopieren und Prüfen steht der Plan bei **Verlauf → Offline-Aufträge** im Kopierbeleg. Ein gewöhnlicher Projekt- oder G-Code-Export erzeugt keinen solchen Beleg.
4. Nach dem tatsächlichen Druck wählst du **Druck erfassen**, trägst Ergebnis, Beginn und Dauer ein und wählst **Restrollen eintragen**. Die farbigen Nummern bezeichnen Abschnitte des Drucks. Alle Rollen laufen nacheinander durch denselben Filamentplatz.
5. Trage für jede Rolle den Verbrauch in Gramm oder Metern ein. Alternativ kannst du die Bruttogewichte vor und nach dem Druck eingeben. Bei einem abgebrochenen Druck kannst du unbenutzte Rollen auslassen. Für vollständig abgeschlossene Drucke ist zusätzlich eine Schätzung je Abschnitt möglich.
6. Über **Buchung prüfen** siehst du die einzelnen Mengen, Kosten und neuen Restbestände. Die Reserve wird nie abgebucht. **Einlegeverlust mitschätzen** zählt den eingestellten Zusatz nur bei geschätzten Abschnitten ab der zweiten Rolle. Eigene Messwerte enthalten bereits die tatsächlich verbrauchte Menge.
7. Bestätige erst nach der Prüfung. Geschätzte und gemessene Mengen bleiben im Beleg unterscheidbar. Eine einzelne falsche Buchung kannst du bei der betroffenen Spule im [Filamentlager](LAGER.md) zurücknehmen.

**Bei Netzwerkübertragung** kann der lokale Übertragungsbeleg zu einem auf demselben Gerät beobachteten Druck passen. Öffne den abgeschlossenen Auftrag im Verlauf und wähle **Restrollen erfassen**. Bei einem eindeutig zugeordneten Wechselplan ergänzt Kite den vorhandenen Auftrag. Die vom Gerät gemeldete Gesamtlänge bleibt für den Vergleich erhalten. Beim Zuordnen musst du die Datei und die tatsächlich verwendeten Rollen bestätigen. Ein Dateiname allein belegt den Inhalt der gedruckten Datei nicht.

**Wenn die Zuordnung fehlt** können ein anderes Projekt, eine geänderte Platte, erneutes Öffnen, abweichende Materialdaten oder gleichnamige Übertragungen die Ursache sein. Die private Verknüpfung zwischen Entwurf und Spulen lebt nur bis zum Schließen des Projekts. Ein bereits gespeicherter Kopier- oder Übertragungsbeleg bleibt im lokalen Verlauf. Die geteilte 3MF enthält keine Lagerkennungen aus dem Wechselplan. Prüfe bei einem abweichenden Druck, importierten Dateien und fremden Übertragungen zuerst vorhandene Live-Buchungen. Fehlende Mengen kannst du anhand deiner Messungen einzeln ergänzen.

## Mehrfarbiger Testkörper

Über **Strg+K → Kite-Anhänger einfügen** bekommst du eine Grundplatte mit Öse und drei erhabenen Feldern. Richte vorher die gewünschten Filamentplätze ein. Die Felder nutzen bis zu vier Plätze, mit einem Platz wird alles einfarbig. Prüfe den Platz für den Spülturm und den Mehrverbrauch, besonders auf Systemen, die das Spülmaterial auf die Platte drucken. Das Modell hat eine Höhe von 3,6 mm. Die vier Teile gehören zu einer Gruppe.

# Über einen Datenträger drucken

## Drucker einrichten

Wähle unter **Drucker → Drucker hinzufügen** die Verbindung **USB oder Speicherkarte**. Gib dem Gerät einen eindeutigen Namen. Wähle die Vorlage mit der richtigen Düse und gegebenenfalls deine gespeicherte Maschinenvariante. Stelle so viele Filamentplätze ein, wie tatsächlich angeschlossen sind. Eine Maschine mit einer Farbe bekommt einen Platz.

Das funktioniert auch mit mehreren Druckern desselben Modells. Die Maschine braucht für den Druck per Datei keine IP-Adresse. Das Profil legt fest, welche Druckbahnen entstehen. Jeder gespeicherte Drucker hat seine eigene Platzbelegung.

Bei einem [Anycubic Kobra 2 Pro](ANYCUBIC.md) mit 0,4-mm-Düse kannst du links in der Vorbereitung **Einrichten** öffnen. Angaben zu Firmware, Bett, Düse und Startbewegungen vor dem ersten Druck mit deiner Maschine abgleichen.

## Rollen zuordnen

1. Klicke in der Druckeransicht auf einen Platz. Wähle eine vorhandene Spule oder lege eine neue an. Die Zuordnung gilt, bis du sie änderst.
2. **Ins Projekt übernehmen** bietet passende Materialprofile an. Kontrolliere Farbe, Materialart, Durchmesser und die tatsächlich eingelegte Rolle. Das Übernehmen behält die Platznummer bei und setzt den Preis und die Dichte der registrierten Spule ein. Bei unverändertem Filamentprofil bleiben dessen Anpassungen erhalten.
3. Überspringe einen Platz mit **Nicht ändern**. Fehlen im Projekt Plätze vor einer höheren Nummer, legt die App die dazwischenliegenden Plätze mit dem Standardmaterial an. Verwende für unbestückte Plätze keine Druckbahnen. Vergleiche bei mehreren Farben die Spülmatrix, die Reihenfolge der Zuführungen und den Platz für den Turm.
4. Slice die Platte. Kontrolliere die erste Schicht, die Startsequenz, die Materialwechsel und die Bewegungen am Rand.

## Dateien schreiben und prüfen

- **Datenträger** in der Vorschau, **Strg+Umschalt+E** oder **⌘+⇧+E** öffnet die Ausgabe. Wähle im Plattenplan mehrere berechnete Platten, um sie in Druckreihenfolge auszugeben. Auch vorgemerkte Aufträge haben eine USB-Schaltfläche.
- Wähle einen lokalen Ordner, möglichst direkt auf dem USB-Stick oder der Karte. Die App prüft die für die Dateien und die temporäre Kopie benötigte Kapazität. Für den Kobra 2 Pro empfiehlt sich ein flacher Ordner mit G-Code. Beschränkungen für Formatierung, Kapazität, Dateinamen und Verzeichnisse hängen vom Gerät ab.
- Die Dateinamen beginnen mit der laufenden Nummer, etwa `01Zahnrad5896.gcode`. Umlaute werden umgeschrieben. Ein Kurzname gilt für die ganze Auswahl. Vor der Endung stehen vier Zeichen aus der Prüfsumme. Sie erleichtern das Wiederfinden der Datei. Bei Namenskonflikten folgen Zusätze wie `V1`. Vorhandene Dateien bleiben erhalten.
- **G-Code** enthält die Druckbewegungen. Ein **Druckpaket** mit der Endung `.gcode.3mf` ist wählbar, wenn die ausgewählten Platten und das Profil es unterstützen. Für Anycubic erzeugt die Datenträgerfunktion `.gcode`. Ein normales 3MF-Projekt bleibt zum Bearbeiten auf deinem Rechner.
- Bei passender Maschinenvariante kannst du die **Spulen abgleichen**. Wenn mehrere gleichartige Drucker vorhanden sind, prüfe die Auswahl. Die App addiert den Bedarf für alle ausgewählten Platten. Bei Kopier- und Spiegelprofilen mit zwei Köpfen prüft sie auch die zweite Spule des Projekts. Warnungen zu Menge, Material oder Farbe beziehen sich auf die gespeicherten Zuordnungen. Diese Angaben musst du vor dem Druck anhand der eingelegten Rollen kontrollieren.
- Nach **Kopieren und prüfen** liest die App jede Zieldatei vollständig zurück und vergleicht Länge und SHA-256 mit der berechneten Datei. Die vollständige Prüfsumme steht im Ergebnis. Bei einem Abbruch bleiben bereits geprüfte Dateien erhalten. Eine erneute Auswahl kann die ausstehenden Platten kopieren.
- Lass das Medium während der Übertragung angeschlossen. Nutze anschließend die Auswurffunktion deines Betriebssystems. Über **Noch einmal prüfen** oder später beim [Offline-Auftrag](OFFLINE.md) kannst du die Datei auch nach dem erneuten Anschließen mit dem Beleg vergleichen.

Eine bestandene Prüfung bestätigt die kopierten Bytes. Ob der Drucker das Medium liest, die Firmware den G-Code unterstützt und die Maschine sicher eingerichtet ist, musst du am Gerät prüfen. Beim Kopieren werden weder ein Druck gestartet noch Spulen belastet. Trage tatsächliche Drucke oder Fehlschläge anschließend unter **Offline-Aufträge** ein. Dort lassen sich vorhandene Einträge im Verlauf verwenden.

## Unabhängige Kamera

**Separate Kamera einrichten** öffnet die Geräteeinstellungen. Aktiviere **Kamera anzeigen** und gib die private IPv4-Adresse der Kamera im eigenen Netzwerk, den HTTP-Port und den Kamerapfad mit führendem Schrägstrich ein. Die App unterstützt MJPEG sowie regelmäßig geladene Einzelbilder im JPEG- oder PNG-Format. Wähle bei Einzelbildern ein passendes Intervall. Verwende nur eine dafür eingerichtete Quelle im vertrauenswürdigen lokalen Netz. Gib keine Zugangsdaten im Pfad ein.

Der Bildabruf läuft getrennt vom Drucker. Ein vorhandenes Kamerabild erlaubt die Sichtprüfung und lokale Aufnahmen. Temperaturen, Druckfortschritt und Filamentwechsel werden aus dem Bild nicht ermittelt. Es gibt über diese Verbindung keine Fernsteuerung und keine automatische Materialbuchung. Ohne aktivierte Kamera öffnet die Einrichtung für diesen Drucker keine Netzwerkverbindung.

## Technische Prüfung

`node --test test/media.test.cjs test/station.test.cjs` prüft die Datenträgerausgabe, belegte Namen, unterbrochene Kopien, die Dateiprüfung, Geräte ohne Netzwerk, die Platzzuteilung und einen simulierten privaten Bildabruf. Die Dateitests verwenden temporäre Ordner, einschließlich eines simulierten Dateisystems ohne Hardlinks. Tests mit einem echten Drucker und dessen Speichermedium bleiben zusätzlich nötig.

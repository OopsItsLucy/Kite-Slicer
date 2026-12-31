# Gespeicherte Druckdateien ansehen

Der Befehl **Drucker → Dateien** öffnet den Speicher des ausgewählten Geräts. In der Befehlssuche heißt er **Druckerspeicher und Dateien**. Voraussetzung ist eine eingerichtete, erreichbare lokale Verbindung.

## Was du sehen kannst

- Suche nach Dateinamen, Ordner, Werkstoff oder eingetragenem HEX-Farbwert. Über das Auswahlfeld kannst du unter anderem mehrfarbige Aufträge oder Dateien mit gleichnamigen Einträgen im Verlauf finden.
- Sortiere nach Zeitstempel, Name, Dateigröße, Filamentbedarf oder geplanter Dauer. Werte hängen von den Angaben der Firmware ab. Suche und Filter berücksichtigen aktuell geladene Informationen. Manche Geräte liefern Materialangaben erst, wenn du eine Datei auswählst.
- Wähle eine Datei aus. Die rechte Seite zeigt die verfügbaren Details und Verweise zum Druckverlauf. Ein gleicher Dateiname auf demselben Gerät ist ein Hinweis. Die Datei kann zwischenzeitlich ersetzt worden sein.
- **Bedarf je Farbe lesen** überträgt die ausgewählte G-Code-Datei in den Arbeitsspeicher. Die App wertet Werkzeugwechsel, Extrusionswege und die im G-Code enthaltenen Materialwerte aus. Bei fehlenden Angaben sind Mengen Schätzungen. Makros, deren Bewegungen erst die Firmware erzeugt, können den tatsächlichen Verbrauch verändern.
- **Schichten ansehen** lädt die Bewegungen in die Vorschau. Die angezeigte Druckfläche stammt aus dem aktiven Profil. Bei einem 3MF-Paket kannst du abhängig vom Inhalt die Geometrie oder gespeicherte Bahnen zur Ansicht öffnen. Bei einem Projektimport gelten die üblichen Rückfragen.

## Farben und Rollen

Wenn der Drucker eine mehrfarbige Zuführung meldet, stehen neben den Farbplätzen der Datei die zuletzt gespeicherte Zuordnung und eine Empfehlung anhand der heute eingelegten Spulen. Bei fehlender eindeutiger Zuordnung steht dort **Unbekannt**. Der Farbvergleich basiert auf den nominalen RGB-Werten in OKLab. Er berücksichtigt weder Lichtdurchlässigkeit noch Glanz oder Chargenabweichungen.

Ein bestätigter Lagerplatz erlaubt zusätzlich einen Vergleich des Bedarfs mit dem aktuellen Rest. Die Reserve stammt aus der Kalkulation. Die Software kann zwei gleichfarbige Rollen ohne individuelle Kennung nicht zuverlässig unterscheiden. Bestätige eine gewechselte Rolle deshalb selbst im Lager. **Das Lesen bucht kein Material, ändert keine Belegung und startet keinen Druck.**

## Technischer Rahmen

| Verbindung | Daten und Grenzen |
| --- | --- |
| Creality LAN | Dateiliste über die lokale Geräteverbindung, verfügbare Vorschaubilder und Metadaten, gespeicherte Werkzeugzuordnung bei unterstützter Firmware. Mit einer K1-CFS-Konfiguration im lokalen Netz lesend geprüft. |
| [Moonraker](https://moonraker.readthedocs.io/en/stable/external_api/file_manager/) | Liste im G-Code-Verzeichnis, Details und Vorschaubilder auf Anfrage. |
| [OctoPrint](https://docs.octoprint.org/en/1.11.8/api/files.html) | Lokale Dateien einschließlich Unterordner, Zeit und Filament aus der verfügbaren G-Code-Analyse. |
| [PrusaLink v1](https://github.com/prusa3d/Prusa-Link-Web/blob/master/spec/openapi.yaml) | Laufwerke und Ordner, gemeldete Metadaten, Vorschau und Zugriff auf Text-G-Code bei vorhandenen Verweisen. Binäre Formate können als Einträge erscheinen. |

Die drei HTTP-Adapter wurden mit kontrollierten Beispieldaten getestet. Die Verfügbarkeit einzelner Funktionen hängt von Firmware, Zugriffsrechten und dem jeweiligen Dateiformat ab. Im lokalen Netz ist die Übertragung unverschlüsselt. Verwende nur vertrauenswürdige Geräte und Netze.

Pro Ansicht sind bis zu 7.500 Einträge vorgesehen. Die App öffnet einzelne Dateien bis 150 MiB und Vorschaubilder bis 2 MiB. Der Bewegungsparser hat eine zusätzliche Obergrenze für die Zahl der Segmente. Sehr große Dateien, unbekannte Formate und mehrdeutige Pfade können ausgelassen oder abgewiesen werden. Vorschaubilder werden bei Bedarf gelesen. Beim Wechsel der Verbindung werden die internen Dateikennungen ungültig. Eine eigene dauerhafte Kopie entsteht durch bewusstes Speichern.

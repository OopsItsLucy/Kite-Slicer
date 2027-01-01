# Direkt drucken

**Kite Slicer 0.22.3** · [English instructions](#print-over-lan)

Wähle die Verbindung, die auf deinem Drucker oder Druckserver tatsächlich eingerichtet ist. Das [Druckerprofil](PRINTERS.md) legt fest, wie Kite das Modell slict. Für den Start braucht Kite zusätzlich eine erreichbare Gegenstelle mit passenden Rechten. Die folgenden Verbindungen sind in Kite implementiert. Die Tests verwenden simulierte Geräte. Die Firmware deines Druckers kann einzelne Funktionen einschränken.

## Den ersten Auftrag senden

1. Wähle **Drucker → Drucker hinzufügen** oder öffne **Verbindung bearbeiten** am vorhandenen Drucker. Kontrolliere Modell, Düse und lokale Adresse. Nutze ein vertrauenswürdiges Heimnetz. Einige Geräte nutzen unverschlüsseltes HTTP.
2. Richte die passende Verbindung aus der Tabelle ein. Stimmen Name, Modell, Seriennummer oder ein angezeigter Zertifikatabdruck nicht mit dem erwarteten Gerät überein, brich die Kopplung ab. Verwende keine fremden Zugangsdaten.
3. Slice ein kleines Modell mit derselben Druckervorlage. Prüfe die Vorschau. **Nur übertragen** legt eine Datei ab. Du startest sie am Gerät. Für den direkten Start wähle **Druck starten** auf der Startseite oder in der Vorschau.
4. Überprüfe das Ziel und die Filamentplätze. Ist ein vorheriger Druck gerade fertig geworden, wähle **Status prüfen**. Kite liest den letzten aktuellen Gerätestatus und baut die Auswahl neu auf. Prüfe Material und Farben erneut.
5. Räume die Bauplatte frei und prüfe Düse, Material und Bewegungsraum direkt am Gerät. Bestätige erst dann den Start. Bleibe beim ersten Test am Drucker. Falls die Bestätigung ausbleibt, kontrolliere das Bedienfeld und den laufenden Auftrag, bevor du es erneut versuchst.

## Verbindungen und Grenzen

| Verbindung | Modelle und Einrichtung | Was Kite senden kann |
| --- | --- | --- |
| Creality LAN | K1, K1C, K1 Max, K1 SE einschließlich passender CFS-C-Varianten. K2, K2 Plus, K2 Pro, K2 SE, Hi, Ender-3 V3, V3 KE, V3 Plus, Ender-5 Max, CR-10 SE und SPARKX i7. | G-Code und Start mit kompatibler lokaler Geräteverbindung. Kite vergleicht Druckermodell und Datei. Beim CFS jeden belegten Platz prüfen. |
| Anycubic · LAN | Kobra 3, 3 V2, 3 Max, 3 Max V2, 4, S1, S1 Max und X. LAN-Modus aktivieren und im Dialog koppeln. | G-Code und Start, sofern das Gerät lokale Datei- und Steuerungszugriffe zulässt. ACE mit eindeutig gemeldeten Standardplätzen. Bei gesperrter Steuerung **Nur übertragen und am Drucker starten** wählen, sofern die Dateiablage erlaubt ist. |
| Bambu Lab · LAN | A1, A1 mini, A2L, H2S, P1P, P1S, P2S, X1, X1 Carbon und X1E. Seriennummer und LAN-Code eintragen. **Dateiübertragung und Druckstart über LAN einrichten** aktivieren. Beide Zertifikate prüfen. | Druckpaket und Start bei freigegebenen lokalen Befehlen. In den Einstellungen **Druckpakete vorbereiten** aktivieren und neu slicen. AMS-Plätze abgleichen. Je nach Firmware sind zusätzliche Freigaben nötig. |
| Bambu Lab mit mehreren Düsen | H2C, H2D, H2D Pro und X2D. Die Dateiverbindung wie oben einrichten. | Druckpakete übertragen, sofern die lokale Dateiablage verfügbar ist. Düsenzuordnung prüfen und am Gerät starten. |
| Klipper · Moonraker, OctoPrint oder PrusaLink | Passenden Dienst, Druckervorlage, Port und gegebenenfalls Zugangsdaten einrichten. Die Verbindung muss zu diesem Drucker gehören. | G-Code und Start bei kompatibler Datei-, Status- und Startschnittstelle. Auch mit weiteren Profilen nutzbar, wenn ein passender Druckserver vorhanden ist. |
| [Duet und DSF](DUET-LAN.md) | Passende unveränderte FFF-Vorlage mit geprüftem Bauraum und Standardordner. | G-Code und einfarbiger Direktstart nach vollständigem Dateivergleich. |
| [Elegoo](ELEGOO-LAN.md) | Ursprünglicher Centauri Carbon. Modell und Düse müssen übereinstimmen. | G-Code und einfarbiger Direktstart ohne CANVAS. Mit CANVAS am Gerät starten. |
| USB oder Speicherkarte | Zum Beispiel [Kobra 2 Pro](ANYCUBIC.md) mit Serienfirmware oder Geräte ohne kompatible lokale Schnittstelle. | Datei auf einen geeigneten Datenträger kopieren und am Gerät starten. |

Die LAN-Zuordnung für AMS und ACE unterstützt bis zu vier gemeldete Vierergruppen. Jeder verwendete Filamentplatz muss einen eindeutigen Kanal, eine Farbe und eine passende Materialart melden. Für andere Einzüge oder zusätzliche Kobra-X-Kanäle den Auftrag am Gerät prüfen und starten. Kite verwendet keine Hersteller-Cloud und bringt keine herstellereigenen Client-Zertifikate mit.

## Wenn der Start ausbleibt

- **Fertig statt bereit am K1**. Kite akzeptiert den Abschluss bei 100 Prozent, null Restzeit, beiden Heizsollwerten auf null, freiem Gerätestatus und fehlerfreier Rückmeldung. Der alte Druck bleibt im Verlauf abgeschlossen. Ein heißes Bauteil kann noch abkühlen. Entferne es, sobald das gefahrlos möglich ist.
- **Nur die Speicheroption ist sichtbar**. Prüfe die gewählte Verbindung und ob die aktive Platte mit genau derselben Variante berechnet wurde. Bei Bambu muss die Dateiübertragung separat gekoppelt sein. Fremder G-Code lässt sich über diesen Dialog nicht starten.
- **Übertragen, Start zurückgehalten**. Prüfe den Speicher am Gerät und die aktuelle Meldung in Kite. Bei fehlender Dateibestätigung oder verändertem Zustand sendet Kite keinen Startbefehl.
- **Start angefordert**. Ein Befehl wurde versandt. Erst der aktive Druck auf dem erwarteten Gerät bestätigt den Auftrag. Kite wiederholt einen unklaren Startbefehl nie automatisch.

## Print over LAN

Select **Printers → Add printer** or edit an existing connection. Match the exact model and nozzle. Use a trusted local network. Verify the address and any pairing fingerprints independently. Some devices send files and credentials over unencrypted HTTP. The table above lists the supported models. These are software integrations tested against simulated endpoints. Actual device permissions and firmware vary.

1. For Creality LAN, choose the correct machine including its CFS variant. For an eligible Kobra, enable LAN mode and select **Anycubic · LAN**. If the printer restricts local control, use transfer only where available, or save to USB. Stock Kobra 2 Pro profiles use removable media.
2. On Bambu printers, enter the serial number and LAN code, enable LAN file transfer and compare the certificates. Enable print packages in Settings and slice again. H2C, H2D, H2D Pro and X2D require nozzle review and a local start at the printer. Other models in the table require firmware permission to start jobs.
3. With a configured Moonraker, OctoPrint or PrusaLink host you can send files and request starts for matching profiles. On supported Duet, DSF and original Centauri Carbon configurations, direct starts require single-colour jobs. Start CANVAS jobs at the printer.
4. Slice a small model and inspect Preview. **Transfer only** copies the file. **Start print** opens a separate review. Use **Refresh status** after a previous job ends. Review the nozzle and physical CFS, AMS or ACE assignments. Clear the plate and verify the machine before confirming. Stay with the printer for the first run.
5. A start request is pending until the device reports the expected active job. Check the printer before trying again. Kite never repeats an uncertain start automatically.

## Protocol references

The Creality implementation compares the reported machine with [Creality printer identifiers](https://github.com/OrcaSlicer/OrcaSlicer/blob/main/src/slic3r/Utils/CrealityPrint.cpp). Anycubic pairing, file handling and commands follow [observed Anycubic LAN messages](https://github.com/Nino6689/anycubic-lan/blob/main/docs/PROTOCOL.md) and [model identifiers](https://github.com/bloodf/kobracontrol/blob/main/docs/models.md).

For Bambu, review [the manufacturer's third-party access policy](https://blog.bambulab.com/updates-and-third-party-integration-with-bambu-connect/) and the [local file and command protocol](https://github.com/voska/bambu/blob/main/docs/protocol.md). Duet publishes the [RepRapFirmware HTTP interface](https://github.com/Duet3D/RepRapFirmware/wiki/HTTP-requests), [DSF REST API](https://github.com/Duet3D/DuetSoftwareFramework/wiki/REST-API) and [M32 reference](https://docs.duet3d.com/User_manual/Reference/Gcodes/M32). The Elegoo connection uses [observed Centauri Carbon SDCP messages](https://github.com/bjan/pycentauri/blob/main/docs/PROTOCOL.md).

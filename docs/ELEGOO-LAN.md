# Elegoo Centauri Carbon im Heimnetz

Diese Verbindung ist für den **ursprünglichen Centauri Carbon** mit einer serienmäßigen Düse von 0,2, 0,4, 0,6 oder 0,8 mm ausgelegt. Sie zeigt den laufenden Druck und kann eine geprüfte G-Code-Datei auf dem Gerät ablegen. Einfarbige Aufträge ohne CANVAS können nach Bestätigung in Kite starten. Pause, Fortsetzen, Abbruch, Licht und die Verwaltung des Druckerspeichers bleiben am Gerät.

Centauri, Centauri 2 und Centauri Carbon 2 besitzen andere Geräteprofile oder Schnittstellen. Für diese Modelle ist die hier beschriebene Verbindung gesperrt. Auch eine eigene Maschinenvariante ist für diesen Netzwerkweg gesperrt. Die passenden Slicing-Profile stehen davon unabhängig zur Verfügung.

## Verbindung einrichten

1. Wähle im Projekt die Vorlage **Elegoo Centauri Carbon** mit der tatsächlich eingebauten Düse.
2. Öffne **Drucker → Drucker hinzufügen** und wähle unter **Verbindung** den Eintrag **Elegoo · Centauri Carbon**. Bei einer leeren Geräteliste führt auch **Im Netzwerk** zur Einrichtung.
3. Gib einen eindeutigen Namen und die am Drucker angezeigte private IPv4-Adresse ein. Vergleiche das ausgewählte Düsenprofil mit dem Gerät. Der HTTP-Port ist auf 80 festgelegt. Für Statusmeldungen wird automatisch Port 3030 verwendet.
4. Lasse die Kamera zunächst aus. Bei aktivem **Beim Start verbinden** öffnet die App die Verbindung nach dem Speichern und bei jedem Start. Zum vorübergehenden Deaktivieren bearbeitest du die Verbindung und schaltest diese Option aus.
5. Prüfe, ob das richtige Gerät, plausible Temperaturen und eine passende Druckphase erscheinen. Eine grüne Statusanzeige bestätigt die eingebaute Düse und das eingelegte Material nicht. Diese Angaben musst du vor Ort vergleichen.

Die App durchsucht dein Netz nicht. Sie kontaktiert ausschließlich die eingerichtete Adresse. Für diese Verbindung werden keine Zugangsdaten benötigt. **Verwende nur ein vertrauenswürdiges lokales Netzwerk.** HTTP und WebSocket sind hier unverschlüsselt. Eine gemeldete Hauptplatinenkennung dient zum Abgleich innerhalb der Verbindung. Sie ist kein kryptografischer Identitätsnachweis. Leite die Ports nicht ins Internet weiter.

## Status, Kamera und Verlauf

Während des Betriebs erscheinen Dateiname, Druckphase, Fortschritt, Schicht, Laufzeit, Restzeit und Temperaturmesswerte, soweit der Drucker sie meldet. Bei fehlenden Werten siehst du gegebenenfalls einen Strich. Die Restzeit ergibt sich aus der vom Drucker gemeldeten Gesamtzeit abzüglich der bisherigen Laufzeit.

Mit eingeschaltetem **Druckverlauf** werden lokal beobachtete Aufträge erfasst. Eine bestätigte Dateiablage lässt sich mit einem späteren Druck desselben Dateinamens auf diesem Gerät vergleichen. Der Verlauf wird während der Verbindung aufgebaut. Ältere Aufträge können über diesen Anschluss nicht vom Drucker nachgeladen werden. Ein Wechsel in den Leerlauf allein belegt keinen erfolgreichen Druck.

Die Kamera ist optional. Aktiviere **Kamera anzeigen** nur dann, wenn du für deinen Drucker den direkten lokalen HTTP-Pfad und Port zum Bild kennst. Verwende einen Pfad mit einem einzelnen führenden Schrägstrich und ohne Zugangsdaten. Die Kamera muss über dieselbe private Adresse erreichbar sein. Unterstützt sind MJPEG und JPEG- oder PNG-Einzelbilder. Eine Webseite mit eingebettetem Bild genügt dafür nicht. Lege für Einzelbilder zusätzlich ein Aktualisierungsintervall fest. Die [Netzwerkanleitung von Elegoo](https://wiki.elegoo.com/en/Centauri-carbon/connection) beschreibt die Bildanzeige in der Geräteoberfläche. Einen allgemeingültigen direkten Bildpfad gibt sie dafür nicht an.

## Einzelrolle oder CANVAS

Starte mit einem Filamentplatz, wenn du eine einzelne externe Rolle verwendest. Für mehrere Plätze benötigst du die [passende CANVAS-Erweiterung](https://www.elegoo.com/products/canvas-for-centauri-carbon) und eine Firmware, die ihre Belegung meldet. Die Firmwareversion allein belegt keine angeschlossene Box.

- Prüfe unter **Drucker** die gemeldeten Plätze. Als aktiv markiert wird beim Druck nur ein Platz, den das Gerät zugleich als geladen und ausgewählt meldet.
- Mit **Auf Platte übernehmen** vergleichst du gemeldete Farben und passende lokale Materialprofile. Wähle bei Bedarf **Nicht ändern** für einzelne Plätze. Prüfe anschließend die Spülmatrix, die Filamentzuordnung und die Vorschau. Die Übernahme ändert die Einstellungen im Projekt. Sie bewegt kein Filament.
- Mit **Verknüpfen** kannst du eine Rolle aus dem lokalen Bestand zuordnen. Der Anschluss liefert keinen verlässlichen Längenzähler. Es erfolgt keine automatische Abbuchung. Vergleiche geplanten und tatsächlichen Verbrauch und buche ihn manuell.
- Bei einer Mehrplatzdatei prüft die App die tatsächlich angesprochenen Plätze. Werden beispielsweise nur 2 und 4 verwendet, müssen 2 und 4 korrekt gemeldet sein. Leere Plätze 1 und 3 sind zulässig. Verglichen werden Materialart, RGB-Farbe sowie gemeldete Temperaturgrenzen. Prüfe die endgültige Zuordnung auch beim Start am Bedienfeld.

Weitere Hinweise zu Platznummern, Werkzeugwechseln und Spülturm findest du unter [Filamentwechsler](FILAMENTWECHSLER.md).

## Eine Datei ablegen

1. Slice die Platte und prüfe die Werkzeugwege. Öffne in der Vorschau **Übertragen**. Alternativ kannst du einen lokal vorgemerkten Auftrag mit gültiger Zuordnung verwenden.
2. Wähle den Drucker, prüfe Dateiname, Düse und Material und warte auf einen bestätigten Leerlauf. Bei widersprüchlichen Meldungen oder geänderter CANVAS-Belegung wird die Ablage gesperrt.
3. Vergleiche im Bestätigungsfenster noch einmal Adresse, Maschinenprofil und Dateinamen mit deinem Gerät. Erst **Datei übertragen** gibt die geprüfte Datei einmalig frei. Abbrechen legt nichts ab.
4. Bei **Nur übertragen** kontrollierst und startest du die gespeicherte Datei am Gerät. Bei **Druck starten** prüfst du zuerst Bett, Düse, eingelegtes Filament und Bewegungsraum. Kite kontrolliert Dateiname, Größe und Leerlauf vor dem Start. Mit CANVAS ist der Start am Drucker erforderlich. Siehe [Direkt drucken](LAN-PRINTING.md#direkt-drucken).

Der Anschluss nimmt ausschließlich zur gewählten Vorlage passende, lokal berechnete `.gcode`-Dateien mit überprüfter Zuordnung an. Eine separat geöffnete Fremddatei oder ein Druckpaket im 3MF-Format ist für diesen Weg gesperrt. Die Bestätigung gilt zwei Minuten und verfällt bei einem Wechsel der Verbindung, der Gerätekennung oder relevanter Statusdaten.

| Meldung oder Beobachtung | Nächster Schritt |
| --- | --- |
| Keine Verbindung oder veralteter Status | IPv4-Adresse, aktivierte Verbindung und Erreichbarkeit im gleichen Netz prüfen. Nach einem Verbindungsverlust wird der Status erneut abgefragt. |
| Andere Hauptplatine oder unerwartetes Modell | Adresse und physisches Gerät überprüfen. Erst nach eindeutigem Abgleich erneut verbinden. |
| Identität oder Firmware unbestätigt | Beobachtung kann weiterhin möglich sein. Die Dateiablage bleibt gesperrt. |
| Temperatur oder Farbe weicht ab | Die betroffene Rolle, das Materialprofil und die Zuordnung prüfen. Änderungen am Projekt erfordern einen neuen Schnitt. |
| Keine aktuelle CANVAS-Belegung | Anschluss, Firmware und die Angaben jedes verwendeten Platzes am Gerät prüfen. |
| Dateiablage unbestätigt | Der Drucker könnte eine Teil- oder vollständige Datei gespeichert haben. Vor einem erneuten Versuch den Druckerspeicher prüfen. Es gibt keine automatische Wiederholung und keinen Startbefehl. |

## Für Mitwirkende

Der lokale Adapter verwendet nur die dokumentierten Leseanfragen für Geräteattribute, Druckstatus und CANVAS. Er verwirft veraltete Messungen und erwartet eine aktuelle Rückmeldung des zugeordneten Modells. Die vorgesehenen Fristen betragen 15 Sekunden für den Status, 20 Sekunden für CANVAS und 75 Sekunden für die Attribute. Eine veränderte Hauptplatinenkennung beendet die Verbindung. Im Hauptprozess bleibt die Kennung während der laufenden Verbindung verfügbar. Die Oberfläche erhält nur aufbereitete Beobachtungen. Die Kennung wird nicht in den Verbindungseinstellungen gespeichert.

Die Ablage ist auf 500 MiB begrenzt. Vor dem Versand werden unter anderem die lokal gespeicherte SHA-256-Prüfsumme, Dateigröße, Format, Maschinen- und Düsenprofil, Werkzeugfolge sowie Temperaturgrenzen geprüft. Die Datei geht in Teilstücken von höchstens 1 MiB an den vorgesehenen HTTP-Endpunkt. Die vom Gerät erwartete MD5-Angabe dient ausschließlich der Übereinstimmung mit dem Übertragungsformat. Für jeden Abschnitt ist eine gesonderte positive Quittung erforderlich. Weiterleitungen sind gesperrt.

Die Implementierung orientiert sich an den veröffentlichten [WebSocket-Einstellungen](https://github.com/ElegooOfficial/elegoo-link/blob/ec2d2269b588608a1b9ccb4ff9627ddb758ea482/src/lan/adapters/elegoo_fdm_cc/elegoo_fdm_cc_protocol.cpp#L13-L24), der [manuellen Verbindung](https://github.com/ElegooOfficial/elegoo-link/blob/ec2d2269b588608a1b9ccb4ff9627ddb758ea482/src/lan/lan_service.cpp#L648-L674), den [Statusmeldungen](https://github.com/ElegooOfficial/elegoo-link/blob/ec2d2269b588608a1b9ccb4ff9627ddb758ea482/src/lan/adapters/elegoo_fdm_cc/elegoo_fdm_cc_message_adapter.cpp#L574-L780), der [CANVAS-Erkennung](https://github.com/ElegooOfficial/elegoo-link/blob/ec2d2269b588608a1b9ccb4ff9627ddb758ea482/src/lan/adapters/elegoo_fdm_cc/elegoo_fdm_cc_message_adapter.cpp#L835-L947) und dem [Dateitransport](https://github.com/ElegooOfficial/elegoo-link/blob/ec2d2269b588608a1b9ccb4ff9627ddb758ea482/src/lan/adapters/elegoo_fdm_cc/elegoo_fdm_cc_http_transfer.cpp#L72-L215) von Elegoo. Der Hersteller-Slicer dokumentiert das [G-Code-Format](https://github.com/ElegooOfficial/ElegooSlicer/blob/2d507e39a96ab9562b35d06b23ef5df8fe613297/src/slic3r/GUI/Elegoo/PrintSendDialogEx.cpp#L594-L604) und trennt [Ablage und Druckstart](https://github.com/ElegooOfficial/ElegooSlicer/blob/2d507e39a96ab9562b35d06b23ef5df8fe613297/src/slic3r/Utils/Elegoo/PrinterUploadManager.cpp#L266-L280).

**Teststand** · Die Protokoll- und Hosttests nutzen simulierte WebSocket- und HTTP-Transporte. Die Integrationstests berechnen vor Ort zwölf echte digitale Schnitte für alle vier Düsen mit Einzelrolle, den Plätzen 2 und 4 sowie allen vier Plätzen. Die Einrichtung und die Bestätigungsabläufe wurden mit simulierten Geräteantworten in Electron geprüft. Ein physischer Drucker und eine reale Firmware waren nicht Teil der Prüfung.

```sh
node --test test/elegoo-lan.test.cjs test/elegoo-lan-host.test.cjs
node --test test/elegoo-lan.integration.cjs
```

Der zweite Lauf benötigt das eingebundene Rechenmodul und den mitgelieferten Profilkatalog. Beide Läufe arbeiten ohne Geräteverbindung.

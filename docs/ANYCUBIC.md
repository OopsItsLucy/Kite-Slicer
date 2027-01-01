# Anycubic in Kite Slicer

## Per WLAN über Anycubic Cloud

Für den Kobra 2 Pro genügt das passende Profil. Die IP-Adresse brauchst du dafür nicht.

1. Verbinde den Drucker mit dem WLAN und kopple ihn einmal über die [Anycubic-App](https://help.anycubic.com/en/software-and-app/anycubic-app/quick-start) mit deinem Konto.
2. Wähle **Kobra 2 Pro → Anycubic Cloud** bei der Einrichtung. Später findest du das Konto unter **Drucker → Konto und Dateien**. Mit passendem Druckerprofil kannst du die Cloud auch gleich in der Vorschau öffnen.
3. Melde dich auf der Herstellerseite mit dem gekoppelten Konto an. Sobald du deine Dateien siehst, wähle **Druck vorbereiten**. Importiere ein Modell und slice die Platte mit einem Material. War die Platte schon geslict, wähle **Zur Vorschau**.
4. Öffne **Vorschau → Anycubic Cloud**. Kontrolliere die Datei, das Druckermodell, die Düse und das Material. Sobald der [Dateibereich](https://cloud-universe.anycubic.com/file) eine passende Auswahl anbietet, setze den Haken und wähle **G-Code an Anycubic übergeben**. Klicke auf die Prozentzahl, um die Seite ans Fenster anzupassen, oder ändere die Größe mit **−** und **+**.
5. Die Website kann sofort mit dem Upload beginnen oder eine Bestätigung verlangen. Warte, bis der neue Dateiname in der Liste steht. Prüfe bei Unsicherheit erst den Inhalt der Cloud, damit du keine Datei doppelt hochlädst. Wähle **Datei ist in der Liste**, wenn du sie dort gefunden hast.
6. Wähle in der Anycubic-App die Datei und den richtigen Drucker, prüfe die freie Platte und bestätige den Druck dort.

**Keine Dateiauswahl?** Öffne rechts „Upload“, falls vorhanden. Für Dateien über 96 MiB oder bei fehlender direkter Übergabe kannst du **Kopie speichern** wählen und die Kopie bei Anycubic selbst auswählen. Fehlt auf der Webseite die Möglichkeit zum Hochladen ganz, verwende **Auf USB-Stick kopieren**. Für das Slicen und den USB-Weg brauchst du kein Konto.

**Anmeldung auf diesem Gerät.** Auf einem geteilten Computer entferne vor dem Anmelden den Haken bei **Auf diesem Gerät angemeldet bleiben**. Dann endet die lokale Sitzung beim Beenden von Kite. Andernfalls nutzt Kite die von Anycubic gespeicherten Websitedaten beim nächsten Öffnen des Kontos in einem separaten Browserprofil weiter. Anycubic kann eine erneute Anmeldung verlangen. **Abmelden** entfernt die lokalen Sitzungsdaten. Deine Dateien im Konto bleiben erhalten.

Die Funktion ist experimentell. Getestet wurden die echte Anmeldeseite, eine simulierte Dateiübergabe und das Wiederöffnen einer Testsitzung nach einem Neustart. Ein durchgängiger Test mit einem gekoppelten Drucker steht aus. Beim Anmelden gilt die Datenverarbeitung des Anbieters. Nach deiner Freigabe erhält die Website den Dateinamen und den G-Code einschließlich darin enthaltener Metadaten.

## Home Assistant

**Optional und experimentell.** Für diesen Weg muss die [Anycubic Cloud Integration für Home Assistant](https://github.com/ljschmitt/hass-anycubic_cloud_v3/blob/master/README.en.md) bereits eingerichtet sein. Die Entwicklung orientiert sich an Version 0.5.6. Kite installiert weder einen Server noch die Integration. Die normale Anycubic-Webanmeldung und die Verbindung über Home Assistant sind getrennt.

1. Öffne **Drucker → Drucker hinzufügen**. Wähle als Verbindung **Anycubic · Home Assistant** und gib die vollständige Adresse deines eigenen Servers ein. Verwende möglichst HTTPS. HTTP ist nur mit einer privaten IPv4-Adresse und ausdrücklicher Bestätigung möglich. Im unverschlüsselten Netz können Anmeldedaten mitgelesen werden.
2. Prüfe die Adresse im Anmeldefenster. Kite erhält die Rechte des freigegebenen Kontos. Es liest das Geräte- und Entitätsverzeichnis sowie verfügbare Aktionen, um die Drucker zuzuordnen. Die Freigabe bleibt über den Schlüsselspeicher des Systems erhalten. Ein ausgewähltes Kamerabild kommt über deinen Server. Lass das Feld bei Bedarf auf **Keine Kamera**.
3. Wähle Gerät und Düse. Lade das zugehörige Profil. Für Kobra 2 Pro, Plus und Max lässt sich ein in Kite frisch geslicter einfarbiger Auftrag mit höchstens 96 MiB starten, sofern der Server die passende Druckaktion anbietet und der Drucker seinen freien Zustand aktuell meldet.
4. Prüfe unter **Vorschau → Druck starten** erneut das Ziel, die leere Platte, das Material und die Düse. Erst nach Bestätigung geht die Datei mit ihrem Namen über Home Assistant und die Anycubic Cloud zum Drucker. Die Aktion verwendet eine temporäre Datei. Eine bereits in der Cloud gespeicherte Datei wird hier nicht ausgewählt.
5. Kontrolliere den Start direkt am Gerät. Bei einer fehlenden Bestätigung warte und prüfe den aktuellen Auftrag. Wiederhole einen unklaren Befehl nicht. Pause, Fortsetzen und Abbrechen erscheinen nur bei passender Aktion und eindeutig erkanntem Auftrag. Entferne die Verbindung über das Druckermenü. War der Server offline, widerrufe die Kite-Sitzung zusätzlich in Home Assistant.

**Teststand.** Die Verbindung wurde mit simulierten Anmeldungen, Gerätedaten und Dienstaufrufen einschließlich Abbrüchen und veralteten Meldungen geprüft. Ein durchgängiger physischer Test mit einem Kobra 2 steht aus.

### Home Assistant in English

If the [Anycubic Cloud integration](https://github.com/ljschmitt/hass-anycubic_cloud_v3/blob/master/README.en.md) is already working on your own Home Assistant server, choose **Printers → Add printer → Anycubic · Home Assistant**. Enter your server address. Prefer HTTPS. Plain HTTP on a confirmed private IPv4 address exposes login and print data to the network. Check the address before signing in. The authorisation can carry the full rights of your account. Kite lists device and entity records and available services, and stores the grant using the OS key store. A camera is optional.

Select a printer and nozzle and load its profile. On Kobra 2 Pro, Plus and Max, choose **Start print** in Preview for a newly sliced, single-material job up to 96 MiB. Check the empty bed, nozzle and material. After confirmation, the file goes through Home Assistant and Anycubic Cloud. This experimental path requires the corresponding service and a fresh idle report. It cannot start a previously uploaded cloud file. Check the actual printer before repeating any unconfirmed command. Controls depend on the observed job and available actions.

Remove the connection from the printer menu. If the server was offline, revoke the session in Home Assistant too. Sign-in, state changes, temporary uploads and actions have been tested with simulated devices. Testing a real print through the service is still pending.

## Anycubic Cloud in English

1. Connect the printer to Wi-Fi and pair it once in the [Anycubic app](https://help.anycubic.com/en/software-and-app/anycubic-app/quick-start). Select **Kobra 2 Pro → Anycubic Cloud** during setup. No printer IP is needed.
2. Sign in with the paired account. Once you see your files, choose **Prepare a print**, import a model and slice a single-material plate. If you have already sliced the plate, choose **Go to preview**.
3. Open **Preview → Anycubic Cloud**. Click the zoom percentage to fit the web page or adjust the zoom with **−** and **+**. Check the file, printer, nozzle and material. When [Cloud files](https://cloud-universe.anycubic.com/file) offers a compatible picker, check the box and choose **Share G-code with Anycubic**.
4. Uploading may start immediately. Confirm on the website if prompted. Wait until the file appears in your account, then select **I see the file in the list**. Select the file and printer in the Anycubic app, verify the bed is clear and start there.

**No picker?** Open Upload on the website if available. If the picker remains unavailable or the G-code exceeds 96 MiB, use **Save a copy** and select it manually. If the website offers no upload option, choose **Copy to USB**. Slicing and USB work offline.

**Sign-in.** On a shared computer, clear **Keep me signed in on this device** before signing in. The local session then ends when you quit Kite. Otherwise, Kite reuses Anycubic's site data in a separate browser profile when you reopen the portal. Anycubic can expire your session. **Sign out** removes local session data and leaves your cloud files intact.

This experimental workflow has been tested with the live sign-in page, a simulated file transfer and a test session across app restarts. A paired account and physical printer have yet to be verified together. Anycubic receives the file name, G-code and embedded metadata when you share it.

## Mit einem USB-Stick beginnen

**Keine IP-Adresse nötig.** Suche in der Einführung nach **Kobra 2 Pro**, wähle das Profil und klicke **USB**. Kontrolliere die Düse und bestätige **Hinzufügen**. Bei bereits abgeschlossener Einrichtung wähle **Drucker → Drucker hinzufügen → USB oder Speicherkarte** und suche nach dem Modell.

Ein Heimnetz kann über WLAN oder Netzwerkkabel laufen. Entscheidend für die direkte Übertragung ist der lokale Zugriff, den der Drucker seiner Software erlaubt. Das [Anycubic-Handbuch, Seite 4](https://wiki.anycubic.com/kobra-2/user/Anycubic%20Kobra%202%20Pro%20User%20Manual-EN-V1.3.pdf#page=4) nennt für den Kobra 2 Pro den USB-Stick und AC Cloud. Die WLAN-Verbindung der Serienfirmware zum Hersteller ermöglicht in Kite keinen lokalen Druckstart. Die automatische Suche ersetzt keine Cloud-Anmeldung. Du kannst direkt mit dem USB-Profil arbeiten.

1. Öffne bei **Vorbereiten** die Druckerkarte links oben. Suche nach „Kobra 2 Pro“. Wähle die tatsächlich eingebaute **0,4-mm-Düse**.
2. Das Infosymbol an der Karte zeigt den Bauraum und die Grenzwerte. Wähle unter **Probeschnitt** ein Material und eine Platte. **Höhen vergleichen** berechnet für jede Höhe eine Probe ohne Netzwerkzugriff. Gemessen wird ein versetzter Körper mit 12 × 12 × 6 mm. So fällt auch ein falsch verwendeter Ursprung auf.
3. Über **Drucker wählen** wechselst du die Maschine. Die Einstellungen des Probeschnitts bleiben im Test. Wähle danach im eigentlichen Projekt den passenden Kunststoff, die tatsächliche Druckplatte und den Prozess.
4. Zum Einstieg stehen 0,08, 0,12, 0,16, 0,20, 0,24 und 0,28 mm zur Verfügung. 0,16 mm ist die Voreinstellung. Je nach erster Schicht kann die Schichtzahl von der einfachen Division abweichen.
5. Kontrolliere nach dem Slicen die erste Schicht, die Temperaturen und die Startsequenz. Speichere für das Gerät eine **G-Code-Datei**. Ein 3MF-Projekt dient zur Weiterbearbeitung. Bei einem USB-Datenträger erst den erfolgreichen Schreibvorgang abwarten und dann auswerfen.

Die Modellgrenzen betragen 220 × 220 × 250 mm. Das Profil begrenzt die Düse auf 260 °C und das Bett auf 110 °C. Diese Werte sind technische Obergrenzen. Für den Druck zählt der zur Rolle und Druckplatte passende Bereich. Die Reinigung bei Y 222 liegt bewusst außerhalb der Modellfläche. Vergleiche den freien Weg und die Firmware mit deiner Maschine, bevor du den Startablauf erstmals verwendest. Für eine Pause wird M600 eingetragen. Probiere einen manuellen Wechsel erst nach Prüfung der Firmwareunterstützung aus. Das Profil hat einen Filamentpfad.

Die [Produktdaten des Kobra 2 Pro](https://store.anycubic.com/products/kobra-2-pro), die [Übersicht der Kobra-2-Serie](https://store.anycubic.com/blogs/3d-printing-guides/anycubic-kobra-2-series-specs-and-features-comparison) und der [Supportbereich](https://wiki.anycubic.com/en/fdm-3d-printer/kobra-2-pro) beschreiben die Hardware.

Für den Druck per USB kannst du unter **Einrichten** deinen Kobra 2 Pro als eigenen Drucker speichern. Eine IP-Adresse brauchst du dafür nicht. Verknüpfe eine Spule und prüfe nach dem Slicen den Bedarf unter **Datenträger**. Wähle möglichst direkt den Stick. Beachte die [Hinweise des Herstellers zur USB-Erkennung](https://wiki.anycubic.com/en/fdm-3d-printer/kobra-2-pro/unable-to-recognize-usb). Die App beschränkt das Format hier auf `.gcode` und warnt bei mehr als zwei Ordnerebenen. Den tatsächlichen Druck startest du am Gerät. Anschließend lässt er sich beim [Kopierbeleg](OFFLINE.md) im Verlauf erfassen.

Eine [separate Kamera](DATENTRAEGER.md) kann unabhängig vom Drucker im eigenen Netzwerk laufen. Aus ihrem Bild lässt sich kein verlässlicher Filamentverbrauch ableiten.

## LAN-Verbindung ab 0.22.3

Kobra 3, 3 V2, 3 Max, 3 Max V2, 4, S1, S1 Max und X haben in Kite einen eigenen LAN-Anschluss. Anleitung und Grenzen findest du unter [Direkt drucken](LAN-PRINTING.md#direkt-drucken). Für andere Modelle bleibt die Übertragung über Wechseldatenträger oder einen tatsächlich eingerichteten, kompatiblen Druckserver. Ein bestehender USB-Eintrag lässt sich über **Verbindung bearbeiten** umstellen.

## Umfang der Version 0.14

Der Windows-Prüflauf umfasst 33 Anycubic-Modelle und 56 Kombinationen mit Düsen. Die Auswahl der Düsen ist an vorhandene Profile gebunden. Drittanbieter-Umbauten brauchen eine eigene Prüfung.

| Modell | Durchmesser in mm | Filamentplätze im Profil |
| --- | --- | --- |
| 4Max, i3 Mega, Mega Pro (FFF), Mega SE, Mega X, Mega Zero, Mega Zero 2.0, Kossel Pulley (Linear), Kossel Linear Plus | 0,4 | 1 |
| 4Max Pro, 4Max Pro 2, Chiron, i3 Mega S, Predator, Vyper | 0,4 | 1 |
| Kobra, Go, Neo, Plus, Max | 0,4 | 1 |
| Kobra 2, 2 Neo, 2 Pro, 2 Plus, 2 Max | 0,4 | 1 |
| Kobra 3, 3 V2 | 0,2 / 0,4 / 0,6 / 0,8 | bis 8 |
| Kobra 3 Max | 0,4 / 0,6 / 0,8 | bis 8 |
| Kobra 3 Max V2, Kobra 4 | 0,25 / 0,4 / 0,6 / 0,8 | bis 8 |
| Kobra S1, S1 Max | 0,25 / 0,4 / 0,6 / 0,8 | bis 16 |
| Kobra X | 0,25 / 0,4 / 0,6 / 0,8 | bis 19 |

Prüfe bei [älteren Maschinen](ANYCUBIC-ALT.md) die genaue Variante am Gerät. Der ursprüngliche Mega Zero hat in dieser Vorlage ein unbeheiztes Bett. Ein Heizbettbefehl würde den Export abbrechen. Für das Modell 2.0 gibt es eine eigene Vorlage.

„Combo“ verweist auf zusätzliche Hardware. Stelle nur Plätze ein, über die du tatsächlich verfügst. Beim [Kobra X](https://store.anycubic.com/products/kobra-x) sind vier Wege integriert. Der Ausbau auf 19 Farben erfordert vier ACE 2 Pro und passende Verteiler. Beim [Kobra S1](https://store.anycubic.com/products/kobra-s1-ace-2-pro-combo-3d-printer) setzt der Ausbau auf 16 Farben passende ACE 2 Pro voraus. Der ältere Ausbau mit ACE Pro erreicht bis zu acht. Die Ausstattung von [S1 Max](https://store.anycubic.com/products/kobra-s1-max-combo), [Kobra 4](https://store.anycubic.com/products/kobra-4-3d-printer) und [3 Max V2](https://store.anycubic.com/products/kobra-3-max-v2-combo-3d-printer) unterscheidet sich.

Bei flexiblen Filamenten den Einzug zuerst prüfen. In Mehrfarbaufträgen bleibt gewöhnliches TPU gesperrt. Eine passend gekennzeichnete Sorte für ACE oder mit 68D erfordert zusätzlich die passende [Einzugseinheit](https://store.anycubic.com/products/ace-2-pro). Weiches TPU direkt über den externen Halter zuführen. Die geschätzte Zeit und Abfallmenge können bei firmwaregesteuerten Farbwechseln abweichen. Ein Werkzeugwechsel im G-Code belegt weder das Laden der richtigen Farbe noch eine bestimmte tatsächliche Spülmenge.

Die Koordinaten der Profile können vom gerundeten Nennbauraum abweichen. Beim Kobra 3 bleibt zum Beispiel auf jeder Seite des 255-mm-Quadrats ein Rand von 2,5 mm frei. Die App prüft die vier Streifen bei der Platzierung und in den Druckbahnen. Der Kobra Go verwendet eine eigene Vorlage für die [0,4-mm-Seriendüse](https://store.anycubic.com/products/kobra-go). Sie nutzt einen langsamen Start, Homing, das gespeicherte Bettnetz und zwei umlaufende Konturen. Prüfe, ob das Netz gespeichert ist und wie deine Firmware M420 S1 verarbeitet.

Der aktuelle [FDM-Index des Herstellers](https://wiki.anycubic.com/en/fdm-3d-printer/f-d-m) ist ein Ausgangspunkt und kein lückenloses historisches Verzeichnis. Dieses Programm erzeugt Filamentbahnen. Resin-/Photon-Drucker benötigen ein anderes Belichtungsverfahren. Für die herstellerspezifische Anycubic-Cloud ist kein Zugang eingebaut. Ein Geräteprofil ermöglicht lokales Slicen und Dateiexport. Live-Kamera und Steuerung setzen eine separat unterstützte Geräteverbindung voraus.

## Wie die Prüfung funktioniert

- `node tools/matrix.cjs --all Anycubic` prüft die Standardprofile mit einem außermittigen Würfel. Alle 56 Varianten erzeugten Schichten, Materialwerte und Wände an der erwarteten Position.
- `node tools/check-anycubic.cjs --extended` prüft zusätzliche Prozesse, Materialien und Werkzeugwechsel. Im Test von Version 0.13 waren 772 von 829 Fällen positive Probeschnitte. Bei 57 Fällen stoppte die Prüfung die gewählte Kombination wie vorgesehen. Ursachen waren überschrittene Maschinenlimits, fehlende Plattenwerte oder eine Temperatur außerhalb des Materialprofils. Ändere die Platte nur dann, wenn du sie auch physisch verwendest.
- Zum Kobra 2 Pro gehören 54 Kombinationen aus sechs Schichthöhen und neun Materialvorlagen. Dazu kommen einzeln geprüfte Pausen, Temperaturstufen und Überhangoptionen. Der Test vergleicht den tatsächlichen Startcode mit der Reinigung bei Y 222.
- Die Mehrfarbtests untersuchen die erzeugten Werkzeuge und Wechsel mit synthetischen Modellen. Der Test verwendet auch die beiden äußersten Plätze jeder 0,4-mm-Ausführung. Bei besonders feinen Schichten wird zusätzliche Tiefe für rechteckige Spültürme eingeplant. Eine nachträgliche Bahnenprüfung vergleicht den tatsächlich entstandenen Turm mit der freien Fläche.

Alle Angaben hier betreffen lokale Softwaretests. Physische Testdrucke, die Reaktion individueller Firmwarestände und Kamera- oder Netzwerkfunktionen an einem Anycubic sind damit nicht belegt.

## Herkunft der numerischen Ergänzungen

Die Basis bildet das in [COMPONENTS.md](COMPONENTS.md) dokumentierte Profilpaket. Für die technischen Werte ist eine reproduzierbare Auswahl aus [Anycubic Slicer Next 2.0.0.8](https://wiki.anycubic.com/en/software-and-app/new-page-anycubic-slicer-beta%28orca-version%29/anycubic-slicer-next-%28orca-version%29-update-record) eingetragen. Als Referenz diente der [veröffentlichte ARM64-Download](https://cdn.anycubic-cloud.anycubic.com/attachment/20261229/2137852867110952962x4z5o1/AnycubicSlicerNext_mac_arm64-v2.0.0.8-20261228213018.dmg) mit SHA-256 `ea07451ee4dccba09cafd7cecc26410a8b47f8024ff66de0827492f84e3709e1`. Das Programm und der Build benötigen diesen Download nicht.

`node tools/anycubic-numbers.cjs PFAD_ZUM_PROFILORDNER NEUE_TABELLE.json` erfasst nur die im Skript aufgelisteten Messwerte für Maschinen, Prozesse und Materialien. Die Übernahme widersprüchlicher Materialwerte wird eingeschränkt. Die Tabellen enthalten keine ausführbaren Vorlagen. Die zusätzlichen Gerätezeichnungen sind eigene schematische Vektorgrafiken.

Für den Kobra 2 Pro nennt die [ältere öffentliche Vorlage](https://github.com/ANYCUBIC-3D/AnycubicSlicerNext/blob/6103ed8b511609658d00d0538cc7f0609cdb57da/resources/profiles/Anycubic/machine/Anycubic%20Kobra%202%20Pro%200.4%20nozzle.json) noch Y 226. Die neuere Vorlage hat Vorrang. Beim Kobra X und S1 Max nennt die [Anleitung zu G9111](https://wiki.anycubic.com/en/software-and-app/new-page-anycubic-slicer-beta%28orca-version%29/g9111-command-customization-guide) Einschränkungen, obwohl die ausgelieferten Standardprofile G9111 aufrufen. Der Widerspruch bleibt offen. Kite verwendet dort den Startaufruf des Herstellerprofils und zeigt den Hinweis im Druckerprofil an. Vor der ersten Anwendung die Firmware prüfen.

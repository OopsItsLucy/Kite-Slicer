# Anycubic in Kite Slicer

## Per WLAN über Anycubic Cloud

Für den Kobra 2 Pro genügt das passende Profil. Die IP-Adresse brauchst du dafür nicht.

1. Verbinde den Drucker mit dem WLAN und kopple ihn einmal über die [Anycubic-App](https://help.anycubic.com/en/software-and-app/anycubic-app/quick-start) mit deinem Konto.
2. Suche in der Einrichtung nach **Kobra 2 Pro** und wähle **Anycubic Cloud**. Nach der Einrichtung findest du die Option unter **Drucker → Drucker hinzufügen**. Wer schon ein passendes Profil hat, kann die Cloud direkt in der Vorschau öffnen.
3. Slice eine Platte mit einem Material. Prüfe Modell, Düse und Material unter **Vorschau → Anycubic Cloud**. Melde dich auf der eingebetteten Herstellerseite mit demselben Konto an.
4. Öffne den [Dateibereich](https://cloud-universe.anycubic.com/file), bestätige die Datei und wähle **G-Code übergeben**. Der Upload kann unmittelbar beginnen. Bestätige bei Bedarf die Abfrage auf der Seite. Prüfe vor einem erneuten Versuch, ob die Datei schon vorhanden ist. Wenn die Webseite keine passende Auswahl anbietet oder die Datei größer als 96 MiB ist, wähle **Kopie speichern** und lade sie selbst im Dateibereich hoch.
5. Prüfe den Dateinamen in der Anycubic-App, wähle den Kobra 2 Pro und kontrolliere das leere Druckbett. Starte dort. Eine Übergabe an die Seite bestätigt weder einen erfolgreichen Upload noch einen laufenden Druck.

Die Funktion ist experimentell. Kite hat die Anmeldeseite und eine simulierte Dateiübergabe getestet. Ein Kontotest mit realem Drucker steht aus. Beim Anmelden gilt die Datenverarbeitung des Anbieters. Die Website erhält nach deiner Freigabe den Dateinamen und den G-Code einschließlich darin enthaltener Metadaten. Die Anmeldung bleibt im Arbeitsspeicher, bis du Kite beendest oder **Sitzung löschen** wählst. Bereits gespeicherte Dateien im Konto bleiben dort. Die Offline-Funktionen brauchen keine Anmeldung.

## Anycubic Cloud in English

Pair the printer to your account in the [Anycubic app](https://help.anycubic.com/en/software-and-app/anycubic-app/quick-start) once. Choose **Kobra 2 Pro → Anycubic Cloud** during setup, or open **Preview → Anycubic Cloud** after slicing a single-material plate. No printer IP is needed. Sign in on the manufacturer's page, open [Cloud files](https://cloud-universe.anycubic.com/file), check the nozzle, model and material, then approve sharing. The page can start uploading immediately. Verify the file appears in your account before retrying. Select the correct printer and file in the Anycubic app, verify the bed is clear and start there.

This experimental feature has been tested with the live sign-in page and a simulated file transfer. A paired account and physical printer have not been tested. A handoff does not verify acceptance, account storage or printing. If the file picker is unavailable or the G-code exceeds 96 MiB, use **Save a copy** and upload manually. The manufacturer receives the file name, G-code and embedded metadata when you share it. The sign-in session is kept in memory until you exit Kite or choose **Clear session**. Files in the cloud are unaffected.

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

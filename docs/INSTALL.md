# Installing Kite Slicer

[Quick start in German and English · PDF](https://github.com/OopsItsLucy/Kite-Slicer/releases/latest/download/Kite-Slicer-Quick-Start.pdf)

[Deutsch](#kite-slicer-installieren) · [Windows setup](https://github.com/OopsItsLucy/Kite-Slicer/releases/latest/download/Kite-Slicer-Windows.exe) · [Mac disk image](https://github.com/OopsItsLucy/Kite-Slicer/releases/latest/download/Kite-Slicer-macOS.dmg) · [Printer list](PRINTERS.md) · [Quick start](ENGLISH.md)

## macOS 13 or later

1. Download **Kite-Slicer-macOS.dmg**. The same file runs on Apple Silicon and Intel.
2. Open the disk image and drag **Kite Slicer** to **Applications**. Wait for the copy to finish and eject the disk image.
3. Launch **Kite Slicer** from Applications. The app has an ad-hoc integrity signature and has not been notarized by Apple. Your Mac or organization may block it. Keep your security protections enabled. [Apple explains its checks](https://support.apple.com/en-us/102445).

## Windows x64

1. Download **Kite-Slicer-Windows.exe**. Quit any running copy of Kite after saving your work.
2. Run the installer for your Windows account and open **Kite Slicer** from the Start menu. The installer has no trusted Windows publisher certificate. Your system may show an unknown publisher warning or block installation.

## First launch

- Choose **Download and start**. Allow about 3 GB of free space. Kite downloads its slicing components directly from their original releases on GitHub, checks each file against a SHA-256 digest and stores them locally. Allow about 551 MB on Apple Silicon, 558 MB on Intel Macs and 438 MB on Windows. The operation does not require an account or a separate slicer installation.
- Already have the files? Open **Required files and offline setup** to see which archives are needed. Save the original, unmodified files from the [pinned releases](../tools/artifacts.json) together in one folder and click **Choose folder**. Each archive is verified again. Retrying preserves completed components.
- Choose a [printer found on your network](LAN-PRINTING.md#print-over-lan) or search the catalogue. Check the model, nozzle and name, then pick your language, theme and level of detail. A connection is optional. Reopen setup from Home or go to **Printers → Add printer** for another search or manual setup.
- Start with a new project or an example. Check the build plate, selected material, tool assignments and layer preview before exporting. A profile identifies a slicing configuration. Network control and camera support are separate features that depend on the machine and firmware.
- Once set up, local slicing works offline. You can turn off the automatic GitHub update check in setup or Settings. Kite keeps project recovery, inventory and preferences in your user account.

### Updates and earlier copies

From 0.22.4, interactive Windows setup checks for a newer installer and can open its official GitHub download in your browser. The current installer still works offline. On both Windows and macOS, Kite checks on first launch, including before downloading slicing components. Checks respect your saved opt-out. The Mac disk image itself does not run code when copied.

In 0.22.2 and 0.22.3 the automatic check can miss a release until the next day. Check manually to see new releases immediately. If an earlier Windows setup stays on “Opening Kite” after successful installation, start Kite Slicer from the Start menu and check the version on Home. Only after confirming the installation, close the lingering **Kite-Slicer-Windows.exe** setup process.

Choose **Kite → Check for updates**, or click the version on Home. With checks enabled, Kite asks GitHub for the latest stable version on launch and daily while running. GitHub receives the request from your network. Kite sends no projects, credentials, printer details or filament data. Turn off the check at any time.

Choose **Download and verify**. Kite matches the platform, file size and SHA-256 digest from the public release. Save any open projects and finish active prints or transfers before choosing to quit and open the installer. On Windows confirm the setup and use the Start menu shortcut. On Mac replace the copy in Applications. You choose when to install an update.

From 0.22.3 you can turn on **Automatically download and verify updates**. This optional setting requires automatic checks. Kite skips automatic downloads during active prints and slicing. A downloaded package is verified again before opening. From 0.22.2, use the manual button for this update.

Copies older than 0.22.2 need this one manual update. Keep a backup of your projects. Kite uses the same user workspace for settings, printers, jobs and inventory. If you have an older custom build with private presets inside its program folder, keep that folder until you have migrated those presets. Launch the new installation to get future updates.

### First printer test

- **Anycubic Kobra 2 Pro** — Choose the profile and **Set up without an IP**. Save G-code to the USB drive and start at the printer. With stock firmware, Wi-Fi printing uses Anycubic Cloud. Kite does not connect through the manufacturer's cloud.
- **Anycubic Kobra S1** — Select the exact S1 profile and nozzle. Try the 0.20 mm Standard preset with a 0.4 mm nozzle. Enable LAN mode on the printer, select **Anycubic · Wi-Fi/LAN**, enter its private address and review the pairing information. Check ACE assignments in Preview. For unsupported firmware, try transfer only or save G-code to USB. The S1 Max uses a separate profile.
- **Creality K1** — Connect the matching printer profile on a trusted LAN. After slicing, open Preview or return Home with the active plate. Choose **Transfer only** to save a file on the device. **Start print** asks you to check the printer, build plate, nozzle and materials. Confirm the selected CFS slots where applicable. If confirmation is missing, verify the state at the printer before trying again. Use **Refresh status** to review a newly finished job without closing the dialog.
- **Bambu Lab** — On supported models enter the serial number and LAN code, enable LAN file transfer in the connection editor and check the certificates. Check AMS slots and the selected nozzle. Availability depends on firmware and permissions. Never post the code or backup online.

See [LAN printing and model limits](LAN-PRINTING.md).

## Kite Slicer installieren

[Windows herunterladen](https://github.com/OopsItsLucy/Kite-Slicer/releases/latest/download/Kite-Slicer-Windows.exe) · [Für Mac herunterladen](https://github.com/OopsItsLucy/Kite-Slicer/releases/latest/download/Kite-Slicer-macOS.dmg) · [Drucker suchen](PRINTERS.md) · [Erste Schritte](EINSTIEG.md)

### Mac ab macOS 13

1. Lade **Kite-Slicer-macOS.dmg** herunter. Die Datei passt für Apple Silicon und Intel.
2. Öffne die DMG und ziehe **Kite Slicer** in **Programme**. Warte, bis das Kopieren abgeschlossen ist. Wirf dann das Laufwerk aus.
3. Öffne **Kite Slicer** aus dem Ordner Programme. Die App hat eine lokale Signatur zur Integritätsprüfung. Eine Beglaubigung durch Apple steht aus. macOS oder eine Geräteverwaltung kann das Öffnen blockieren. Lass die Schutzfunktionen eingeschaltet. [Hinweise von Apple](https://support.apple.com/de-de/102445)

### Windows mit 64-Bit-Prozessor

1. Lade **Kite-Slicer-Windows.exe** herunter. Speichere offene Projekte und beende eine eventuell laufende ältere Version.
2. Starte die Installation für dein Windows-Konto. Danach findest du **Kite Slicer** im Startmenü. Dem Setup fehlt ein vertrauenswürdiges Windows-Herausgeberzertifikat. Windows kann eine Warnung anzeigen oder die Installation blockieren.

### Beim ersten Öffnen

- Wähle **Herunterladen und starten**. Halte etwa 3 GB Speicherplatz frei. Kite lädt seine Rechenmodule direkt aus den Originalveröffentlichungen auf GitHub und prüft sie mit SHA-256. Das sind rund 551 MB auf Apple Silicon, 558 MB auf Intel-Macs oder 438 MB auf Windows. Ein Konto oder ein zweiter installierter Slicer ist dafür nicht nötig.
- Für die Einrichtung ohne Internet zeigt **Benötigte Dateien und Offline-Einrichtung** die genauen Dateinamen. Lege die unveränderten Archive aus den [Originalquellen](../tools/artifacts.json) zusammen in einen Ordner. Klicke **Ordner wählen**. Kite prüft die Dateien und behält bei einem neuen Versuch bereits eingerichtete Komponenten.
- Wähle einen [Drucker aus deinem Heimnetz](LAN-PRINTING.md#drucker-im-heimnetz-finden) oder suche im Katalog. Prüfe Modell und Düse, gib deinem Gerät einen Namen und stelle Sprache, Design und Bedienmodus ein. Eine Verbindung ist optional. Über die Startseite kannst du die Einrichtung erneut öffnen. Unter **Drucker → Drucker hinzufügen** kannst du erneut suchen oder eine Adresse eingeben.
- Beginne mit einem leeren Projekt oder einem Beispiel. Prüfe vor dem Export die Bauplatte, das Material, die Filamentplätze und die Schichtvorschau. Ein passendes Druckprofil ermöglicht das Slicen. Netzwerksteuerung und Kamera hängen zusätzlich von Modell und Firmware ab.
- Nach der Einrichtung kannst du offline slicen. Die automatische Updatesuche auf GitHub kannst du bei der Einrichtung oder in den Einstellungen abschalten. Projektwiederherstellung, Spulen und Einstellungen bleiben in deinem Benutzerkonto.

### Updates und ältere Versionen

Ab 0.22.4 sucht das interaktive Windows-Setup nach einer neueren Version. Auf Wunsch öffnet es den offiziellen GitHub-Download im Browser. Du kannst das vorhandene Paket auch offline installieren. Unter Windows und macOS prüft Kite beim ersten Start bereits vor dem Einrichten der Rechenmodule, ob ein Update verfügbar ist. Eine gespeicherte Abschaltung der Suche bleibt wirksam. Beim Kopieren der Mac-App aus der DMG wird sie noch nicht ausgeführt.

Bei 0.22.2 und 0.22.3 kann ein Update erst am nächsten Tag erscheinen. Die manuelle Suche prüft sofort. Bleibt ein älteres Windows-Setup nach erfolgreicher Installation bei „Kite wird gestartet“ stehen, öffne **Kite Slicer** über das Startmenü und prüfe auf der Startseite die Versionsnummer. Erst wenn die Installation bestätigt ist, kannst du das hängengebliebene Setup **Kite-Slicer-Windows.exe** im Task-Manager beenden.

Wähle **Kite → Nach Updates suchen** oder klicke auf der Startseite auf die Versionsnummer. Bei aktivierter Suche prüft Kite beim Start und im laufenden Betrieb einmal täglich auf GitHub, ob eine neuere reguläre Version vorliegt. GitHub sieht die Anfrage aus deinem Netzwerk. Kite sendet dabei keine Projekte, Zugangsdaten, Druckerdaten oder Filamentbestände. Die Suche lässt sich jederzeit abschalten.

Wähle **Update laden und prüfen**. Kite vergleicht Betriebssystem, Dateigröße und SHA-256-Prüfsumme mit der Veröffentlichung auf GitHub. Speichere offene Projekte und warte laufende Drucke und Übertragungen ab. Klicke anschließend auf **Beenden und Setup öffnen** oder **Beenden und DMG öffnen**. Bestätige unter Windows das Setup und starte Kite über das Startmenü. Auf dem Mac ersetzt du die App in „Programme“. Du bestimmst, wann das Update installiert wird.

Ab 0.22.3 kannst du **Updates automatisch laden und prüfen** einschalten. Dazu muss die automatische Suche aktiv sein. Während eines erkannten Drucks oder beim Slicen überspringt Kite den automatischen Download. Vor dem Öffnen prüft Kite die Datei erneut. Wenn du noch 0.22.2 verwendest, lade dieses Update über die Schaltfläche.

Bei Versionen vor 0.22.2 musst du das Update einmal von Hand installieren. Sichere deine Projekte. Kite verwendet denselben Benutzerordner für Einstellungen, Verbindungen, Aufträge und Filamentbestand. Bei früheren Sonderversionen können eigene Vorlagen im alten Programmordner liegen. Bewahre ihn auf, bis du die Vorlagen übernommen hast. Starte künftig die neu installierte Version.

### Erster Druckertest

- **Anycubic Kobra 2 Pro** — Wähle das Profil und **Ohne IP einrichten**. Speichere G-Code auf dem USB-Stick und starte am Drucker. Mit der Serienfirmware nutzt der WLAN-Druck die Anycubic-Cloud. Kite verwendet diese Cloud nicht.
- **Anycubic Kobra S1** — Wähle den S1 und die eingebaute Düse. Bei 0,4 mm kannst du das Profil „0,20 mm Standard“ verwenden. Aktiviere den LAN-Modus am Gerät. Wähle **Anycubic · WLAN/LAN**, gib die lokale Adresse ein und prüfe die Angaben zur Kopplung. Kontrolliere die ACE-Plätze in der Vorschau. Je nach Firmware bleibt die reine Übertragung oder der Export auf USB. Der S1 Max hat ein eigenes Profil.
- **Creality K1** — Verbinde das passende Druckerprofil im vertrauten lokalen Netz. Gehe nach dem Slicen in die Vorschau oder mit der aktiven Platte zurück auf die Startseite. **Nur übertragen** speichert die Datei auf dem Gerät. Bei **Druck starten** prüfst du zuerst das Zielgerät, die freie Platte, die Düse und das Material. Bestätige beim CFS die verwendeten Plätze. Bleibt die Bestätigung aus, prüfe zuerst den Status am Drucker. Mit **Status prüfen** lässt sich ein inzwischen beendeter Auftrag im offenen Dialog neu prüfen.
- **Bambu Lab** — Trage bei einem unterstützten Modell Seriennummer und LAN-Code ein, aktiviere die Dateiübertragung in der Verbindung und prüfe die Zertifikate. Gleiche AMS-Plätze und Düse ab. Die verfügbaren Funktionen hängen von Firmware und Freigabe am Gerät ab. Teile deinen Code oder deine Sicherung niemals öffentlich.

Mehr zu den [Verbindungen und Modellgrenzen](LAN-PRINTING.md#direkt-drucken).

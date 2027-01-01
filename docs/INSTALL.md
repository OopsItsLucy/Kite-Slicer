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
- Choose your printer, nozzle and a name. Pick your language, theme and level of detail. A printer connection is optional. You can export files to removable storage. To change the selection later, reopen setup from Home.
- Start with a new project or an example. Check the build plate, selected material, tool assignments and layer preview before exporting. A profile identifies a slicing configuration. Network control and camera support are separate features that depend on the machine and firmware.
- Once set up, local slicing works offline. You can turn off the daily GitHub update check in setup or Settings. Kite keeps project recovery, inventory and preferences in your user account.

### Updates and earlier copies

Choose **Kite → Check for updates**, or click the version on Home. With checks enabled, Kite asks GitHub for the latest stable version at startup once per day. GitHub receives the request from your network. Kite sends no projects, credentials, printer details or filament data. Turn off the check at any time.

Choose **Download and verify**. Kite matches the platform, file size and SHA-256 digest from the public release. Save any open projects and finish active prints or transfers before choosing to quit and open the installer. On Windows confirm the setup and use the Start menu shortcut. On Mac replace the copy in Applications. You choose when to install an update.

Copies older than 0.22.2 need this one manual update. Keep a backup of your projects. Kite uses the same user workspace for settings, printers, jobs and inventory. If you have an older custom build with private presets inside its program folder, keep that folder until you have migrated those presets. Launch the new installation to get future updates.

### First printer test

- **Anycubic Kobra S1** — Select the exact S1 model and your installed nozzle. With the stock 0.4 mm nozzle, try the 0.20 mm Standard preset, the correct plate and the loaded material. Slice one small model, review it and save the G-code to USB. Start at the printer. S1 Max uses a different profile. Kite 0.22.2 does not send files directly to stock S1 firmware.
- **Creality K1** — Connect the matching printer profile on a trusted LAN. After slicing, open Preview or return Home with the active plate. Choose **Upload only** to save a file on the device. **Start print** asks you to check the printer, build plate, nozzle and materials. Confirm the selected CFS slots where applicable. If confirmation is missing, verify the state at the printer before trying again.
- **Bambu Lab** — On supported models you can pair locally with a serial number and LAN code, check the device certificate and view status and AMS slots. Availability depends on firmware. For this release transfer files with a memory card. Never post your code or backup online.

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
- Suche dein Druckermodell, wähle die Düse und gib deinem Gerät einen Namen. Stelle Sprache, Design und Bedienmodus ein. Du kannst einen Netzwerkdrucker verbinden oder zuerst ohne Verbindung arbeiten. Die Einrichtung lässt sich über die Startseite erneut öffnen.
- Beginne mit einem leeren Projekt oder einem Beispiel. Prüfe vor dem Export die Bauplatte, das Material, die Filamentplätze und die Schichtvorschau. Ein passendes Druckprofil ermöglicht das Slicen. Netzwerksteuerung und Kamera hängen zusätzlich von Modell und Firmware ab.
- Nach der Einrichtung kannst du offline slicen. Die tägliche Updatesuche auf GitHub kannst du bei der Einrichtung oder in den Einstellungen abschalten. Projektwiederherstellung, Spulen und Einstellungen bleiben in deinem Benutzerkonto.

### Updates und ältere Versionen

Wähle **Kite → Nach Updates suchen** oder klicke auf der Startseite auf die Versionsnummer. Bei aktivierter Suche prüft Kite beim Start einmal täglich auf GitHub, ob eine neuere reguläre Version vorliegt. GitHub sieht die Anfrage aus deinem Netzwerk. Kite sendet dabei keine Projekte, Zugangsdaten, Druckerdaten oder Filamentbestände. Die Suche lässt sich jederzeit abschalten.

Wähle **Update laden und prüfen**. Kite vergleicht Betriebssystem, Dateigröße und SHA-256-Prüfsumme mit der Veröffentlichung auf GitHub. Speichere offene Projekte und warte laufende Drucke und Übertragungen ab. Klicke anschließend auf **Beenden und Setup öffnen** oder **Beenden und DMG öffnen**. Bestätige unter Windows das Setup und starte Kite über das Startmenü. Auf dem Mac ersetzt du die App in „Programme“. Du bestimmst, wann das Update installiert wird.

Bei Versionen vor 0.22.2 musst du das Update einmal von Hand installieren. Sichere deine Projekte. Kite verwendet denselben Benutzerordner für Einstellungen, Verbindungen, Aufträge und Filamentbestand. Bei früheren Sonderversionen können eigene Vorlagen im alten Programmordner liegen. Bewahre ihn auf, bis du die Vorlagen übernommen hast. Starte künftig die neu installierte Version.

### Erster Druckertest

- **Anycubic Kobra S1** — Wähle genau den S1 und die eingebaute Düse. Bei der Standarddüse mit 0,4 mm kannst du das Profil „0,20 mm Standard“ verwenden. Wähle die passende Platte und das eingelegte Material. Slice zunächst ein kleines Modell, prüfe die Vorschau und speichere den G-Code auf einem USB-Stick. Starte den Druck am Gerät. Der S1 Max hat ein eigenes Profil. Die direkte Übertragung an einen S1 mit Standardfirmware fehlt in 0.22.2.
- **Creality K1** — Verbinde das passende Druckerprofil im vertrauten lokalen Netz. Gehe nach dem Slicen in die Vorschau oder mit der aktiven Platte zurück auf die Startseite. **Nur übertragen** speichert die Datei auf dem Gerät. Bei **Druck starten** prüfst du zuerst das Zielgerät, die freie Platte, die Düse und das Material. Bestätige beim CFS die verwendeten Plätze. Bleibt die Bestätigung aus, prüfe zuerst den Status am Drucker.
- **Bambu Lab** — Bei unterstützten Modellen kannst du Seriennummer und LAN-Code eintragen, das Gerätezertifikat prüfen und Status und AMS-Plätze anzeigen. Die verfügbaren Funktionen hängen von der Firmware ab. Für den Dateitransfer brauchst du in dieser Version eine Speicherkarte. Teile deinen Code oder deine Sicherung niemals öffentlich.

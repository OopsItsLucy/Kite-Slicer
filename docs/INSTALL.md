# Installing Kite Slicer

[Deutsch](#kite-slicer-installieren) · [Downloads](https://github.com/OopsItsLucy/Kite-Slicer/releases) · [Printer list](PRINTERS.md) · [Quick start](ENGLISH.md)

## macOS 13 or later

1. Download **Kite-Slicer-macOS.dmg**. The same file runs on Apple Silicon and Intel.
2. Open the disk image and drag **Kite Slicer** to **Applications**. Wait for the copy to finish and eject the disk image.
3. Launch **Kite Slicer** from Applications. This preview has an ad-hoc integrity signature and has not been notarized by Apple. Your Mac or organization may block it. Keep your security protections enabled. [Apple explains its checks](https://support.apple.com/en-us/102445).

## Windows x64

1. Choose **Kite-Slicer-Windows.exe** on a release with a Windows installer. Quit any running copy of Kite after saving your work.
2. Run the installer for your Windows account and open **Kite Slicer** from the Start menu. This preview has no trusted Windows publisher certificate. Your system may show an unknown publisher warning or block installation.

## First launch

- Choose **Download and start**. Allow about 3 GB of free space. Kite downloads its slicing components directly from their original releases on GitHub, checks each file against a SHA-256 digest and stores them locally. Allow about 551 MB on Apple Silicon, 558 MB on Intel Macs and 438 MB on Windows. The operation does not require an account or a separate slicer installation.
- Already have the files? Open **Required files and offline setup** to see which archives are needed. Save the original, unmodified files from the [pinned releases](../tools/artifacts.json) together in one folder and click **Choose folder**. Each archive is verified again. Retrying preserves completed components.
- Choose your printer, nozzle and a name. Pick your language, theme and level of detail. A printer connection is optional. You can export files to removable storage. To change the selection later, reopen setup from Home.
- Start with a new project or an example. Check the build plate, selected material, tool assignments and layer preview before exporting. A profile identifies a slicing configuration. Network control and camera support are separate features that depend on the machine and firmware.
- Once set up, local slicing works offline. A connection is only needed for a printer or camera you have configured. Kite keeps project recovery, inventory and preferences in your user account.

## Kite Slicer installieren

[Downloads öffnen](https://github.com/OopsItsLucy/Kite-Slicer/releases) · [Drucker suchen](PRINTERS.md) · [Erste Schritte](EINSTIEG.md)

### Mac ab macOS 13

1. Lade **Kite-Slicer-macOS.dmg** herunter. Die Datei passt für Apple Silicon und Intel.
2. Öffne die DMG und ziehe **Kite Slicer** in **Programme**. Warte, bis das Kopieren abgeschlossen ist. Wirf dann das Laufwerk aus.
3. Öffne **Kite Slicer** aus dem Ordner Programme. Die Vorschau hat eine lokale Signatur zur Integritätsprüfung. Eine Beglaubigung durch Apple steht aus. macOS oder eine Geräteverwaltung kann das Öffnen blockieren. Lass die Schutzfunktionen eingeschaltet. [Hinweise von Apple](https://support.apple.com/de-de/102445)

### Windows mit 64-Bit-Prozessor

1. Wähle **Kite-Slicer-Windows.exe** bei einer Version mit Windows-Setup. Speichere offene Projekte und beende eine eventuell laufende ältere Version.
2. Starte die Installation für dein Windows-Konto. Danach findest du **Kite Slicer** im Startmenü. Die Vorschau hat noch kein vertrauenswürdiges Windows-Herausgeberzertifikat. Windows kann eine Warnung anzeigen oder die Installation blockieren.

### Beim ersten Öffnen

- Wähle **Herunterladen und starten**. Halte etwa 3 GB Speicherplatz frei. Kite lädt seine Rechenmodule direkt aus den Originalveröffentlichungen auf GitHub und prüft sie mit SHA-256. Das sind rund 551 MB auf Apple Silicon, 558 MB auf Intel-Macs oder 438 MB auf Windows. Ein Konto oder ein zweiter installierter Slicer ist dafür nicht nötig.
- Für die Einrichtung ohne Internet zeigt **Benötigte Dateien und Offline-Einrichtung** die genauen Dateinamen. Lege die unveränderten Archive aus den [Originalquellen](../tools/artifacts.json) zusammen in einen Ordner. Klicke **Ordner wählen**. Kite prüft die Dateien und behält bei einem neuen Versuch bereits eingerichtete Komponenten.
- Suche dein Druckermodell, wähle die Düse und gib deinem Gerät einen Namen. Stelle Sprache, Design und Bedienmodus ein. Du kannst einen Netzwerkdrucker verbinden oder zuerst ohne Verbindung arbeiten. Die Einrichtung lässt sich über die Startseite erneut öffnen.
- Beginne mit einem leeren Projekt oder einem Beispiel. Prüfe vor dem Export die Bauplatte, das Material, die Filamentplätze und die Schichtvorschau. Ein passendes Druckprofil ermöglicht das Slicen. Netzwerksteuerung und Kamera hängen zusätzlich von Modell und Firmware ab.
- Nach der Einrichtung kannst du offline slicen. Eine Verbindung brauchst du nur für einen eingerichteten Drucker oder eine Kamera. Projektwiederherstellung, Spulen und Einstellungen bleiben in deinem Benutzerkonto.

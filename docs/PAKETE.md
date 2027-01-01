# Pakete für Kite Slicer

## Desktop-Ausgaben

Die [Bauanleitung](../README.md#build-a-standalone-copy) erzeugt unter Windows einen zusammengehörigen Ordner und für macOS jeweils eine ZIP-Datei für Apple Silicon oder Intel. Beide eingebauten Rechenmodule, die Druckerauswahl, Schriften und Hilfetexte sind enthalten. Nach dem Bau braucht die App dafür keinen Download und kein Cloudkonto. Die Windows-EXE bleibt im zugehörigen Ordner.

Die Standardausgabe enthält keine persönliche Maschinenkonfiguration. Ein ausdrücklich mit `--personal` erstellter Bau kann Druckerprofile und die lokale Adresse eines Geräts enthalten. Behandle alle davon abgeleiteten Pakete und Kopien als privat. Für eine Veröffentlichung immer getrennt aus einem sauberen Quellstand bauen und die Prüfung ohne `--private` ausführen. Daten aus einer bestehenden lokalen Installation können in der neutralen App weiter sichtbar sein, da sie dasselbe Benutzerverzeichnis liest.

## Optionaler Windows-Installer

Zusätzlich zum gepackten Windows-Ordner lässt sich eine einzelne MSI-Datei erzeugen. Das Werkzeug zum Bauen und Prüfen setzt Windows x64 und CPython 3.11 oder 3.12 mit [msilib](https://docs.python.org/3.12/library/msilib.html) voraus. Diese Werkzeuge braucht nur der Paketbau. Für die spätere Installation genügt der Windows Installer.

```powershell
python tools/installer.py dist/Kite-Slicer-win-x64 dist/Kite-Slicer-Windows.msi
python tools/verify_installer.py dist/Kite-Slicer-Windows.msi dist/Kite-Slicer-win-x64
```

Wähle einen neuen Ausgabepfad. Bei einem privaten Bau benötigen beide Schritte zusätzlich `--private`, und der MSI-Dateiname muss „Privat“ enthalten. Der Test liest die Tabellen, prüft Installationsziele, Verknüpfungen, Komponenten und die Upgrade-Reihenfolge, extrahiert die integrierten Dateien in ein temporäres Verzeichnis und vergleicht jede Datei per SHA-256 mit dem Desktop-Ordner. Er installiert keine Software.

Das Paket ist für das [aktuelle Benutzerkonto](https://learn.microsoft.com/en-us/windows/win32/msi/installation-context) ausgelegt, mit einem Eintrag im Startmenü und dem Ziel `%LOCALAPPDATA%\Programs\Kite Slicer`. Das Programmverzeichnis ist vom Datenverzeichnis getrennt. Komponenten verwenden benutzerbezogene [Registrierungswerte](https://learn.microsoft.com/en-us/windows/win32/msi/ice38). Die MSI-Versionsnummer ordnet Vorschauen vor der zugehörigen stabilen Version ein. Die [Erkennung anderer Versionen](https://learn.microsoft.com/en-us/windows/win32/msi/upgrade-table) ist für dieselbe Anwendung ausgelegt, unabhängig davon, ob die Ausgabe privat ist. Die [Entfernung einer älteren Ausgabe](https://learn.microsoft.com/en-us/windows/win32/msi/removeexistingproducts-action) ist als Teil der Installation geplant.

### Vor einer öffentlichen Windows-Freigabe

In zwei getrennten Windows-Testkonten eine Erstinstallation, einen Abbruch, ein Upgrade mit gespeicherten Testprojekten, die Sperre eines Downgrades sowie eine Deinstallation prüfen. Sicherstellen, dass der zweite Nutzer keine Installation und keine persönlichen Daten des ersten sieht. Aus dem Startmenü starten und ein Modell mit jedem Rechenmodul slicen. Beim Entfernen darf kein Nutzerprojekt verloren gehen. Keine privaten Profile und keine aktiven Maschinen in diesem Test verwenden. Die Hash-Prüfung alleine beantwortet diese Fragen nicht.

## macOS prüfen

`tools/verify_build.py` prüft die Prozessorarchitektur und Ausführungsrechte der drei Programme, die Einstiegspfade, Programmkennung, Version, Icon, Profile, Symlinks, Inhaltsprüfsummen der beiden Rechenmodule und die Integrität des ZIP-Archivs. Vor der Weitergabe sind reale Starts und Probeschnitte auf beiden Plattformen nötig. Dazu das passende Archiv auf einem Mac entpacken und insbesondere das Öffnen per Finder, Tastenkürzel, das Laden und Sichern von Projekten, Vorschauen, Dateiexport und den Zugriff auf ausdrücklich eingerichtete LAN-Geräte testen.

Die lokalen Pakete sind Entwicklungsausgaben. Eine veröffentlichte App benötigt einen geeigneten Prozess für [Signatur](https://www.electronjs.org/docs/latest/tutorial/code-signing) und [Apple-Notarisierung](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution). Das ist kein Teil der lokalen Paketprüfung. Sicherheitsfunktionen des Betriebssystems aktiviert lassen.

## Quellcode und Abhängigkeiten

Vor einer Weitergabe die [Komponentenliste](COMPONENTS.md) prüfen. Die Lizenz des eigenen Quellcodes deckt fremde Profile, Bilder und Laufzeitkomponenten nicht automatisch ab. Ein Quellarchiv aus Git, ein Archiv mit Komponentenquellen und ein fertiges Binärpaket haben unterschiedliche Inhalte. Nur nach Prüfung der jeweiligen Inhalte und Pflichten zur Veröffentlichung freigeben.

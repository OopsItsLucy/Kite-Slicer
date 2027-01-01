# Druckprofile übernehmen

## OrcaSlicer-Profile

Wähle **Kite → OrcaSlicer-Profile …**. Öffne eine oder mehrere exportierte JSON-Dateien oder Profilpakete mit der Endung `.orca_bundle`, `.orca_printer`, `.orca_filament` oder `.zip`. Drucker, Filament und Druckprozess können zusammen in einem Paket liegen. Eine einzelne Prozessdatei über **Datei öffnen** führt wie bisher zum Vergleich mit dem aktiven Prozess.

1. Prüfe Zieldrucker und Düse. Bei unklarer Zuordnung musst du die passende öffentliche Kite-Vorlage selbst auswählen.
2. Links wählst du die Profile, rechts die einzelnen Änderungen. Kontrolliere besonders Maße, Rückzug, Temperaturen, Filamentart, Drucktempo und die gewählte Basis. Du kannst einen eigenen Namen vergeben. **Ausgelassene Werte** zeigt fehlende oder unzulässige Zuordnungen.
3. **Kopien speichern** lässt dein offenes Projekt unverändert. Wähle die Druckervorlage in **Vorbereiten**. Öffne die Materialauswahl oder die gespeicherten Druckprofile dieser Vorlage. Bestehende Namen erhalten beim Import eine fortlaufende Nummer.

Kite liest gemeinsame Elternprofile aus den gewählten Dateien. Bei fehlender Basis bleiben für nicht enthaltene Werte die Einstellungen der Kite-Vorlage gültig. Eigene Start- oder Endbefehle, Skripte und Zugangsdaten übernimmt Kite nicht. Mehrdeutige Materialwerte und Erweiterungen des Bauraums werden verworfen. Prüfe die erste Vorschau vor der Verwendung. Weitere Hinweise zum [Profil-Export in OrcaSlicer](https://github.com/orcaslicer/orcaslicer/wiki/import_export).

## Orca bundles

Open **Kite → OrcaSlicer profiles…** and choose exported JSON presets or an Orca bundle. Check the target printer and nozzle, inspect each proposed value and choose a base for the filament and process. If a parent profile is absent from the export, Kite keeps its own defaults for missing settings. You can deselect profiles or individual changes. **Save copies** keeps your current plate unchanged. Select the corresponding printer template in Prepare to use your saved filament and print profiles.

Kite excludes login data and scripts. It rejects ambiguous values, unsupported fields and extensions of machine limits. Check temperatures, dimensions, retraction, speed and the layer preview before using the profile on a printer.

## Einzelnes Druckprofil vergleichen

Mit **Strg+K → Druckprofil laden** kannst du einzelne Einstellungen aus einer Datei mit dem aktiven Druckprofil vergleichen. Auf dem Mac verwende **⌘K**. Alternativ kannst du die Datei in das Hauptfenster ziehen. Ob die folgenden Änderungen für alle gemeinsamen Platten oder eine einzelne Platte gelten, steht oben im Fenster.

1. Wähle die Zielmaschine mit der richtigen Düse und dein Material. Öffne anschließend die Profildatei.
2. Enthält sie mehrere Druckprofile, wähle eines davon aus. Jede Zeile stellt den aktiven Wert dem Vorschlag gegenüber. Die Suche findet auch die ursprünglichen Feldnamen. Im Expertenmodus stehen sie direkt an der Einstellung.
3. Entscheide, was du übernehmen möchtest. Bewegungswerte, Materialplatzwechsel, Linienbreiten und besonders gekennzeichnete Optionen bleiben zunächst abgewählt. Die Suche filtert nur die Ansicht. Mit **Abwählen** entfernst du auch die Auswahl in verdeckten Zeilen.
4. **Auf Platte vergleichen** berechnet die bestehende Druckplatte und die neue Auswahl lokal. Du siehst die geschätzte Zeit, Schichten, Filamentmenge und mögliche Hinweise. Die Modelle bleiben gleich. Die Berechnung ändert weder das Projekt noch den Bestand.
5. Mit **Auswahl übernehmen** änderst du das aktive Profil im Projekt. Die Änderung lässt sich rückgängig machen. **Als eigenes Profil speichern** legt stattdessen eine benannte Kopie für die Zielmaschine an. Bestehende Namen werden nicht überschrieben.

## Welche Daten lassen sich lesen?

| Datei | Übernommene Daten | Grenzen |
| --- | --- | --- |
| Kite-JSON | Prozesswerte und im passenden Fall die Grundvorlage | Das vollständige Laden setzt dieselbe Druckerkennung, eine verfügbare Grundvorlage und gültige Felder voraus. Der Vergleich zeigt dabei auch die Änderungen der Grundvorlage. |
| Prozess-JSON anderer Programme | Unterstützte Einzelwerte, etwa Schichthöhe und Wandlinien | Profilvererbung außerhalb der Datei wird nicht aufgelöst. Mehrdeutige Listen bleiben unberücksichtigt. |
| INI | Direkte Einstellungen und lokale Druckabschnitte wie `[print:Entwurf]` | Bei mehreren Elternprofilen gilt die Reihenfolge der [Prusa-Vererbung](https://github.com/prusa3d/PrusaSlicer/wiki/Vendor-bundles-and-updating-process#inheritance). Interne Vorlagen sind keine eigene Auswahl. Maschinen- und Filamentabschnitte werden ausgelassen. |
| CURAPROFILE | Feste Werte aus Textdateien und ZIP-Containern, darunter Schichten, Wände, Füllung, einzelne Geschwindigkeiten und Stützen | Die allgemeinen Angaben werden je Extruder ergänzt. Die ausgewählten Prozesswerte gelten im Zielprozess insgesamt. Formeln werden nicht ausgeführt. Die Zuordnung orientiert sich am [Cura-Reader](https://github.com/Ultimaker/Cura/blob/main/plugins/CuraProfileReader/CuraProfileReader.py) und an den [FDM-Felddefinitionen](https://github.com/Ultimaker/Cura/blob/main/resources/definitions/fdmprinter.def.json). |

Die Dateigröße ist auf 4 MiB begrenzt. Das Einlesen sucht keine zusätzlichen Dateien und ändert weder Zugangsdaten noch Start- oder Endbefehle. Bei Übersetzungen zwischen Slicern bleibt die Zielvorlage maßgeblich. Eine Zeile kann je nach Düse, Prozess, aktivem Modus und Material wirkungslos sein. Prüfe deshalb Vorschau und Druckbedingungen.

Ein übernommenes Profil garantiert keine identische Bahnplanung. Im Abgleich werden Messwerte durch erneutes Slicen für deine gewählte Maschine ermittelt. Zeiten und Materialmengen sind Schätzungen. Ein Klick auf **Auf Platte vergleichen** löst keinen Druck aus.

## Reproduzierbare Prüfung

Die sechs nativen Prüfungen in [preset-transfer.integration.cjs](../test/preset-transfer.integration.cjs) übertragen je einen INI-, JSON- und Cura-Prozess auf beide Rechenmodule und kontrollieren die Wände eines Probekörpers. Für umfangreiche Prüfungen mit frei zugänglichen Beispieldaten dient der Befehl

```sh
node tools/preset-matrix.cjs /path/to/PrusaResearch.ini
```

Der lokale Referenzlauf mit der [Prusa-Beispieldatei aus 2.8.1](https://github.com/prusa3d/PrusaSlicer/blob/version_2.8.1/resources/profiles/PrusaResearch.ini) ergab 375 auswählbare Druckprofile. Nach der Übersetzung und der Vorauswahl blieben 112 unterschiedliche Änderungssätze für den K1 und 109 für den Kobra 2 Pro. Alle 221 Varianten wurden digital mit einem versetzt platzierten Testkörper berechnet. Geprüft wurden die erzeugten Wände, Schichten und der positive Materialverbrauch. Die 375 Quellprofile gehören nicht zum mitgelieferten Druckerkatalog. Die Referenzdatei ist nicht in diesem Repository enthalten.

SHA-256 der verwendeten INI-Datei

```text
a7ed959bab2e160b0b970bdc86a8afc61234e3234a5aedeb23241fb0e12486bb
```

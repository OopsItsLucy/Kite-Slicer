# Duet mit RepRapFirmware im Heimnetz

Ein Duet ist eine Steuerung, die in unterschiedlichen Maschinen verbaut sein kann. Kite Slicer unterstützt den **FFF-Modus** für Filamentdrucker. Die App zeigt den aktuellen Zustand, die verfügbaren Temperaturen und auf Wunsch eine Liste der G-Code-Dateien. Für ausgewählte Vorlagen kann sie eine geprüfte Druckdatei im Standardordner ablegen und einfarbige Aufträge nach Bestätigung starten. Pause und Abbruch bleiben am Gerät.

## Die richtige Betriebsart

| Deine Einrichtung | Auswahl unter „Verbindung“ | Mindeststand für diesen Anschluss |
| --- | --- | --- |
| Das Duet-Board betreibt seine eigene Netzwerkschnittstelle | **Duet · RepRapFirmware 3.5+** | Stabile RepRapFirmware der Reihe 3.x ab 3.5 |
| Ein Duet 3 läuft zusammen mit einem Einplatinencomputer und Duet Software Framework | **Duet 3 · SBC mit DSF** | Stabile RepRapFirmware und DSF der Reihe 3.x jeweils ab 3.5 |

Im zweiten Fall gibst du die Adresse des Einplatinencomputers mit dem installierten Duet-Webdienst ein. Die App probiert keine andere Betriebsart aus. Prüfe bei Zweifeln die vorhandene Konfiguration. Die [Duet-Übersicht der Schnittstellen](https://github.com/Duet3D/wiki-content/blob/83c4b0574d95b8d1586380774d4797fc4ce9e21c/User_manual/Reference/APIs.md) erläutert den Unterschied.

**Nur im vertrauenswürdigen lokalen Netz verwenden.** Die beiden Schnittstellen arbeiten hier über unverschlüsseltes HTTP. Ein gesetztes Maschinenpasswort wird beim Anmelden als Teil der Anfrage an den gewählten privaten Host übermittelt. Auch lokale Vermittlungsdienste oder Serverprotokolle können die Anfrage mitlesen. Vermeide offene Netze und leite die Ports nicht ins Internet weiter. Der geschützte Schlüsselspeicher auf deinem Computer schützt keine Übertragung im Netz.

## Einrichten

1. Wähle im Projekt das unveränderte RepRapFirmware-Profil für deinen Drucker und deine Düse.
2. Öffne **Drucker → Drucker hinzufügen** und wähle die richtige Betriebsart. Gib dem Gerät einen eindeutigen Namen. Dieser Name wird nur in der App verwendet.
3. Überprüfe das zugeordnete Druckerprofil. Ein Hinweis zeigt, ob die Vorlage für eine mögliche Dateiablage vorgesehen ist.
4. Trage die private IPv4-Adresse und den eingerichteten HTTP-Port ein. Die Voreinstellung ist 80. Falls dein Duet ein Passwort verlangt, gib es in **Duet-Passwort** ein. Bei ungeschützter Einrichtung bleibt das Feld leer. Die App durchsucht dein Netz nicht und nimmt keinen automatischen Wechsel der Zieladresse vor.
5. Mit **Beim Start verbinden** wird die Verbindung nach dem Speichern und bei jedem Start aufgebaut. Schalte diese Option aus, um den Eintrag ohne aktive Verbindung zu behalten.
6. Vergleiche die erkannte Steuerung, die Versionsangaben und die Temperaturen mit deinem Drucker. Ein Board kann für mehrere Druckermodelle eingerichtet sein. Das Modell und die montierte Düse musst du zusätzlich vor Ort bestätigen.

Ein eingegebenes Passwort wird über den geschützten Speicher des Betriebssystems verwahrt. Fehlt dieser, kann die App das Passwort nicht speichern. Bei Wechsel von Betriebsart, Adresse oder Port musst du es neu eingeben. Nach abgelehnter Anmeldung stoppt der Verbindungsversuch. Prüfe die Zugangsdaten vor dem erneuten Verbinden.

### Optionale Kamera

Die Kamera ist zunächst deaktiviert. Wenn du bereits eine kompatible lokale HTTP-Kamera hast, aktiviere **Kamera anzeigen** und gib die private IPv4-Adresse der Bildquelle ausdrücklich ein. Das kann auch die Adresse eines bereits eingerichteten Kameradienstes am Einplatinencomputer sein. Ergänze Port und direkten Pfad zum Bild mit einem führenden Schrägstrich. Verwende keine vollständige URL und keine Zugangsdaten im Pfad.

Wähle einen MJPEG-Livestream oder Einzelbilder im JPEG- beziehungsweise PNG-Format. Für Einzelbilder kannst du ein Intervall einstellen. Der Kameraabruf verwendet keine Duet-Anmeldung und erhält keinen Sitzungsschlüssel der Steuerung. Eine Kameraverbindung allein bestätigt keinen aktuellen Druckerstatus. Weitere Hinweise bietet die [Kameraanleitung von Duet](https://github.com/Duet3D/wiki-content/blob/83c4b0574d95b8d1586380774d4797fc4ce9e21c/User_manual/Reference/DWC_webcam.md).

## Was du während des Drucks siehst

Unter **Drucker** erscheinen die gemeldete Phase, der aktuelle Dateiname, die Schicht, die vergangene Zeit und eine geschätzte Restzeit, soweit verfügbar. Der Fortschritt wird aus der aktuellen Position in der Datei und ihrer Größe berechnet. Deshalb steigt er nicht immer gleichmäßig mit der Zeit. Die Temperaturanzeige folgt den gemeldeten Heizungen für Werkzeug, Bett und gegebenenfalls Kammer.

Mit eingeschaltetem Verlauf erscheinen lokal beobachtete Aufträge. Eine Simulation wird nicht als Druck gezählt. Der reine Wechsel in den Leerlauf belegt keinen erfolgreichen Abschluss. DSF kann zusätzliche Informationen zum letzten Auftrag liefern. Im Standalone-Betrieb kann der Abschluss deshalb offenbleiben. Lege bei Bedarf das Ergebnis und den tatsächlichen Materialverbrauch manuell fest. Der Anschluss bucht keinen gemeldeten Rohwert automatisch von einer Spule ab.

**Dateien** zeigt auf Anforderung die erste Ebene von `0:/gcodes`. Die Ansicht enthält Dateinamen, Größen und verfügbare Änderungszeiten. Unterstützt sind `.gcode`, `.gco` und `.g`. Verzeichnisse, Konfigurationen und Makros werden nicht durchsucht. Öffnen, Löschen, Umbenennen und Starten von Gerätedateien sind für diesen Anschluss gesperrt. Zum Prüfen der Bahnen öffnest du die lokale Druckdatei. Bei einer sehr umfangreichen Liste kann die App nur einen Auszug anzeigen.

## Welche Vorlagen eine Datei ablegen können

Im geprüften Katalog besitzen 81 Varianten den G-Code-Dialekt RepRapFirmware. Zwei Vorlagen für Spezialextrusion sind gesperrt. Die übrigen **79 Vorlagen** können einer Duet-Verbindung für Status und Dateiliste zugeordnet werden. Für **30 dieser Vorlagen** ist zusätzlich die kontrollierte Dateiablage vorgesehen.

| Vorlage | Düsen in mm | Erforderlicher Bauraum in mm |
| --- | --- | --- |
| Construct 1 | 0,4 | 225 × 260 × 180 |
| Construct 1 XL | 0,6 | 325 × 370 × 400 |
| SeeMeCNC Artemis 300 | 0,4 · 0,5 · 0,7 · 1,0 | Ø 290 × 500 |
| SeeMeCNC BOSSdelta 300 | 0,4 · 0,5 · 0,7 · 1,0 | Ø 300 × 495 |
| SeeMeCNC BOSSdelta 500 0505 | 0,4 · 0,5 · 0,7 · 1,0 | Ø 500 × 500 |
| SeeMeCNC BOSSdelta 500 0510 | 0,4 · 0,5 · 0,7 · 1,0 | Ø 500 × 1.000 |
| SeeMeCNC BOSSdelta 500 0521 | 0,4 · 0,5 · 0,7 · 1,0 | Ø 500 × 2.100 |
| SeeMeCNC RostockMAX v3.2 | 0,4 · 0,5 · 0,7 · 1,0 | Ø 270 × 385 |
| SeeMeCNC RostockMAX v4 | 0,4 · 0,5 · 0,7 · 1,0 | Ø 280 × 385 |

Für die übrigen 49 Varianten beschränkt sich die Verbindung auf die Beobachtung und die Dateiliste. Dazu gehören 13 Varianten mit zwei Werkzeugen, 28 mit externen Maschinenmakros, sieben KINARB-1HB-Varianten ohne bestätigte Referenzfahrt vor der ersten Bewegung und eine generische Vorlage mit maschinenspezifischer Sensorkonfiguration. Die Netzwerkeinschränkung ändert weder Maschinenprofile noch Slicing-Einstellungen.

Auch eine in der Tabelle genannte Vorlage kann gesperrt bleiben. Die App erwartet ein bekanntes Duet-Board mit eindeutiger Kennung, einen bestätigten Leerlauf ohne aktive Fehlermeldung, genau ein Werkzeug T0 mit einem Extruder und einer Düse sowie eine zugeordnete Bettheizung. Form, Achsgrenzen und Nullpunkt müssen zur Vorlage passen. Bei Delta-Druckern wird auch der ausdrücklich gemeldete Druckradius geprüft. Größere Verfahrwege oder abweichende Softwaregrenzen werden nicht in die Vorlage übernommen. Zusätzliche Achsen, Werkzeugversätze oder fehlende Angaben zu Temperaturen und Speicherplatz können die Ablage ebenfalls verhindern.

## Druckdatei ablegen

1. Slice die aktuelle Platte. Kontrolliere die Vorschau, die Ausrichtung, die freie Fläche und die eingesetzte Düse.
2. Öffne **Übertragen** und wähle das passende Gerät. Nur lokal berechnete `.gcode`-Dateien mit eindeutig zugeordneter Vorlage kommen infrage. Die maximale Größe für diesen Anschluss beträgt 150 MiB.
3. Vergleiche in der Bestätigung den Namen, die IPv4-Adresse, die Steuerung, die Vorlage und den Bauraum mit dem Gerät. Kontrolliere die Düse und das eingelegte Material vor Ort.
4. Gib die einzelne Ablage mit **Datei übertragen** frei. Die App prüft erneut den Gerätezustand und den vorhandenen Ordner `0:/gcodes`. Ein vorhandener gleichnamiger Eintrag oder eine unvollständige Ordnerliste sperrt den Vorgang. Vermeide paralleles Schreiben durch andere Clients.
5. Nach einer positiven Antwort sucht Kite den erwarteten Namen und die Dateigröße in der Liste. Bei **Nur übertragen** startest du später am Gerät. Bei **Druck starten** prüfst du zuvor Bett, Düse und Bewegungsraum. Kite liest die Datei zurück, vergleicht den Inhalt und fragt den Gerätestatus erneut ab. Erst dann schickt Kite einmalig M32 für genau diese Datei. Siehe [Direkt drucken](LAN-PRINTING.md#direkt-drucken).

Die Bestätigung ist einmalig und gilt zwei Minuten. Änderungen an Verbindung, Sitzungszustand, Board, Firmware oder erkannten Maschinenparametern können sie vorher aufheben. Das Gerät erhält genau die geprüften Bytes. Die App ergänzt keine Maschinenbefehle und verändert keine Geometrie.

| Problem | Was du tun kannst |
| --- | --- |
| Falsche Betriebsart oder Anmeldung fehlgeschlagen | Prüfe Standalone oder SBC, Adresse, Port und Passwort. Verwende die tatsächlich eingerichtete Betriebsart. |
| Kein bestätigtes Duet oder kein FFF-Modus | Vergleiche das Board und die laufende Firmware. CNC- und Laserbetrieb sind ausgeschlossen. |
| Abweichender Bauraum oder unbekannte Heizung | Vergleiche Profil, Achsen, Werkzeugzuordnung und Heizungsgrenzen am Gerät. Vergrößere keine Maschinenlimits, um eine Prüfung zu umgehen. |
| Nur Status und Dateiliste | Die Vorlage oder die gemeldete Ausstattung ist für die kontrollierte Ablage nicht freigegeben. Die Statusansicht bleibt nutzbar. |
| Keine vollständige Dateiliste | Prüfe den Standardordner und das Speichermedium am Gerät. Die App legt keine Ordner an. |
| Dateiablage unbestätigt | Eine Teil- oder vollständige Datei kann bereits vorhanden sein. Prüfe den Druckerspeicher vor einem erneuten Versuch. Eine fehlende Antwort führt zu keiner automatischen Wiederholung. |

## Für Mitwirkende

Der Standalone-Anschluss verwendet die dokumentierte eigene Sitzung mit `X-Session-Key`, ausgewählte Teilbäume des Objektmodells und die seitenweise Ordnerliste. Die Datei wird mit CRC32 übertragen. Der SBC-Anschluss verwendet die eigene DSF-Sitzung, das vollständige Objektmodell und die DSF-Ordnerliste. Für die Dateiablage erwartet er die HTTP-Antwort 201. Die [HTTP-Dokumentation von RepRapFirmware](https://github.com/Duet3D/RepRapFirmware/wiki/HTTP-requests), die [DSF-REST-Dokumentation](https://github.com/Duet3D/DuetSoftwareFramework/wiki/REST-API) und das [DSF-OpenAPI-Schema](https://github.com/Duet3D/DuetSoftwareFramework/blob/7ad51f2c58c0e12537bd7ccac228b59303e70f2d/OpenAPI.yaml) beschreiben diese getrennten Abläufe.

Die Auswertung orientiert sich am [Duet-Objektmodell](https://github.com/Duet3D/RepRapFirmware/wiki/Object-Model-Documentation). Die App akzeptiert nur passende Boardbezeichnungen und eine stabile, unterstützte Firmware. Das Objektmodell ist eine Selbstauskunft der Maschine. Der Abgleich einer Boardkennung ist kein kryptografischer Identitätsnachweis. Ein Wechsel der erkannten Kennung beendet die aktive Verbindung. Nach spätestens 15 Sekunden ohne aktuellen Zustand wird eine neue Ablage gesperrt. Bei längerem Dateiversand prüft die App das Modell vor und nach dem Schreiben. HTTP-Weiterleitungen und die automatische Wiederholung eines Dateiversands sind ausgeschlossen.

Zur Dateiprüfung gehören die lokale SHA-256-Prüfsumme, Dateigröße, Vorlagenkennung, G-Code-Dialekt, Düse, Filamentdurchmesser, Werkzeug, Temperaturen und der unterstützte Befehlssatz. Lineare Bewegungen, Kreisbögen und die in den Vorlagen verwendeten Messbereiche werden mit der bekannten Geometrie abgeglichen. Größere Druckdateien prüft ein eigener Worker. Die digitalen Prüfungen ersetzen keinen realen Maschinentest.

**Teststand** · Die Geräte- und Kameratransporte werden vollständig im Speicher nachgebildet. Der Integrationstest berechnet 30 eigene digitale Testmodelle und prüft je Vorlage die Standalone-Ablage sowie die erneut eingelesene Druckdatei über den DSF-Weg. Es gibt keine Verbindung zu einem echten Drucker. Die lokalen Integrationstests benötigen den eingebundenen Profilkatalog und das Rechenmodul.

```sh
node --test test/duet-lan.test.cjs test/duet-file.test.cjs test/duet-host.test.cjs
node --test test/duet-lan.integration.cjs
```

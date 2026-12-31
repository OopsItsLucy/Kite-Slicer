# Ältere Anycubic-Drucker für Filament

## Die passende Vorlage finden

1. Lies die genaue Variante am Gerät ab. Beim **Mega Zero** entscheidet der Zusatz **2.0**, ob ein Heizbett vorgesehen ist. Beim **Kossel** zählen der tatsächliche Radius, die Höhe und die installierte Firmware.
2. Suche in der Druckerauswahl nach dem Modell und öffne das Infosymbol der Karte. Vergleiche Bauraum, Düse und den Hinweis zum Gerät. Alle neun Vorlagen setzen einen einzelnen Filamenteingang, eine 0,4-mm-Düse, 1,75-mm-Filament und Marlin-kompatible FFF-Firmware voraus.
3. Wähle im **Probeschnitt** dein Material. Mit **Testen** berechnest du eine Variante, mit **Höhen vergleichen** alle fünf Schichthöhen. Die App verwendet einen lokalen Testkörper von 12 × 12 × 6 mm und prüft dessen Lage. Dein Projekt bleibt erhalten.
4. Übernimm das passende Profil, prüfe die Druckplatte und wähle den Prozess für dein Modell. Beginne bei **0,20 mm Standard**. Öffne nach dem Slicen die Vorschau und kontrolliere insbesondere erste Schicht, Ränder, Klammern und Stützen.

**Prüfstand** · Die Vorlagen wurden mit der eingebauten Engine digital geschnitten. Es gab keine Testdrucke an realen Geräten. Drucker mit Umbauten, anderer Firmware oder abweichender Kalibrierung benötigen eine eigene Prüfung. Vor einer Verwendung am Gerät die Start- und Endbefehle mit der Anleitung der konkreten Variante abgleichen. Die Vorlagen sind für lokalen G-Code-Export ausgelegt.

## Welche Modelle sind enthalten?

Die Abmessungen beschreiben den freigegebenen Druckbereich in Millimetern. Die Temperaturspalten nennen die **Grenzen dieser Vorlagen** in °C. Sie ergeben sich aus der vorgesehenen Materialauswahl. Ein höherer Herstellerwert erweitert diese Grenzen im Programm nicht.

| Modell und technische Quelle | Druckbereich | Materialauswahl | Düse bis | Bett bis |
| --- | --- | --- | ---: | ---: |
| [i3 Mega](https://store.anycubic.com/products/anycubic-i3-mega) | 210 × 210 × 205 | PLA | 230 | 60 |
| [Mega Pro](https://store.anycubic.com/products/mega-pro) | 210 × 210 × 205 | PLA, TPU | 240 | 60 |
| [Mega X](https://store.anycubic.com/products/mega-x) | 300 × 300 × 305 | PLA, PETG, TPU | 240 | 80 |
| [Mega SE](https://store.anycubic.com/products/mega-se) | 220 × 220 × 250 | PLA, PETG, TPU | 240 | 80 |
| [Mega Zero](https://store.anycubic.com/products/mega-zero) | 220 × 220 × 250 | PLA, TPU | 240 | Aus |
| [Mega Zero 2.0](https://store.anycubic.com/products/mega-zero-2-0-fdm-3d-printer) | 220 × 220 × 250 | PLA, PETG, TPU | 240 | 80 |
| [4Max](https://github.com/ANYCUBIC-3D/4MAX/blob/9b36eb13a2f908d09cf3a486035a81b88a7bd576/Configuration.h) | 215 × 215 × 300 | PLA | 230 | 50 |
| [Kossel Pulley (Linear)](https://github.com/ANYCUBIC-3D/ANYCUBIC_Kossel_Source_Code/blob/85a6b0968d58ff7db64fe00fd2a5553492237905/ANYCUBIC_Kossel_Beta2/Configuration.h) | Ø 180 × 300 | PLA | 230 | 60 |
| [Kossel Linear Plus](https://github.com/ANYCUBIC-3D/ANYCUBIC_Kossel_Source_Code/blob/85a6b0968d58ff7db64fe00fd2a5553492237905/ANYCUBIC_Kossel_Plus_Beta2/Configuration.h) | Ø 210 × 270 | PLA | 230 | 60 |

Für i3 Mega S, 4Max Pro, 4Max Pro 2, Chiron, Predator und Vyper gibt es bereits eigene Einträge. 4Max Metal, Harzdrucker und Laserbetrieb sind hier ausgenommen. Die Modellzuordnung orientiert sich am [Anycubic-Archiv](https://store.anycubic.com/collections/end-of-life).

### Unterschiede, die beim Auswählen wichtig sind

- **Mega Zero der ersten Generation** hat laut veröffentlichter Firmware keinen aktiven Bettsensor. Beide Betttemperaturen müssen 0 °C sein. Die App lässt nur die unbeheizte Platte zu und sperrt jeden Heizbettbefehl im erzeugten G-Code, einschließlich `M140 S0` und `M190 S0`. Beim **Mega Zero 2.0** ist das Heizbett vorgesehen. [Firmware des ursprünglichen Mega Zero](https://github.com/ANYCUBIC-3D/MEGA_ZERO/blob/09a451fbbc2e29158b1283f0f2d72c787ed614d7/Configuration.h) · [Daten des Mega Zero 2.0](https://store.anycubic.com/products/mega-zero-2-0-fdm-3d-printer)
- **Mega Pro** unterstützt unterschiedliche Betriebsarten. Diese Vorlage erzeugt ausschließlich Filamentdruck. Vor dem Einsatz muss die Laserbaugruppe gemäß Geräteanleitung entfernt sein. Druckkopf und Filamentmodus prüfen. Für das Heizbett und den Filamentdurchmesser dient die gemeinsame Definition von S und Pro als Abgleich. [Anycubic Mega Pro](https://store.anycubic.com/products/mega-pro) · [Cura-Definition für S und Pro](https://github.com/Ultimaker/Cura/blob/c08abd532e83567e2a5c530bbf418e8e020a43af/resources/definitions/anycubic_i3_mega_s.def.json)
- **4Max** hat in der veröffentlichten Firmware 215 mm Bettbreite und -tiefe. Cura führt 220 mm je Seite. Hier gelten die kleineren Firmwarewerte und die dort hinterlegte Vorheiztemperatur des Betts von 50 °C. [Anycubic-Firmware](https://github.com/ANYCUBIC-3D/4MAX/blob/9b36eb13a2f908d09cf3a486035a81b88a7bd576/Configuration.h) · [Cura-Definition](https://github.com/Ultimaker/Cura/blob/c08abd532e83567e2a5c530bbf418e8e020a43af/resources/definitions/anycubic_4max.def.json)
- **Kossel** setzt die beheizte Delta-Ausführung mit einem mittigen Nullpunkt voraus. Die Beta2-Firmware gibt 90 mm Radius und 300 mm Höhe vor, beim Plus 105 mm und 270 mm. Für den Plus führt Cura einen größeren Durchmesser von 240 mm. Die Vorlagen folgen den kleineren Werten der verlinkten Firmware. Die Fläche wird als einbeschriebenes 96-Eck geprüft. Der Druckkopf fährt bei der Referenzfahrt nach oben. Kalibrierung, erreichbare Höhe und entfernten Tastkopf vorab kontrollieren. [Kossel Beta2](https://github.com/ANYCUBIC-3D/ANYCUBIC_Kossel_Source_Code/blob/85a6b0968d58ff7db64fe00fd2a5553492237905/ANYCUBIC_Kossel_Beta2/Configuration.h) · [Plus Beta2](https://github.com/ANYCUBIC-3D/ANYCUBIC_Kossel_Source_Code/blob/85a6b0968d58ff7db64fe00fd2a5553492237905/ANYCUBIC_Kossel_Plus_Beta2/Configuration.h) · [Cura-Definition für den Plus](https://github.com/Ultimaker/Cura/blob/c08abd532e83567e2a5c530bbf418e8e020a43af/resources/definitions/anycubic_kossel_linear_plus.def.json)

## Startwerte für den ersten Vergleich

Jedes Modell hat fünf Prozesse für 0,12, 0,16, 0,20, 0,24 und 0,28 mm. Die erste Schicht ist jeweils 0,20 mm hoch. In den Profilen sind drei Wandlinien und zwei Skirt-Konturen vorgesehen, beim ursprünglichen Mega Zero drei Skirt-Konturen. Für den Skirt muss rund um das Modell genug freie Fläche bleiben.

| Filament | Düse beim Start / danach | Heizbett beim Start / danach | Düsenbereich | Volumenstrom als Vorgabe |
| --- | ---: | ---: | ---: | ---: |
| PLA | 210 / 205 °C | 60 / 55 °C | 190 – 230 °C | 6 mm³/s |
| PETG | 240 / 235 °C | 75 / 75 °C | 220 – 240 °C | 5 mm³/s |
| TPU | 230 / 225 °C | 35 / 35 °C | 200 – 240 °C | 2,4 mm³/s |

**Zwei Abweichungen** · Beim 4Max bleibt das Bett für PLA bei 50 °C. Beim ursprünglichen Mega Zero bleibt das Bett für PLA und TPU aus. Werte für Düse und Haftung mit dem Datenblatt der eigenen Spule abgleichen. Auch bei gleichem Materialnamen können flexible Filamente sehr unterschiedlich durch die Zuführung laufen.

Die Vorlagen begrenzen das Drucktempo auf 50 mm/s, Leerfahrten auf 80 mm/s und die XY-Beschleunigung auf 400 mm/s². Beim 4Max gelten 40 und 60 mm/s. Das Z-Tempo beträgt höchstens 4 mm/s, beim Kossel 10 mm/s. Beim Rückzug und Wiedervorschub sind bis 25 mm/s vorgesehen. Die Werte sind bewusst vorsichtige Vorgaben. Zum Abgleich dienen unter anderem die [Firmware des Mega X](https://github.com/ANYCUBIC-3D/MEGA_X_V1.2.6/blob/38c6846c4c4300a0f68cb3c48e64e245db3c6f77/Configuration.h), die [Firmware des i3 Mega](https://github.com/ANYCUBIC-3D/I3-MEGA/blob/0b84ad8be8cd357952da05dd4e8de09598307061/Marlin_TFT_CR_V1.1.1/Configuration.h) und die [Cura-Definition für den 4Max](https://github.com/Ultimaker/Cura/blob/c08abd532e83567e2a5c530bbf418e8e020a43af/resources/definitions/anycubic_4max.def.json).

### Was der G-Code macht

- Die Vorlagen verwenden Millimeter, absolute Raumkoordinaten und relative Extrusion. Für kartesische Drucker ist der Nullpunkt vorne links. Das Profil referenziert zuerst X und Y, danach Z und hebt die Düse auf 5 mm. Die Delta-Ausführungen referenzieren alle drei Türme gemeinsam.
- Das Heizbett erhält nur bei beheizten Modellen einen Sollwert. Die Startfolge wartet auf das Bett und danach auf die Düse. Die ersten Extrusionsbahnen liegen auf dem Skirt. Das Profil fährt keine feste Reinigungslinie an einer Bettkante.
- Die Endfolge wartet auf die Bewegungen und schaltet Düse, vorhandenes Heizbett und Bauteillüfter aus. Die kartesischen Vorlagen geben danach die Motoren frei. Die Delta-Vorlagen enthalten keinen ausdrücklichen Motor-Aus-Befehl. Die Firmware kann trotzdem eine eigene Abschaltzeit haben.
- Die Vorlagen enthalten keine automatische Messfahrt, keinen Speicherbefehl für Firmwareeinstellungen, keinen Laserbefehl und keinen Pausen- oder Werkzeugwechselbefehl. Temperaturstufen für die Düse sind innerhalb der zulässigen Materialwerte möglich. Die Software kann den Zustand des Druckers und die installierte Firmware beim lokalen Export nicht erkennen.

## Nachvollziehbare Prüfung

Die Geräteparameter liegen in [anycubic-legacy-models.json](../core/anycubic-legacy-models.json). [anycubic-legacy.cjs](../core/anycubic-legacy.cjs) erzeugt daraus die Maschinen, Prozesse und Materialvarianten auf Basis der eingebetteten Standardprofile. Die Start- und Endfolgen sind für dieses Projekt formuliert. Die verlinkten Firmware- und Profildateien dienen dem technischen Abgleich. Zum Benutzen der Vorlagen ist kein separater Slicer erforderlich.

Mit Node.js ab Version 24 lassen sich die getrennten Prüfungen im Quellverzeichnis ausführen.

```sh
node --test test/anycubic-legacy.test.cjs
node --test test/anycubic-legacy.integration.cjs
```

Der erste Lauf prüft 13 Fälle ohne installierte Engine. Der zweite benötigt den mitgelieferten Profilbestand und die lokale Orca-Engine. Seine 91 Tests umfassen die 85 Kombinationen aus neun Druckern, 45 Prozessen und 17 modellbezogenen Materialvorlagen. Sechs weitere Tests prüfen den Katalog, vertauschte Zero-Profile, beide Kreisbetten samt Sperrzonen, das kalte Bett mit Düsentemperaturstufen sowie absichtlich überhöhte Achsgeschwindigkeiten. Die Prüfungen erzeugen synthetische Geometrie, analysieren den G-Code lokal und starten weder eine Netzwerkverbindung noch einen Druck.

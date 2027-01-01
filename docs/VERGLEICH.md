# Welcher Drucker passt zum Auftrag?

Mit **Strg+K → Drucker vergleichen** kannst du dasselbe Modell auf zwei bis vier Druckerprofilen berechnen lassen. Unter macOS nimmst du **⌘+K**. Der Vergleich läuft lokal. Deine Arbeitsplatte, deine Filamentzuordnung und dein Drucker bleiben unverändert.

## Einen passenden Drucker finden

1. Öffne die Druckerauswahl. Du kannst einen Modellnamen, einen Hersteller oder deinen [eigenen Anzeigenamen](EINSTIEG.md#drucker-umbenennen) eingeben. Die Wörter dürfen in einer anderen Reihenfolge stehen.
2. Stelle den Durchmesser der tatsächlich eingebauten Düse ein. Zwei Drucker mit gleichem Namen und unterschiedlicher Düse können andere Schichthöhen, Materialien und Druckzeiten haben.
3. Über **Filter** kannst du nach verfügbaren Filamentplätzen, Materialsystem, Bettform und Bauraum eingrenzen. **Von der Platte** übernimmt die Abmessungen der angeordneten Bauteile. Rundbetten haben in den Ecken weniger Platz. Sperrflächen, Randabstände und Spülturm werden bei der anschließenden Berechnung geprüft.
4. Über **Vergleich** nimmst du weitere Profile dazu. Die Leiste zeigt deine Auswahl auch nach einer neuen Suche. Über das Kreuz am Eintrag entfernst du ihn aus dem Vergleich.

**Nur digital geprüfte Serienprofile** bezieht sich auf den lokalen Prüfkörper im [Druckerkatalog](PRINTERS.md). Ein erfolgreich berechneter Prüfkörper sagt noch wenig über die Druckqualität an deinem konkreten Gerät aus. Bei einem gesperrten Profil öffnet **Gesperrt** die Begründung.

## Gemessene Beispiele nachschlagen

Öffne **Drucker wählen → Profiltests**. Hier findest du die Ergebnisse der lokalen Windows-Prüfläufe mit den mitgelieferten Standardprofilen. Schalte bei Bedarf auf **English** um. Ein Klick auf eine Druckerzeile zeigt die zugehörigen Details. Über **Merken** sammelst du bis zu vier Profile, auch über mehrere Suchvorgänge hinweg. Mit **Auswahl ansehen** blendest du die anderen aus. **CSV** speichert alle aktuellen Treffer über sämtliche Seiten hinweg. Mit **In Kite vergleichen** berechnest du zwei bis vier ausgewählte Profile neu, auch mit deinem eigenen Modell.

- Für den **Kite-Anhänger** wurden 1.230 Kombinationen einfarbig und 208 zusätzlich vierfarbig berechnet. Für jede Probe hat Kite das 3MF-Projekt gespeichert, wieder geöffnet und ein zweites Mal berechnet. Zahl der Schichten, Werkzeuge und Wechsel sowie der Materialbedarf und die äußeren Wandgrenzen stimmten bei diesen Proben überein. Zeitschätzungen können leicht abweichen. Die 14 gesperrten Kombinationen bleiben mit Begründung sichtbar.
- Der Vierfarbtest setzt vier getrennte Plätze voraus. Je nach Drucker benötigst du dafür Zubehör. Ein K1 mit passendem Nachrüstsatz und ein K1 mit CFS-C können unterschiedliche Druckwege erzeugen. Prüfe, welche Ausführung zu deiner Hardware gehört. **Davon Turm** ist ein geschätzter Anteil des Gesamtgewichts. Er fehlt bei unklarer Zuordnung der Materialwege.
- Auf 479 Serienprofilen mit 0,4-mm-Düse wurden außerdem ein T-Profil und ein Flansch mit und ohne [Schrägen](SCHRAEGEN.md) geprüft. Das Gewicht vergleicht automatische Stützen mit einer bleibenden Schräge. Die freie Bahn vergleicht das ungestützte Ausgangsteil mit der Schräge. Die lokale Messung bezieht sich auf die bearbeiteten Höhen. Die Gesamtmessung kann ein Problem an einer anderen Stelle zeigen.
- Bei den [Restrollen](REICHWEITE.md) fand Kite für 406 dieser Profile an beiden Wechselstellen passende Pausenbefehle. Die übrigen 73 bieten hier nur die Planung. Ein Strich im Pausentest bedeutet, dass es für diese Düse keinen Datensatz gibt. Eine erfolgreiche Softwareprüfung belegt weder das Pausieren am Gerät noch den sicheren Wiederanlauf.

Öffne ein 0,4-mm-Profil, um zusätzlich die **Brückenprobe** zu sehen. Für den Profilvergleich werden fünf Öffnungen von 14, 17, 20, 23 und 26 mm mit 46° berechnet. Die Zahlen zu den Bahnen stammen vom erzeugten Druckcode. Der Wert für 3MF ist die größte Änderung der freien Länge nach Speichern, Öffnen und erneutem Slicen. Wie stark ein Faden durchhängt, lässt sich an diesen Zahlen nicht ablesen.

In der App speichert **Probe als 3MF speichern** die fünf Teile mit dem Serienprofil der gewählten Zeile. Die aktive Platte und ihre Filamente bleiben erhalten. Im eigenständigen Bericht kannst du alle Werte als CSV speichern. Für ein eigenes Filament und eine persönliche Messung öffne in Kite die **Brückenprobe** über Strg+K.

Unter **Nachweis → Brückenwinkel** kannst du den [Winkelkanal](BRUECKEN.md) für alle 479 freigegebenen 0,4-mm-Profile einsehen. Die Version 0.22 berechnete dafür 5.143 Varianten einschließlich der Ausgangslagen. Die erste Suche verkürzte die längste Strecke bei 351 Profilen. Mit Feinsuche waren es 377. Für 102 Profile blieb die Automatik bestehen. Die Ergebnisse gelten für einen Winkelkanal mit den Standardeinstellungen der jeweiligen Druckervorlage.

Öffne eine Zeile, um die längste freie Strecke und die unsicheren Enden getrennt zu vergleichen. Bei 462 Profilen erkannte das Raster mit der gewählten Einstellung für jede geprüfte freie Strecke der äußeren Brückenfüllung Auflage an beiden Enden. Andere Bahntypen können weiterhin frei liegen. Das Material kann auch zwischen zwei erkannten Auflagen durchhängen.

## Vier Profile in wenigen Minuten vergleichen

Wähle **Kite-Anhänger**, **PLA**, **Standard je Profil** und **Nach Profil**. Mit **Vergleich starten** berechnet Kite eine eigene Druckdatei je Profil. Ein Fehler oder eine fehlende Materialvorlage bei einem Kandidaten stoppt die übrigen Berechnungen nicht.

| Profil mit 0,4 mm Düse | Schicht | Erste Schicht | Zeit | Material |
| --- | --- | --- | --- | --- |
| Creality K1 | 0,20 mm | 0,20 mm | 11 min 54 s | 6,24 g |
| Anycubic Kobra 2 Pro | 0,16 mm | 0,24 mm | 13 min 24 s | 6,71 g |
| Bambu Lab A1 | 0,20 mm | 0,20 mm | 17 min 51 s | 6,63 g |
| Prusa MK4 | 0,20 mm | 0,20 mm | 17 min 28 s | 6,08 g |

Diese Werte stammen aus dem Windows-Test mit den Serienprofilen. Der Kobra erzeugte 22 Schichten, die übrigen Drucker jeweils 18. Verschiedene Düsen, Materialien, eigene Varianten, Anfahrwege und Einstellungen können die Zahlen ändern. Die hervorgehobenen Werte zeigen jeweils die kürzeste Schätzung und den geringsten Bedarf innerhalb der berechneten Auswahl.

## Was wird angeglichen?

- **Schichthöhe** und **Erste Schicht** zeigen vorrangig die Werte aus der erzeugten Druckdatei. Dadurch werden auch ergänzte Standardwerte und druckerspezifische Anpassungen sichtbar.
- **Gleiche Schichthöhe** sucht einen geeigneten Prozess und setzt die reguläre Schichthöhe auf deinen Wert. Die erste Lage, Kühlung, Linienbreiten, Beschleunigung und sonstigen Vorgaben bleiben druckerspezifisch. Außerhalb des zulässigen Bereichs siehst du einen Hinweis.
- **Feine Details**, **Schnell** und **Oberfläche** verwenden die jeweiligen Druckziele des Profils. Prüfe deshalb immer die tatsächlich gewählte Schichthöhe.
- Bei **Material** zeigt eine Angabe wie **2/4**, wie viele Profile diese Materialart anbieten. Zur Auswahl PLA zählt auch PLA Basic. Spezialmischungen wie PLA Tough oder PLA mit Fasern bleiben eigene Materialarten. **Jeweils Vorgabe** erlaubt unterschiedliche Kunststoffe. Prüfe im Ergebnis das konkrete Material und die Druckplatte.
- **Automatisch** verwendet normale automatische Stützen. **Aus** deaktiviert die Stützen. Mit **Auflage prüfen** misst Kite zusätzlich den längsten erkannten Bahnabschnitt ohne ausreichende Auflage. Eine Null ist keine Garantie für einen erfolgreichen Druck. Ohne diese Zusatzprüfung ist der Vergleich schneller.
- **Bei Platzmangel drehen** erlaubt eine Drehung um 90° in der Druckebene. Ausrichtung und Größe aller Teile zueinander bleiben erhalten. Die Karte nennt eine verwendete Drehung.

## Deine eigene Platte

Wähle **Aktive Platte**. Kite übernimmt die druckbaren Volumen, Gruppen und Farbflächen sowie negative Körper und Stützmarkierungen. Die Druckteile müssen auf dem Bett stehen. Bei angefügten Haftohren oder nicht unterstützten Modifikatoren erhältst du einen Hinweis.

Die Probe übernimmt die Geometrie und ordnet die tatsächlich benutzten Farben fortlaufenden Plätzen zu. Der Vergleich verwendet für diese Plätze dieselbe Materialvorlage. Wähle **Einfarbig testen**, wenn die Zahl verfügbarer Plätze nicht reicht. Bei einem Modell mit verschiedenen Kunststoffen oder löslichen Stützen kontrolliere die Materialbelegung vor einem echten Auftrag erneut.

Die vollständigen bisherigen Prozesseinstellungen, objektbezogene Parameter, eigene Höhenverläufe und Pausen sind von der Probe ausgenommen. Schichtaktionen kannst du nach dem Öffnen einer Vergleichskopie erneut einrichten.

## Ein Ergebnis mitnehmen

- **3MF speichern** legt eine eigenständige Platte für das gewählte Druckerprofil an. Öffne sie und kontrolliere zuerst Material, Bett, Stützen, Schichten und Druckwege. Mit **Zurück** gelangst du zu deinen ausgewählten Kandidaten.
- **CSV** enthält die Profilkennungen, Prozess- und Materialnamen, Schicht- und Zeitwerte, den Materialbedarf und Hinweise. Enthaltene Anzeigenamen oder Profilnamen können persönlich sein. Prüfe die Datei vor dem Teilen.
- **Abbrechen** beendet den laufenden Vergleich. Der Zustand der ursprünglichen Platte bleibt erhalten. Es gibt keine Übertragung an ein Gerät und keine Bestandsbuchung.

## Besondere Druckerprofile

- Bei **Raise3D Pro3** und **Pro3 Plus** für 0,4 mm belegt das linke oder rechte Einzelkopfprofil genau einen Materialplatz. Die Druckdatei steuert dabei T0 oder T1 an. Für zwei Druckköpfe zusammen wählst du **Dual** mit dem dafür vorgesehenen Bauraum. Kite überprüft die Zuordnung auch vor der Freigabe älterer Aufträge. Die Zuordnung der physischen Werkzeuge ist im [Raise3D-Handbuch](https://support.raise3d.com/ideaMaker/5-1-3-14-gcode-15-445.html) beschrieben.
- Das **Goofoo Velo+ Tool**-Profil hat eine eigene Startsequenz für einen oder zwei belegte Plätze. Die Düsentemperatur der ersten Lage wird je Platz aufgelöst. Die Ausgabeprüfung kontrolliert die Werkzeugwahl und das Abschalten beider Düsen. Der Vergleich behält den im Profil angegebenen Bauraum. Prüfe die Gerätevariante und die tatsächliche Firmware vor einem Druck. Die verwendeten Temperaturbefehle sind in der [Klipper-Dokumentation](https://www.klipper3d.org/G-Codes.html) erklärt.
- Für **TiQ 2** und **TiQ 8** gilt bei den Serienprofilen ein Filamentdurchmesser von 1,75 mm. Ältere Dateien mit abweichenden Angaben müssen neu berechnet werden. [TiQ 2 Datenblatt](https://solution.innovatiq.com/innovatiq/CustomUpload/374O357O340O370O356O369O350O326O356O369O364O352O365O337O356O367O337O352O367O/Brochure_TiQ2_english.pdf#page=6) · [TiQ 8 Datenblatt](https://www.arburg.com/media/daten/publications/brochures/innovatiQ_TiQ8_de.pdf#page=6)
- Beim **Ginger G1** im 1,2-mm-Profil bezeichnet der Vorschub ein Granulatvolumen. Die rechnerische Querschnittsfläche beträgt 1 mm². Die Auswertung zeigt das Volumen in cm³. Die Spulenplanung entfällt. Prüfe insbesondere, ob die Düse und die Kalibrierung zur jeweiligen Maschine passen. [Angaben des Herstellers zur volumetrischen Extrusion](https://wiki.gingeradditive.com/g1/machine/specifications/)
- Beim **Snapmaker U1** kannst du einheitliche Düsen mit 0,2, 0,4, 0,6 oder 0,8 mm auswählen. Der Eintrag für eine Kombination aus 0,4 und 0,6 mm bleibt gesperrt. Die [Hinweise von Snapmaker](https://wiki.snapmaker.com/en/snapmaker_u1/hot_end_guide) schließen unterschiedlich große Düsen innerhalb desselben Auftrags aus.

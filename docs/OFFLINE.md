# Offline-Aufträge und Kopierbelege

Nach der [Ausgabe auf USB-Stick oder Speicherkarte](DATENTRAEGER.md) erhält jede erfolgreich zurückgelesene und geprüfte Datei einen lokalen Kopierbeleg. Du kannst dieselbe Datei später einmal, mehrmals oder gar nicht drucken. **Das Kopieren allein ändert weder den Druckverlauf noch den Filamentbestand.** Die App startet über diese Ansicht keinen Druck.

## Vom Datenträger zum ersten Eintrag

1. Wähle nach der Ausgabe **Offline-Aufträge**. Du erreichst die Übersicht auch über das USB-Symbol im Druckverlauf, über die Suche und über einen eingerichteten Datenträger-Drucker. Bei diesem Gerät stehen die letzten Kopien für sein Profil.
2. Öffne den Beleg. Gleiche Dateiname, Zeitpunkt, Druckerprofil, Plattennummer und geplante Farben ab. Unter **Datei prüfen** kannst du eine Datei erneut auswählen. Die App vergleicht Länge und SHA-256 mit dem ursprünglichen Beleg. Ein Abbruch lässt das letzte Prüfergebnis stehen. Bei einer Abweichung prüfe, ob du die richtige Datei ausgewählt hast.
3. Schau zuerst unter **Mögliche Treffer im Verlauf** nach, falls dieser Bereich erscheint. Hast du denselben Druck bereits erfasst, nutze **Ansehen** und **Verknüpfen**.
4. Fehlt der Druck im Verlauf, wähle nach dem tatsächlichen Druck **Druck erfassen**. Trage Ergebnis, Drucker und den wirklichen Beginn in Ortszeit ein. Eine unbekannte Dauer lässt du leer. Ist der Druck gerade fertig geworden, gib seine Dauer in Stunden, Minuten und Sekunden ein und klicke **Jetzt beendet**. Die App berechnet den Beginn. Die geplante Zeit bleibt separat.
5. Mit **Nur den Druck erfassen** bleibt der Verbrauch offen. Du kannst ihn später über **Verbrauch nachtragen** ergänzen. Für eine unmittelbare Buchung wähle **Mengen eintragen**. Erst nach der abschließenden Prüfung und Bestätigung wird der Eintrag gespeichert.

**Beispiel** Ein Gehäuse ist nach 18 Minuten fehlgeschlagen. Erfasse den Fehlversuch mit 18 Minuten und dem tatsächlich verbrauchten Material. Druckst du dieselbe Datei später erfolgreich, nimm **Weiteren Druck erfassen**. So stehen zwei Versuche mit ihren jeweiligen Zeiten und Kosten unter einem Beleg.

## Drucker und Spulen wählen

Ein **Datenträger**-Drucker wird im Verlauf direkt seinem eingerichteten Gerät zugeordnet. Öffnest du dessen Kopierbeleg über die Druckeransicht, ist das passende Gerät vorausgewählt. Kontrolliere es besonders bei mehreren Maschinen desselben Modells. Die Platzbelegung pflegst du von Hand. Eine erst nach dem Druckbeginn zugeordnete Spule ist kein Beleg für die frühere Belegung und wird deshalb nicht vorgewählt.

Bei **Profil**, **Eigener Name** und einem übernommenen **Gerätenamen** entsteht eine eigene lokale Gruppe im Verlauf. So kann ein späterer Import von einem Netzwerkdrucker den manuell erfassten Druck nicht überschreiben. Gib mehreren Geräten desselben Profils verschiedene Namen.

Wähle die wirklich verwendete Rolle je Platz. Du kannst nach Name, Charge, eigenem Code, Material und Lagerort suchen. Ein manueller Platz mit plausibler zeitlicher Zuordnung oder die bei der Planung ausgewählte Rolle dient als Vorschlag. Prüfe jede Auswahl, insbesondere nach Rollenwechseln.

| Messart | Was du einträgst | Berechnung |
|---|---|---|
| Gramm | Verbrauchtes Filament ohne Spulenkörper | Die App berechnet die entsprechende Länge aus Durchmesser und Dichte der gewählten Rolle. |
| Meter | Tatsächlich verbrauchte Länge in Metern | Die App rechnet die Länge mit den Spulendaten in Gramm um. |
| Vorher und nachher wiegen | Bruttogewicht derselben Spule in Gramm mit identischer Ausstattung | Nur die Differenz wird abgebucht. Bei hinterlegtem Leergewicht wird das Endgewicht zusätzlich auf Plausibilität geprüft. |
| Planmenge schätzen | Geschätztes Gewicht aus der kopierten Datei | Nur bei erfolgreichem vollständigem Druck mit eindeutiger Mengenaufteilung. Materialart, Farbe und Durchmesser müssen passen. Eine weitere Bestätigung ist erforderlich. |
| Nicht verwendet | Keine Menge für diesen Platz | Der Platz erhält keine eigene Buchung. |

**Beispiel für die Waage** Vor dem Druck wiegt dieselbe Rolle 629,5 g, danach 604,5 g. Der Verbrauch beträgt 25 g. Bei 20 €/kg sind das 0,50 € Materialkosten. Hatte die App 430 g Restbestand gespeichert, bleiben nach der Buchung 405 g. Abweichungen zwischen dem gewogenen Netto und dem errechneten Rest klärst du separat mit der [Inventur](LAGER.md).

Bei mehreren Farben kannst du Messarten kombinieren. **Plangewichte einsetzen** ist verfügbar, solange du noch keine Mengen eingetragen hast. Du kannst die Messart je Platz danach ändern. Hat eine Rolle während des Drucks nicht gereicht, füge die zweite über **Weitere Spule** hinzu. Führe jede physische Spule nur einmal auf. Bei einem Abbruch oder Fehlversuch sind die Plangewichte der ganzen Platte gesperrt.

## Vor dem Buchen prüfen

- Die Zusammenfassung trennt Eigenangaben und Schätzungen. Pro Rolle siehst du die Abbuchung, die Materialkosten und den heutigen Bestand davor und danach. Planpreise stammen vom Kopierzeitpunkt. Für die Buchung zählt der Preis pro Kilogramm der tatsächlich gewählten Spule.
- Prüfe bei einer Inventur oder Bestandskorrektur nach dem Druckbeginn, ob der Verbrauch schon im eingegebenen Rest enthalten war. **Bereits berücksichtigte Mengen nicht noch einmal abziehen.** Im Zweifel speichere zunächst nur den Druck.
- Spulen mit laufendem Druck, fehlendem Bestand oder ungültigen Werten werden für die Buchung gesperrt. Ändert sich eine geprüfte Zuordnung oder Menge bis zur Bestätigung, gehe zurück und prüfe sie erneut.
- Sind mehrere Belege mit derselben Prüfsumme oder passende Druckeinträge vorhanden, kontrolliere Gerät und Zeitpunkt. Für einen weiteren Versuch bestätige ausdrücklich, dass der Druck noch nicht erfasst wurde. Überlappende Zeiten auf demselben Offline-Drucker sind gesperrt.
- Der Verbrauch lässt sich nur einmal als vollständiger Nachtrag buchen. Bereits vorhandene Zuordnungen bleiben im Verlauf erhalten. Eine falsche Buchung kannst du beim jeweiligen Filament stornieren. Ergänze danach nur die offene Menge im Druckverlauf. Das Ändern des Druckergebnisses allein storniert keine Buchung.

## Vorhandene Drucke verknüpfen

Die Vorschläge vergleichen den Dateinamen ohne Ordner und berücksichtigen eine mögliche Zeitabweichung von 90 Sekunden zwischen Kopie und gemeldetem Beginn. Gleich benannte G-Code-Dateien und Druckpakete können deshalb nebeneinander auftauchen. Gleiche Dateinamen belegen nicht, dass die Druckdaten identisch sind. Umbenannte Dateien werden gegebenenfalls nicht erkannt. Prüfe den Verlauf auch dann, wenn kein Vorschlag erscheint.

Laufende oder ungeklärte Drucke, abweichende bekannte Profile und bereits anderweitig verknüpfte Einträge sind gesperrt. **Verknüpfen** stellt nur einen Bezug zum vorhandenen Eintrag her. Alle Buchungen, Notizen und Bewertungen bleiben bei diesem einen Druck. **Verknüpfung aufheben** entfernt ausschließlich den nachträglich gesetzten Bezug. Bei einer fehlenden oder widersprüchlichen Verknüpfung prüfe die Sicherung und löse bei Bedarf den fehlerhaften Verweis.

Über **Verlauf** öffnest du den zugehörigen Auftrag im [Drucktagebuch](DRUCKTAGEBUCH.md). **Zum Kopierbeleg** führt zurück. Speichere Änderungen an den Drucknotizen vor dem Wechsel.

## Wiederfinden, Kosten und Export

- **Offen** umfasst Kopien ohne Druck und Belege mit Prüfbedarf. **Verbrauch offen** zeigt Drucke mit fehlender oder unvollständiger Zuordnung. **Mit Schätzung** und **Verknüpft** grenzen die Auswahl weiter ein.
- Unbenutzte oder überholte Kopien kannst du **Zurückstellen**. Im Filter **Zurückgestellt** kannst du sie wieder öffnen. Die Datei auf dem Datenträger bleibt unangetastet.
- Die Suche findet unter anderem Namen, Filament, Notizen und Prüfsummen. Der Zeitraum bezieht sich auf den Kopierzeitpunkt. Die Summen zählen alle zur Auswahl gehörenden Drucke mit wirksamen Buchungen. Fehlende Preise ergeben keinen erfundenen Nullpreis. Strom und weitere Betriebskosten findest du im Verlauf.
- **Auswahl als CSV** berücksichtigt alle gefilterten Seiten. Die Zeilen enthalten eine laufende Belegnummer innerhalb dieses Exports und je tatsächlichem Druck eine eigene Zeile. Die Plandaten stehen einmal je Beleg. Zeitpunkte sind in UTC angegeben, Dauern in Sekunden, Mengen in Gramm und Kosten in Euro. Leere Felder stehen für fehlende Angaben. Dateinamen, Prüfsummen, lokale Kennungen, Gerätebezeichnungen und Freitext fehlen bewusst. Zeitpunkte und Mengen können dennoch Rückschlüsse auf die Nutzung erlauben.
- Die lokalen Belege enthalten die zum Wiederfinden nötigen Angaben einschließlich Dateiname, Profil, Prüfsumme und deiner Notizen. Sie speichern weder den Zielpfad noch die Druckdatei selbst. Behandle Sicherungen entsprechend vertraulich. Bei einem Speicherfehler speichert **Speichern wiederholen** die bereits erfasste Änderung erneut. Lass das Programm geöffnet und trage denselben Druck nicht noch einmal ein.

## Technische Prüfung

`node --test test/offline-records.test.cjs test/offline-usage.test.cjs` prüft mit synthetischen Daten unter anderem wiederholte Kopierbestätigungen, unvollständige Angaben, Platzzuordnungen, Fehlversuche, Messwerte, einzelne Stornos und den gefilterten CSV-Export. Die zusätzlichen [Datenträgertests](DATENTRAEGER.md) prüfen die Kopier- und Vergleichsfunktion in temporären Ordnern. Diese Prüfungen sagen nichts über die Lesbarkeit eines bestimmten Speichermediums am realen Drucker aus.

# Bibliothek

Bewahre eine Baugruppe für das nächste Projekt auf oder halte mehrere Stände eines ganzen Projekts fest. Die Bibliothek liegt im lokalen Datenordner von Kite Slicer. Sie nimmt ausschließlich Inhalte auf, die du selbst auswählst. Es gibt keine Ordnersuche im Hintergrund, kein Konto und keinen Upload.

## Erster Eintrag

1. Öffne ein Modell oder ein Projekt. Für ein wiederverwendbares Ersatzteil wählst du es auf der Druckplatte aus.
2. Wähle im Projektmenü **In Bibliothek aufnehmen**. Unter Windows geht das auch mit **Strg + Umschalt + L**, auf dem Mac mit **⌘ + Umschalt + L**.
3. Entscheide, was du aufbewahren möchtest.

   | Auswahl | Gespeicherter Inhalt |
   | --- | --- |
   | **Auswahl** | Alle gewählten Modelle einschließlich ihrer Gruppen und Modifikatoren. Zusammengehörige Teile bleiben in der ursprünglichen Reihenfolge. |
   | **Druckplatte** | Die aktive Platte mit allen Modellen, Plattenprofil, Plattennotiz, Schichtaktionen und Spülturmposition, sofern vorhanden. |
   | **Projekt** | Alle Platten einschließlich leerer Platten, die aktive Ansicht der Plattenliste und die gemeinsamen Prozess- und Filamentwerte. |

4. Wähle **Neuer Eintrag**, gib einen Namen ein und ergänze bei Bedarf Schlagwörter, Notizen und einen Versionshinweis. Markiere häufig benötigte Teile mit dem Stern.
5. Bestätige mit **Aufnehmen**. Die Bibliothek speichert eine eigene Kopie. Weitere Änderungen im Arbeitsbereich aktualisieren diesen Stand erst dann, wenn du wieder ausdrücklich eine Version aufnimmst.

Ein Beispiel für einen Eintrag ist „Zahnradpaar M4“ mit den Schlagwörtern „Getriebe, M4, Werkstatt“. In den Notizen ist Platz für Montageanleitung, Passung und Druckerfahrungen. Der Versionshinweis beschreibt die Änderung an genau diesem Stand.

## Wiederfinden und prüfen

Öffne **Bibliothek** im Projektmenü oder mit **Strg + L** beziehungsweise **⌘ + L**. Über die linke Spalte filterst du nach Favoriten, aktuellem Druckerprofil, Inhaltstyp und Schlagwort. Mehrere Wörter im Suchfeld müssen gemeinsam vorkommen. Die Suche berücksichtigt auch Notizen, Material, Modellnamen, Farbwerte und den aktuellen Versionshinweis. Großschreibung und Umlaute spielen dabei keine Rolle.

Jede Karte zeigt die neuesten Modelldaten. Bei einem Projekt mit mehreren Platten stammt das Bild von der gespeicherten aktiven Platte oder der ersten belegten Platte. Im rechten Bereich kannst du Version und Druckplatte wechseln und das Bild in Vierteldrehungen betrachten. Die Anzeige nennt Größe, Düse, Prozess, Material und Dateigröße.

Die Bilder werden lokal aus den Dreiecken, den räumlichen Transformationen und den Farben der Bauteile berechnet. Bei fein unterteilten bemalten Flächen gilt die vorherrschende Farbe des Dreiecks. Hilfskörper und spätere Druckbahnen erscheinen in der Miniatur nicht. Bei sehr aufwendigen Netzen kann die Bildberechnung entfallen. Der Stand bleibt verfügbar.

## Einfügen oder als Kopie öffnen

**Bauteile einfügen** ergänzt das laufende Projekt. Bei mehreren Platten wählst du rechts zuerst die Quellplatte. Das Einfügen übernimmt deren Modelle gemeinsam und hält ihre Lage zueinander fest. Die neue Gruppe erhält eigene Kennungen. Das Original in der Bibliothek bleibt erhalten.

1. Wähle die aktive Platte oder eine neue Druckplatte. Bereits auf der Zielplatte platzierte Teile bleiben stehen. Im unveränderten Beispielprojekt ersetzt die neue Platte das Beispiel.
2. Prüfe Maßstab, Abstand und die erlaubte Drehung. **100 %** erhält die Originalgröße. **Einpassen** schlägt bei Übergröße eine Verkleinerung vor. Die folgenden Konturprüfungen berücksichtigen zusätzlich belegte Flächen und Sperrzonen. Ein Größenwechsel verändert ebenso Bohrungen, Abstände und Passungen. **Originalgröße** setzt den Maßstab zurück.
3. Die Zuordnung bevorzugt passendes Material und ähnliche Farben. Prüfe die Zielplätze einzeln. Bei Bedarf ergänzt **Farben ergänzen** neue Plätze mit verfügbaren Materialprofilen, soweit der Zieldrucker sie unterstützt. Die bestehenden Plätze, ihre Spulenzuweisungen und die bisherigen Felder der Spülmatrix bleiben erhalten. Einfarbige Ziele können mehrere Quellfarben auf einen Platz zusammenlegen. Die Vorschau weist auf Unterschiede hin.
4. Übernimm bei Bedarf passende Objektwerte und variable Schichthöhen. Die Höhenpositionen folgen dem Maßstab, die eingestellten Schichtdicken bleiben unverändert. Bei einem anderen Druckerprofil gelten die zulässigen übertragbaren Werte des Ziels. Auf einer neuen Platte desselben Druckerprofils lassen sich ein verfügbares Prozessprofil und Schichtaktionen ausdrücklich übernehmen. Auf einer vorhandenen Platte bleiben deren Prozess und Aktionen gültig. Prüfe deshalb, ob sich dort schon Pausen oder Farbwechsel befinden.
5. In der Draufsicht erkennst du die neuen und vorhandenen Teile, den Spülturm und die Sperrflächen. **Einfügen** wird erst nach der Positionsprüfung verfügbar. Ein einziger Schritt **Rückgängig** nimmt den gesamten Vorgang zurück, einschließlich neuer Filamentplätze.

Die Suche hält den ausgewählten Satz zusammen, auch wenn ein Teil einzeln anders mehr Platz hätte. Unterschreiten die enthaltenen Gruppen bereits untereinander den Abstand, wähle einen passenden Abstand, eine andere Auswahl oder öffne eine Kopie. Die Position wird gegen die projizierten Konturen geprüft. Druckerprofil, Haftungsrand, Schürze, Stützen, Freiraum beim objektweisen Druck und Spülturm beeinflussen die Planung. Prüfe nach dem Slicen besonders die tatsächliche Ausdehnung der Stützen, des Spülturms und die Bewegungen des Druckkopfs.

**Als Kopie öffnen** lädt den kompletten gewählten Versionsstand als neues, ungespeichertes Projekt. Auch bei einer einzelnen Auswahl oder Platte ist das möglich. Bei ungespeicherten Änderungen kannst du vorher speichern oder abbrechen. Fehlt das ursprüngliche Druckerprofil, bietet Kite das aktuelle Profil an. Kontrolliere danach Farben, Maße und Prozess. Ein eigenes Geräteprofil wird in der Bibliothek anonymisiert. Ein Start- oder Endskript, eine Druckerverbindung oder ein lokales Spulenkennzeichen wird daraus nicht übernommen.

## Versionen und Papierkorb

Mit **Neue Version aufnehmen** ergänzt du einen Eintrag aus dem aktuellen Arbeitsbereich. Alternativ wählst du beim Aufnehmen unter **Speichern als** einen vorhandenen Eintrag derselben Art. Bei unveränderten Modelldaten bleibt die Versionsnummer samt Versionshinweis erhalten. Name, Notizen, Schlagwörter und Favorit gelten für den gesamten Eintrag. Der Stift neben dem Titel bearbeitet sie direkt.

Du kannst ältere Stände einfügen und als Kopie öffnen. **Als neueste Version übernehmen** legt einen weiteren Stand an, der auf die ältere Geometrie verweist. Dazwischenliegende Stände bleiben erhalten. **Alte Versionen entfernen** löscht nach Bestätigung nur die markierten älteren Stände. Das lässt sich nur aus einer Sicherung zurückholen.

Ein gelöschter Eintrag bleibt mit allen Versionen im **Papierkorb**. Dort kannst du ihn zurückholen, einzeln endgültig löschen oder den Papierkorb über **Speicher** leeren.

## Sicherung und Umzug

- **Sammlung sichern** erstellt eine Datei mit der Endung `.slicerlib`. Wähle die aktiven Einträge, die gefilterte Ansicht oder einen einzelnen Eintrag. Alle Versionen sind vorausgewählt. Optional speicherst du nur die jeweils neueste. Der Papierkorb bleibt außen vor.
- **Notizen und Versionshinweise mitnehmen** ist bei jeder Sicherung zunächst ausgeschaltet. Für eine vollständige private Kopie aktiviere diese Option. Dann sind auch Plattennotizen enthalten.
- **Sammlung laden** prüft die gewählte Datei vor der Übernahme. Prüfe die Liste und markiere die gewünschten Einträge. Gleiche Namen, Inhaltsart und ein übereinstimmender aktueller Modellstand dienen zur Erkennung möglicher Duplikate. Bei bewusst weggelassenen Plattennotizen kann der gleiche Modellstand ebenfalls erkannt werden. Die Auswahl ist 15 Minuten gültig. Bei Änderungen der Datei ist eine erneute Prüfung nötig. Jeder gewählte Eintrag wird als eigene Kopie angelegt.
- Eine Sammlung enthält Modellgeometrie, technische Profilbezüge, Farben, Modell- und Plattennamen, Eintragstitel und Schlagwörter. Texte oder QR-Inhalte im Modell bleiben sichtbar. Prüfe diese Inhalte vor einer Weitergabe. Die Datei ist unverschlüsselt. Vorschaubilder entstehen bei der Übernahme neu.
- Die Sammlung enthält keine Konten, Adressen, Zugangsdaten, Spulenbindungen, Preise, Ausgabedateien oder Maschinenprogramme aus dem lokalen Arbeitsbereich. Freitext und Modellbeschriftungen bestimmst du selbst. Einträge aus fremden Sammlungen werden als Daten ausgewertet. Das Laden startet keinen Druck und öffnet keine Geräteverbindung.

## Speicher und Grenzen

**Speicher** zeigt Projektdateien, Bilder, Katalog, gemeinsame Dateien und den durch ältere Versionen oder den Papierkorb belegten Platz. Identische Daten mehrerer Einträge und Versionen liegen nur einmal auf der Platte. Die letzte Referenz bestimmt, wann Speicher frei wird. **Dateien prüfen** vergleicht den lokalen Katalog und die Prüfsummen der gespeicherten Modelle und Bilder. Bei einer Beschädigung kannst du einen früheren Stand verwenden oder eine Sicherung laden.

Der Katalog unterstützt bis zu 2.000 Einträge einschließlich Papierkorb und insgesamt 10.000 Versionen. Eine einzelne komprimierte Projektkopie darf bis zu 214 MiB groß sein. Für eine portable Sammlung gelten 310 MiB Dateigröße und 640 MiB gemeinsames Entpacklimit der enthaltenen Stände. Bei großen Beständen sichere mehrere gefilterte Sammlungen. Die Einfügeplanung unterstützt pro Zielplatte bis zu 2.000 Modelle und prüft den zusammenhängend bewegten Satz innerhalb der Rechengrenzen der [Plattenoptimierung](NESTING.md). Bei Überschreitung kannst du das ganze Projekt als Kopie öffnen oder kleinere Auswahlen aufnehmen.

# Präzise messen und ausrichten

Unter **Vorbereiten** öffnest du das Werkzeug per Rechtsklick auf ein Bauteil über **Messen und ausrichten**. Über die Befehlssuche erreichst du **Präzise messen**, **Winkel messen**, **Wanddicke messen** und **Teile ausrichten** einzeln.

Im schnellen Messwerkzeug **D** übernimmt **Präzise messen und ausrichten** die bereits gesetzten Punkte. Ein Punkt auf dem freien Druckbett bleibt als freier Messpunkt erhalten. Zum Ausrichten eines Bauteils wählst du einen Bezug direkt am Modell.

## Beispiel mit zwei Bohrungen

1. Wähle **Abstand** und unten **Achse**. Klicke jeweils auf die Innenwand oder die markierte Mitte der beiden Bohrungen.
2. Lies den Achsabstand ab. Ein dritter Klick beginnt eine neue Messung. Zum Korrigieren eines einzelnen Bezugs klickst du vorher auf **A** oder **B**.
3. Über **Kreise** findest du auch verdeckte Bohrungen. Suche nach Teilname oder Durchmesser. Die Zeilen zeigen die Koordinaten, die Zieltaste zentriert die Ansicht.
4. Über **Mitte der Achse**, **Stirnkreis 1** oder **Stirnkreis 2** entscheidest du, welcher Punkt der Bohrung als Bezug dient. Bei einer Senkung endet der gerade Bohrungsabschnitt am Übergang zum Konus. Der äußere Kreis der Senkung ist ein eigener Bezug.
5. Mit **Merken** legst du das Maß im Messprotokoll ab.

Bei zwei parallelen Bohrungen mit 6 mm Durchmesser und 46 mm Achsabstand beträgt der Abstand zwischen den projizierten Kreisprofilen 40 mm. **Oberflächen der beiden Teile** misst dagegen den kleinsten Abstand der vollständigen Dreiecksnetze. Zwei Lager mit jeweils 28 mm Außendurchmesser können im gleichen Beispiel nur 18 mm voneinander entfernt sein.

## Ansicht und Fangarten

Linksklick setzt einen Bezug. Ziehen mit links dreht die Ansicht. Ziehen mit rechts verschiebt sie. Das Mausrad zoomt. Mit **F** passt du die sichtbaren Teile ein. Das Auswahlfeld oben links blendet auf Wunsch alle Teile bis auf eines aus. Die Zieltaste neben einem Bezug holt ihn ins Bild.

| Taste | Fangart | Welcher Bezug entsteht |
| --- | --- | --- |
| 1 | Auto | Passender Kreis, Mantel, Eckpunkt, Kantenmittelpunkt, Kante oder ebene Fläche nahe dem Mauszeiger |
| 2 | Punkt | Treffpunkt auf einem konkreten Dreieck |
| 3 | Ecke | Nächster Eckpunkt am Rand der getroffenen Fläche |
| 4 | Kante | Lotfuß auf einer Randkante, begrenzt auf ihre Endpunkte |
| 5 | Mitte | Mittelpunkt der gesamten geraden Kante |
| 6 | Fläche | Zusammenhängende ebene Dreiecke samt Fläche und Normalenrichtung |
| 7 | Zentrum | Flächenschwerpunkt unter Berücksichtigung von Aussparungen im Netz |
| 8 | Kreis | Mittelpunkt eines erkannten Kreisrandes |
| 9 | Achse | Mittelachse eines erkannten Zylinders oder einer Bohrung |

**Umschalt** aktiviert vorübergehend den Eckfang. Die **Rücktaste** entfernt den letzten oder gerade zur Bearbeitung gewählten Bezug. Die Tasten gelten außerhalb von Eingabefeldern. Bei der Wandmessung gilt stets der echte Oberflächentreffer.

Gerade Teilkanten werden zusammengefasst. Innere Dreiecksdiagonalen auf einer ebenen Fläche bleiben dabei außen vor. Ein Flächenschwerpunkt kann etwa bei einem Ring im leeren Raum liegen.

## Die Messmethoden

**Abstand** zeigt bereits für einen einzelnen Bezug die Kantenlänge, den Flächeninhalt, die Höhe oder den Durchmesser an. Bei erkannten Zylindern siehst du zusätzlich die Länge des geraden Abschnitts. Bei schrägen Stirnseiten gilt die Länge auf der Achse.

| Methode | Bedeutung |
| --- | --- |
| Kürzester Abstand der Bezüge | Kanten sind endliche Strecken. Bei Flächen und Achsen gelten die unbegrenzte Ebene und die unendliche Gerade. Kreise und ausgewählte Zentren gehen als Punkte ein. |
| Gewählte Punkte direkt | Direkte räumliche Verbindung der markierten Punkte A und B |
| Oberflächen der beiden Teile | Kleinster Abstand zwischen zwei verschiedenen Dreiecksnetzen. Die Klicks bestimmen die Bauteile. |

Sich schneidende Ebenen und Achsen haben Abstand null, selbst wenn der Schnittpunkt weit außerhalb der Modelle liegt. Der Oberflächenabstand ist ebenfalls null, wenn sich die Netze berühren oder schneiden. Die Eindringtiefe bleibt dabei unbekannt. Liegt ein geschlossener Körper vollständig innerhalb eines zweiten, kann der Abstand zwischen den Oberflächen positiv sein.

**ΔX**, **ΔY** und **ΔZ** sind die vorzeichenbehafteten Komponenten der Messstrecke in Millimetern. Das Vertauschen von A und B kehrt ihre Richtung um. Bei ebenen Flächen oder geraden Kanten können mehrere gleich kurze Messstrecken existieren.

**Winkel** verwendet drei Punkte in der Reihenfolge A, B, C. Der Scheitel liegt bei B. Du kannst zusätzlich den Umkreis einblenden. Bei nahezu gerader Anordnung sind Radius und Mittelpunkt empfindlich gegenüber kleinen Abweichungen. Bei fehlender eindeutiger Lösung entfällt der Kreis.

**Wand** misst am Klickpunkt senkrecht zur getroffenen Dreiecksfläche bis zum ersten eindeutigen Austritt aus demselben Netz. Ein Prüfradius oberhalb null ergänzt bis zu acht Proben ringsum. Nur Proben auf derselben zusammenhängenden ebenen Fläche mit gültigem Austritt zählen. Minimum und Maximum beziehen sich auf diese lokalen Messwerte. Auf gewölbten Wänden folgt die Richtung der jeweiligen Facette.

## Querschnitt prüfen

Die **Schere** öffnet einen veränderlichen Schnitt entlang X, Y oder Z. Bewege den Regler oder gib die gewünschte Koordinate ein. Die Doppelpfeile wechseln die sichtbare Seite. Die Schraffur markiert die geschnittene Materialfläche. Leere Bohrungen bleiben frei.

Über **Querschnitt** am unteren Bildrand erhältst du Fläche, Randlänge und Zahl der geschlossenen Konturen je sichtbarem Bauteil. Die Tabelle lässt sich als CSV speichern. Bei einer Montage zeigt sie die gegenwärtige Vorschau. Die Summe addiert die Einzelwerte der sichtbaren Teile. Überschneidungen zwischen Teilen, separate Aussparungsobjekte und Modifikatoren werden dabei nicht verrechnet.

An einem Absatz gilt der Querschnitt von der sichtbaren Seite. Bei offenen oder uneindeutigen Konturen entfällt die Flächenangabe. Pro Bauteil werden bis zu 50.000 Schnittsegmente ausgewertet. Die Schraffur ist eine Ansichtshilfe. Beim Klicken durch den Schnitt triffst du das dahinterliegende Netz. Das Modell selbst bleibt vollständig.

## Ausrichten und montieren

**A** bewegt sich. **B** bleibt fest. Gehört A zu einer Gruppe, bewegt sich die ganze Gruppe einschließlich ausgeblendeter Mitglieder, Aussparungen und Modifikatoren. Gesperrte bewegliche Gruppen sowie zwei Bezüge innerhalb desselben Objekts sind ausgeschlossen.

| Funktion | Anwendung |
| --- | --- |
| Flächen zusammenführen | Fläche oder Stirnkreis an A und B setzen. Die Normalen stehen zunächst einander gegenüber. Ein positiver Spalt verschiebt A entlang der Normalen von B. |
| Achsen zur Deckung bringen | Bohrungen, Zapfen, Kreisachsen oder gerade Kanten fluchten lassen. Der axiale Versatz wirkt entlang der gewählten Richtung von B. |
| Punkt auf Punkt | A ohne Drehung zu B verschieben und die Lage mit ΔX, ΔY und ΔZ korrigieren. |
| Flach aufs Bett legen | Äußere ebene Auflage wählen. Der Bezug landet bei Z gleich null, optional in der Bettmitte. Würde ein Teil unter das Bett ragen, bleibt die Übernahme gesperrt. |
| Auf Raumachse ausrichten | Normale, Kante oder Achse auf eine der sechs positiven oder negativen Raumrichtungen drehen. |
| Um Bezug drehen | Das Teil um die gewählte Kante, Zylinderachse oder Normale am Klickpunkt drehen. Ein Vorschub verschiebt es zusätzlich entlang der Drehachse. |

**Mittelpunkte** führt die geometrischen Mittelpunkte zusammen. **Trefferpunkte** richtet die geklickten Punkte aufeinander aus. **Nur normal** erhält die seitliche Lage bei der Flächenmontage. **Nur quer** erhält bei der Achsmontage die axiale Lage. Unter **Seitlicher Versatz** kannst du zusätzlich entlang der beiden senkrechten Richtungen U und V verschieben. Die zugehörigen Richtungsvektoren stehen unter **Bezug und Richtung**.

Die Vorschau berechnet jede Änderung aus der Ausgangslage. **Original zeigen** schaltet zum Wählen zurück. Die Kontur der Ausgangslage kannst du zusätzlich einblenden. **Oberflächenabstand prüfen** ermittelt den kleinsten Abstand der beiden gewählten Netze nach der Ausrichtung. Weitere Gruppenmitglieder sind in dieser Abstandsmessung nicht enthalten.

**Auf Bett absetzen** verschiebt die Gruppe nach der Ausrichtung in Z. Dadurch kann sich ein eingestellter Spalt ändern. Kontrolliere die angezeigte Endlage. **Mit B gruppieren** fasst die beiden Objekte beim Übernehmen zusammen. Beachte dabei die Wirkung vorhandener Modifikatoren, Aussparungen und Objektprofile. Eine frei schwebende Einzelgruppe kann erst nach Korrektur der Lage oder einer geeigneten Montage geslict werden.

**Ausrichtung übernehmen** speichert die Änderung als einen rückgängig machbaren Schritt. Bemalung, Dreieckreihenfolge, Filamentplätze und vorzeichenbehaftete Skalierungen bleiben erhalten. Schließen verwirft eine noch nicht übernommene Vorschau.

## Passung von Bohrung und Zapfen

Bei zwei parallelen, vollständigen Zylindern mit ebenen, rechtwinkligen Stirnrändern erkennt die Prüfung einen Innen- und einen Außenzylinder auf unterschiedlichen Bauteilen. Die Stirnprofile müssen konvex sein. Wähle die beiden Achsen oder ihre Stirnkreise.

- **Nennspiel pro Seite** ist die Differenz der geschätzten Radien.
- **Reserve bei gleicher Achse** berücksichtigt die Verdrehung der tatsächlichen Stirnpolygone. Verglichen werden beide Enden. Ein negativer Wert zeigt, um wie viel das Zapfenprofil über eine Begrenzung des Bohrungsprofils hinausreicht.
- **Mit Achsversatz** berücksichtigt bei axialer Überdeckung und kleinem seitlichem Versatz auch die aktuelle Lage der Achsen.
- **Profilvergleich** zeigt die koaxialen Profile und einen vergrößerten Ausschnitt an der engsten Kante. Bei sehr fein unterteilten Profilen mit zusammen mehr als 10.000 Eckpunkten im dargestellten Paar bleiben die Zahlen verfügbar.

Ein Beispiel macht die Wirkung der Netzecken sichtbar. Eine zwölfseitige Bohrung mit geschätztem Durchmesser 12 mm und ein zwölfseitiger Zapfen mit 11,92 mm ergeben rechnerisch 0,04 mm Nennspiel pro Seite. Zeigen die Zapfenecken auf die abgeflachten Kanten der Bohrung, beträgt die Reserve rund −0,1644 mm. Nach einer Drehung um 15° liegt sie bei rund +0,0386 mm. Maßhaltigkeit, Materialschwund und das tatsächliche Verhalten des Druckers kommen hinzu. Prüfe eine funktionskritische Passung mit einem Probedruck.

## Protokoll und Messgenauigkeit

**Merken** übernimmt eine Messung in das Sitzungsprotokoll. Dort kannst du sie erneut aufrufen, als CSV mit Bezügen, Koordinaten und Einzelwerten sichern oder die Hauptwerte an die **Plattennotiz** anhängen. Das Protokoll fasst bis zu 300 Einträge und wird beim Schließen des Präzisionsdialogs verworfen. Die Plattennotiz gehört zum Projekt und kann rückgängig gemacht werden. Die gespeicherten Werte beschreiben den Modellstand zum Messzeitpunkt.

Das Fragezeichen neben den Bezügen öffnet **Netzdetails und Messgenauigkeit**. Gemessen wird in den Koordinaten des transformierten Dreiecksnetzes. Die Anzeige mit zwei bis fünf Dezimalstellen ändert die Genauigkeit des Modells nicht.

- Die Nachbarschaftserkennung fasst Punkte auf einem Raster von 0,00001 mm zusammen. Als eben gelten nur verbundene Dreiecke mit höchstens 0,075° Normalenabweichung und einer von der Koordinatengröße abhängigen Ebenentoleranz. Den Wert je Modell zeigt die Netzinfo.
- Die Kreiserkennung verlangt einen vollständigen Umlauf mit mindestens zwölf Segmenten. Die zugelassene radiale Abweichung ist der größte Wert aus dreifacher Ebenentoleranz, 0,00015 mm und 0,03 Prozent des Radius. Eine feine regelmäßige Polygonform kann diese Kriterien ebenfalls erfüllen.
- Die Zylindererkennung verlangt einen vollständigen Mantel mit parallelen Erzeugenden und zwei geschlossenen Rändern. Konische Senkungen, Fenster, Teilbögen und deutlich elliptische Querschnitte liefern keine vollständige Zylinderachse. Für einzelne Kreisränder und drei manuelle Punkte stehen weiterhin die anderen Messarten zur Verfügung.
- Bei offenen, selbstüberschneidenden, umgekehrt orientierten oder sehr groben Netzen können Flächen, lokale Dicken und Innen- oder Außenzuordnungen unzuverlässig sein. Nutze bei Bedarf **Netz prüfen und reparieren**.
- Die Ansicht verarbeitet bis zu 900.000 sichtbare Dreiecke. Bei größeren Platten verwendet sie die Auswahl, sofern diese unter der Grenze bleibt. Die Analyse läuft lokal.

Vor dem Druck prüfst du die Platte und die geslicten Bahnen. Die geometrischen Messungen beschreiben das Modell vor den druckerspezifischen Korrekturen und vor der eigentlichen Bahnberechnung.

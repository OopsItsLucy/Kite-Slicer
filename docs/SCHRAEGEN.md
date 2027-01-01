# Selbsttragende Schrägen

Ein auskragender Rand kann mit der Wand darunter verbunden werden. Eine Schräge verbreitert das Bauteil Schicht für Schicht, bis die Oberseite erreicht ist. Bei rechteckigen Kanten kannst du auch schmale Rippen setzen. Die Oberfläche oben bleibt erhalten, der nutzbare Raum darunter wird kleiner.

**Der Zusatz bleibt am Werkstück.** Nutze diese Änderung nur dort, wo später nichts einrasten, gleiten oder anliegen muss. Für eine unveränderte Kontaktfläche prüfe eine andere Drucklage, eine Teilung oder [abtrennbare Stützen](STUETZPUNKTE.md).

## Die Probe ausprobieren

1. Öffne mit **Strg+K** die Suche und wähle **Schrägen testen**. Auf dem Mac gilt die Befehlstaste.
2. Drehe den Ausleger mit der Maus. Die graublaue Fläche gehört zum ursprünglichen Bauteil. Grün zeigt das neu hinzugefügte Material. Wechsle zwischen **Original**, **Volle Schräge** und **Rippen**. Über die Seitenansicht kannst du den Querschnitt prüfen.
3. Starte **Varianten berechnen**. Kite schneidet jede Variante im Hintergrund mit dem aktuellen Druckprofil. Dabei wird nichts an ein Gerät geschickt.
4. Vergleiche einseitig freie Druckbahnen, Brücken, Zeit und Gesamtgewicht. Eine leere Spalte bei den Stützen bedeutet, dass dafür kein vergleichbarer Wert ausgewiesen wird.
5. Übernimm die gewünschte Variante mit **Auf neue Platte**. Vergleiche die ersten Schichten der Schräge und die Unterseite der oberen Platte in der Vorschau. Die übrigen Platten bleiben erhalten.

Wähle statt des Auslegers die Probe **Flansch**, um die Schräge um einen hohlen Schaft zu sehen. Bei **T-Profil** kannst du die beiden Seiten einzeln an- und abwählen.

## Den eigenen Überhang bearbeiten

Markiere einen zusammenhängenden, geschlossenen Körper. Wähle im Kontextmenü **Selbsttragende Schrägen** oder öffne das Werkzeug über die Suche. Setze nur dort einen Haken, wo der neue Querschnitt in den verfügbaren Raum passt.

* Bei einer geraden, senkrechten Wand darf eine ebene, nach unten weisende Fläche nach außen auskragen. Der Umriss muss konvex sein. Ein umlaufender Flansch benötigt einen einzelnen konvexen Schaft.
* Eine durchgehende Öffnung zwischen zwei Wänden ist eine Brücke. Sie wird hier übersprungen. Für waagerechte Bohrungen und innen liegende Schraubensenkungen gibt es [Bohrungen ohne Stützen](BOHRUNGEN.md).
* Schlitze, weitere Aussparungen, abgeschrägte Auflagewände, getrennte Schalen und beschädigte Netze können die Bearbeitung verhindern. Die Analyse unterstützt bis zu 400.000 Dreiecke und bis zu zwölf Unterseiten pro Schritt.
* Die Kopie enthält nur das gewählte Teil. Objektregeln, Bemalung, Höhenbereiche, variable Schichten und Schichtaktionen bleiben auf der Ausgangsplatte. Das neue Prozessprofil verwendet eine feste Schichthöhe und deaktiviert Raft, Stützen, Spiralmodus und automatische Konturänderung. Prüfe alle weiteren Überhänge am selben Teil.

## Winkel und Überdeckung

Der Winkel wird **ab der Senkrechten** gemessen. Je kleiner er ist, desto mehr Höhe benötigt die Verbindung. Ihre Unterkante rückt näher ans Druckbett. Je größer der Winkel ist, desto weiter ragt die nächste Schicht seitlich vor.

Bei 42° und 0,20 mm Schichthöhe beträgt der größte seitliche Versatz etwa 0,18 mm. Mit einer 0,42 mm breiten Außenbahn verbleiben rechnerisch rund 57 % Überdeckung. Dabei nimmt das Modell gleich breite, gerade Bahnen an. Variable Linienbreiten, Ecken, Kühlung, Material und Druckgeschwindigkeit verändern das tatsächliche Ergebnis.

Kite schlägt einen Winkel vor und berücksichtigt die Höhe über der Platte. Beim Ausleger mit 0,28-mm-Schichten für den Kobra 2 Pro ergibt das 35°. Passt eine Schräge nicht, hilft je nach Form eine kleinere Schichthöhe, ein anderer Winkel oder eine andere Lage. Die Anwendung prüft geometrische Berührungen am Schaft, an der Oberseite und mit weiteren Teilen desselben Körpers. Sie kennt die Einbausituation im fertigen Produkt nicht.

## Volle Schräge oder Rippen

Die volle Schräge stützt den Rand durchgängig. Rippen lassen dazwischen Lücken. Die Oberseite muss diese als Brücken überspannen. Die beiden äußeren Rippen schließen bündig ab. Die übrigen werden gleichmäßig verteilt. Für jede Rippe sind mindestens zwei Außenbahnen vorgesehen.

Ein kleineres geometrisches Zusatzvolumen kann mehr Filament verbrauchen, wenn viele dünne Rippen fast nur aus Wänden bestehen. Die folgenden Werte stammen aus dem digitalen K1-Test mit 0,4-mm-Düse, 0,20-mm-Schichten, 42° Neigung und 1,6 mm breiten Rippen. Die größte eingestellte Lücke war 7 mm.

| Variante | Einseitig frei | Längste Brücke | Gesamt |
| --- | ---: | ---: | ---: |
| Original ohne Stützen | 37,58 mm | 0 mm | 5,63 g |
| Automatische Stützen | – | – | 9,16 g |
| Volle Schräge | 0 mm | 0 mm | 6,66 g |
| Sechs Rippen | 0 mm | 5,82 mm | 7,19 g |

Der Ausleger ist 16 mm tief. Die einseitig freie Druckbahn des Originals verläuft längs der 38 mm breiten Kante. Die beiden Messwerte beschreiben also unterschiedliche Richtungen.

## Wo liegt die freie Bahn?

Über der Tabelle kannst du nach dem Vergleich zwischen **Gesamtes Bauteil** und **Schichten der Schräge** umschalten. Die zweite Ansicht berücksichtigt ganze Schichten auf Höhe des hinzugefügten Materials einschließlich einer angrenzenden Lage oben und unten. Weitere Geometrie auf derselben Höhe zählt mit.

Bei Problemen außerhalb des gewählten Bereichs nennt Kite die kritische Schicht und ihre Z-Höhe. So bleibt zum Beispiel ein Risiko in der zweiten Schicht sichtbar, wenn eine Schräge weiter oben die Auflage verbessert. Die CSV-Datei enthält beide Bereiche, die Schicht des längsten freien Abschnitts, Zusatzvolumen, Zeit und Gesamtgewicht. Zum Drucken zählen immer alle Schichten.

## Vor dem Druck prüfen

Die beiden Längen beziehen sich auf die längsten erkannten Abschnitte des gesamten Modells. Die Analyse schätzt die Auflage anhand der Druckbahnen. Ein Ergebnis von 0 mm schließt einen Fehldruck nicht aus. Vergleiche die vorgeschlagenen Winkel mit deinen eigenen Messungen aus dem [Materiallabor](MATERIALLABOR.md) und kontrolliere zuerst die Passung. Die Verbindung verändert die Lastverteilung. Für tragende Bauteile reicht ein Slicing-Test allein nicht aus.

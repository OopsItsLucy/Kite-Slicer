# Brücken über Öffnungen

Beim Druck einer Brücke spannt die Düse einen Faden über einen freien Bereich. Über einem rechteckigen Fenster sind kurze Bahnen quer zur Öffnung oft naheliegend. Bei einem Winkelkanal können sich zwei Arme eine Decke teilen. Hier kann eine schräge Linie besser auf beiden Seiten aufliegen. Kite vergleicht die **berechneten Druckbahnen** bei gleichbleibender Modellgeometrie.

## Einen Winkelkanal testen

1. Wähle dein Druckerprofil, die eingesetzte Düse und ein Filament. Für die Beispiele reicht ein einzelnes Material. Dein Drucker muss nicht verbunden sein.
2. Öffne **Strg+K → Brücken testen**. Die Probe enthält eine L-förmige Öffnung unter einer geschlossenen Decke. Sie wird ohne zusätzliche Stützen berechnet.
3. Links siehst du die Ausgangseinstellung, rechts die gewählte Variante. Klicke in der Liste auf eine Zeile, um deren Bahnen einzublenden. Ein Hinweis unter der Liste erklärt die Bewertung.
4. Über **Feinsuche** kannst du bis zu sechs zusätzliche Richtungen berechnen. Ein eigener ganzzahliger Wert von 1 bis 180° ergänzt die erste Suche.
5. Mit **Auf neue Platte** erhältst du eine eigene Kopie. Slice sie erneut und sieh dir die erste Schicht über der Öffnung an. **CSV** speichert die Messwerte für deinen Vergleich.

Der **Kreuzkanal** hat zwei offene Richtungen. **Drei Fenster** zeigt, warum die Automatik manchmal die bessere Wahl bleibt. Je nach Öffnung kann sie die Richtung wechseln. Ein erzwungener Winkel gilt für alle Außenbrücken im jeweiligen Bereich.

## Die eigene Platte prüfen

Öffne **Strg+K → Brücken optimieren**. Wähle **Aktive Druckplatte** und klicke auf **Richtungen prüfen**. Kite behält Filamente, aktive Platteneinstellungen und Stützen bei. Über **Kopie ohne Stützen prüfen** schaltest du automatische Stützen in der Vergleichskopie aus. Die Ausgangsmessung in diesem Vergleich verwendet dann ebenfalls die Kopie ohne Stützen. Bereits im Modell enthaltene Stützen oder Stege bleiben erhalten.

Die Ergebnisse gelten für die aktuell berechnete Ausrichtung. Änderungen an Schichthöhe, Material, Düse, Wandabfolge, Position oder Rotation können die Auflage verändern. Wiederhole die Prüfung danach. Ein fester Winkel kann eine Öffnung verbessern und eine andere verschlechtern.

## Getrennte Winkel pro Bauteil

Unter **Strg+K → Zwei Winkelkanäle testen** stehen zwei gleiche Teile um 90° versetzt auf einer Platte. Klicke auf einen der beiden Namen. Die Zeichnungen und die Z-Wahl beziehen sich auf dieses Teil. Die Kopfzeile nennt die längste Strecke der ganzen Platte.

Für eigene Modelle öffne **Brücken je Bauteil**. Die Platte braucht zwei bis zwölf getrennte, druckbare Einzelteile. Kite prüft, ob sich die Umrisse jedes Paars entlang einer Richtung mit mehr als 1,5 mm Abstand trennen lassen. So können auch schräg nebeneinander liegende Teile getrennt ausgewertet werden. Gruppierte Teile, Hilfskörper, konkurrierende Winkel in Höhenbereichen und der Druck nacheinander eignen sich für diese Zuordnung nicht.

- Leeres Feld übernimmt die bisherige Einstellung dieses Teils.
- **0** setzt die Richtung für ein Teil auf Automatik, auch wenn für die ganze Platte ein fester Winkel eingestellt ist.
- **1 bis 180** gibt den Winkel zur X-Achse vor. 90° liegt entlang Y. 180° liegt entlang X.

Mit **Winkel prüfen** kombinierst du deine Eingaben. Kite berechnet alle Teile zusammen noch einmal. Jede Änderung muss einen messbaren Vorteil bringen. Die Brücken der unveränderten Teile, Wandgrenzen, Auflage und Stützbahnen werden erneut verglichen. Eine nicht bestandene Kombination lässt sich hier nicht übernehmen. Lösche den Winkel des betreffenden Teils, um es auszunehmen.

Auf der Kopie werden nur die gewählten Objektwerte gesetzt. Der globale Winkel bleibt erhalten. Die Werte werden beim Speichern als Kite-Projekt mit Profil mitgesichert. Eine reine Geometriedatei enthält keine Druckeinstellungen.

## Eine Brückenprobe drucken

Öffne **Strg+K → Brückenprobe** oder wähle **Brückenprobe** bei einem Winkelvergleich. Aus dem Vergleich übernimmt Kite die längste freie Strecke und die gemessene Richtung als Vorschlag. Die Probe enthält fünf einzelne Brücken. Zähle die erhabenen Punkte auf der Oberseite. Ein Punkt markiert die kürzeste Öffnung, fünf Punkte die längste.

1. Wähle das tatsächlich eingelegte Filament, die **Zielweite** von 4 bis 100 mm, die **Schrittweite** von 0,5 bis 16 mm und die Richtung. Nahe der Unter- oder Obergrenze verschiebt sich die Reihe so, dass die Zielweite vorkommt.
2. Klicke **Bahnen prüfen**. Kite berechnet alle fünf Modelle ohne Stützen und prüft die erste Brückenschicht jedes Teils. **Öffnung** ist das Maß im Modell. **Freie Bahn** ist die längste gemessene Strecke in dieser Schicht. Die Werte können etwas voneinander abweichen.
3. Über **Auf neue Platte** erhältst du eine eigene Testplatte mit Kennung. Slice diese Platte und kontrolliere das richtige Profil, die Platzierung und die erste Schicht über den Öffnungen. Für einen Vergleich muss die Probe unverändert bleiben.
4. Prüfe nach dem Druck jede Unterseite mit einer geraden Kante. Öffne **Werkstatt → Brückenprobe → Druck auswerten** und wähle die Kennung. Bewerte die fünf Teile als **Sauber**, **Durchhang** oder **Gerissen**. Lass unklare Teile **Offen**.
5. Bestätige, dass du diese Probe unverändert gedruckt und geprüft hast. Klicke auf **Messung speichern**. Über das Messbuch kannst du die Beobachtungen später korrigieren. Eine Bewertung bucht kein Filament ab.

Für den Vergleich zählt die lückenlose Reihe sauberer Teile ab einem Punkt. Sind die ersten beiden sauber und das dritte zeigt Durchhang, endet die Vergleichslänge beim zweiten Teil. Ein sauberes viertes Teil verlängert die Reihe dann nicht. Wiederhole eine widersprüchliche Probe.

Ein Hinweis im Winkelvergleich erscheint nur bei passenden Einstellungen, unter anderem für Druckerprofil, Düse, Prozess, Material, Filamentplatz und Richtung. In der Nähe der Grenze erinnert Kite an die Kontrolle des Drucks. Die beobachtete Länge ändert keine Empfehlung. Form, Kühlung und Umgebung können sich am echten Bauteil unterscheiden.

### Eine gespeicherte Probe auswerten

Öffne eine der fünfteiligen 3MF-Proben mit dem passenden Profil. Öffne dann die **Brückenprobe** über Strg+K. Bei passenden Öffnungen steht oben **Aktuelle Platte**. Mit **Prüfen und vormerken** vergleicht Kite die fünf Modelle mit der Originalform und berechnet die Bahnen der aktuellen Platte. Die Prüfung legt keine zweite Platte an. Eine offene Probe mit denselben Messwerten und Druckeinstellungen wird wiederverwendet.

Ein abweichender Modellname ist zulässig. Eine Skalierung, Farbmalerei oder geänderte Geometrie kann die Zuordnung verhindern. Erstelle dann eine neue Probe. Prüfe immer selbst, welche Einstellungen beim Druck zu sehen waren.

Kennung, Notiz und Messung bleiben lokal. Die CSV-Datei enthält die Kennung, Geometrie, Bahnwerte und gespeicherten Bewertungen. Die freie Notiz bleibt im Messbuch. Eine extern geöffnete 3MF-Datei bringt keine Bewertung mit.

## Die Zeichnung lesen

- **Blaugrau** zeigt die Auflage der schon gedruckten Schichten im betrachteten Ausschnitt.
- **Türkis** steht für freie Strecken mit erkannter Auflage an beiden Enden.
- **Orange** markiert Strecken mit unklarer Auflage an mindestens einem Ende.
- **Weiß** hebt die längste freie Strecke in der ausgewählten Schicht hervor.

Viele gleichartige Linien werden in der Grafik ausgedünnt. Die Zahlen beziehen sich auf alle geprüften Strecken, auch außerhalb der gezeigten Schicht. Die angezeigte Richtung ist die häufigste nach Länge gewichtete Bahnrichtung. Bei der Automatik können weitere Richtungen vorkommen.

**Längste Strecke** misst den größten freien Abschnitt der äußeren Brückenfüllung. **Auflage unklar** misst den längsten dieser Abschnitte mit unklarer Verankerung. Null bedeutet, dass das Raster an beiden Enden Auflage fand. Wände, Innenbrücken und freie Enden anderer Bahntypen können weiterhin Unterstützung benötigen. Prüfe sie in der Schichtvorschau.

## Messbeispiele

Diese Werte stammen aus den Standardprofilen mit 0,4-mm-Düse und dem mitgelieferten Winkelkanal. Beim K1 zeigen die Tabellenwerte die erste Suche. Bei der Kobra-Probe wurde zusätzlich die Feinsuche verwendet.

| Profil und Probe | Winkel | Längste Strecke vorher | Längste Strecke danach | Beidseitige Auflage danach |
| --- | --- | --- | --- | --- |
| Creality K1 · 0,20 mm · ein Kanal | 40° | 34,19 mm | 21,45 mm | 165 von 165 |
| Kobra 2 Pro · 0,16 mm · ein Kanal | 46° | 34,30 mm | 19,12 mm | 174 von 174 |
| Creality K1 · zwei Kanäle | 40° und 130° | 34,19 mm | 21,45 mm | 330 von 330 |
| Kobra 2 Pro · zwei Kanäle | 46° und 136° | 34,30 mm | 19,12 mm | 348 von 348 |

Beim K1 war auch eine kürzere Strecke mit 45° möglich. Dort blieb die Auflage einzelner Bahnen unklar. Kite hat deshalb die Variante mit 40° bevorzugt. Mit der zusätzlichen Feinsuche über dem einzelnen K1-Kanal ergaben sich 46° und 19,20 mm ohne unklar verankerte Enden. Im **Profiltest** findest du die Werte beider Suchläufe getrennt. Beim Kobra 2 Pro ergab die Feinsuche über beiden Kanälen dieselbe freie Länge wie beim einzelnen Kanal. Eine günstige Bewertung ist keine Freigabe für einen unbeaufsichtigten Druck.

## Wie Kite entscheidet

Kite ermittelt aus bereits abgelegten Schichten mögliche Auflagepunkte in 36 Richtungen. Aus dieser Schätzung wählt es bis zu vier Testwinkel. Die zusätzliche Suche probiert nahe Winkel um günstige Messungen. So wird eine begrenzte Auswahl geprüft. Andere Winkel können ebenfalls gute Ergebnisse liefern.

Für jeden Test berechnet das Druckprofil neue Bahnen. Teilt der Druckcode eine gerade Brückenlinie bei einem Tempowechsel auf, misst Kite die zusammenhängende Linie über diese Grenze hinweg. Bei einem festen Winkel müssen mindestens 80 Prozent der gemessenen freien Brückenlänge innerhalb von zwei Grad zur Vorgabe liegen. Kite vergleicht unter anderem Schichtzahl, äußere Wandgrenzen, Stützbahnen, betroffene Schichten, freie Strecken und die Summe der unklar verankerten Abschnitte. Kleine Abweichungen durch das Messraster sind zulässig. Mehrere Druckdurchgänge, unvollständige Messungen oder zu grobe Raster verhindern eine Empfehlung.

Prüfe zuerst eine kleine Probe mit deinem Filament. Der Vergleich kann weder die Haftung des Materials noch Kühlung, Durchhang oder den Halt an benachbarten Bahnen derselben Schicht vorhersagen. Bleibt die Auflage unklar, prüfe [schmale Abreißstützen](STUETZPUNKTE.md) oder automatische Stützen. Wenn eine dauerhafte Formänderung möglich ist, können [Schrägen und Rippen](SCHRAEGEN.md) helfen.

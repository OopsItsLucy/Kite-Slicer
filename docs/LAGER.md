# Filamentlager und Materialplan

Unter **Filament** findest du zwei Ansichten. **Bestand** zeigt einzelne Spulen und ihre Buchungen. **Materialplan** prüft, welche davon für deine Drucke reichen und wann du voraussichtlich nachkaufen musst. Die Planung läuft lokal. Sie kann weder eine Bestellung auslösen noch Material abbuchen oder einen Druck starten.

Im [Materialbuch](MATERIALBUCH.md) kannst du mehrere Rollen gemeinsam anlegen und Sorten, Chargen und Luftfeuchte dokumentieren.

## Die erste Spule

1. Öffne **Bestand → Spule hinzufügen**. Gib Name, Material, Farbe und **Rest ohne Spule** an. Eine Rolle mit 1.000 g Nenngewicht darf beim Erfassen schon angebrochen sein.
2. Trage unter **Leerspule** das Gewicht des leeren Spulenkörpers ein. Damit kannst du später Bruttowerte von der Waage übernehmen. Stimmen Durchmesser und Dichte mit dem Filament überein, lässt sich die Restlänge aus dem Gewicht abschätzen.
3. Der Preis gilt je Kilogramm. Bei einer 750-g-Rolle für 18 € sind das 24 €/kg.
4. Unter **Aufbewahrung, Warnung und Notizen** kannst du Lagerort, Charge, eigenen Code und das Datum des Öffnens hinterlegen. Die Warnschwelle gehört zu genau dieser Spule.
5. Über die drei Punkte einer Spule kannst du ein QR-Etikett erstellen. Der QR-Code enthält ihre lokale ID. Die App kann ein Foto des Etiketts öffnen.

Für mehrere gleiche Rollen setzt du die **Anzahl** höher als eins. Gewichte und weitere Angaben gelten je Rolle. Der Name und ein optionaler eigener Code erhalten laufende Nummern. Bei Startnummer 4 und Code `PLA` entstehen etwa `PLA-04` und `PLA-05`. Vor dem Speichern siehst du die Nummerierung. Ein bereits vergebener Code stoppt die gesamte Serie.

## Viele Spulen verwalten

Über die beiden Symbole rechts neben der Sortierung wechselst du zwischen **Kartenansicht** und **Listenansicht**. Die App merkt sich deine Ansicht lokal. In der Liste stehen Lagerort, eigener Code, Charge, Rest, Preis je Kilogramm, Restwert und Gerätestatus nebeneinander. Ein Klick auf eine Zeile öffnet die Spulendetails.

**Angebrochen** zeigt Spulen mit Restbestand, bei denen ein Öffnungsdatum hinterlegt ist oder deren Rest unter dem Nenngewicht liegt. Mehrere Suchbegriffe lassen sich verbinden. Mit „PLA Regal B12“ suchst du beispielsweise nach Material, Ort und Charge. Die Suche prüft auch den eigenen Code, das Farbkürzel und die Notizen.

Klicke in der Liste auf **Rest**, um zwischen wenig und viel Bestand zu wechseln. Die übrigen Spalten mit Pfeilsymbol sortieren nach Name, Lagerort oder Preis. Eigene Codes wie „R-2“ und „R-10“ kannst du über das Sortiermenü in Zahlenfolge anordnen.

Bei vielen Rollen zeigt die App 48 Karten oder 80 Zeilen je Seite. Die Summe bei den Filtern bezieht sich auf alle Treffer. Die **Inventur**, der **CSV-Export** und die **Etiketten für Auswahl** berücksichtigen alle passenden Seiten. Für mehr als 300 Etiketten grenzt du die Auswahl ein und druckst mehrere Bögen.

## Drucker und Farbwechsler

Verknüpfe eine erfasste Spule über das Kettensymbol mit dem passenden Platz. Kontrolliere Material, Farbe und tatsächliche Belegung nach jedem Wechsel. Beim Anlegen mehrerer Spulen aus einem Farbwechsler lässt du unbekannte Restmengen leer. Prozentanzeigen des Geräts dienen nicht als Gewicht.

Die Live-Erfassung setzt zunächst einen Messpunkt. Nur zusammenhängende, bestätigte Längenmessungen derselben Zuordnung können den Bestand mindern. Bei Unterbrechungen oder einem Platzwechsel können Abschnitte ungeklärt bleiben. Prüfe sie im **Verlauf**. Ein importierter Druck oder eine übertragene Datei zieht für sich genommen kein Filament ab.

## Die nächsten Drucke planen

1. Slice deine Platte. Merke Drucke einzeln oder über den Druckplan vor.
2. Öffne **Filament → Materialplan → Drucke wählen**. Laufende Drucke mit passendem Übertragungsbeleg zeigen den Restbedarf abzüglich bereits zugeordneter Messungen. Bei unklarer Zuordnung erscheint ein Hinweis.
3. Vorgemerkte Aufträge mit Termin zählen bis einschließlich des letzten Planungstags. Undatierte kannst du unter **Planung** ein- oder ausschließen. Ältere, noch offene Vormerkungen zählen weiterhin. Bereits gesendete Vormerkungen sind ausgeblendet.
4. Berechnete Platten und Übertragungen ohne zugeordneten Druck kannst du ausdrücklich ergänzen. Prüfe den Hinweis auf mögliche Kopien. Zwei bewusst getrennt vorgemerkte Drucke zählen als zwei Exemplare. Die Auswahl im Dialog gilt für die aktuelle Sitzung. Nach dem erneuten Slicen oder Vormerken prüfst du die zusätzliche Plattenauswahl neu.
5. Wähle einen Auftrag, um die vorgeschlagenen Spulen je Platz zu sehen. Die **Packliste als CSV** enthält auch Lagerorte, Chargen und offene Mengen.

Der Plan gruppiert nach Materialtyp, exaktem Farbwert und Filamentdurchmesser. Verschiedene Fabrikate oder Chargen können derselben Gruppe angehören. Kontrolliere für Sichtteile und Funktionsbauteile zusätzlich die tatsächliche Farbe und Materialeignung.

Laufende Drucke und feste Spulenwünsche haben Vorrang. Danach sucht der Plan für jeden Platz eine möglichst kleine ausreichende Spule. Bei bekannter Dichte rechnet er den Massenbedarf auf die vorgeschlagene Spule um. Ein Rest kann für einen späteren Druck genutzt werden. **Frei** zeigt den Rest dieser Spule nach allen ausgewählten Drucken. Gleichzeitige Plätze benötigen getrennte Spulen. Für Aufträge ohne Termin nimmt der Plan eine Ausführung nacheinander an. Die Verteilung ist ein Vorschlag. Bei knappen Mengen kann eine andere Reihenfolge günstiger sein.

**Rollenwechsel** bedeutet, dass die Summe der Reste reicht, eine einzelne Spule aber zu klein ist. **Platz prüfen** kann auch bei genügend Gesamtgewicht erscheinen, etwa bei zeitgleichen Aufträgen. Der Plan richtet keine automatische Wechselfunktion ein.

Über **Verwenden** übernimmst du nach Bestätigung eine Spule für einen Filamentplatz im aktuellen Projekt. Danach musst du neu slicen. Bereits vorgemerkte Dateien und die reale Belegung des Druckers bleiben erhalten.

## Prognose und Einkaufsliste

Der Zeitraum beginnt heute. Die Einstellung **Druckpuffer** erhöht nur den offenen Druckbedarf. Du kannst den Wert aus dem Kostenrechner übernehmen oder separat wählen.

Die Hochrechnung verwendet ganze lokale Kalendertage vor heute. Je Variante sind mindestens sieben volle beobachtete Tage und Verbrauch an wenigstens zwei Tagen erforderlich. Der Tagesdurchschnitt enthält auch die beobachteten Tage ohne Verbrauch. Buchungen von heute mindern die Hochrechnung für den restlichen Zeitraum. Stornos, Waagenmessungen und Bestandskorrekturen zählen nicht als Verbrauch. Ältere Verbrauchsbuchungen ohne gespeicherten Materialtyp und Farbwert bleiben in der Gesamtsumme, fließen aber nicht in die Farbprognose ein.

Pro Variante gilt der höhere Wert aus geplantem Druckbedarf und hochgerechnetem Verbrauch. So wird derselbe Bedarf nicht zweimal angesetzt. Die Kurve in den Materialdetails zeigt den erwarteten Rest am Ende der jeweiligen Tage. Negative Werte kennzeichnen eine rechnerische Lücke.

**Beispiel**

Auf Lager liegen 400 g. Zwei Drucke brauchen mit Puffer zusammen 300 g. Der bisherige Verbrauch entspräche 350 g für den Zeitraum. Damit bleiben rechnerisch 50 g. Bei einem gewünschten Zielbestand von 200 g fehlen 150 g. Mit einer hinterlegten Spulengröße von 750 g empfiehlt die Einkaufsliste eine Spule.

- Lege einen **Zielbestand** entweder über die entsprechende Tabellenzeile oder über **Ziel hinzufügen** an. Das geht auch für Farben, die du derzeit nicht vorrätig hast.
- Hinterlege bei Bedarf Gewicht einer neuen Spule, Preis je Kilogramm, Lieferzeit in Kalendertagen und Artikelnummer. Der späteste Bestelltag ergibt sich aus dem ersten Tag unter Ziel abzüglich der Lieferzeit. Bereits verstrichene Termine erscheinen in der Ansicht als heute.
- Ohne eigenes Ziel gelten 0 g. Als Spulengröße dient die zuletzt erfasste passende Spule oder, wenn noch keine vorliegt, 1 kg. Ohne Preisvorgabe verwendet die App den letzten positiven Preis einer aktiven passenden Spule. Fehlt auch dieser, bleibt der Preis offen.
- In der **Einkaufsliste** kannst du die Anzahl vor dem CSV-Export ändern. Eine Null lässt die Position aus. Nichts davon legt neue Rollen an.
- Unter **Verbrauch → Verlauf** kannst du die vollständigen Tage als Gramm oder Euro betrachten und als CSV speichern. Die Materialkosten enthalten weder Strom noch Arbeitszeit. Geschätzte und nachträglich bewertete Mengen werden ausgewiesen. Fehlen sowohl der Preis zur Buchungszeit als auch der aktuelle Spulenpreis, bleibt der Wert offen. Bei teilweise bekannten Preisen ist die Summe ein Mindestbetrag.

## Inventur mit Waage oder CSV

1. Filtere den Bestand bei Bedarf vorab. **Inventur** übernimmt alle passenden Spulen. Archivierte und für laufende Drucke gesperrte Rollen können nicht gebucht werden.
2. Suche nach Name, Charge oder Code. Ein Scanner mit Tastatureingabe kann den aufgedruckten Code eingeben. Das QR-Symbol öffnet ein Foto des Spulenetiketts.
3. Wähle **Brutto** für das gesamte gemessene Gewicht oder **Netto** für das reine Filamentgewicht. Ohne bekannte Tara ist nur Netto möglich. Die Eingabetaste springt zum nächsten Messfeld.
4. Ein leeres Feld überspringt die Spule. Eine ausdrücklich eingetragene Netto-Null setzt den Bestand auf leer.
5. **Messungen prüfen** zeigt den Vergleich und markiert Werte über dem Nenngewicht. Erst **Inventur buchen** speichert die Messungen. Du kannst eine gemeinsame Notiz ergänzen.
6. Hat sich ein Bestand während der Eingabe geändert, bricht die gemeinsame Buchung ab. Über **Aktualisieren** kannst du veraltete Eingaben nach Rückfrage leeren und die betroffenen Spulen neu wiegen.

Für eine Inventur außerhalb der App wählst du **Liste als CSV**. Trage je gemessener Spule genau einen Wert in `Brutto_g` oder `Netto_g` ein. Bewahre die anderen Spalten, insbesondere `Spulen_ID`, `Stand_ms`, `Rest_g` und `Tara_g`, unverändert auf. Über **Inventur → CSV einlesen** gelangen die Messwerte wieder zur Prüfung. Veraltete oder doppelte Zeilen werden zurückgewiesen.

Der allgemeine **CSV-Import** im Menü des Bestands dient dagegen zum Anlegen neuer Spulen. Verwende für Messwerte immer den Import im Inventurdialog.

In den Spulendetails öffnet das Notizbuchsymbol neben einer Druckbuchung den zugehörigen Auftrag. Über das Pfeilsymbol kannst du einzelne Gewichtsänderungen stornieren. Das Storno bleibt nachvollziehbar. Würde es den zulässigen Bestand verlassen, wiege die Rolle erneut. Vor größeren Änderungen empfiehlt sich eine lokale Sicherung über das Bestandsmenü.

Das [Drucktagebuch](DRUCKTAGEBUCH.md) beschreibt die Verbrauchsauswertung je Auftrag, die Beurteilung von Fehlversuchen und den Vergleich deiner Drucker.

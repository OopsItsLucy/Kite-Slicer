# Druckhilfe

## In drei Schritten zum Vergleich

1. Öffne in der **Werkstatt** die **Druckhilfe**. Die Suche findet sie ebenfalls. Wähle das Bild und dann die Beobachtung, die zu deinem Druck passt. Die gelben Stellen in den Zeichnungen zeigen, worauf du achten kannst.
2. Prüfe oben die Angaben zur Platte und zum Filamentplatz. **Bahnen prüfen** untersucht die vorhandene Vorschau oder berechnet die Ausgangslage lokal. **Lokal vergleichen** berechnet die aktuelle Platte zweimal. Dabei unterscheidet sich genau ein Prozesswert.
3. Bewege den Regler auf eine auffällige Schicht. **Zum Nachweis** führt zur Lage mit der geprüften Änderung zurück. **Schicht zeigen** öffnet die gewählte Lage der Ausgangsdatei. Erst **Variante als Platte** legt eine zusätzliche Platte mit eigenem Prozess an. Das lässt sich mit Rückgängig zurücknehmen.

**Beispiel.** Der Druck beginnt gleichmäßig, doch die ersten Linien haften schlecht. Wähle „Erste Schicht löst sich“ und „Gleich bei den ersten Bahnen“. Gleiche Druckoberfläche und Material mit dem Gerät ab. Bei 55 mm/s Anfangstempo prüft die Hilfe einen zweiten Schnitt mit 44 mm/s. Eine andere Begrenzung im Profil kann beide Wege auf dasselbe Tempo reduzieren. Dann bleibt die Variante gesperrt. Die ursprüngliche Platte bleibt erhalten.

Ein bestätigter Unterschied im G-Code belegt nur, dass sich die untersuchten Bahnen geändert haben. Die tatsächliche Qualität prüfst du am fertigen Teil. Vergleiche dieselbe Stelle unter möglichst gleichen Bedingungen. Halte den Befund und die nächste Änderung im [Drucktagebuch](DRUCKTAGEBUCH.md) fest. Bei einem gemeldeten Gerätedefekt ist die Anleitung des Geräteherstellers maßgeblich.

## Was zur Beobachtung passt

| Beobachtung | Sinnvoller erster Schritt | Was der Vergleich prüft |
| --- | --- | --- |
| Feine Fäden | Unterscheide Verbindungen zwischen Spitzen von einzelnen Punkten an der Wand. Feuchtigkeit und die Leerwege können eine Rolle spielen. [Prusa zum Fadenziehen](https://help.prusa3d.com/article/stringing-and-oozing_1805?product=mk3-9) | Mit „Wände meiden“ kann der Weg länger werden. Vergleiche die gezählten Querungen und die gesamte XY-Leerstrecke. [Prusa zur Wegplanung](https://help.prusa3d.com/article/layers-and-perimeters_1748) |
| Erste Schicht löst sich sofort | Gleiche die kalte Druckplatte mit dem Profil ab. Prüfe bei örtlichen Unterschieden zuerst die fünf Felder des Prüfkörpers. [Prusa zur ersten Schicht](https://help.prusa3d.com/article/first-layer-issues_1804) | Die mittlere Tempovorgabe für Außen- und Innenwände der ersten Schicht muss sinken. Für die Bodenfüllung gelten eigene Einstellungen. |
| Ecken heben sich später | Halte fest, wann sich das Teil verformt. Ein breiterer Rand während des Drucks erklärt einen erst nach dem Abnehmen bemerkten Verzug nur bedingt. [Prusa zu Verzug](https://help.prusa3d.com/article/warping_2011) | Ein äußerer Haftrand kann die Auflage an den Kanten vergrößern. Die zusätzlichen Haftbahnen benötigen Platz. [OrcaSlicer zum Haftrand](https://github.com/OrcaSlicer/OrcaSlicer/wiki/others_settings_brim) |
| Unterseite einer Schräge | Wähle beim freien Rand eine verfügbare Tempostufe. Der Prozentwert bezeichnet den Überstand relativ zur Linienbreite. Zwischen den Stufen kann der Slicer interpolieren. [OrcaSlicer zum Überhangtempo](https://github.com/OrcaSlicer/OrcaSlicer/wiki/speed_settings_overhang_speed) | Das mittlere Tempo der geometrisch erkannten freien Außenbahnen und der als Überhang markierten Bahnen muss sinken. Die Werkstatt bietet außerdem einen Neigungstest. |
| Gerade Strecke zwischen Auflagen | Prüfe erst eine gleich lange Brücke. Geschwindigkeit und Materialfluss sind getrennte Größen. [Prusa zu Brücken](https://help.prusa3d.com/article/poor-bridging_1802?product=mk3-5) | Der Prozessvergleich senkt das äußere Brückentempo. Der getrennte Laborversuch variiert den Brückenfluss bei gleicher Spannweite. |
| Unterseite über Stützmaterial | Prüfe Kontakt und Ablösbarkeit. Mehr dichte Kontaktlagen können die Auflage verbessern und das Ablösen erschweren. [OrcaSlicer zu Kontaktlagen](https://github.com/OrcaSlicer/OrcaSlicer/wiki/support_settings_advanced) | Bei eingeschalteten Stützen wird eine obere Kontaktlage mehr geprüft. Die erkannte Kontaktstrecke muss wachsen. Sie kann obere und untere Kontakte enthalten. |
| Lücken oben | Prüfe in der Vorschau, ob Linien fehlen. Die Mindestdicke kann die wirksame Zahl der Decklagen bereits erhöhen. [OrcaSlicer zu Deckschichten](https://github.com/OrcaSlicer/OrcaSlicer/wiki/strength_settings_top_bottom_shells) | Eine zusätzliche Decklage muss mehr innere Vollfüllung am gewählten Platz und weniger lockere Füllung auf der Platte erzeugen. Falls sich die sichtbaren Lücken trotz vollständiger Bahnen wiederholen, prüfe die Flussplättchen. |
| Lücken an schnellen Wänden | Unterscheide einen gleichmäßigen Fehler bei hohem Durchsatz von unregelmäßigen Aussetzern. Bei Aussetzern zuerst Material und Gerätemeldungen prüfen. [Prusa zu Unterextrusion](https://help.prusa3d.com/article/under-extrusion_2007) | Die mittlere Außenwandvorgabe ab Schicht zwei und die Spitze des berechneten Volumenstroms müssen sinken. Material- und Kühlgrenzen können das Tempo schon begrenzen. [Prusa zum Volumenstrom](https://help.prusa3d.com/article/max-volumetric-speed_127176) |
| Z-Naht | Entscheide, ob die Punkte auf einer Linie liegen oder um das Teil streuen. Vergleiche eine rückwärtige oder ausgerichtete Naht. [OrcaSlicer zur Nahtlage](https://github.com/OrcaSlicer/OrcaSlicer/wiki/quality_settings_seam) | Der Startpunkt der größten vergleichbaren Außenkontur muss sich in XY um mehr als 0,2 mm verschieben, und zwar auf mindestens drei und mindestens zehn Prozent der vergleichbaren Schichten. |
| Bohrung oder Fuß | Vergleiche X und Y sowie die untere und mittlere Breite des abgekühlten Teils. Beachte die Messregeln unten. [OrcaSlicer zu Maßkorrekturen](https://github.com/OrcaSlicer/OrcaSlicer/wiki/quality_settings_precision) | Ein passender runder Innenweg muss wachsen oder die Breite der unteren Außenkontur muss abnehmen. Beide Prüfungen kontrollieren die mittlere Außenkontur. |
| Farbe nach einem Wechsel | Halte die Richtung fest. Der Rückweg kann ein anderes Spülvolumen erfordern. [Prusa zu Spülmengen](https://help.prusa3d.com/article/purging-volumes-mmu_125097) | Die Tabelle zeigt erkannte Wechsel je Richtung und die erste zugehörige Lage. Eine ganze Fläche in der falschen Farbe erfordert zuerst einen Abgleich von Modell und Platzbelegung. |

Diese Quellen erläutern die jeweiligen Zusammenhänge. Die Vergleichsschritte und Abbruchgrenzen hier sind eigene Regeln dieser Anwendung. Sie geben weder Toleranzen eines Herstellers noch eine Garantie für einen bestimmten Werkstoff vor.

## Bohrung und Unterkante richtig messen

Für beide Versuche gelten ein einzelnes druckbares Bauteil, ein Filamentplatz, eine glatte Oberfläche und eine Auflage ohne Raft. Miss nach dem Abkühlen mehrmals und halte den Messschieber in derselben Richtung. Bei Streuungen in der Größenordnung der Abweichung zuerst die Messung wiederholen. Dezimalkomma und Dezimalpunkt funktionieren.

### Runde, senkrechte Bohrung

Der übrige Körper muss maßhaltig sein. Miss den Innendurchmesser auf halber Höhe in X und Y. Beide Werte müssen unter dem Soll liegen. Die Hilfe addiert die halbe Differenz zwischen Soll und Mittelwert zur vorhandenen XY-Lochkorrektur. Positive Lochkorrekturen vergrößern geschlossene Innenkonturen. [OrcaSlicer zur XY-Korrektur](https://github.com/OrcaSlicer/OrcaSlicer/wiki/quality_settings_precision)

Bei 5,20 mm Soll und zweimal 5,00 mm Ist ergibt sich +0,10 mm pro Seite. Eine vorhandene Korrektur von +0,03 mm wird für den Vergleich zu +0,13 mm. Die Einstellung betrifft alle entsprechenden Öffnungen. Prüfe auch benachbarte dünne Wände.

* Das Sollmaß muss mindestens 2 mm und mindestens vier Düsendurchmesser betragen. Die beiden Messwerte dürfen höchstens um den größeren Wert aus 0,05 mm und einem Viertel der Abweichung differieren.
* Der Bahnvergleich prüft die mittlere Schicht nach Schichtnummer. Die Software sucht annähernd geschlossene, annähernd runde Außenwandlinien innerhalb einer umschließenden Kontur. Ein einzelner runder Zapfen genügt dafür nicht.
* Für die Zuordnung zum Soll wird die Bahnbreite berücksichtigt. Verglichen wird anschließend der Durchmesser der Bahnmittellinie aus dem Umfang geteilt durch π. Die Lage der Öffnung muss wiedergefunden werden. Auf schrägen, ovalen oder sehr kurzen Bohrungen kann dieser Nachweis fehlen.

### Überstehende untere Kante

Miss die ganze Außenbreite auf halber Höhe und am unteren Rand entlang derselben Achse des Druckbetts. Beide Stellen müssen laut Modell dieselbe Sollbreite haben. Entferne einen vorgesehenen Haftrand wie üblich, bevor du den Fuß misst. Die Hilfe addiert die halbe Mehrbreite unten zur bisherigen Fußkorrektur. Dabei kann die Auflage schmaler werden. [Prusa zur Elefantenfußkorrektur](https://help.prusa3d.com/article/elephant-foot-compensation_114487)

Der Vergleich setzt eine Korrektur auf nur einer Lage voraus. Er kontrolliert die Verkleinerung der unteren Bahn sowie die unveränderte mittlere Außenkontur. Stark versetzte, unterschiedlich breite oder offene Konturen eignen sich für diese Messung nicht.

Für beide Versuche muss der messbare Unterschied mindestens 0,04 mm betragen. Pro Seite ist ein zusätzlicher Schritt bis 0,20 mm und höchstens eine halbe Düsenbreite zulässig. Die gesamte Korrektur ist im Betrag auf 0,50 mm und höchstens einen Düsendurchmesser begrenzt.

## Farbwechsel und Materiallabor

**Bahnen prüfen** listet erkannte Werkzeugwechsel ab der aktiven Schichtfolge. Die erste Lage jeder Richtung ist anwählbar. Bei einem bearbeitbaren Projekt mit gemeinsamer Düse stehen neben der Matrix in mm³ die Sollmengen je Wechsel aus Matrixwert mal Prozessfaktor. Die Werte stammen aus dem Projekt. Die tatsächlich ausgespülte Menge, intern ausgeführte Makros und die real eingelegten Spulen sind aus diesen Zahlen nicht ablesbar.

Bei einem Schleier nach dem Wechsel öffnet **Spülversuch** die Richtung dieser Tabellenzeile, etwa Platz 4 nach Platz 2, im [Materiallabor](MATERIALLABOR.md). Dort werden beide Plätze und die Zulässigkeit der Reihe erneut geprüft. Das Öffnen übernimmt keine Änderung. Prüfe bei durchscheinenden Bereichen auch das Spülen in die Füllung oder ein als Spülobjekt markiertes Modell. [OrcaSlicer zur Verwendung von Spülmaterial](https://github.com/OrcaSlicer/OrcaSlicer/wiki/multimaterial_settings_flush_options)

## Daten, Grenzen und Export

- **Aktuelles Projekt.** Die Einstellungen der gewählten Platte haben Vorrang. Die Hilfe zeigt Drucker, Düse, Prozess, Material und eine vorhandene Spulenzuordnung. Die Filamente bleiben im gesamten Projekt gemeinsam. Konflikte mit Modellvorgaben, Höhenbereichen und Nahtmarkierungen sperren den betreffenden Vergleich.
- **Verlauf.** Ein früherer Eintrag hebt passende Fehlerbilder hervor. Nur belegte Profil-, Hardware-, Prozess- und geplante Materialangaben werden abgeglichen. Der damalige Druck wird dadurch nicht rekonstruiert. Die Untersuchung gilt immer der heutigen Datei oder Projektplatte.
- **Externe Datei.** Ein geöffneter G-Code kann lesend geprüft werden. Der Prozess, die Spülmatrix und die Spulen des daneben geladenen Projekts bleiben außen vor. Mit fehlenden Bahntypen, fehlendem Durchmesser oder nicht auswertbaren Bögen können einzelne Werte oder die gesamte Prüfung entfallen.
- **Varianten.** Für vergleichbare absolute Geschwindigkeiten liegt der Versuch bei 80 Prozent der bisherigen Vorgabe mit 5 mm/s Untergrenze. Relative und sehr niedrige Werte bleiben unberührt. Bei deaktivierter Überhangregelung kann zuerst die Regelung allein geprüft werden. Ein Haftrand wird bei passender Ausgangslage auf außen gestellt oder um 1 mm bis höchstens 10 mm verbreitert. Spezielle Randformen bleiben erhalten. Vasenmodus, Druck nach einzelnen Objekten und Prüfplatten haben eigene Bedingungen und sind von der automatischen Variante ausgenommen.
- **Bahnprüfung.** Die beiden Schnitte müssen in Schichtfolge, benutzten Plätzen und Außenmaßen vergleichbar sein. Ein geänderter Dateikopf oder eine andere Dauer reichen nie als Beleg. Für Tempovergleiche sind mindestens 3 mm vergleichbare Strecke erforderlich. Bei zu komplexen Schichten werden unvollständige Querungszählungen und grobe Überhangraster von der Freigabe ausgeschlossen.
- **Einheiten.** Geschwindigkeiten in mm/s sind nach XY-Strecke gewichtete Sollwerte. Der Volumenstrom in mm³/s folgt aus Filamentvorschub, erkanntem Durchmesser und geplanter Bewegungsdauer. Eine echte Maschinenmessung würde zusätzlich Beschleunigungen, Materialverhalten und weitere Einflüsse erfassen. Bei Fäden zählt jeder erkannte Leerfahrtabschnitt mit mindestens einer eindeutigen äußeren Wandquerung derselben Lage einmal. Die XY-Projektion schließt angehobene Fahrten ein. Endpunktkontakte und übereinanderliegende Strecken zählen nicht. Eine andere Unterteilung der Wege kann die Zahl ändern.
- **CSV.** Die Messdatei enthält je Schicht und Durchgang eine Zeile mit Einheit, Z-Höhe und verfügbaren Messwerten. Richtungen stehen in eigenen Zeilen. Gesamtzeit in Sekunden und Gesamtmasse in Gramm stehen nur einmal pro Platte und Durchgang. Fehlende Angaben bleiben leer. Die CSV enthält Profilnamen und eingegebene Maße. Auftragsnotizen, Dateipfade, Maschinenprogramme und Modelle werden nicht exportiert.
- **Lokal.** Die Hilfe führt keine Hardwarebefehle aus und sendet nichts zum Drucker. Sie nimmt keine Bestandsbuchung vor. Zwei Probeschnitte laufen nacheinander. Du kannst abbrechen, ohne eine Projektplatte hinzuzufügen.

## Tests für Mitwirkende

Die reinen Tests laufen ohne Drucker und ohne native Rechenmodule mit Node.js 24.

~~~sh
node --test test/diagnosis.test.cjs
~~~

Die separate Integrationsreihe benötigt die zum Repository gehörenden Rechenmodule und öffentlichen Profile. Sie erstellt eigenständige Testgeometrien, vergleicht echte Schnittbahnen und führt keine Hardwareverbindung aus.

~~~sh
node --test test/diagnosis-native.cjs
~~~

Die native Reihe enthält alle zwölf Vergleiche für K1 und A1, zusätzliche Kontakt- und Außenwandtests für MK4 und Kobra 3, eine unpassende Bohrung und einen gerichteten CFS-C-Wechsel. Ein erfolgreicher Test kann auch bedeuten, dass die Hilfe eine unbelegte Änderung korrekt zurückgewiesen hat.

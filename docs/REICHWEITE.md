# Reicht die Spule?

Öffne nach **Platte slicen** in der Vorschau **Reicht die Spule?**. Bei mehreren Farben siehst du jede verwendete Spule getrennt. Wähle eine Karte und bewege den Regler unter der Kurve. Du siehst nach jeder Schicht die verbrauchte und die voraussichtlich übrige Menge. Ein negativer Saldo zeigt, wie viel Material fehlen würde.

* Mit einer verbundenen Spule beginnt die Rechnung bei der hinterlegten Restmenge. Verwenden zwei Plätze dieselbe Spule, zählt ihr Bedarf zusammen.
* Ohne Zuordnung kannst du eine Restmenge eingeben. Ziehe bei einer gewogenen Rolle zuerst das Leergewicht des Spulenkörpers ab.
* Der Test mit anderen Mengen ändert weder den Lagerbestand noch die Spulenzuordnung. Beim Schließen gehen die Testwerte verloren.
* Die Reserve ist ein Aufschlag auf den Bedarf. Für einen Druck mit 80 g und 10 % Reserve planen wir 88 g ein. Die Anzeige zeigt getrennt, wann der Sicherheitspuffer unterschritten und wann die Spule rechnerisch leer würde.
* **Schicht zeigen** springt zur gewählten Schicht. Mit dem CSV-Export erhältst du pro Schicht mit Materialeinsatz die Zeit, Höhe, Einzelmenge, Summe und den Saldo für die gewählte Karte.

## Ein Beispiel zum Nachvollziehen

1. Wähle den Anycubic Kobra 2 Pro mit 0,4-mm-Düse und dem 0,16-mm-Optimal-Profil. Lade das Beispiel **Zahnrad** mit den Vorgabewerten und slice die Platte.
2. Trage 4,2 g und 10 % Reserve ein. Im Test mit dem mitgelieferten PLA-Profil ergaben sich 49 Schichten und 7,39 g Bedarf. Mit Puffer wäre ein Wechsel vor Schicht 30 sinnvoll. Ohne Puffer reicht die Testmenge bis vor Schicht 34.
3. Über **Aktion vor Schicht 30** öffnest du den Dialog zur Planung. Wähle eine unterstützte Aktion, übernimm sie bewusst und kontrolliere das neue Ergebnis in der Vorschau. Die konkrete Umsetzung hängt von Drucker, Profil und Firmware ab. Ein automatischer Folgespulenwechsel im Gerät ist eine eigene Funktion.
4. Eine externe Druckdatei bleibt unverändert. Im Spiralmodus, bei gekoppelten Köpfen, bei nicht eindeutigen Höhen und bei einer bereits vorhandenen Aktion an derselben Stelle ist der direkte Vorschlag gesperrt. Geht die Rolle schon in der ersten Schicht zur Neige, lege vorher eine andere ein.

## Warum es eine Schätzung bleibt

Kite wertet die positiven Vorschübe nach Ausgleich der Rückzüge je Schicht und Filament aus. Dazu gehören die im Druckprogramm erkennbaren Spülbewegungen. Die Verteilung wird pro Filament auf die ausgewiesene Gesamtmasse abgestimmt. Fehlt diese, berechnet Kite eine Näherung aus Länge, Durchmesser und Dichte. Nicht zuordenbare Restmengen bekommen keine scheinbar genaue Schichtangabe.

Der reale Verbrauch hängt auch von Startsequenzen, versteckten Maschinenmakros, Spülvorgängen, der Filamentstärke und der tatsächlichen Restmenge ab. Zeiten sind Näherungen. Prüfe Restgewicht, Reserve und Firmware vor dem Druck. Der Dialog sendet keine Befehle und löst keine Lagerbuchung aus.

## Mehrfarbiger Testkörper

Über **Strg+K → Kite-Anhänger einfügen** bekommst du eine Grundplatte mit Öse und drei erhabenen Feldern. Richte vorher die gewünschten Filamentplätze ein. Die Felder nutzen bis zu vier Plätze, mit einem Platz wird alles einfarbig. Prüfe den Platz für den Spülturm und den Mehrverbrauch, besonders auf Systemen, die das Spülmaterial auf die Platte drucken. Das Modell hat eine Höhe von 3,6 mm. Die vier Teile gehören zu einer Gruppe.

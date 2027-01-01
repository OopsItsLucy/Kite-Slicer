# Kite CAD

Öffne **Start → Kite CAD** oder **Werkstatt → Kite CAD**. Alle Längen sind in Millimetern. Die Vorschau zeigt die Form. Die Schichten und der tatsächliche Materialbedarf folgen erst beim Slicen.

## Erste Grundplatte

1. Wähle **Grundplatte**. Stelle Breite 60, Tiefe 38, Höhe 5 und Eckenradius 4 ein. Alternativ zeichnest du auf **Leere Skizze** ein Rechteck und setzt danach dieselben Maße.
2. Füge eine Bohrung in der Mitte der oberen Ebene hinzu. Wähle eine Senkung und die passende Schraubengröße. Prüfe Kopf- und Schaftdurchmesser an deiner eigenen Schraube.
3. Verwende als Muster **Raster** mit zwei Spalten und zwei Reihen. Setze die Abstände auf 44 und 24. Bei zentriertem Muster liegen die vier Achsen jeweils 8 mm von den kurzen und 7 mm von den langen Außenkanten entfernt.
4. Füge mittig einen kurzen Text hinzu. Prüfe in **3D**, dass er die Senkungen frei lässt. Wähle in der Schrittliste einen früheren Eintrag, um dessen Maße zu ändern.
5. Speichere den Entwurf und wähle **Auf Druckplatte**. Kontrolliere die erste Schicht und die Senkungen in der Vorschau.

## Eingriffe und Muster

Du kannst Skizzen auf sechs Seiten anlegen, Konturen aufziehen, aufbauen, ausschneiden oder nur die gemeinsame Fläche behalten. Wähle für eine eigene Umrisslinie aufeinanderfolgende Punkte. Vermeide Kreuzungen und achte auf eine geschlossene Kontur. Ein Drehprofil ergibt einen Rotationskörper.

Ein Schritt bearbeitet das im Editor gewählte Teil. Raster, Lochkreis und Spiegelung wiederholen ein Element. Wenn ein Ausschnitt den Körper verfehlt, prüfe die Ebene, die Richtung und den Versatz. Beim Verkleinern der Grundform können bereits gesetzte Bohrungen außerhalb des Materials liegen.

## Zahnräder für ein Testgetriebe

Wähle **Zahnradpaar**. Mit 20 und 40 Zähnen sowie Modul 1,5 ergeben sich Teilkreisdurchmesser von 30 und 60 mm, 45 mm Achsabstand und ein Verhältnis von 2 zu 1. Das größere Rad dreht sich pro Umdrehung des kleinen um eine halbe Umdrehung in Gegenrichtung. Nutze die Bewegungsvorschau, um das Paar zu betrachten.

- Bei einzeln erzeugten Stirnrädern und Zahnstangen müssen Modul und Eingriffswinkel zusammenpassen. Das Zahnspiel wird auf die beiden Räder verteilt.
- Die Zahnflanken folgen einer Evolvente. Der Zahnfuß ist vereinfacht. Beachte den Hinweis bei wenigen Zähnen und prüfe die Flanken im Druckbild.
- Die Animation veranschaulicht die Übersetzung. Sie berechnet weder Belastbarkeit noch Verformung. Drucke zuerst kurze Probestücke, um Spiel, Achsabstand und Passung unter deinen Druckbedingungen zu prüfen.

## Gehäuse und Deckel

Wähle **Gehäuse mit Deckel**. Ändere Außenmaße, Wand, Boden, Deckel und Spiel pro Seite. Die Innenmaße lassen die Schraubdome unberücksichtigt. Prüfe deren Platz und die nutzbare Höhe am Bauteil. Der Deckel liegt zum Drucken mit der Außenseite nach unten.

Mit **Auf getrennte Platten** kannst du für das Gehäuse und den Deckel verschiedene Materialien auswählen. Öffne dafür pro Platte die Materialauswahl und wähle **Nur diese Platte**. Kontrolliere die Temperaturen beider Aufträge in der Vorschau.

## Weitere Vorlagen und Dateiformate

Montagewinkel, Abstandshalter, Rohradapter, Flansch, Drehknopf sowie Schraube mit Mutter sind veränderbare Ausgangsformen. Die Gewinde sind für Passproben gedacht. Für Normgewinde und belastete Verbindungen ist eine gesonderte Auslegung erforderlich.

- **.kitecad** speichert einen eigenen Entwurf mit Maßen, Teilen und Schritten. Öffne ihn in Kite CAD, um beide Teile eines Paares gemeinsam neu auszulegen.
- **.slicer** speichert dein Projekt samt CAD-Schritten und den Platten. Wähle ein unverändertes CAD-Teil und **CAD bearbeiten**. Die Übernahme aktualisiert das ausgewählte Teil. Bereits abgelegte Gegenstücke behalten ihre bisherigen Maße.
- **STL** enthält die Geometrie des aktiven Teils. **3MF** dient dem Austausch der Platten. Hebe für spätere CAD-Änderungen den Entwurf oder das Kite-Projekt auf.

## Kite CAD in English

Open **Home → Kite CAD** or **Workshop → Kite CAD**. All dimensions use millimetres. Choose a blank sketch or one of the editable designs. Draw on a selected plane and use the step list to revisit dimensions. Combine solids, cut holes and slots, intersect shapes, revolve a profile, add text or repeat a feature in a grid, mirror or circular pattern.

Try a 60 × 38 × 5 mm plate with 4 mm corner radii. Place a countersunk hole at the centre, then make a centred two-by-two grid with 44 and 24 mm spacing. Check screw dimensions, surface clearance and the first layer before printing.

A 20 and 40 tooth pair with module 1.5 has a 45 mm centre distance. The larger gear makes half a turn in the opposite direction per input turn. Keep the module and pressure angle the same for mating teeth. The preview illustrates motion. The involute gears use a simplified tooth root. Test clearance and shaft fit with short samples. The thread template is for printed fit trials.

An enclosure with a lid can be placed on separate plates. Give each plate a material of its own. Interior dimensions exclude screw bosses. Check clearance and preview both jobs.

Save a complete design as **.kitecad** or keep editable parts in a **.slicer** project. Editing a placed part changes only the selected object. Open the source design to change both parts together. Export STL for a mesh or use 3MF for plate exchange.

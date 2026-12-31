// key | German label | permitted user range and unit | concise guidance
// Prefix * limits a control to Expert mode.
export const fields = `
[quality|Qualität|scan-line]
##Schichten
layer_height|Schichthöhe|0.02~1.5 mm|Kleinere Schichten bilden Rundungen und flache Schrägen genauer ab. Die Düse begrenzt den Bereich.
initial_layer_print_height|Erste Schicht|0.02~1.5 mm|Eine etwas dickere erste Schicht kann kleine Unebenheiten des Betts ausgleichen.
precise_z_height|Gesamthöhe einhalten|!|Die letzten Schichten werden so angepasst, dass die Sollhöhe besser getroffen wird.
##Linienbreiten
line_width|Standard|0~3 mm|Eine Breite von null lässt die Engine einen passenden Wert ermitteln.
initial_layer_line_width|Erste Schicht|0~3 mm|Breitere Bahnen können die Haftung verbessern.
outer_wall_line_width|Außenwand|0~3 mm|Schmalere Spuren erhalten feine Details.
inner_wall_line_width|Innenwand|0~3 mm|Breite Spuren stärken die Wand und können den Materialfluss begrenzen.
*top_surface_line_width|Deckfläche|0~3 mm|Breite der sichtbaren Bahnen auf der Oberseite.
*sparse_infill_line_width|Füllung|0~3 mm|Breitere Bahnen verbinden die Füllung besser.
*internal_solid_infill_line_width|Vollfüllung|0~3 mm|Linienbreite dichter innerer Schichten.
*support_line_width|Stützen|0~3 mm|Schmale Linien lassen sich oft leichter ablösen.
##Wandgenerator
wall_generator|Algorithmus|=|Arachne variiert die Breite für feine Konturen. Klassisch arbeitet mit festen Bahnbreiten.
detect_thin_wall|Dünne Wände erkennen|!|Im klassischen Modus können dünne Wandbereiche als einzelne Spur erhalten bleiben.
*wall_transition_angle|Übergangswinkel|1~59 °|Bei Arachne bestimmt dieser Winkel, wann sich die Zahl der Bahnen ändert.
*wall_transition_filter_deviation|Übergänge filtern|0~100 %|Kleine Breitenunterschiede zusammenfassen, damit die Anzahl der Bahnen seltener wechselt.
*wall_transition_length|Länge des Übergangs|0~1000 %|Größere Werte verteilen Breitenänderungen über eine längere Strecke.
*wall_distribution_count|Verteilte Wandlinien|1~20|Zahl der Arachne-Bahnen, über die Breitenänderungen verteilt werden.
*min_bead_width|Kleinste Bahnbreite|10~150 %|Bezugsgröße ist der Düsendurchmesser.
*min_feature_size|Kleinstes Detail|0~150 %|Strukturen unter dieser Schwelle können beim Slicen entfallen.
*initial_layer_min_bead_width|Minimale Startbreite|10~150 %|Grenze für die erste Lage bei variabler Linienbreite.
##Maßhaltigkeit
resolution|Auflösung|0.001~0.5 mm|Kleinere Werte erhalten mehr Kurvendetails und erzeugen mehr Bewegungsbefehle.
xy_hole_compensation|Bohrungen korrigieren|-2~2 mm|Positive Werte vergrößern Öffnungen in der XY-Ebene.
xy_contour_compensation|Außenkontur korrigieren|-2~2 mm|Positive Werte verschieben die Außenkontur nach außen. Zuerst ein Probestück messen.
elefant_foot_compensation|Elefantenfuß ausgleichen|0~2 mm|Nimmt Material am unteren Rand zurück, falls die erste Schicht nach außen drückt.
*elefant_foot_compensation_layers|Betroffene Schichten|0~30|Die Korrektur nimmt über diese Zahl von Schichten ab.
precise_outer_wall|Präzise Außenwand|!|Verringert den Einfluss benachbarter Wandlinien auf das Außenmaß.
*hole_to_polyhole|Bohrungen polygonal|!|Nähert runde Bohrungen mit einem angepassten Vieleck an. An einem Passstück prüfen.
*hole_to_polyhole_threshold|Erkennungstoleranz|0~1 mm|Wie weit ein Loch von der Kreisform abweichen darf.
*hole_to_polyhole_twisted|Vielecke verdrehen|!|Dreht das Vieleck je Schicht für eine gleichmäßigere Passung.
*slice_closing_radius|Spalten schließen|0~2 mm|Kann kleine Lücken reparieren, aber auch gewollte Schlitze füllen.
*slicing_mode|Konturregel|=|Die Gerade-Ungerade-Regel hilft bei verschachtelten Netzen. Löcher schließen verändert die Form.
*enable_arc_fitting|Kreisbögen ausgeben|?|Ersetzt kurze Segmente durch G2 und G3. Nur verwenden, wenn die Firmware Kreisbögen verarbeitet.
*high_precision_gcode|Mehr Dezimalstellen|!|Höhere numerische Genauigkeit kann bei sehr kleinen Bewegungen helfen.
[structure|Festigkeit|layers-3]
##Wände
wall_loops|Wandlinien|0~40|Bei vielen Bauteilen bringen zusätzliche Wände mehr Festigkeit als mehr Füllung.
wall_sequence|Reihenfolge|=|Innen zuerst stützt die Außenkontur. Außen zuerst kann die Maßhaltigkeit verbessern.
alternate_extra_wall|Abwechselnd eine Wand mehr|!|Verzahnt die Wände mit der Füllung.
only_one_wall_top|Eine Wand auf Deckflächen|!|Schafft mehr Raum für ein gleichmäßiges Deckmuster.
*only_one_wall_first_layer|Eine Wand am Boden|!|Verkleinert die Zahl der Konturen in der ersten Schicht.
*min_width_top_surface|Kleinste Deckfläche|0~1000 %|Grenze für Bereiche, die nur eine Konturlinie bekommen.
*wall_direction|Laufrichtung|=|Wählt die Umlaufrichtung der Wandbahnen.
*ensure_vertical_shell_thickness|Schräge Wände verstärken|=|Füllt Lücken unter Schrägen, damit die Wandstärke erhalten bleibt.
*is_infill_first|Füllung vor Wänden|!|Kann die Anbindung verbessern, auf der Außenhaut aber Spuren hinterlassen.
##Boden und Deckel
top_shell_layers|Deckschichten|0~100|Geschlossene Lagen oberhalb der Füllung. Null lässt die Oberseite offen.
top_shell_thickness|Mindestdicke oben|0~20 mm|Die Engine kann zusätzliche Lagen ergänzen, um die Mindestdicke zu erreichen.
top_surface_pattern|Muster oben|=|Monotone Bahnen reflektieren das Licht meist gleichmäßig.
bottom_shell_layers|Bodenschichten|0~100|Zahl der geschlossenen Schichten an der Unterseite.
bottom_shell_thickness|Mindestdicke unten|0~20 mm|Die stärkere Vorgabe aus Mindestdicke und Schichtzahl bestimmt den Boden.
bottom_surface_pattern|Muster unten|=|Muster der sichtbaren Unterseite.
*top_surface_density|Dichte oben|0~100 %|Eine geringere Dichte kann gezielt offene Strukturen erzeugen.
*bottom_surface_density|Dichte unten|0~100 %|Verringern kann die Kontaktfläche zum Druckbett verkleinern.
*top_surface_fill_order|Richtung oben|=|Bestimmt, ob die Deckfläche von innen oder außen gefüllt wird.
*bottom_surface_fill_order|Richtung unten|=|Die Reihenfolge beeinflusst das Aussehen der Unterseite.
*top_layer_direction|Winkel oben|-1~360 °|Minus eins übernimmt die allgemeine Füllrichtung.
*bottom_layer_direction|Winkel unten|-1~360 °|Minus eins übernimmt die allgemeine Füllrichtung.
*top_bottom_infill_wall_overlap|Überlappung am Rand|0~100 %|Stellt den Kontakt zwischen Deckfläche und Wand her.
##Füllung
sparse_infill_density|Fülldichte|0~100 %|Für leichte Gehäuse oft 10 bis 20 %. Hohe Werte kosten Zeit und Material.
sparse_infill_pattern|Füllmuster|=|Gyroid bildet geschwungene Bahnen. Blitz spart Material, wenn nur die Deckfläche getragen werden soll.
infill_wall_overlap|Überlappung mit Wänden|0~100 %|Mehr Kontakt kann die Verbindung verbessern, zu viel zeichnet sich außen ab.
infill_direction|Füllwinkel|-360~360 °|Dreht die Grundrichtung des Musters.
internal_solid_infill_pattern|Innere Vollfüllung|=|Das Muster der dichten Lagen innerhalb des Modells.
*solid_infill_direction|Winkel der Vollfüllung|-360~360 °|Richtung der geschlossenen inneren Schichten.
*infill_anchor|Verankerung|0~1000 mm|Länge der Verbindung zur Wand. Auch relativ zur Bahnbreite einstellbar.
*infill_anchor_max|Größte Verankerung|0~1000 mm|Begrenzt die Verbindungen und kann Material sparen.
*infill_combination|Füllschichten bündeln|!|Fasst niedrige Schichten im Inneren zusammen, soweit der Düsendurchmesser es erlaubt.
*infill_combination_max_layer_height|Höhe gebündelter Lagen|1~100 %|Obergrenze in Prozent der zulässigen Höhe.
*align_infill_direction_to_model|Am Modell ausrichten|!|Die Füllrichtung folgt der Drehung des Bauteils.
*infill_overhang_angle|Winkel über Füllung|0~90 °|Anhand der Schräge werden zusätzliche massive Bereiche berechnet.
*fill_multiline|Parallele Fülllinien|1~20|Bündelt mehrere Bahnen desselben Musters.
*gap_fill_target|Spalten füllen|=|Schließt Restspalten zwischen Bahnen je nach gewähltem Bereich.
*filter_out_gap_fill|Kurze Lücken ignorieren|0~50 mm|Sehr kurze Einzelbewegungen überspringen, um die Druckzeit zu reduzieren.
*detect_narrow_internal_solid_infill|Schmale Bereiche erkennen|!|Wählt passendere Vollfüllung für schmale Zwischenräume.
##Variable Fülldichte
*adaptive_infill_mode|Verteilung|=|Passt die Dichte an Abstand, Oberflächenausrichtung oder Lage im Bauteil an.
*adaptive_infill_gradient|Dichteverlauf|=|Bestimmt den Übergang zwischen Innenbereich und Schale.
*adaptive_infill_interior_density|Kerndichte|0~100 %|Dichte im Inneren für die adaptive Füllung.
*tpms_start_infill_density|Startdichte|1~100 %|Ausgangsdichte für graduelle TPMS-Muster.
*tpms_end_infill_density|Enddichte|1~100 %|Zieldichte des graduellen Musters.
*tpms_gradual_direction|Verlaufsachse|=|Achse für den Dichteverlauf.
[overhang|Überhänge|scan-triangle]
##Freie Konturen
detect_overhang_wall|Überhangwände erkennen|!|Erkennt Linien mit wenig Untergrund und ermöglicht eigene Brücken- und Kühlwerte.
extra_perimeters_on_overhangs|Zusätzliche Stützlinien|!|Ergänzt Konturen an überstehenden Bereichen, um kurze freie Spannweiten abzufangen.
overhang_reverse|Richtung abwechseln|!|Wechselt auf jeder zweiten Lage die Laufrichtung an Überhängen.
*overhang_reverse_internal_only|Nur innere Wände|!|Lässt die Richtung der Außenwand unverändert.
*overhang_reverse_threshold|Richtungswechsel ab|0~100 %|Nur stärker überstehende Linien umkehren.
*overhang_optimization|Überhang optimieren|!|Aktiviert die zusätzliche Überhangbehandlung des Druckprofils.
*slowdown_for_curled_perimeters|Aufgewölbte Kanten|!|Verlangsamt die Düse in Bereichen mit Risiko für hochgezogene Ränder.
##Form anpassen
make_overhang_printable|Überhänge anschrägen|!|Ändert die Druckgeometrie unter überstehenden Flächen. Passteile, Öffnungen und bewegliche Bereiche vor dem Druck prüfen.
make_overhang_printable_angle|Größter Winkel|1~90 °|Von der Senkrechten gemessen. 90° lässt die Form unverändert, kleinere Werte fügen mehr Material hinzu.
*make_overhang_printable_hole_size|Löcher bis|0~10000 mm²|Kann kleine Öffnungen im Boden schließen. Bei Funktionsteilen die Vorschau sorgfältig prüfen.
counterbore_hole_bridging|Senkbohrungen überbrücken|=|Ergänzt Teilbrücken oder eine dünne Opferschicht über einer Schraubensenkung.
##Brücken
bridge_speed|Tempo|1~500 mm/s|Gerade Bahnen zwischen zwei Auflagepunkten. Mit einer Brückenprobe an das Material anpassen.
bridge_flow|Flussfaktor|0.2~2 ×|Etwas weniger Material kann durchhängende Brücken reduzieren.
bridge_angle|Richtung|0~360 °|Null ermittelt die Richtung automatisch. Eine kurze Spannweite ist oft vorteilhaft.
bridge_density|Liniendichte|10~200 %|Steuert den Abstand der Brückenlinien.
thick_bridges|Dicke Brücken|!|Berechnet Brücken mit einem annähernd runden Strangquerschnitt.
*internal_bridge_speed|Innere Brücken|1~700 mm/s|Tempo innerhalb des Bauteils. Auch als Anteil der Brückengeschwindigkeit.
*internal_bridge_flow|Fluss innen|0.2~2 ×|Materialfluss bei überbrückten Innenbereichen.
*internal_bridge_angle|Richtung innen|0~360 °|Richtungswahl für innere Brücken.
*internal_bridge_density|Dichte innen|10~200 %|Verändert die Linienabstände der verdeckten Brücken.
*thick_internal_bridges|Dicke Innenbrücken|!|Stabilisiert die erste dichte Fläche auf der Füllung.
*enable_extra_bridge_layer|Zusätzliche Brückenlage|=|Ergänzt bei Bedarf eine weitere Brückenschicht.
*dont_filter_internal_bridges|Innere Brücken filtern|=|Entscheidet, wie innere frei liegende Bereiche als Brücken behandelt werden.
##Überhangtempo
enable_overhang_speed|Tempo nach Überstand|!|Je weniger eine Bahn auf der vorherigen Schicht aufliegt, desto langsamer kann sie gedruckt werden.
overhang_1_4_speed|Bis 25 %|0~600 mm/s|Geringer Überstand. Null verwendet das Basistempo.
overhang_2_4_speed|25 bis 50 %|0~600 mm/s|Tempo für teilweise unterstützte Linien.
overhang_3_4_speed|50 bis 75 %|0~600 mm/s|Tempo für überwiegend freie Bahnen.
overhang_4_4_speed|75 bis 100 %|0~600 mm/s|Tempo für fast frei liegende Konturen.
*overhang_totally_speed|Vollständig frei|0~600 mm/s|Tempo komplett überhängender Linien.
[finish|Oberfläche|sparkles]
##Naht
seam_position|Position|=|Legt fest, wo eine Wandlinie beginnt und endet. Die Naht lässt sich zusätzlich direkt auf dem Modell markieren.
seam_gap|Nahtlücke|0~100 %|Lässt am Ende der Kontur eine kleine Lücke gegen Materialüberschuss.
staggered_inner_seams|Innennähte versetzen|!|Verteilt die Nahtpunkte der Innenwände.
*wipe_on_loops|An Kontur abstreifen|!|Die Düse folgt der Wand nach dem Ende der Extrusion noch ein Stück.
*wipe_before_external_loop|Vor Außenwand abstreifen|!|Verteilt Restmaterial im Inneren, bevor die Außenkontur beginnt.
*wipe_inward|Nach innen abstreifen|!|Verlagert das Ende der Abstreifbewegung nach innen.
*wipe_inward_distance|Abstand nach innen|0~200 %|Weite der nach innen versetzten Bewegung.
*role_based_wipe_speed|Tempo je Bahntyp|!|Leitet die Abstreifgeschwindigkeit von der letzten Druckbewegung ab.
##Schrägnaht
seam_slope_type|Naht auslaufen lassen|=|Überblendet Anfang und Ende der Linie über eine Rampe für einen sanfteren Übergang.
*seam_slope_conditional|Nur glatte Konturen|!|Begrenzt die Schrägnaht an Ecken und Überhängen.
*scarf_angle_threshold|Winkelgrenze|0~180 °|Oberflächen unterhalb der Winkelgrenze können eine normale Naht erhalten.
*scarf_overhang_threshold|Überhanggrenze|0~100 %|Vermeidet die Rampe auf wenig gestützten Bahnen.
*seam_slope_start_height|Starthöhe|0~100 %|Höhe am Beginn der Rampe relativ zur Schichthöhe.
*seam_slope_entire_loop|Ganze Außenkontur|!|Verteilt die Rampe über den vollen Umfang.
*seam_slope_min_length|Länge der Naht|1~500 mm|Längere Übergänge sind weniger abrupt, kosten aber Zeit.
*seam_slope_steps|Abschnitte|1~200|Zahl der kleinen Höhenstufen im Übergang.
*seam_slope_inner_walls|Auch Innenwände|!|Wendet die Schrägnaht auf innere Bahnen an.
*scarf_joint_speed|Tempo an der Naht|1~500 mm/s|Abweichende Geschwindigkeit für die Rampe.
*scarf_joint_flow_ratio|Fluss an der Naht|0.5~1.5 ×|Kleine Korrekturen können die Übergangskante glätten.
##Bügeln
ironing_type|Oberseiten glätten|=|Die heiße Düse streicht mit wenig Material über geschlossene Flächen. Das kostet zusätzliche Zeit.
ironing_pattern|Bügelmuster|=|Legt das Bewegungsmuster des zweiten Durchgangs fest.
ironing_speed|Bügeltempo|1~300 mm/s|Gleichmäßiges Tempo hilft der Düse beim Glätten.
ironing_flow|Materialfluss|0~100 %|Zu viel Material hinterlässt Rillen, zu wenig füllt Lücken nicht.
ironing_spacing|Linienabstand|0.01~2 mm|Kleine Abstände erhöhen die Zahl der Glättungsbahnen.
*ironing_angle|Winkel|-360~360 °|Richtung der Bügelbahnen.
*ironing_angle_fixed|Winkel fixieren|!|Verwendet in jeder Schicht dieselbe Richtung.
*ironing_inset|Abstand zum Rand|0~10 mm|Lässt empfindliche Außenkanten beim Bügeln aus.
*ironing_expansion|Fläche erweitern|-5~5 mm|Korrigiert den Bereich der Glättungsbahnen.
##Raue Oberfläche
fuzzy_skin|Struktur|=|Erzeugt eine griffige Oberfläche durch kleine Unregelmäßigkeiten. Maßkritische Bereiche aussparen.
fuzzy_skin_thickness|Tiefe|0.01~2 mm|Maximale seitliche Ablenkung der Kontur.
fuzzy_skin_point_distance|Punktabstand|0.05~8 mm|Bestimmt die Körnung der Oberfläche.
*fuzzy_skin_first_layer|Erste Schicht einbeziehen|!|Texturiert auch die unterste Außenkante.
*fuzzy_skin_mode|Methode|=|Erzeugt die Struktur über Bewegung, Materialfluss oder beides.
*fuzzy_skin_noise_type|Rauschmuster|=|Beeinflusst die räumliche Verteilung der Struktur.
*fuzzy_skin_scale|Maßstab|0.01~50 ×|Skaliert die Größe der Musterelemente.
*fuzzy_skin_octaves|Oktaven|1~10|Mehr Ebenen erzeugen feinere Muster.
*fuzzy_skin_persistence|Gewicht feiner Details|0~1 ×|Regelt den Anteil feiner Rauschanteile.
[support|Stützen|git-fork]
##Erzeugung
enable_support|Stützmaterial|!|Trägt frei liegende Flächen. Manuelle Bereiche lassen sich am Modell markieren.
support_type|Bauart|=|Baumstützen wachsen an Hindernissen vorbei. Manuell berücksichtigt die markierten Bereiche.
support_style|Stil|=|Wähle für normale Stützen ein Raster oder eine eng anliegende Form. Für Baumstützen gibt es eigene Varianten.
support_threshold_angle|Grenzwinkel|1~90 °|Von der Waagerechten gemessen. Größere Winkel erzeugen in der Regel mehr Stützen.
support_on_build_plate_only|Nur vom Druckbett|!|Vermeidet Stützen auf Modelloberflächen. Überdeckte Bereiche nach dem Slicen prüfen.
support_critical_regions_only|Nur kritische Bereiche|!|Reduziert automatisch erzeugte Baumstützen auf besonders schwierige Stellen.
support_remove_small_overhang|Kleine Überhänge auslassen|!|Kleine frei liegende Bereiche werden oft von der benachbarten Bahn mitgetragen.
bridge_no_support|Brücken frei lassen|!|Spart Material bei kurzen Brücken zwischen zwei Auflageflächen.
max_bridge_length|Freie Spannweite|0~500 mm|Begrenzt, welche Brücken ohne Stützen auskommen sollen.
*enforce_support_layers|Stützen am Anfang|0~200|Erzwingt die Erzeugung für die angegebenen ersten Schichten.
*independent_support_layer_height|Eigene Schichthöhe|!|Berechnet Stützlagen unabhängig von den Schichten des Objekts, sofern der Prozess das erlaubt.
##Abstände
support_top_z_distance|Abstand oben|0~3 mm|Mehr Luft erleichtert das Entfernen. Zu viel Abstand verschlechtert die Unterseite.
support_bottom_z_distance|Abstand unten|0~3 mm|Abstand zwischen der Oberfläche und darauf beginnenden Stützen.
support_object_xy_distance|Seitlicher Abstand|0~10 mm|Verhindert, dass eine Stütze mit der Außenwand verschmilzt.
*support_object_first_layer_gap|Abstand am Bett|0~10 mm|Trennt die erste Stützschicht von den Objektumrissen.
*support_expansion|Stützen verbreitern|-5~15 mm|Vergrößert oder verkleinert die normale Stützfläche.
*support_xy_overrides_z|Priorität|=|Entscheidet bei Konflikten zwischen seitlichem und senkrechtem Abstand.
##Muster und Kontakt
support_base_pattern|Grundmuster|=|Ein Linienmuster löst sich leichter, ein Gitter trägt hohe Stützen besser.
support_base_pattern_spacing|Linienabstand|0.1~25 mm|Je größer der Abstand, desto weniger Material und Stabilität.
*support_angle|Richtung|-360~360 °|Dreht das Stützmuster.
support_interface_top_layers|Kontaktlagen oben|0~30|Dichte Kontaktlagen stützen die Unterseite des Modells.
support_interface_bottom_layers|Kontaktlagen unten|-1~30|Minus eins übernimmt die Zahl der oberen Kontaktlagen.
support_interface_pattern|Kontaktmuster|=|Richtung und Form der Bahnen direkt am Modell.
support_interface_spacing|Linienabstand oben|0~5 mm|Null erzeugt eine geschlossene Kontaktfläche.
*support_bottom_interface_spacing|Linienabstand unten|0~5 mm|Wird bei Stützen verwendet, die auf dem Modell beginnen.
*support_interface_loop_pattern|Kontur an Kontaktfläche|!|Ergänzt eine umlaufende Randlinie.
*support_ironing|Kontaktlage bügeln|!|Glättet die letzte Lage der Stütze vor dem Objekt.
*support_ironing_pattern|Bügelmuster|=|Muster für Kontaktlagen.
*support_ironing_flow|Bügelfluss|0~100 %|Zusätzlicher Materialanteil beim Glätten der Kontaktlage.
*support_ironing_spacing|Bügelabstand|0.01~2 mm|Abstand benachbarter Bahnen beim Glätten der Stütze.
##Baumstützen
tree_support_branch_diameter|Astdurchmesser|0.4~30 mm|Stärkere Äste sind standfester, brauchen aber mehr Platz und Material.
tree_support_branch_angle|Neigungswinkel|1~80 °|Größere Werte erlauben stärkere seitliche Auslenkung.
tree_support_branch_distance|Astabstand|0.1~30 mm|Kleine Abstände erhöhen die Zahl der Auflagepunkte.
tree_support_tip_diameter|Spitzenbreite|0.2~10 mm|Bestimmt die Kontaktfläche an den Astenden.
*tree_support_branch_diameter_angle|Zunahme zum Fuß|0~60 °|Breitere Stämme verteilen das Gewicht besser.
*tree_support_angle_slow|Bevorzugte Neigung|0~80 °|Wunschneigung der Äste, wenn keine Hindernisse umgangen werden müssen.
*tree_support_wall_count|Wandlinien|0~12|Wanddicke hohler Äste.
*tree_support_top_rate|Kontaktanteil|1~100 %|Anteil der Kontaktfläche, der von Ästen gestützt wird.
*tree_support_auto_brim|Fuß automatisch verbreitern|!|Stabilisiert schmale Stämme auf der ersten Lage.
*tree_support_brim_width|Fußbreite|0~60 mm|Zusätzliche Haftfläche um die Stämme.
*tree_support_branch_angle_organic|Organische Neigung|1~80 °|Maximale Neigung der organischen Äste.
*tree_support_branch_diameter_organic|Organischer Durchmesser|0.4~30 mm|Grunddurchmesser organischer Äste.
*tree_support_branch_distance_organic|Organischer Abstand|0.1~30 mm|Abstand der Spitzen bei organischen Stützen.
[adhesion|Haftung|magnet]
##Rand und Haftung
brim_type|Haftrand|=|Ein abtrennbarer Rand vergrößert die Kontaktfläche. Lokale Ohren verstärken vor allem Ecken.
brim_width|Breite|0~50 mm|Breite der zusätzlichen ersten Lage.
brim_object_gap|Spalt zum Objekt|0~3 mm|Ein kleiner Spalt erleichtert das Abtrennen.
*brim_ears_max_angle|Größter Eckwinkel|1~180 °|Spitze Ecken können ein zusätzliches Haftohr erhalten.
*brim_ears_detection_length|Erkennungslänge|0~50 mm|Länge der benachbarten Konturen für die Eckenerkennung.
*brim_ears_outer_only|Nur äußere Ecken|!|Lässt Löcher und innen liegende Ecken frei.
*brim_flow_ratio|Fluss im Haftrand|0.5~1.5 ×|Steuert den Materialfluss nur im zusätzlichen Rand.
##Schürze
skirt_loops|Schürzenlinien|0~30|Freistehende Linien vor dem Modell helfen, den Materialfluss zu prüfen.
skirt_distance|Abstand|0~100 mm|Abstand zwischen Modell und Schürze.
skirt_height|Schichten|1~200|Zahl der Lagen für die Schürze.
*skirt_type|Gruppierung|=|Eine gemeinsame Schürze oder eine Kontur je Objekt.
*min_skirt_length|Mindestlänge|0~1000 mm|Extrudiert eine Mindestmenge Material vor dem Bauteil.
*skirt_speed|Geschwindigkeit|1~500 mm/s|Tempo der freistehenden Haftlinien.
*draft_shield|Windschutz|=|Eine höhere Schürze schützt wärmeempfindliche Bauteile vor Zugluft.
##Raft
raft_layers|Unterbau|0~30|Druckt eine ablösbare Basis unter dem Modell. Null deaktiviert den Unterbau.
raft_contact_distance|Kontaktabstand|0~2 mm|Abstand zwischen Unterbau und Objekt.
*raft_expansion|Verbreiterung|0~40 mm|Wie weit die Basis über das Bauteil hinausragt.
*raft_first_layer_density|Dichte am Bett|5~100 %|Kontaktfläche der ersten Lage des Unterbaus.
*raft_first_layer_expansion|Verbreiterung am Bett|0~40 mm|Randzugabe für die erste Lage des Unterbaus.
[speed|Bewegung|gauge]
##Druckgeschwindigkeit
initial_layer_speed|Erste Schicht|1~500 mm/s|Ruhigere Bewegungen erleichtern die Haftung.
initial_layer_infill_speed|Füllung am Bett|1~600 mm/s|Tempo für die großen Innenbereiche der ersten Schicht.
outer_wall_speed|Außenwand|1~1000 mm/s|Langsamere Außenwände können Vibrationen und sichtbare Wellen reduzieren.
inner_wall_speed|Innenwand|1~1000 mm/s|Für nicht sichtbare Bahnen ist häufig ein höheres Tempo möglich.
sparse_infill_speed|Füllung|1~1000 mm/s|Der eingestellte maximale Volumenstrom des Materials kann das Tempo begrenzen.
internal_solid_infill_speed|Vollfüllung|1~1000 mm/s|Tempo für geschlossene innere Schichten.
top_surface_speed|Deckflächen|1~1000 mm/s|Gleichmäßiges, moderates Tempo hilft bei sichtbaren Oberseiten.
support_speed|Stützen|1~1000 mm/s|Hohe, schlanke Stützen profitieren von weniger Tempo.
support_interface_speed|Kontaktlagen|1~1000 mm/s|Tempo der dichten Lagen zwischen Stütze und Objekt.
*gap_infill_speed|Spalten|1~1000 mm/s|Kleine Lücken brauchen besonders präzise Bewegungen.
*small_perimeter_threshold|Kurze Konturen bis|0~500 mm|Grenze für das besondere Tempo auf kleinen Konturen.
*small_perimeter_speed|Kleine Konturen|0~1000 mm/s|Auch prozentual zur normalen Wandgeschwindigkeit.
*slow_down_layers|Anlauf über Schichten|0~100|Tempo nach der ersten Lage schrittweise erhöhen.
##Leerfahrten
travel_speed|Leerfahrt|1~1500 mm/s|Tempo beim Positionswechsel ohne Material.
reduce_crossing_wall|Wände meiden|!|Sucht einen Weg im Inneren, damit weniger Fäden über die Außenhaut laufen.
reduce_infill_retraction|Weniger Rückzüge|!|Verringert Rückzüge bei Fahrten durch die Füllung.
*initial_layer_travel_speed|Leerfahrt am Bett|1~1500 mm/s|Dient dem Schutz der ersten Lage vor schnellen Bewegungen.
*travel_speed_z|Z-Achse|0~100 mm/s|Null übernimmt je nach Profil das allgemeine Fahrtempo.
##Beschleunigung
default_acceleration|Standard|0~100000 mm/s²|Geringere Beschleunigung kann Schwingungen verringern. Die Maschine setzt die Grenzen.
outer_wall_acceleration|Außenwand|0~100000 mm/s²|An der sichtbaren Außenkontur besonders wirksam.
inner_wall_acceleration|Innenwand|0~100000 mm/s²|Beschleunigung für innen liegende Wände.
initial_layer_acceleration|Erste Schicht|0~100000 mm/s²|Geringe Beschleunigung schont die noch schwache Haftung.
*top_surface_acceleration|Deckflächen|0~100000 mm/s²|Beschleunigung der sichtbaren Oberseite.
*bridge_acceleration|Brücken|0~100000 mm/s²|Reduziert abrupte Bewegungen beim Überbrücken.
*sparse_infill_acceleration|Füllung|0~100000 mm/s²|Beschleunigung der offenen Füllung.
*internal_solid_infill_acceleration|Vollfüllung|0~100000 mm/s²|Beschleunigung der massiven Füllung.
*initial_layer_travel_acceleration|Erste Leerfahrten|0~100000 mm/s²|Positionswechsel am Bett.
*travel_acceleration|Leerfahrten|0~100000 mm/s²|Gilt für Bewegungen ohne Material.
##Ruckbegrenzung
*default_jerk|Standard|0~100 mm/s|Zulässige abrupte Tempoänderung. Wirkung ist firmwareabhängig.
*initial_layer_jerk|Erste Schicht|0~100 mm/s|Niedrige Werte schonen die Haftung.
*outer_wall_jerk|Außenwand|0~100 mm/s|An Kanten sichtbarer Außenkonturen.
*inner_wall_jerk|Innenwand|0~100 mm/s|An Kanten der Innenwände.
*infill_jerk|Füllung|0~100 mm/s|Für Richtungswechsel im Inneren.
*top_surface_jerk|Deckfläche|0~100 mm/s|Für Richtungswechsel auf der Oberseite.
*travel_jerk|Leerfahrt|0~100 mm/s|Für Richtungswechsel ohne Extrusion.
[multi|Mehrfarbig|palette]
##Spülturm
enable_prime_tower|Spülturm|!|Stabilisiert den Materialfluss nach einem Wechsel. In der Vorschau Platz und Reihenfolge prüfen.
prime_tower_width|Breite|10~150 mm|Breite des Turms. Die Tiefe hängt von den tatsächlichen Wechseln ab.
prime_tower_brim_width|Haftrand|0~25 mm|Zusätzlicher Rand zur Stabilisierung.
prime_volume|Material nach Wechsel|0~1000 mm³|Auf dem Turm extrudiertes Volumen zur Stabilisierung der Düse.
flush_multiplier|Spülfaktor|0.1~3 ×|Multipliziert die Werte aus der Spülmatrix. Dunkle Farben benötigen beim Wechsel zu hellen oft mehr Material.
*wipe_tower_rotation_angle|Drehung|0~360 °|Dreht den Turm um seine Einfügeposition.
*wipe_tower_cone_angle|Kegelwinkel|0~80 °|Verbreitert die Basis für höhere Türme.
*wipe_tower_no_sparse_layers|Leere Lagen überspringen|!|Spart Material bei seltenen Wechseln. Auf ausreichenden Freiraum für den Druckkopf achten.
*wipe_tower_extra_flow|Fluss auf dem Turm|50~300 %|Passt den Materialfluss beim Aufbau des Turms an.
*wipe_tower_max_purge_speed|Spültempo|1~500 mm/s|Begrenzt die Geschwindigkeit beim Ablegen des Spülmaterials.
##Material nutzen
flush_into_infill|In die Füllung spülen|!|Nutzt einen Teil des Farbwechsels im Inneren. Bei hellen Wänden können Farben durchscheinen.
flush_into_support|In Stützen spülen|!|Spülmaterial dient teilweise als Stütze. Nur miteinander verträgliche Materialien kombinieren.
*support_filament|Stützen|@|Eine feste Rolle für die Stützen. Automatisch übernimmt eine passende aktive Farbe.
*support_interface_filament|Kontaktlagen|@|Abweichendes Material etwa für trennbare Kontaktflächen. Haftung und Temperaturen prüfen.
*wipe_tower_filament|Spülturm|@|Werkzeug für die tragenden Linien des Turms.
*wall_filament|Wände|@|Ein festes Werkzeug für Wandlinien festlegen.
*sparse_infill_filament|Füllung|@|Ein festes Werkzeug für die offene Füllung.
*solid_infill_filament|Vollfüllung|@|Ein festes Werkzeug für die dichten Lagen.
*inner_wall_filament_id|Innenwände|@|Ein festes Werkzeug für innere Konturen.
*top_surface_filament_id|Deckflächen|@|Ein festes Werkzeug für die sichtbaren Oberseiten.
*bottom_surface_filament_id|Bodenflächen|@|Ein festes Werkzeug für sichtbare Unterseiten.
*internal_solid_filament_id|Innere Vollfüllung|@|Eine interne Farbe für dichte Füllung.
*sparse_infill_filament_id|Offene Füllung|@|Ein internes Material für die offene Füllung.
##Verzahnung
*interlocking_beam|Materialien verzahnen|!|Verbindet benachbarte Volumenkörper durch ineinandergreifende Bereiche.
*interlocking_beam_width|Stegbreite|0.1~10 mm|Breite eines einzelnen Verbindungsstegs.
*interlocking_beam_layer_count|Steghöhe|1~50|Zahl der Lagen pro Steg.
*interlocking_orientation|Winkel|-360~360 °|Richtung der Stege.
*interlocking_depth|Tiefe|1~30|Wie weit die Verzahnung in die benachbarte Region reicht.
*interlocking_boundary_avoidance|Randabstand|0~30|Freiraum zur äußeren Objektgrenze.
[special|Spezial|sliders-horizontal]
##Druckablauf
spiral_mode|Vasenmodus|!|Druckt eine durchgehende Außenkontur ohne Deckel. Erfordert ein einzelnes passendes Modell.
*spiral_mode_smooth|Spirale glätten|!|Glättet die Übergänge zwischen vorheriger und neuer Kontur.
*spiral_mode_max_xy_smoothing|Glättungsabstand|0~1000 %|Grenze der seitlichen Bewegung beim Glätten.
*print_sequence|Reihenfolge|=|Objektweiser Druck braucht Platz um den Druckkopf. Kollisionsfreiheit stets am realen Gerät prüfen.
*print_order|Objektfolge|=|Beeinflusst die Abarbeitung mehrerer Bauteile.
*gcode_label_objects|Objekte kennzeichnen|!|Fügt Zuordnungen für kompatible Steuerungen hinzu.
*exclude_object|Objekte überspringbar|!|Legt passende Objektmarkierungen für unterstützte Firmware an.
*gcode_comments|Ausführliche Kommentare|!|Schreibt zusätzliche Erklärungen in die Druckdatei.
##Fluss je Bereich
*print_flow_ratio|Gesamtfaktor|0.6~1.4 ×|Zusätzlicher Multiplikator zum Fluss des Materials.
*first_layer_flow_ratio|Erste Schicht|0.6~1.4 ×|Flusskorrektur für die Kontaktfläche.
*set_other_flow_ratios|Einzelwerte verwenden|!|Aktiviert abweichende Flussfaktoren für bestimmte Bereiche.
*outer_wall_flow_ratio|Außenwand|0.6~1.4 ×|Materialfluss sichtbarer Wände.
*inner_wall_flow_ratio|Innenwand|0.6~1.4 ×|Materialfluss innerer Konturen.
*top_solid_infill_flow_ratio|Oberseite|0.6~1.4 ×|Kleine Änderungen können Zwischenräume in der Deckschicht ausgleichen.
*bottom_solid_infill_flow_ratio|Unterseite|0.6~1.4 ×|Steuert den Materialfluss am Boden.
*sparse_infill_flow_ratio|Füllung|0.6~1.4 ×|Korrekturfaktor für offene Füllung.
*internal_solid_infill_flow_ratio|Vollfüllung|0.6~1.4 ×|Korrekturfaktor für dichte innere Flächen.
*support_flow_ratio|Stützen|0.6~1.4 ×|Korrekturfaktor für das Stützgerüst.
*support_interface_flow_ratio|Kontaktlage|0.6~1.4 ×|Korrekturfaktor für den Übergang zum Bauteil.
*overhang_flow_ratio|Überhang|0.6~1.4 ×|Flusskorrektur für überhängende Bahnen.
*gap_fill_flow_ratio|Spalten|0.6~1.4 ×|Flusskorrektur in engen Zwischenräumen.
`

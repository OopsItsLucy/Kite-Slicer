// Start with an observation. Never infer a physical fault from a slicer
// setting. A branch describes one testable hypothesis and its limitations.
export const diagnosisCases={
 stringing:{
  title:'Fäden zwischen Teilen',detail:'Dünne Haare überspannen freie Bereiche.',issue:'stringing',
  question:'Wo liegen die Fäden?',
  choices:[
   ['travel','Zwischen getrennten Flächen','Die Fäden verbinden z. B. zwei Spitzen.'],
   ['ooze','Auch auf fast jeder Außenwand','Viele feine Haare an derselben Spule.'],
   ['dots','Es sind eher kleine Punkte','Die Stellen wiederholen sich pro Schicht.']
  ]
 },
 overhang:{
  title:'Raue Unterseiten',detail:'Stränge hängen unter einem Vorsprung.',issue:'overhang',
  question:'Wie wird die betroffene Stelle getragen?',
  choices:[
   ['lip','Nur auf einer Seite','Die Wand wächst schräg nach außen.'],
   ['bridge','An beiden Enden','Gerade Bahnen überqueren eine freie Strecke.'],
   ['support','Über Stützmaterial','Die Oberfläche blieb nach dem Entfernen rau.']
  ]
 },
 adhesion:{
  title:'Erste Schicht löst sich',detail:'Linien bleiben schon zu Beginn lose.',issue:'adhesion',
  question:'Wann und wo löst sich das Teil?',
  choices:[
   ['first','Gleich bei den ersten Bahnen','Das Problem betrifft die ganze Platte.'],
   ['patch','Nur in einem Bereich','Die gleiche Stelle fällt wiederholt auf.'],
   ['late','Erst nach mehreren Schichten','Anfangs lag alles flach auf.']
  ]
 },
 warp:{
  title:'Ecken biegen sich hoch',detail:'Die zunächst flache Unterseite verzieht sich.',issue:'warp',
  question:'Wie hat der Verzug begonnen?',
  choices:[
   ['edge','Später an scharfen Ecken','Die erste Schicht sah zunächst geschlossen aus.'],
   ['already','Schon in Schicht eins','Einzelne Bahnen hafteten von Anfang an schlecht.'],
   ['free','Erst nach dem Abnehmen','Auf der Druckplatte lag das Teil noch plan.']
  ]
 },
 extrusion:{
  title:'Lücken in den Bahnen',detail:'Wände oder Deckflächen bleiben offen.',issue:'flow',
  question:'Welche Lücken treten auf?',
  choices:[
   ['top','Nur oben zwischen ganzen Linien','Die Wände sehen geschlossen aus.'],
   ['quick','Vor allem an schnellen Wänden','Langsame Bereiche gelingen mit derselben Spule.'],
   ['random','Auch mitten in einzelnen Linien','Unregelmäßige Aussetzer oder fehlende Schichten.']
  ]
 },
 seam:{
  title:'Sichtbare Z-Naht',detail:'Punkte oder eine Linie an Außenwänden.',issue:'surface',
  question:'Wie sind die Ansatzstellen verteilt?',
  choices:[
   ['stripe','Übereinander auf der Sichtseite','Auf jeder Lage ist eine ähnliche Stelle sichtbar.'],
   ['scattered','Rundum verteilt','Je Lage taucht der Punkt an anderer Stelle auf.'],
   ['many','Mehrfach pro Umfang','Die Punkte folgen keinem erkennbaren Muster.']
  ]
 },
 fit:{
  title:'Bohrung zu eng',detail:'Ein Stift gleitet nicht wie geplant hinein.',issue:'dimension',
  question:'Was hast du nach dem Abkühlen gemessen?',
  choices:[
   ['hole','Nur die senkrechte Bohrung ist zu klein','Das Außenmaß stimmt. Die Bohrung ist rund.'],
   ['foot','Nur der untere Rand klemmt','Weiter oben ist genug Platz.'],
   ['all','Weitere Maße weichen ab','Die Bohrung ist oval, liegt quer oder das Außenmaß stimmt ebenfalls nicht.']
  ]
 },
 elephant:{
  title:'Elefantenfuß',detail:'Nur die untersten Lagen stehen über.',issue:'dimension',
  question:'Wie sieht der Rand an der Unterseite aus?',
  choices:[
   ['base','Gleichmäßig nach außen gedrückt','Der Überstand gehört sichtbar zum Teil.'],
   ['rim','Ein dünner, abtrennbarer Rand','Um das Teil verläuft eine flache Zusatzfläche.'],
   ['uneven','Links und rechts unterschiedlich','Ein Bereich ist breit gedrückt, ein anderer offen.']
  ]
 },
 color:{
  title:'Farben vermischen sich',detail:'Reste der alten Farbe nach einem Wechsel.',issue:'colour',
  question:'Wann tritt die falsche Farbe auf?',
  choices:[
   ['tint','Kurz nach einem Wechsel','Ein Schleier verblasst nach einigen Bahnen.'],
   ['thin','Über einer dünnen Deckfläche','Die vorherige Farbe scheint durch die Oberfläche.'],
   ['wrong','Eine ganze Fläche ist falsch','Auch längere Bahnen bleiben in der falschen Farbe.']
  ]
 }
}

export const hasDiagnosis=key=>Object.hasOwn(diagnosisCases,key)
export function diagnosisMatches(issue){
 return Object.keys(diagnosisCases).filter(key=>diagnosisCases[key].issue===issue||
   issue==='support'&&key==='overhang'||issue==='feed'&&key==='extrusion')
}
export function diagnosisChoice(kind,key){
 return hasDiagnosis(kind)?diagnosisCases[kind].choices.find(row=>row[0]===key):undefined
}

// Each branch names a concrete next observation. These explanations are
// independent of whether the current project can be compared on the local core.
export const diagnosisRoutes={
 travel:['Leerfahrten prüfen','Vergleiche, wo der Düsenweg die Außenwand verlässt. Zwei getrennte Inseln können eine freie Fahrt erzwingen. Halte Material und Temperatur für einen Vergleich konstant.','retract','travel'],
 ooze:['Spule und Profil abgleichen','Vergleiche eine bekannte, intakte Spule desselben Materials bei identischem Profil. Feuchtigkeit ist eine mögliche Ursache. Beachte die Lager- und Pflegehinweise des Filamentherstellers.','retract'],
 dots:['Ansätze je Lage vergleichen','Ein einzelner wiederkehrender Punkt kann an Anfang und Ende eines Wandumlaufs entstehen. Vergleiche seine Position über mehrere Schichten.','seam',null,'seam'],
 lip:['Den freien Rand untersuchen','Bei einer Schräge liegt jede neue Linie nur teilweise auf der vorherigen. Vergleiche die wirksame Geschwindigkeit am freien Außenrand und miss die noch saubere Neigung mit demselben Material.','slope','overhang'],
 bridge:['Die freie Strecke messen','Ein gerader Strang zwischen zwei Auflagen ist eine Brücke. Vergleiche bei gleicher Spannweite zuerst das geplante Brückentempo. Der Brückentest erfasst den Durchhang getrennt.','bridge','bridge'],
 support:['Die Kontaktfläche ansehen','Vergleiche die letzte Stützschicht und die erste Bahn am Bauteil. Eine grobe Unterseite über Stützen braucht eine andere Prüfung als eine freie Brücke. Kontrolliere die trennende Schicht im Profil.','slope','support'],
 first:['Auflage und Anfangstempo prüfen','Prüfe, ob die eingestellte Druckplatte zur verwendeten Oberfläche und zum Material passt. Kontrolliere die abgekühlte Platte nach Herstellerangabe. Ein langsamerer Versuch ist bei gleichmäßigem Untergrund vergleichbar.','bed','first'],
 patch:['Die Position eingrenzen','Vergleiche die fünf Felder des Prüfkörpers. Tritt der Fehler wieder am selben Ort auf, prüfe die kalte Platte und die Einrichtung nach Herstelleranleitung. Eine globale Änderung würde auch die guten Felder betreffen.','bed'],
 late:['Das Abheben zeitlich einordnen','Eine zunächst geschlossene Schicht mit später angehobenen Ecken spricht für eine eigene Verzugskontrolle. Notiere die erste betroffene Lage.','bed',null,'warp'],
 edge:['Seitliche Auflage vergleichen','Ein zusätzlicher Rand kann die Auflage an den Außenkanten vergrößern. Vergleiche zunächst einen äußeren Rand und beobachte dieselbe Ecke in gleicher Ausrichtung. Material und Umgebung bleiben mögliche Einflussgrößen.','bed','brim'],
 already:['Bei der ersten Schicht beginnen','Prüfe zunächst die Gleichmäßigkeit der ersten Bahnen und die gewählte Druckplatte. Ein zusätzlicher Rand würde eine ungleichmäßige erste Schicht verdecken.','bed',null,'adhesion'],
 free:['Geometrie vor und nach dem Ablösen messen','Vergleiche die Ebenheit direkt nach dem Abkühlen und nach dem Ablösen laut Material- und Plattenanleitung. Ein breiterer Rand während des Drucks erklärt die spätere Formänderung allein nicht.','scale'],
 top:['Deckfläche isoliert untersuchen','Trenne fehlende Deckbahnen in der Vorschau von Lücken zwischen gedruckten Bahnen. Wenn der Weg vollständig ist, vergleiche die Flussplättchen unter gleichbleibenden Bedingungen.','flow','top'],
 quick:['Geplanten Durchsatz vergleichen','Mehr Tempo bei gleicher Linienbreite und Schichthöhe erfordert mehr Material pro Sekunde. Vergleiche gezielt die Außenwand. Ein niedrigerer Sollwert kann durch andere Profilgrenzen bereits wirkungslos sein.','speed','wall'],
 random:['Materialzufuhr getrennt prüfen','Unregelmäßige Aussetzer können mehrere Ursachen haben. Vergleiche die Spule, das Materialprofil und die Fehlerhinweise des Geräteherstellers. Bei einem gemeldeten Gerätedefekt zuerst dessen Anleitung befolgen.','flow'],
 stripe:['Die Naht gezielt verlegen','Der Übergang zwischen Anfang und Ende eines Wandumlaufs kann sichtbar bleiben. Prüfe, ob sich die Ansatzstellen auf eine weniger auffällige Seite verschieben lassen. Die Rückseite bezieht sich auf die Druckplatte.','seam','back'],
 scattered:['Eine feste Nahtlage vergleichen','Bei verteilter Naht können die Ansätze über die Außenfläche streuen. Vergleiche eine ausgerichtete Naht und untersuche, ob die Punkte auf weniger Seiten fallen.','seam','aligned'],
 many:['Die Verteilung pro Umfang prüfen','Mehrere Punkte auf derselben Wand können über einen einzelnen Nahtansatz hinausgehen. Prüfe vorab, ob die Linien im Werkzeugweg unterbrochen sind. Vergleiche ein einfaches Rundteil.','seam'],
 hole:['Die radiale Abweichung bestimmen','Miss eine geschlossene senkrechte Bohrung quer zur Achse in zwei Richtungen und auf halber Höhe. Eine gleichmäßige Änderung des Radius wirkt zweimal auf den Durchmesser. Prüfe auch das Gegenstück.','fit','hole'],
 foot:['Die unterste Kante getrennt messen','Wenn nur der Anfang klemmt, würde eine Korrektur der gesamten Bohrung auch die passenden Schichten verändern. Prüfe zuerst den unteren Überstand.','fit',null,'elephant'],
 all:['Außenmaß und Achsen vergleichen','Miss die Außenmaße auf halber Höhe getrennt für X und Y. Prüfe quer gedruckte Öffnungen auch auf durchhängende obere Bahnen. Eine gemeinsame Lochkorrektur kann einzelne Achsen nicht getrennt berichtigen.','scale'],
 base:['Breite unten und mittig vergleichen','Miss dieselbe Außenbreite am unteren Rand und auf halber Höhe. Ein gleichmäßiger Überstand beider Seiten lässt sich auf der ersten Lage getrennt prüfen. Kontrolliere schmale Details besonders.','scale','elephant'],
 rim:['Zusätzliche Bahnen erkennen','Prüfe die erste Lage auf einen Haftungsrand. Ein geplanter Rand und die eigentliche Außenwand haben verschiedene Aufgaben. Miss die Kontur des Bauteils erst nach der üblichen Nachbearbeitung.','bed'],
 uneven:['Die Unterschiede lokalisieren','Vergleiche die erste Schicht an mehreren Stellen. Eine gleichmäßige Konturkorrektur würde auch die Bereiche verkleinern, die schon zu schmal sind.','bed',null,'adhesion'],
 tint:['Die Wechselrichtung festhalten','Prüfe, welche Farbe vor der betroffenen Bahn verwendet wurde. Untersuche genau diesen Wechsel. Der umgekehrte Wechsel kann eine andere Spülmenge brauchen.','colors','purge'],
 thin:['Die Anzahl der Farblagen prüfen','Vergleiche die gleiche Zielfarbe über unterschiedlicher Schichtzahl. Eine durchscheinende Deckfläche kann die Grundfarbe auch nach einem sauberen Wechsel zeigen.','colors'],
 wrong:['Zuordnung der Plätze überprüfen','Vergleiche Farbzuordnung im Modell, geplante Werkzeugwechsel und tatsächliche Belegung vor Ort. Eine größere Spülmenge korrigiert keine vertauschten Plätze.','colors']
}

# Slicer · Desktop-Alpha 0.1

Vorläufiger, neutraler Projekttitel. Lokale FDM-Oberfläche mit 3D-Arbeitsbereich, profilabhängigen Bedienmodi, Mehrfarbenprojekten, G-Code-Vorschau, Materiallager und Buchungsverlauf. Im persönlichen Windows-Build sind Electron, eine CLI-Engine und ein Profilpaket enthalten. Das öffentliche Quellpaket enthält nur die App und ihre frei mitgeführten JavaScript-Bibliotheken. Es enthält keine Benutzerdaten oder vorgefertigten nativen Engine-Binärdateien.

## Architektur

- desktop.cjs startet ein isoliertes Electron-Fenster. server.cjs bedient die App auf 127.0.0.1 und startet die Engine für den einzelnen Auftrag in einem temporären Verzeichnis.
- engine.cjs löst Profilvererbung und Vorlagen auf, erzeugt ein 3MF-Projekt und trennt Einzelmaterial- und K1-CFS-Profile. Der XML-Generator verwendet eine kompatible Versionskennung, damit der CLI-Importer die Anordnung beibehält.
- app.js enthält 3D-Ansicht, Überhanganalyse, Grundorientierungen, Vorschau, Profile und Materialverwaltung. Der angezeigte Name steht im Element brand in index.html. Für eine Umbenennung auch productName in package.json sowie den Paketnamen prüfen.
- Lokale Daten liegen im Electron-Profil und optional in local/. Das Gerät kommuniziert über WebSocket und MJPEG. Kein Cloud-Konto. Die integrierte K1-Geräteansicht kann echte Befehle an das Gerät auslösen.

## Entwicklung

Benötigt Node.js 24 und npm für den Entwicklungsaufbau. Der Windows-Test verwendete Electron 45.8.3 und die CLI von Creality Print 7.3.2.6412. Als Build-Eingaben dienen eine passende Engine und die zugehörigen Ressourcen. Die offizielle Quelle liegt unter [CrealityPrint](https://github.com/CrealityOfficial/CrealityPrint). Eine reproduzierbare Übersetzung und der Abgleich der exakt passenden Upstream-Revision sind vor einem öffentlichen Binärrelease noch offen.

1. npm install im Quellordner ausführen.
2. Die selbst gebaute oder bereitgestellte CLI mit ihren nativen Bibliotheken in runtime/ einbetten. Der Standardpfad ist runtime/CrealityPrint.exe unter Windows oder runtime/CrealityPrint auf dem Mac. SLICER_ENGINE kann für Entwicklung auf einen anderen kompatiblen Build zeigen. Der Adapter erwartet die Schalter --cli --slice 0 --need-gcode-file --outputdir und das Ergebnis plate_1.gcode.
3. Mit node bundle-profiles.cjs PFAD_ZUM_PROFILORDNER die Datei profiles.gz erzeugen. Das Eingabeverzeichnis enthält Herstellerordner mit machine, process und filament. Für einen unkomprimierten Profilbaum gibt es SLICER_PROFILES.
4. npm test und npm start ausführen. Für einen Windows-Ordnerbuild die App-Dateien samt lib/, runtime/ und profiles.gz als resources/app in eine passende Electron-Distribution kopieren. Die voreingestellte Demo der Distribution weglassen. Der macOS-Build ist ungetestet. Seine Bibliothekspfade, Signierung und Notarisierung bleiben offen.
5. node smoke.cjs erzeugt je verfügbarem Systemprofil einen Würfel. Optional mit einem Namensfilter wie node smoke.cjs MINI starten. Die Tests senden nichts an einen Drucker. smoke-results.json enthält die Resultate. Nur einen vollständigen Lauf als compatibility.json übernehmen. Die vier strukturellen Tests benötigen ebenfalls die Profile.

## Stand und Grenzen

149 von 180 mitgelieferten Profilen erzeugten in einem Windows-Durchlauf Würfel-G-Code mit Profilkennung, Schichten und Extrusionsbefehlen. Getestet wurden rechteckige Betten mit Ursprung in der Ecke, 0,4-mm-Düse und PLA-Varianten. Andere Düsengrößen, runde Betten, Harzdrucker sowie echte Hardwarevalidierungen sind offen. Die Statusdatei ist eine Momentaufnahme. Bei abweichenden Profilpaketen neu testen. Beispiele mit Fehlern sind Bambu A1, Prusa MK4 und Snapmaker A350. Für angepasste Maschinenprofile sind die Prüfungen erneut nötig.

Ein Profil mit vier Farben und Spülmatrix wird bisher nur für den K1 als Mehrfarbprofil behandelt. Pro Objekt ist ein Farbplatz möglich, mit gemeinsamem Materialprofil. Die Varianten der einzelnen Hersteller für AMS, MMU und CFS sind nicht austauschbar. Der Gerätestatus und die Kamera sind K1-spezifisch. Der Restbestand folgt bestätigten Buchungen. Derzeit gibt es keine universelle automatische Auftragsübernahme.

Für die Überhangfunktionen siehe die [OrcaSlicer-Dokumentation](https://github.com/OrcaSlicer/OrcaSlicer/wiki/quality_settings_overhangs). Die aktuelle automatische Lagesuche minimiert die projizierte Fläche kritischer Dreiecke. Sie bewertet weder Tragfähigkeit noch die Verankerung einzelner Brücken. Die Schichtdarstellung approximiert Kreisbögen über ihre Endpunkte. Fremde 3MF-Dateien werden als Geometrie eingelesen. Eigene Projekte übertragen Modelle und Einstellungen, keine fremden Startskripte.

## Beiträge und Veröffentlichung

Pull Requests sollten ein kleines reproduzierbares Modell, verwendete Profilnamen, erwartetes Verhalten und Testergebnisse beschreiben. Keine Geräteadressen, Kontodaten oder privaten Druckdateien hochladen. Für weitere Hersteller sind separate Geräteadapter, Tests für Profilvererbung, ein Materialprofil je Werkzeug und eine vollständige Werkzeugwegdarstellung die nächsten Aufgaben.

Eigener Anwendungscode unter AGPL-3.0-only. Three.js 0.170.0 und fflate 0.8.2 unter MIT, siehe lib/. Der persönliche Programmordner ist kein öffentliches Release. Für eine Weitergabe der nativen Pakete müssen alle enthaltenen Komponenten, Lizenzen und zugehörigen Quellstände separat erfasst werden. Veröffentliche nur den bereinigten Quellbaum, bis diese Arbeit abgeschlossen ist.

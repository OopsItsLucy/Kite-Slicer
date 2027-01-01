// Route changes only select a page. An operation on a model always requires a user action.
const A = 'prepare',
  B = 'preview',
  F = 'filaments',
  H = 'history',
  D = 'devices'
const step = (id, title, view, target, copy, label = '', action = '') => ({
  id,
  title,
  view,
  target,
  copy,
  label,
  action,
})
export const tours = [
  {
    id: 'first',
    title: 'Vom Modell zur Datei',
    icon: 'layers-3',
    color: 'accent',
    detail: 'Drucker wählen, Einstellungen verstehen und die erste Schicht prüfen.',
    steps: [
      step(
        'printer',
        'Passt die Maschine?',
        A,
        '.printer-select',
        'Vergleiche das Profil mit deinem Gerät. Die montierte Düse und das Druckbett müssen passen. Über das Bild kannst du beides noch ändern.',
        'Profil wählen',
        'printers'
      ),
      step(
        'model',
        'Dein erstes Modell',
        A,
        '.import-group',
        'Öffne eine Datei oder arbeite mit dem sichtbaren Modell weiter. Ziehe auf eine freie Stelle, um die Ansicht zu drehen. Das Mausrad zoomt.',
        'Modell öffnen',
        'open'
      ),
      step(
        'filament',
        'Welche Rolle liegt ein?',
        A,
        '#material-box',
        'Wähle die tatsächlich eingelegte Sorte. Ein Materialprofil bestimmt unter anderem Temperatur und Kühlung. Die Farbe allein reicht für die Zuordnung nicht aus.',
        'Material ansehen',
        'material'
      ),
      step(
        'quality',
        'Fein, schnell oder stabil?',
        A,
        '.simple-grid',
        '„Ausgewogen“ ist ein guter Anfang. „Fein“ nutzt kleinere Schichten. „Stabil“ passt Wände und Füllung an. Jede Auswahl ändert den Prozess.'
      ),
      step(
        'slice',
        'Druckbahnen berechnen',
        A,
        '#plates [data-a=slice]',
        'Beim Slicen zerlegt Kite das Modell in Schichten. Die Vorschau zeigt, was die Düse tatsächlich fahren soll. Dein Drucker startet dabei nicht.',
        'Platte prüfen',
        'preflight'
      ),
      step(
        'firstLayer',
        'Die Unterseite kontrollieren',
        B,
        '#playback [data-a=firstLayer]',
        'Blende die erste Schicht ein. Sind alle Füße und Kanten auf dem Bett? Kleine getrennte Inseln können sich beim Drucken lösen.',
        'Erste Schicht',
        'firstLayer'
      ),
      step(
        'layers',
        'Durch die Schichten',
        B,
        '.layer-control',
        'Ziehe den Regler aufwärts oder drücke die Pfeiltasten. Achte auf Linien, unter denen Material fehlt. Die Wiedergabe unten zeigt jede Bewegung.',
        'Alle Schichten',
        'lastLayer'
      ),
      step(
        'save',
        'Bereit für die Ausgabe',
        B,
        '#plates .plate-actions',
        'Prüfe Profil, Material, erste Schicht und Warnungen. Speichere die Datei lokal. Auch nach dem Speichern startest du den Druck selbst.',
        'G-Code speichern',
        'export'
      ),
    ],
  },
  {
    id: 'support',
    title: 'Überhänge ohne Rätsel',
    icon: 'triangle-right',
    color: 'warm',
    detail: 'Ausrichtung, selbsttragende Bohrungen und gezielte Hilfen an Beispielen.',
    steps: [
      step(
        'analysis',
        'Kritische Flächen finden',
        A,
        '#viewport [data-a=analysis]',
        'Die Einfärbung markiert geneigte Flächen. Ob eine Stelle druckbar ist, hängt auch von Material, Lüftung, Schichthöhe und Spannweite ab.',
        'Überhänge zeigen',
        'analysis'
      ),
      step(
        'orient',
        'Mit der Ausrichtung anfangen',
        A,
        '#viewport [data-a=tool][data-v=lay]',
        'Oft hilft eine andere Unterseite. Lass dir für das gewählte Teil mögliche Lagen zeigen. Vergleiche Kontaktfläche und nötige Stützen, bevor du übernimmst.',
        'Lagen vergleichen',
        'orient'
      ),
      step(
        'bores',
        'Ein Dach über der Bohrung',
        A,
        '.tool-launch',
        'Die runde Oberseite kann in der Luft beginnen. Öffne das Beispiel und vergleiche ein steileres Dach mit der runden Bohrung. Die Form ändert sich. Prüfe deshalb die Passung.',
        'Querbohrung testen',
        'boreDemo'
      ),
      step(
        'lattice',
        'Waben mit steilem Dach',
        A,
        '.tool-launch',
        'Setze vollständige Öffnungen zwischen den Befestigungen. Prüfe die Stege und die Druckzeit. Mehr Außenwände können einen Teil der Ersparnis wieder aufbrauchen.',
        'Waben testen',
        'latticeDemo'
      ),
      step(
        'braces',
        'Lange Brücken verkürzen',
        A,
        '.tool-launch',
        'Bleibt die Spannweite zu groß, kann eine abnehmbare Stütze in der Mitte ausreichen. Das Beispiel zeigt die Bahnen und den Materialbedarf im Vergleich.',
        'Stützen testen',
        'braceDemo'
      ),
      step(
        'ears',
        'Ecken am Druckbett halten',
        A,
        '.tool-launch',
        'Haftohren verbreitern die erste Schicht nur an gewählten Stellen. Vergleiche die Kontakte und den Verbrauch mit einem umlaufenden Rand.',
        'Haftohren testen',
        'earDemo'
      ),
      step(
        'inspect',
        'Die bessere Variante wählen',
        A,
        '#plates [data-a=slice]',
        'Prüfe Zeit, Material und kritische Druckwege zusammen. Eine Vorschau kann eine gelungene Brücke am echten Gerät nicht garantieren. Teste knappe Stellen zuerst an einem kleinen Ausschnitt.',
        'Varianten prüfen',
        'studyOverhang'
      ),
    ],
  },
  {
    id: 'paint',
    title: 'Mehrfarbig vorbereiten',
    icon: 'palette',
    color: 'purple',
    detail: 'Plätze, Spulen, Bemalung und Spülmenge mit deinem Profil abgleichen.',
    steps: [
      step(
        'head',
        'Welche Ausrüstung hast du?',
        A,
        '.printer-select',
        'Prüfe das genaue Modell und die Variante deines Farbwechslers. Die Zahl der Farben im Projekt kann von der Zahl der angeschlossenen Rollen abweichen.',
        'Profil ansehen',
        'hardware'
      ),
      step(
        'slots',
        'Rollen und Farben zuordnen',
        A,
        '#material-box',
        'Jeder Eintrag steht für ein Material im Projekt. Vergleiche Nummer, Sorte und Farbe mit der tatsächlichen Belegung. Ein eingerichteter Platz ist keine automatische Erkennung.',
        'Plätze öffnen',
        'channels'
      ),
      step(
        'brush',
        'Farbe auftragen',
        A,
        '#viewport [data-a=tool][data-v=paint]',
        'Wähle ein Modell. Im Malwerkzeug kannst du ganze Flächen oder einzelne Regionen markieren. Wechsle zwischen den Farben und kontrolliere das Teil von allen Seiten.',
        'Zum Pinsel',
        'paint'
      ),
      step(
        'flush',
        'Farbwechsel einplanen',
        A,
        '#material-box',
        'Beim Wechsel muss Restmaterial aus der Düse. Aufeinanderfolgende Farben beeinflussen die nötige Spülmenge. Verwende geprüfte Werte und vergleiche an einer kleinen Probe.',
        'Spülmatrix',
        'flushDialog'
      ),
      step(
        'waste',
        'Verbrauch einschätzen',
        A,
        '#plates [data-a=slice]',
        'Viele Farbwechsel können mehr Material als das Modell kosten. Vergleiche Varianten, bevor du das Projekt speicherst. Freie Flächen für den Spülturm berücksichtigen.',
        'Material vergleichen',
        'optimizeMaterial'
      ),
    ],
  },
  {
    id: 'spools',
    title: 'Vom Lager zum Drucktagebuch',
    icon: 'spool',
    color: 'sky',
    detail: 'Spulen erfassen, Bedarf planen und den tatsächlichen Verbrauch festhalten.',
    steps: [
      step(
        'roll',
        'Eine Rolle erfassen',
        F,
        '[data-a=addSpool]',
        'Trage die Nettomenge ohne Spulenkörper ein. Mit dem Leergewicht lässt sich später das Bruttogewicht von der Waage verwenden. Die Menge bleibt für jede Rolle getrennt.',
        'Neue Spule',
        'addSpool'
      ),
      step(
        'book',
        'Sorten wiederverwenden',
        F,
        '[data-a=materialBook]',
        'Im Materialbuch kannst du eine Sorte aus einer vorhandenen Rolle übernehmen und weitere Chargen zuordnen. Das verändert keine bisherigen Verbrauchsbuchungen.',
        'Materialbuch',
        'materialBook'
      ),
      step(
        'care',
        'Lagerung protokollieren',
        F,
        '[data-a=materialBook]',
        'Messrunden ordnen eine Beobachtung mehreren Rollen zu. Die relative Luftfeuchte am Lagerort beschreibt die Umgebung. Sie misst keinen Wassergehalt im Kunststoff.',
        'Lagerpflege',
        'storageCare'
      ),
      step(
        'slot',
        'Mit einem Platz verbinden',
        D,
        '.nav-tab[data-v=devices]',
        'Verbinde die Spule nur mit dem passenden Platz. Der automatische Abzug erfordert eindeutige Verbrauchsmeldungen. Bei einem USB-Drucker kannst du die Zuordnung selbst festlegen.',
        'Drucker einrichten',
        'addDevice'
      ),
      step(
        'plan',
        'Vor dem Slicen planen',
        F,
        '[data-a=stockTab][data-v=supply]',
        'Unter Materialplan vergleichst du den Vorrat mit Zielen und geplanten Drucken. Die Planung bucht nichts ab. Prüfe auch die Restmenge jeder einzelnen Rolle.',
        'Materialplan öffnen',
        'plan'
      ),
      step(
        'journal',
        'Das Ergebnis notieren',
        H,
        '.nav-tab[data-v=history]',
        'Kopierte Dateien sind noch keine fertigen Drucke. Bestätige das Ergebnis und erfasse bei Bedarf Teilverbrauch. Später kannst du Aufträge bewerten und miteinander vergleichen.',
        'Offline-Aufträge',
        'offline'
      ),
      step(
        'stats',
        'Aus den Daten lernen',
        H,
        '.nav-tab[data-v=history]',
        'Vergleiche Dauer, Material und Ergebnisse. Messwerte und Schätzungen können voneinander abweichen. Bei unklarer Zuordnung ist Nachwiegen hilfreich.',
        'Drucktagebuch',
        'journal'
      ),
    ],
  },
]
export const tourBy = (id) => tours.find((t) => t.id === id)
export function normalizeLearning(x) {
  const saved = {}
  for (const t of tours) {
    const v = x?.[t.id]
    if (v && typeof v === 'object' && t.steps.some((s) => s.id === v.step))
      saved[t.id] = { step: v.step, done: v.done === true }
  }
  return saved
}
export function startIndex(t, book) {
  const v = normalizeLearning(book)[t.id]
  return v && !v.done
    ? Math.max(
        0,
        t.steps.findIndex((s) => s.id === v.step)
      )
    : 0
}
export function fitTip(box, width, height, W, H) {
  const pad = 17,
    gap = 20,
    top = H > 460 ? 65 : pad,
    bottom = H > 460 ? 46 : pad
  const cap = (n, lo, hi) => Math.max(lo, Math.min(n, hi))
  const x = Number.isFinite(box?.left) ? box.left : 0,
    y = Number.isFinite(box?.top) ? box.top : top
  const r = Number.isFinite(box?.right) ? box.right : x,
    b = Number.isFinite(box?.bottom) ? box.bottom : y
  const cx = cap((x + r - width) / 2, pad, W - width - pad),
    cy = cap((y + b - height) / 2, top, H - height - bottom)
  const side =
    r + gap + width + pad < W
      ? 'right'
      : x >= width + pad + gap
        ? 'left'
        : b + height + gap + bottom <= H
          ? 'bottom'
          : y >= height + top + gap
            ? 'top'
            : 'corner'
  const left =
    side === 'right' ? r + gap : side === 'left' ? x - width - gap : side === 'corner' ? W - pad - width : cx
  const up = side === 'bottom' ? b + gap : side === 'top' ? y - height - gap : side === 'corner' ? top : cy
  return {
    side,
    left: Math.round(cap(left, pad, W - width - pad)),
    top: Math.round(cap(up, pad, H - height - pad)),
  }
}

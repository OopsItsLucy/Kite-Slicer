// Static catalogue of help pages and commands, shared by packaging, desktop
// and renderer. Text inside a help document cannot register a command.
export const subjects = [
  [
    'Einstieg und Maschinen',
    [
      [
        'EINSTIEG',
        'Erste Schritte',
        'Einrichtung Anfang lernen Easy Einführung Kurzanleitung',
        'tours',
        'systemTest',
      ],
      [
        'ENGLISH',
        'English quick start',
        'English guide English tutorial Englisch Sprache Befehle suchen',
        'systemTest',
        'printers',
      ],
      [
        'ARBEITSPLAETZE',
        'Arbeitsplatz anpassen',
        'Dark Mode Nachtmodus Theme Schriftgröße Shortcuts',
        'workspaces',
        'toolbox',
      ],
      [
        'VERGLEICH',
        'Drucker vergleichen',
        'Druckerfinder Druckerauswahl Zeit Verbrauch Bauraum Düse vier Profile Filamentplätze',
        'comparePrinters',
        'printers',
      ],
      ['ANYCUBIC', 'Anycubic und Kobra 2 Pro', 'Kobra2Pro USB Probeschnitt Düse', 'printers', 'hardware'],
      ['ANYCUBIC-ALT', 'Ältere Anycubic-Drucker', 'Mega Chiron Vyper Kossel', 'printers'],
      [
        'PROFILTRANSFER',
        'Druckprofile übernehmen',
        'OrcaSlicer Profile Drucker Filament JSON INI CURAPROFILE importieren',
        'importOrca', 'importSettings',
      ],
    ],
  ],
  [
    'Modelle vorbereiten',
    [
      ['CAD', 'Kite CAD', 'Konstruieren Skizze Zahnräder Getriebe Gehäuse CAD design gear enclosure', 'cad', 'cad/pair'],
      ['BIBLIOTHEK', 'Bibliothek', 'wiederverwenden Vorlagen Sammlung Modellablage'],
      ['PRAEZISION', 'Messen und ausrichten', 'Durchmesser Abstand Wandstärke Lineal', 'precision/measure'],
      ['NESTING', 'Platten optimieren', 'Nesting Bauteile verschachteln Ausrichtung Verteilung', 'nest'],
      [
        'MULTIPLATE',
        'Mehrere Platten mit 3MF',
        'Modellplatte senden öffnen exportieren teilen',
        'export3MFOptions',
      ],
      [
        'BOHRUNGEN',
        'Bohrungen ohne Stützen',
        'Supportfrei Brücken Loch Dach Senkung Schraube',
        'bores/roof',
        'bores/step',
      ],
      [
        'SCHRAEGEN',
        'Selbsttragende Schrägen',
        'Überhang ohne Support Ausleger Flansch Rippen Winkel Material sparen',
        'ledges/shelf',
        'ledges/flange',
      ],
      [
        'BRUECKEN',
        'Brücken über Öffnungen',
        'Brückenwinkel ohne Stützen Richtung Kanal Auflage Winkelkanal Fenster Brückenprobe Kalibrierung Durchhang bridge direction support free',
        'bridges/corner',
        'bridges/pair',
      ],
      ['STUETZPUNKTE', 'Abreißstützen', 'lokale Stützen Brücke Support Punkt', 'braces/sample'],
      ['HAFTUNG', 'Haftohren und Laschen', 'Brim Ecken Warping lösen Haftung erste Schicht', 'ears/sample'],
      ['LEICHTBAU', 'Leichtbau', 'Gewicht sparen Waben Gitter Fünfecke', 'lattice/sample'],
    ],
  ],
  [
    'Farben und Filament',
    [
      [
        'MEHRFARBIG',
        'Mehrfarbig drucken',
        'AMS CFS MMU IDEX Spülturm Filamentplatz Multicolor Farbwechsel',
        'channels',
      ],
      [
        'FILAMENTWECHSLER',
        'Wechsler und Düsen',
        'AMS CFS CFS-C MMU Materialsystem Kopf Werkzeug',
        'hardware',
      ],
      ['MALEN', 'Farben und Stützen malen', 'Pinsel Fläche Bild Naht Stempel Bemalung', 'tool/paint'],
      ['FARBRELIEF', 'Farbrelief', 'Bild Foto Lithophanie Grafik', 'photoRelief'],
      [
        'FARBSTUFEN',
        'Farbwechsel sparen',
        'Kite Anhänger Turm Schichtfarbe Spülmenge optimieren',
        'colorSteps',
      ],
      [
        'LAGER',
        'Filamentlager',
        'Registrieren neue Rolle wiegen aktualisieren Spule übrig Bestand',
        'stockTab/rolls',
        'stockTab/supply',
      ],
      [
        'REICHWEITE',
        'Reicht die Spule?',
        'Restmenge Übrige Menge leer geht aus Spulenwechsel Materialbedarf Gewicht Reserve Restrollen kombinieren Restfilament Handwechsel',
        'reach',
        'stockTab/rolls',
      ],
      [
        'MATERIALBUCH',
        'Materialbuch',
        'Hersteller Sorten Chargen Filament Trocknen Lagerpflege',
        'materialBook',
        'stocktake',
      ],
      [
        'MATERIALLABOR',
        'Materiallabor',
        'Kalibrieren Test Temperatur Durchfluss Messwerte Spülen',
        'materialLab',
      ],
    ],
  ],
  [
    'Drucken und auswerten',
    [
      ['DRUCKERSPEICHER', 'Dateien auf dem Drucker', 'LAN Speicher anschauen Datei holen', 'deviceShelf'],
      ['DATENTRAEGER', 'Auf USB oder SD drucken', 'Speicherkarte USB kopieren Datenträger', 'addStation'],
      ['OFFLINE', 'Offline-Aufträge', 'Wechseldatenträger Ergebnis erfassen Beleg', 'offline'],
      [
        'DRUCKTAGEBUCH',
        'Druckverlauf und Statistik',
        'Print History Erfolg Fehlversuch Verbrauch Auswertung',
        'historyTab/journal',
        'historyTab/compare',
      ],
      [
        'DRUCKHILFE',
        'Druckfehler eingrenzen',
        'Fehler Diagnose Qualität Probleme Support Stringing Elefantenfuß',
        'diagnosis',
      ],
      ['LAN-PRINTING', 'Direkt drucken', 'Netzwerk Druckstart Senden LAN Creality K1 CFS Kobra S1 Anycubic ACE Bambu AMS OctoPrint Moonraker PrusaLink', 'addNetwork'],
      ['DUET-LAN', 'Duet und RepRapFirmware', 'Netzwerk Heimnetz DSF RRF', 'addNetwork'],
      ['ELEGOO-LAN', 'Elegoo Centauri Carbon', 'CANVAS Netzwerk Heimnetz Kamera LAN', 'addNetwork'],
    ],
  ],
]
export const chapters = subjects.flatMap(([group, items]) =>
  items.map(([id, title, terms, ...actions]) => ({ id, title, terms, actions, group }))
)
export const topicDocs = {
  start: 'EINSTIEG',
  machine: 'EINSTIEG',
  objects: 'PRAEZISION',
  joint: 'EINSTIEG',
  label: 'EINSTIEG',
  plan: 'MULTIPLATE',
  overhang: 'SCHRAEGEN',
  bridge: 'BRUECKEN',
  multi: 'MEHRFARBIG',
  paths: 'REICHWEITE',
  devices: 'DRUCKERSPEICHER',
  stock: 'LAGER',
  data: 'OFFLINE',
}
const allowed = new Set(chapters.map((c) => c.id))
const escape = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x]
  )
const clean = (s) =>
  s
    .replace(/\[([^\]\n]+)\]\([^)]+\)/g, '$1')
    .replace(/[*\x60]/g, '')
    .trim()
function norm(s) {
  return String(s)
    .toLowerCase()
    .replaceAll('ß', 'ss')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/([aou])e/g, '$1')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}
const slug = (s) => norm(s).replaceAll(' ', '-').slice(0, 100)
export function bookInline(s) {
  const pattern = /\x60([^\x60\r\n]+)\x60|\*\*([^*\r\n]+)\*\*|\[([^\]\r\n]+)\]\(([^)\r\n]+)\)/g
  let out = '',
    i = 0
  for (const m of s.matchAll(pattern)) {
    out += escape(s.slice(i, m.index))
    if (m[1]) out += '<code>' + escape(m[1]) + '</code>'
    else if (m[2]) out += '<strong>' + escape(m[2]) + '</strong>'
    else {
      const dest = m[4].match(/^([A-Z-]+)\.md$/)?.[1],
        label = escape(m[3])
      out += allowed.has(dest)
        ? '<button type="button" class="hb-link" data-read="' + dest + '">' + label + '</button>'
        : label
    }
    i = m.index + m[0].length
  }
  return out + escape(s.slice(i))
}
const aliases = {
  'EINSTIEG/drucker-umbenennen':
    'Druckername Druckernamen ändern Name wechseln Spitzname Gerätename Anzeigename umbenennen reset Druckerbild Foto Kürzel Name Druckersuche',
  'EINSTIEG/beide-rechenmodule-prufen': 'Systemtest Probeschnitt Programm testen prüfen',
  'EINSTIEG/8-kamera-und-zeitraffer':
    'Livekamera stream Webcam Live Kamera Video Zeitraffer aufnehmen timelapse',
  'EINSTIEG/7-druckmonitor-und-hinweise': 'Benachrichtigung Gerät überwachen Monitor Live Status',
}
const buttonLinks = {
  'ENGLISH/set-up-your-workspace': ['welcome', 'workspaces'],
  'ENGLISH/find-a-command-in-english': ['search'],
  'ENGLISH/rename-a-printer': ['renamePrinter'],
  'ENGLISH/compare-printers': ['comparePrinters', 'printers'],
  'EINSTIEG/drucker-vergleichen': ['comparePrinters', 'printers'],
  'VERGLEICH/einen-passenden-drucker-finden': ['printers', 'comparePrinters'],
  'VERGLEICH/vier-profile-in-wenigen-minuten-vergleichen': ['comparePrinters'],
  'VERGLEICH/deine-eigene-platte': ['comparePrinters'],
  'ENGLISH/run-an-offline-test': ['systemTest'],
  'ENGLISH/slice-a-first-model': ['shape/gear', 'printers'],
  'ENGLISH/print-a-bridge-test': ['bridgeSample'],
  'ENGLISH/test-a-bridge': ['bridges/corner', 'bridges/pair'],
  'BRUECKEN/einen-winkelkanal-testen': ['bridges/corner'],
  'BRUECKEN/die-eigene-platte-prufen': ['bridges'],
  'BRUECKEN/getrennte-winkel-pro-bauteil': ['bridges/parts', 'bridges/pair'],
  'BRUECKEN/eine-bruckenprobe-drucken': ['bridgeSample'],
  'BRUECKEN/messbeispiele': ['bridges/corner', 'bridges/pair'],
  'ENGLISH/try-a-self-supporting-ramp': ['ledges/shelf', 'ledges/flange'],
  'ENGLISH/reduce-colour-changes': ['colorSteps'],
  'ENGLISH/use-partial-spools': ['stockTab/rolls', 'restRolls'],
  'ENGLISH/keep-projects-and-devices-separate': ['navigate/devices'],
  'REICHWEITE/restrollen-kombinieren': ['restRolls', 'reach'],
  'EINSTIEG/drucker-umbenennen': ['renamePrinter'],
  'EINSTIEG/beide-rechenmodule-prufen': ['systemTest'],
  'EINSTIEG/1-arbeitsplatz-einrichten': ['workspaces', 'printers'],
  'EINSTIEG/3-uberhange-vergleichen': ['ledges/shelf', 'bores/roof'],
  'EINSTIEG/4-mehrfarbig-drucken-und-material-sparen': ['colorSteps'],
  'EINSTIEG/5-spulen-und-verlauf': ['stockTab/rolls', 'historyTab/journal'],
  'EINSTIEG/8-kamera-und-zeitraffer': ['navigate/devices'],
}
function cells(row) {
  return row
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((s) => s.trim())
}
// The repository also contains commands for contributors. Keep the desktop
// handbook focused on actions available to a person using the installed app.
const developerOnly = new Set([
  'Wie die Prüfung funktioniert',
  'Herkunft der numerischen Ergänzungen',
  'Nachvollziehbare Prüfung',
  'Reproduzierbare Prüfung',
  'Tests',
  'Entwicklung und Tests',
  'Lokale Tests',
  'Tests auf dem Rechner',
  'Reproduzierbarer Test',
  'Technische Prüfung',
  'Tests für Mitwirkende',
  'Für Mitwirkende',
])
export function readerText(raw) {
  let show = true
  return raw
    .split(/\r?\n/)
    .filter((line) => {
      if (line.startsWith('## ')) show = !developerOnly.has(line.slice(3).trim())
      return show
    })
    .join('\n')
}
function parsePage(meta, raw) {
  if (!raw?.trim() || raw.length > 320000) throw Error('Handbuchseite fehlt oder ist zu groß · ' + meta.id)
  const lines = readerText(raw)
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
  const sections = [],
    used = new Set()
  let sec = null,
    title = '',
    list = '',
    fence = '',
    pre = []
  const close = () => {
    if (list) {
      sec.parts.push('</' + list + '>')
      list = ''
    }
  }
  const add = (name, depth) => {
    const base = depth === 1 ? meta.id : meta.id + '/' + slug(name)
    let key = base,
      num = 2
    while (used.has(key)) key = base + '-' + num++
    used.add(key)
    sec = {
      id: key,
      doc: meta.id,
      label: clean(name),
      depth,
      parts: [],
      paragraphs: [],
      actions: buttonLinks[key] || meta.actions,
    }
    sections.push(sec)
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim()
    if (fence) {
      if (line.startsWith(fence)) {
        sec.parts.push('<pre><code>' + escape(pre.join('\n')) + '</code></pre>')
        fence = ''
        pre = []
      } else pre.push(lines[i])
      continue
    }
    if (!line) {
      close()
      continue
    }
    const heading = line.match(/^(#{1,3})\s+(.+)$/)
    if (heading) {
      close()
      if (heading[1] === '#') {
        if (title) throw Error('Doppelter Titel · ' + meta.id)
        title = clean(heading[2])
      }
      if (!title) throw Error('Titel fehlt · ' + meta.id)
      add(heading[2], heading[1].length)
      continue
    }
    if (!sec) throw Error('Titel fehlt · ' + meta.id)
    const li = line.match(/^([-*]|\d+\.)\s+(.+)$/)
    if (li) {
      const kind = li[1].length > 1 ? 'ol' : 'ul'
      if (kind !== list) {
        close()
        list = kind
        sec.parts.push('<' + kind + '>')
      }
      sec.parts.push('<li>' + bookInline(li[2]) + '</li>')
      sec.paragraphs.push(clean(li[2]))
      continue
    }
    close()
    if (/^(\x60{3}|~{3})/.test(line)) {
      fence = line.slice(0, 3)
      continue
    }
    if (line.startsWith('|') && /^\|\s*:?-+/.test(lines[i + 1]?.trim() || '')) {
      const names = cells(line)
      const tr = (cols, tag) =>
        '<tr>' + cols.map((s) => '<' + tag + '>' + bookInline(s) + '</' + tag + '>').join('') + '</tr>'
      sec.parts.push('<div class="hb-table"><table><thead>' + tr(names, 'th') + '</thead><tbody>')
      i++
      while (i + 1 < lines.length && lines[i + 1].trim().startsWith('|')) {
        const values = cells(lines[++i].trim())
        sec.parts.push(tr(values, 'td'))
        sec.paragraphs.push(clean(values.join(' ')))
      }
      sec.parts.push('</tbody></table></div>')
      continue
    }
    sec.parts.push('<p>' + bookInline(line) + '</p>')
    sec.paragraphs.push(clean(line))
  }
  close()
  if (!title || fence) throw Error('Unvollständiges Handbuch · ' + meta.id)
  return {
    ...meta,
    titleFull: title,
    sections: sections.map(({ parts, paragraphs, ...s }) => ({
      ...s,
      html: parts.join(''),
      parent: meta.title,
      keywords: norm([s.label, aliases[s.id], s.depth === 1 ? meta.terms : ''].filter(Boolean).join(' ')),
      heading: norm(s.label),
      lines: paragraphs.map((text) => ({ text, query: norm(text) })),
    })),
  }
}
export function makeBook(data) {
  const pages = chapters.map((c) => parsePage(c, data[c.id]))
  const sections = pages.flatMap((p) => p.sections)
  const entries = new Map(sections.map((s) => [s.id, s]))
  return { pages, sections, entries, docs: new Map(pages.map((c) => [c.id, c])) }
}
export function searchBook(book, value, limit = 45) {
  const query = norm(String(value).slice(0, 130))
  if (!query) return []
  const words = [...new Set(query.split(' '))].slice(0, 9),
    matches = (text) => words.every((w) => text.includes(w))
  const hits = []
  for (const s of book.sections) {
    const exact = matches(s.heading),
      tag = matches(s.keywords)
    const line =
      s.lines.find((t) => matches(t.query)) ||
      (!tag ? s.lines.find((t) => matches(s.heading + ' ' + t.query)) : null)
    if (!exact && !tag && !line) continue
    const score =
      (s.heading === query ? 160 : 0) +
      (exact ? 95 : 0) +
      (tag ? 50 : 0) +
      (s.heading.includes(query) ? 25 : 0) +
      (s.depth === 1 ? 6 : 0) +
      (line?.query.includes(query) ? 8 : 0)
    const raw = (line || s.lines[0])?.text || s.parent
    const start = Math.max(0, norm(raw).indexOf(words[0]) - 38),
      len = 132
    const snippet = (start ? '…' : '') + raw.slice(start, start + len) + (start + len < raw.length ? '…' : '')
    hits.push({ key: s.id, score, snippet, title: s.label, parent: s.parent })
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, Math.max(1, Math.min(100, limit)))
}
export function bookState(book, saved) {
  const marked = (Array.isArray(saved?.marked) ? saved.marked : []).filter((s) => book.entries.has(s))
  return {
    marked: [...new Set(marked)].slice(0, 60),
    last: book.entries.has(saved?.last) ? saved.last : null,
    size: [0, 1, 2].includes(saved?.size) ? saved.size : 1,
  }
}

// Same offline renderer in the desktop app and in the self-contained public
// test file. All dependencies enter via arguments. Only trusted messages and
// escaped text go into the markup.
export function mountTests(
  root,
  data,
  { csv, printerQuery, save, compare, probe, query = '', language = 'de' }
) {
  const { rows } = data,
    $ = (s) => root.querySelector(s),
    $$ = (s) => [...root.querySelectorAll(s)]
  const en = () => language === 'en'
  const t = (de, eng) => (en() ? eng : de)
  const f = (v, d = 2) => Number(v).toLocaleString(en() ? 'en-US' : 'de-DE', { maximumFractionDigits: d })
  const esc = (s) =>
    String(s ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
  const brand = (s) => (s === 'BBL' ? 'Bambu Lab' : s)
  const text = (x, s) => (x == null ? '–' : f(x, 3) + ' ' + s)
  const grams = (v) => text(v, 'g')
  const mm = (v) => text(v, 'mm')
  const duration = (v) => {
    if (!v) return '–'
    const h = Math.floor(v / 3600),
      m = Math.floor(v / 60) % 60,
      s = v % 60
    return h ? h + ' h ' + m + ' min' : m + ' min ' + String(s).padStart(2, '0') + ' s'
  }
  const na = () => t('Nicht getestet', 'Not tested')
  const why = (r) =>
    ({
      belt: t('Förderbandkinematik', 'Belt motion'),
      mixed: t('Unterschiedliche Düsen in einem Auftrag', 'Mixed nozzle sizes in a single job'),
      offset: t('Unklarer Düsenversatz', 'Ambiguous tool offset'),
      pellet: t('Spezialextrusion', 'Special extrusion'),
    })[r.reason]
  const pause = (r) => (!r.pause ? na() : r.pause === '-' ? t('Nur Planung', 'Plan only') : r.pause)
  const nozzles = (r) => r.nozzles.map((n) => f(n, 2)).join(' + ') + ' mm'
  const bed = (r) =>
    (r.shape === 'round' ? 'Ø ' : '') +
    (r.shape === 'round' ? [r.bed[0], r.bed[2]] : r.bed).map((x) => f(x, 1)).join(' × ') +
    ' mm' +
    (r.shape === 'bounds' ? t(' (Grenzen)', ' (bounds)') : '')
  const brands = [...new Set(rows.map((r) => r.brand))].sort((a, b) => brand(a).localeCompare(brand(b), 'en'))
  const diameters = [...new Set(rows.flatMap((r) => r.nozzles))].sort((a, b) => a - b)
  const index = rows.map((r, i) => ({ r, i, values: [r.brand, brand(r.brand), r.model, r.id] }))
  const selected = new Set()
  let brandFilter = '',
    diameter = '',
    mode = '',
    sort = 'name',
    page = 0,
    only = false,
    view = [],
    focus = null
  const size = 12
  const option = (k, label, current) =>
    '<option value="' + esc(k) + '" ' + (k === current ? 'selected' : '') + '>' + esc(label) + '</option>'
  const badge =
    '<svg class="vr-art" viewBox="0 0 124 108" aria-hidden="true" fill="none"><g transform="translate(61 54) rotate(-17) skewX(9) scale(1.47 1.24)"><path d="M-27 -17L0 -35 27 -17V18L0 34 -27 18Z" fill="#225853" stroke="#326b65" stroke-width="1.5" stroke-linejoin="round"/><path d="M-27 -17L0 -35 27 -17V14L0 30 -27 14Z" fill="#2a3e45" stroke="#97e2d6" stroke-width="1.2" stroke-linejoin="round"/><circle cy="-27" r="2.7" fill="#101d22" stroke="#6b9396"/><path fill="#92f3d9" d="M0 -21 21 -9 0 3 -21 -9Z"/><path fill="#4fc6f4" d="M-21 -6 0 6 21 -6V0L0 12 -21 0Z"/><path fill="#ffb772" d="M-19.5 4 0 16 19.5 4V9.3L0 21 -19.5 9.3Z"/></g></svg>'
  const title = () => t('Druckprofile im Test', 'Printer profile tests')
  const button = (act, body, more = '') =>
    '<button type="button" class="vr-button" data-vr="' + act + '" ' + more + '>' + body + '</button>'
  const attr = (key) => '[data-vr="' + key + '"]'
  const stat = (n, label) => '<div><b>' + f(n, 0) + '</b><span>' + label + '</span></div>'
  const field = (k, label, options) =>
    '<label>' + label + '<select data-vr="' + k + '">' + options + '</select></label>'
  const choose = (i) => (selected.has(i) ? t('Entfernen', 'Remove') : t('Merken', 'Pin'))
  const chip = (s, k = '') => '<span class="vr-chip ' + k + '">' + esc(s) + '</span>'
  const flag = (r) =>
    r.reason ? chip(t('Gesperrt', 'Disabled'), 'vr-amber') : chip(t('Geprüft', 'Tested'), 'vr-ok')
  const pretty = (r) => r.model.replace(/_/g, ' ')
  const sortName = (a, b) =>
    brand(a.r.brand).localeCompare(brand(b.r.brand), 'en') ||
    a.r.model.localeCompare(b.r.model, 'en', { numeric: true }) ||
    a.r.nozzles[0] - b.r.nozzles[0]
  const showingBridges = () =>
    ['bridge', 'better', 'auto', 'anchored'].includes(mode) || ['span', 'shorter', 'missing'].includes(sort)
  const angle = (v) => (v == null ? '–' : v ? f(v, 0) + '°' : t('Auto', 'Auto'))
  function includesTest(r) {
    switch (mode) {
      case 'pass':
        return !!r.badge
      case 'blocked':
        return !!r.reason
      case 'colour':
        return !!r.colour
      case 'pause':
        return !!r.pause && r.pause !== '-'
      case 'plan':
        return r.pause === '-'
      case 'ramp':
        return !!r.shelf
      case 'bridge':
        return !!r.bridge
      case 'better':
        return !!r.bridge && r.bridge.fine.peak < r.bridge.start.peak
      case 'auto':
        return r.bridge?.fine.angle === 0
      case 'anchored':
        return r.bridge?.fine.partial === 0
      default:
        return true
    }
  }
  function visible() {
    const q = printerQuery(query)
    const rows = index.filter(({ r, i, values }) =>
      only
        ? selected.has(i)
        : (!brandFilter || r.brand === brandFilter) &&
          (!diameter || r.nozzles.includes(+diameter)) &&
          (q(values, r.system) || (r.pause && r.pause !== '-' && q([r.pause]))) &&
          includesTest(r)
    )
    const metric = (r) =>
      ({
        time: r.badge?.sec,
        grams: r.badge?.g,
        colour: r.colour?.g,
        changes: r.colour?.swap,
        span: r.bridge?.fine.peak,
        shorter: r.bridge ? r.bridge.fine.peak - r.bridge.start.peak : undefined,
        missing: r.bridge?.fine.partial,
      })[sort] ?? Infinity
    return rows.sort((a, b) => metric(a.r) - metric(b.r) || sortName(a, b))
  }
  function draw() {
    root.classList.add('vr')
    root.lang = language
    root.innerHTML =
      '<header class="vr-head">' +
      badge +
      '<div><div class="vr-eyebrow">KITE SLICER &nbsp; / &nbsp; ' +
      esc(data.version.split('-')[0]) +
      '</div><h1>' +
      title() +
      '</h1><p>' +
      t(
        'Digitale Tests unter Windows. Aktuelle Firmware, Druckqualität und Hardware sind nicht am Gerät geprüft.',
        'Digital tests on Windows. Device firmware, print quality and hardware have not been verified on physical printers.'
      ) +
      '</p></div>' +
      button('lang', t('English', 'Deutsch')) +
      '</header>' +
      '<div class="vr-summary">' +
      stat(rows.filter((r) => r.badge).length, t('Drucker & Düse', 'Printer + nozzle pairs')) +
      stat(rows.filter((r) => r.colour).length, t('Vierfarbtests', 'Four-colour tests')) +
      stat(rows.filter((r) => r.shelf).length, t('Schrägen und Brücken', 'Ramps and bridges')) +
      stat(
        rows.filter((r) => r.pause && r.pause !== '-').length,
        t('Profile mit Pausenbeleg', 'Confirmed pause codes')
      ) +
      '</div>' +
      '<section class="vr-controls"><label>' +
      t('Suchen', 'Search') +
      '<input type="search" data-vr="query" placeholder="Kobra 2 Pro, K1, MMU3…" value="' +
      esc(query) +
      '" autocomplete="off"></label>' +
      field(
        'brand',
        t('Hersteller', 'Manufacturer'),
        option('', t('Alle Hersteller', 'All brands'), brandFilter) +
          brands.map((b) => option(b, brand(b), brandFilter)).join('')
      ) +
      field(
        'diameter',
        t('Düse', 'Nozzle'),
        option('', t('Alle Düsen', 'All sizes'), diameter) +
          diameters.map((n) => option(String(n), mm(n), diameter)).join('')
      ) +
      field(
        'mode',
        t('Nachweis', 'Test'),
        [
          ['', t('Alle Profile', 'All profiles')],
          ['pass', t('Einfarbig', 'Single colour')],
          ['colour', t('Vierfarbig', 'Four colours')],
          ['bridge', t('Brückenwinkel', 'Bridge angles')],
          ['better', t('Kürzere Brücke', 'Shorter bridge')],
          ['anchored', t('Beidseitige Auflage', 'Both ends supported')],
          ['auto', t('Automatik behalten', 'Automatic retained')],
          ['ramp', t('Schrägen', 'Ramps')],
          ['pause', t('Pause belegt', 'Pause confirmed')],
          ['plan', t('Nur Planung', 'Planning only')],
          ['blocked', t('Gesperrt', 'Disabled')],
        ]
          .map((v) => option(...v, mode))
          .join('')
      ) +
      field(
        'sort',
        t('Sortieren nach', 'Sort by'),
        [
          ['name', t('Hersteller', 'Brand')],
          ['time', t('Dauer · 1 Farbe', 'Time · 1 colour')],
          ['grams', t('Gewicht · 1 Farbe', 'Mass · 1 colour')],
          ['colour', t('Gewicht · 4 Farben', 'Mass · 4 colours')],
          ['changes', t('Werkzeugwechsel', 'Tool changes')],
          ['span', t('Kürzeste Brücke', 'Shortest bridge')],
          ['shorter', t('Größte Verkürzung', 'Largest reduction')],
          ['missing', t('Auflage unklar', 'Uncertain contact')],
        ]
          .map((v) => option(...v, sort))
          .join('')
      ) +
      '</section><div class="vr-actions">' +
      button('reset', t('Filter löschen', 'Reset filters')) +
      button('pins', '') +
      '<span class="vr-grow"></span><span class="vr-count" role="status"></span>' +
      button('csv', '↓ CSV') +
      '</div>' +
      '<div class="vr-pins"></div><div class="vr-result"></div><div class="vr-pages"></div>' +
      '<details class="vr-foot"><summary>' +
      t('Wie sind diese Zahlen entstanden?', 'How were these results obtained?') +
      '</summary><p>' +
      t(
        'Alle verfügbaren Standardprofile berechnen denselben Anhänger. Kite speichert eine 3MF, öffnet sie erneut und vergleicht beide Berechnungen. Zeit und Gramm sind Schätzungen inklusive Hilfsstrukturen. Material, Schichthöhe und Startabläufe unterscheiden sich je Profil. Die errechnete Zeit ist kein Geschwindigkeitsranking.',
        'Each enabled stock profile slices the same pendant twice, with a 3MF save and reload in between. Time and mass are estimates including auxiliary structures. Materials, layer heights and start sequences vary by profile. These times are unsuitable for speed rankings.'
      ) +
      '</p><p>' +
      t(
        'Vier Farben setzen die passende Zusatzausstattung oder vier Werkzeuge voraus. Die Profile sagen nichts darüber aus, welches Zubehör an deinem Drucker montiert ist. Ein Strich bedeutet, dass es für diese Kombination keine Messung gibt. Die Pausen- und Schrägenversuche umfassen die freigegebenen 0,4-mm-Profile. Der Pausenbeleg prüft Befehle vor zwei geplanten Spulenwechseln an einem anderen Modell. Die Reaktion des Druckers und das Wiederanfahren sind davon unabhängig.',
        'Four colours require the appropriate accessory or four tools. Profiles cannot tell you what accessories are installed on your printer. A dash means no measurement. The pause and overhang trials cover enabled 0.4 mm profiles. The pause check verifies the commands before two scheduled spool changes on a separate model. Actual pause and resume behaviour depends on the device.'
      ) +
      '</p><p>' +
      t(
        'Der Brückentest vergleicht dieselbe L-förmige Öffnung ohne zusätzliche Stützen. Die Automatik, vier erste Richtungen und die Feinsuche werden jeweils neu geslict. Öffne ein Profil, um die freien Strecken zu vergleichen. Auch bei erkannten Auflagen können Fäden durchhängen.',
        'The bridge test compares the same L-shaped opening without added supports. Automatic mode, four initial angles and the fine search are sliced separately. Open a profile to inspect spans. Actual strands may sag even when contact was detected.'
      ) +
      '</p></details>'
    $(attr('lang')).onclick = () => {
      language = en() ? 'de' : 'en'
      draw()
    }
    $(attr('query')).oninput = (e) => {
      query = e.target.value
      changed()
    }
    for (const [k, update] of [
      ['brand', (x) => (brandFilter = x)],
      ['diameter', (x) => (diameter = x)],
      ['mode', (x) => (mode = x)],
      ['sort', (x) => (sort = x)],
    ])
      $(attr(k)).onchange = (e) => {
        update(e.target.value)
        if (k !== 'sort') only = false
        page = 0
        focus = null
        results()
      }
    $(attr('reset')).onclick = () => {
      query = mode = diameter = brandFilter = ''
      sort = 'name'
      focus = null
      page = 0
      only = false
      draw()
      $(attr('query')).focus()
    }
    $(attr('pins')).onclick = () => {
      only = !only
      page = 0
      focus = null
      results()
    }
    $(attr('csv')).onclick = download
    results()
  }
  function changed() {
    page = 0
    only = false
    focus = null
    results()
  }
  function analysis(r) {
    if (r.reason)
      return '<p>' + t('Grund für die Sperre', 'Reason for disabling') + ' · ' + esc(why(r)) + '</p>'
    const pair = (a, b) => '<div><dt>' + esc(a) + '</dt><dd>' + esc(b) + '</dd></div>'
    return (
      '<dl class="vr-data">' +
      pair(t('Druckraum', 'Build volume'), bed(r)) +
      pair(t('Material', 'Material'), r.material) +
      pair(t('Prozess', 'Process'), r.process) +
      pair(t('Erste Schicht', 'First layer'), mm(r.first)) +
      pair(t('Schichten · 1 Farbe', 'Layers · 1 colour'), r.badge.n) +
      pair(t('Pause im G-Code', 'Pause in G-code'), pause(r)) +
      (r.colour
        ? pair(t('Schichten · 4 Farben', 'Layers · 4 colours'), r.colour.n) +
          pair(t('Werkzeugwechsel', 'Tool changes'), r.colour.swap) +
          pair(t('Davon Spülturm, geschätzt', 'Includes tower, estimated'), grams(r.colour.tower))
        : '') +
      '</dl>' +
      (r.bridge ? bridgeDetails(r.bridge) : '') +
      (r.probe ? probeDetails(r.probe) : '') +
      (r.shelf
        ? '<h3>' +
          t('Überhänge im Vergleich', 'Overhang comparisons') +
          '</h3><div class="vr-ledges">' +
          ledge(r.shelf, false) +
          ledge(r.flange, true) +
          '</div><p>' +
          t(
            'Das Gewicht vergleicht automatische Stützen mit einer bleibenden Schräge. Diese verändert die Geometrie und braucht Platz unter dem Überhang. Die freie Bahn ist die längste als einseitig ungestützt eingestufte Strecke, einmal am ganzen Bauteil und einmal im bearbeiteten Bereich. Null garantiert keinen gelungenen Druck.',
            'Mass compares automatic supports with a permanent ramp that changes the geometry and takes up space underneath. Free length is the longest one-sided unsupported segment detected on the part or in the edited region. A zero value cannot guarantee print quality.'
          ) +
          '</p>'
        : '')
    )
  }
  function probeDetails(m) {
    const pieces = m.gaps
      .map(({ span, peak, paths, z }, i) => {
        const w = Math.min(100, (span / 26) * 94)
        return (
          '<div class="vr-beam"><div class="vr-shape" aria-hidden="true"><i style="width:' +
          w +
          '%"></i></div>' +
          '<div><b>' +
          (i + 1) +
          '</b><strong>' +
          mm(span) +
          '</strong></div>' +
          '<div><span>' +
          t('Bahn', 'Path') +
          '</span><b>' +
          mm(peak) +
          '</b></div>' +
          '<div><span>' +
          t('Linien', 'Lines') +
          '</span>' +
          paths +
          '</div>' +
          '<div><span>Z</span>' +
          mm(z) +
          '</div></div>'
        )
      })
      .join('')
    return (
      '<section class="vr-probe"><h3>' +
      t('Brückenprobe', 'Bridge test') +
      ' · ' +
      m.angle +
      '°' +
      '<span>' +
      [grams(m.g), duration(m.sec), m.n + ' ' + t('Schichten', 'layers')].join(' · ') +
      '</span></h3>' +
      '<div class="vr-beams">' +
      pieces +
      '</div><p>' +
      t(
        'Die Zahlen 1 bis 5 entsprechen den Punkten auf den Teilen. Verglichen werden die Öffnung im Modell und die längste freie Bahn. Nach dem Öffnen und erneuten Slicen der 3MF-Datei änderte sich die freie Länge um höchstens ',
        'Numbers 1 to 5 match the raised dots. Compare the model opening with the longest unsupported path. After reopening and slicing the 3MF file again, the maximum change in free span was '
      ) +
      mm(m.deviation) +
      '. ' +
      t(
        'Durchhang lässt sich erst am gedruckten Teil prüfen.',
        'Inspect the printed pieces to check for sag.'
      ) +
      '</p>' +
      (probe ? button('probe', t('Probe als 3MF speichern', 'Save test as 3MF')) : '') +
      '</section>'
    )
  }
  function bridgeDetails(m) {
    const shift = m.start.peak - m.fine.peak
    const steps = [
      [t('Automatik', 'Automatic'), m.start],
      [t('Erste Suche', 'First pass'), m.fast],
      [t('Feinsuche', 'Fine search'), m.fine],
    ]
    const step = ([title, p], i) => {
      const width = Math.min(100, (p.peak / m.start.peak) * 100)
      const bar =
        '<div class="vr-track" aria-hidden="true"><i style="width:' + width.toFixed(2) + '%"></i></div>'
      return (
        '<section><div class="vr-state"><strong>' +
        title +
        '</strong><b>' +
        angle(p.angle) +
        '</b></div>' +
        bar +
        '<div><span>' +
        t('Längste Strecke', 'Longest span') +
        '</span><b>' +
        mm(p.peak) +
        '</b></div>' +
        '<div><span>' +
        t('Auflage unklar', 'Uncertain contact') +
        '</span><b>' +
        mm(p.partial) +
        '</b></div>' +
        '<div><span>' +
        t('Summe unklar', 'Total uncertain') +
        '</span><b>' +
        mm(p.loss) +
        '</b></div></section>'
      )
    }
    const result =
      m.fine.angle === 0
        ? t('Automatik beibehalten', 'Automatic retained')
        : shift > 0
          ? mm(shift) + ' ' + t('kürzer', 'shorter')
          : t('Bessere Auflage', 'Improved contact')
    return (
      '<div class="vr-bridges"><h3>' +
      t('Brückentest · Winkelkanal', 'Bridge test · L-shaped channel') +
      '<span>' +
      result +
      '</span></h3>' +
      '<div class="vr-trio">' +
      steps.map(step).join('') +
      '</div><p>' +
      f(m.tests, 0) +
      ' ' +
      t(
        'Winkel und Automatik. Die Balken zeigen die längste freie Strecke der äußeren Brückenfüllung. „Auflage unklar“ misst die längste Bahn ohne erkannten Halt an beiden Enden. „Summe unklar“ addiert alle solchen Strecken. Dies gilt nur für diese Probe.',
        'angles plus automatic. Bars show the longest free span in external bridge fill. Uncertain contact is the longest span without detected support at both ends. Total uncertain sums these spans. Results apply only to this sample.'
      ) +
      '</p></div>'
    )
  }
  function bridgeMetrics(m, head) {
    const value = (k, v, sub) =>
      '<div class="vr-measure"><span>' +
      head[k] +
      '</span><b>' +
      mm(v) +
      '</b><small>' +
      sub +
      '</small></div>'
    return (
      value(1, m?.start.peak, t('Automatik', 'Automatic')) +
      value(2, m?.fine.peak, t('Feinsuche', 'Fine search')) +
      value(3, m?.fine.partial, t('Feinsuche', 'Fine search')) +
      '<div class="vr-proof">' +
      (m ? chip(angle(m.fine.angle), m.fine.angle ? 'vr-ok' : 'vr-amber') : '–') +
      '</div>'
    )
  }
  function ledge(m, ring) {
    const line = (label, a, b) => '<div><span>' + label + '</span><b>' + a + ' → ' + b + '</b></div>'
    return (
      '<article><strong>' +
      (ring ? t('Flansch', 'Flange') : t('T-Profil', 'T-section')) +
      ' · ' +
      mm(m.h) +
      ' · ' +
      m.angle +
      '°</strong>' +
      line(t('Stützen → Schräge', 'Supports → ramp'), grams(m.supports.g), grams(m.full.g)) +
      line(t('Freie Bahn · gesamt', 'Free length · overall'), mm(m.base.loose), mm(m.full.loose)) +
      line(t('Freie Bahn · lokal', 'Free length · local'), mm(m.base.local), mm(m.full.local)) +
      (m.ribs
        ? '<div><span>' +
          t('Rippen · Brücke lokal', 'Ribs · local bridge') +
          '</span><b>' +
          mm(m.ribs.span) +
          '</b></div>'
        : '') +
      '</article>'
    )
  }
  function results() {
    if (!selected.size) only = false
    $('.vr-controls').hidden = only
    $(attr('reset')).hidden = only
    view = visible()
    const pages = Math.max(1, Math.ceil(view.length / size))
    page = Math.min(Math.max(0, page), pages - 1)
    const pin = $(attr('pins'))
    pin.textContent =
      (only ? t('Zur Suche', 'Back to search') : t('Auswahl ansehen', 'View pins')) +
      ' · ' +
      selected.size +
      '/4'
    pin.disabled = !selected.size
    pin.setAttribute('aria-pressed', String(only))
    $('.vr-count').textContent = only
      ? t('Gemerkte Profile', 'Pinned profiles')
      : f(view.length, 0) + ' ' + t('von', 'of') + ' ' + f(rows.length, 0)
    $(attr('csv')).disabled = !view.length
    const showBridges = showingBridges()
    const head = showBridges
      ? [
          t('Drucker & Düse', 'Printer & nozzle'),
          t('Ausgang', 'Initial span'),
          t('Längste Strecke', 'Longest span'),
          t('Auflage unklar', 'Uncertain contact'),
          t('Winkel', 'Angle'),
        ]
      : [
          t('Drucker & Düse', 'Printer & nozzle'),
          t('Schichthöhe', 'Layer height'),
          t('Eine Farbe', 'One colour'),
          t('Vier Farben', 'Four colours'),
          t('Pausentest', 'Pause test'),
        ]
    const metric = (label, v) =>
      '<div class="vr-measure"><span>' +
      label +
      '</span>' +
      (v
        ? '<b>' + grams(v.g) + '</b><small>' + duration(v.sec) + '</small>'
        : '<b class="vr-dash" title="' + na() + '">–</b>') +
      '</div>'
    const row = ({ r, i }) => {
      const checked = selected.has(i),
        open = focus === i
      return (
        '<article class="vr-line' +
        (checked ? ' vr-selected' : '') +
        '"><div class="vr-grid">' +
        '<button type="button" class="vr-device" data-detail="' +
        i +
        '" aria-expanded="' +
        open +
        '"><span class="vr-caret" aria-hidden="true">' +
        (open ? '−' : '+') +
        '</span><span><b>' +
        esc(pretty(r)) +
        '</b><small>' +
        esc(brand(r.brand)) +
        ' · ' +
        nozzles(r) +
        (r.system ? ' · ' + esc(r.system) : '') +
        '</small></span></button>' +
        (r.reason
          ? '<div class="vr-disabled">' + flag(r) + esc(why(r)) + '</div>'
          : (showBridges
              ? bridgeMetrics(r.bridge, head)
              : '<div class="vr-measure"><span>' +
                head[1] +
                '</span><b>' +
                mm(r.layer) +
                '</b><small>' +
                r.badge.n +
                ' ' +
                t('Schichten', 'layers') +
                '</small></div>' +
                metric(head[2], r.badge) +
                metric(head[3], r.colour) +
                '<div class="vr-proof">' +
                (r.pause
                  ? chip(pause(r), r.pause === '-' ? 'vr-amber' : 'vr-ok')
                  : '<span class="vr-dash">–</span>') +
                '</div>') +
            '<button type="button" class="vr-mark" data-mark="' +
            i +
            '" aria-label="' +
            esc(choose(i) + ' · ' + pretty(r) + ' · ' + nozzles(r)) +
            '" aria-pressed="' +
            checked +
            '" ' +
            (!checked && selected.size >= 4 ? 'disabled' : '') +
            '>' +
            (checked ? '✓ ' : '') +
            choose(i) +
            '</button>') +
        '</div>' +
        (open ? '<div class="vr-extra">' + analysis(r) + '</div>' : '') +
        '</article>'
      )
    }
    $('.vr-result').innerHTML = view.length
      ? '<div class="vr-grid vr-th">' +
        head.map((x) => '<span>' + x + '</span>').join('') +
        '<span></span></div>' +
        view
          .slice(page * size, (page + 1) * size)
          .map(row)
          .join('')
      : '<p class="vr-empty">' +
        t(
          'Kein Profil gefunden. Entferne einen Filter oder kürze den Suchbegriff.',
          'No matches. Remove a filter or shorten the search.'
        ) +
        '</p>'
    $('.vr-pages').innerHTML =
      pages > 1
        ? button('prev', '← ' + t('Zurück', 'Previous'), page === 0 ? 'disabled' : '') +
          '<span>' +
          t('Seite', 'Page') +
          ' ' +
          (page + 1) +
          ' / ' +
          pages +
          '</span>' +
          button('next', t('Weiter', 'Next') + ' →', page + 1 === pages ? 'disabled' : '')
        : ''
    $('.vr-pins').innerHTML = selected.size
      ? [...selected]
          .map(
            (i) =>
              '<button type="button" class="vr-pill" data-remove="' +
              i +
              '" aria-label="' +
              esc(t('Entfernen', 'Remove') + ' · ' + pretty(rows[i]) + ' · ' + nozzles(rows[i])) +
              '">' +
              esc(pretty(rows[i])) +
              ' · ' +
              nozzles(rows[i]) +
              ' ×</button>'
          )
          .join('') +
        (compare && selected.size >= 2 ? button('compare', t('In Kite vergleichen', 'Compare in Kite')) : '')
      : ''
    function toggle(i, b) {
      if (selected.has(i)) selected.delete(i)
      else if (!rows[i].reason && selected.size < 4) selected.add(i)
      results()
      if (b) ($('[data-mark="' + i + '"]') || $(attr('query'))).focus({ preventScroll: true })
    }
    for (const b of $$('[data-mark]')) b.onclick = () => toggle(+b.dataset.mark, true)
    for (const b of $$('[data-remove]')) b.onclick = () => toggle(+b.dataset.remove)
    for (const b of $$('[data-detail]'))
      b.onclick = () => {
        const i = +b.dataset.detail
        focus = focus === i ? null : i
        results()
        const el = $('[data-detail="' + i + '"]')
        el.focus({ preventScroll: true })
        if (focus != null) el.closest('article').scrollIntoView({ block: 'nearest' })
      }
    for (const [k, d] of [
      ['next', 1],
      ['prev', -1],
    ]) {
      const b = $(attr(k))
      if (b)
        b.onclick = () => {
          page += d
          focus = null
          results()
          $('.vr-result').scrollIntoView({ block: 'start' })
          $('.vr-device')?.focus({ preventScroll: true })
        }
    }
    const exportProbe = $(attr('probe'))
    if (exportProbe && probe && focus != null) {
      const record = rows[focus]
      exportProbe.onclick = async () => {
        if (exportProbe.disabled || !record.probe) return
        exportProbe.disabled = true
        try {
          await probe(record, en())
        } finally {
          exportProbe.disabled = false
        }
      }
    }
    const go = $(attr('compare'))
    if (go) go.onclick = () => compare([...selected].map((i) => rows[i].id))
  }
  function download() {
    const columns = [
      t('Hersteller', 'Manufacturer'),
      t('Vorlage', 'Profile'),
      t('Düsen', 'Nozzles'),
      t('System', 'System'),
      t('Druckraum', 'Volume'),
      t('Sperrgrund', 'Reason disabled'),
      t('Prozess', 'Process'),
      t('Material', 'Material'),
      t('Schicht_mm', 'Layer_mm'),
      t('Erste_Schicht_mm', 'First_layer_mm'),
      '1_g',
      '1_s',
      t('1_Schichten', '1_layers'),
      '4_g',
      '4_s',
      t('4_Schichten', '4_layers'),
      t('4_Wechsel', '4_changes'),
      t('4_Turm_geschaetzt_g', '4_tower_estimate_g'),
      t('Pausentest', 'Pause_test'),
    ]
    for (const x of [t('T_Profil', 'T_section'), t('Flansch', 'Flange')]) {
      columns.push(
        ...[
          t('Schicht_mm', 'layer_mm'),
          t('Winkel_Grad', 'angle_deg'),
          t('Stützen_g', 'supports_g'),
          t('Schräge_g', 'ramp_g'),
          t('Frei_vorher_mm', 'free_before_mm'),
          t('Frei_nachher_mm', 'free_after_mm'),
          t('Lokal_vorher_mm', 'local_before_mm'),
          t('Lokal_nachher_mm', 'local_after_mm'),
        ].map((y) => x + '_' + y)
      )
    }
    columns.push(t('Brücken_Testwinkel', 'Bridge_angles_tested'))
    for (const trial of [
      t('Automatik', 'Auto'),
      t('Erste_Suche', 'First_pass'),
      t('Feinsuche', 'Fine_search'),
    ])
      for (const field of [
        t('Winkel_Grad', 'angle_deg'),
        t('Spannweite_mm', 'span_mm'),
        t('Auflage_unklar_mm', 'uncertain_mm'),
        t('Summe_unklar_mm', 'total_uncertain_mm'),
      ])
        columns.push(t('Brücke', 'Bridge') + '_' + trial + '_' + field)
    const key = t('Probe', 'Test')
    columns.push(
      key + '_g',
      key + '_s',
      key + t('_Schichten', '_layers'),
      key + t('_Winkel_Grad', '_angle_deg'),
      key + '_3MF_mm'
    )
    for (let i = 1; i <= 5; i++) {
      const tag = key + '_' + i
      columns.push(
        tag + t('_Öffnung_mm', '_opening_mm'),
        tag + t('_Bahn_mm', '_path_mm'),
        tag + t('_Linien', '_lines'),
        tag + '_Z_mm'
      )
    }
    const body = view.map(({ r }) => {
      const cells = [
        brand(r.brand),
        r.id,
        nozzles(r),
        r.system,
        bed(r),
        why(r),
        r.process,
        r.material,
        r.layer,
        r.first,
        r.badge?.g,
        r.badge?.sec,
        r.badge?.n,
        r.colour?.g,
        r.colour?.sec,
        r.colour?.n,
        r.colour?.swap,
        r.colour?.tower,
        pause(r),
      ]
      for (const v of [r.shelf, r.flange])
        cells.push(
          v?.h,
          v?.angle,
          v?.supports.g,
          v?.full.g,
          v?.base.loose,
          v?.full.loose,
          v?.base.local,
          v?.full.local
        )
      cells.push(r.bridge?.tests)
      for (const k of ['start', 'fast', 'fine']) {
        const p = r.bridge?.[k]
        cells.push(p?.angle, p?.peak, p?.partial, p?.loss)
      }
      const sample = r.probe
      cells.push(sample?.g, sample?.sec, sample?.n, sample?.angle, sample?.deviation)
      for (let i = 0; i < 5; i++) {
        const reading = sample?.gaps[i]
        cells.push(reading?.span, reading?.peak, reading?.paths, reading?.z)
      }
      return cells
    })
    const file = csv([columns, ...body])
    if (save) return save(file)
    const a = document.createElement('a'),
      url = URL.createObjectURL(new Blob([file], { type: 'text/csv;charset=utf-8' }))
    a.download = t('Kite-Profiltests.csv', 'Kite-Profile-Tests.csv')
    a.href = url
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  draw()
}

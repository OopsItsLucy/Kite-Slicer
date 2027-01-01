import {lx,labels} from './language.mjs'
import {
  S,
  api,
  $,
  $$,
  call,
  modal,
  toast,
  err,
  fmt,
  time,
  grams,
  h,
  opt,
  chip,
  submitBtn,
  btn,
  ic,
  uid,
  clone,
  color,
} from './base.mjs'
import { displayPrinter } from './printer-name.mjs'
import { PartView } from './part-view.mjs'
import {
  makeModel,
  edit,
  select,
  bed,
  newPlate,
  process,
  copyProcess,
  job,
  arrange,
  world,
} from './document.mjs'
import { task } from './tasks.mjs'
import { printBadge } from '../core/kite-sample.mjs'
import {
  inspectSteps,
  stepPlan,
  stepProof,
  measuredBands,
  stepNames as stepLabels,
  orderByFlush,
} from '../core/color-steps.mjs'
import { defaultMatrix } from '../core/channels.mjs'
import { csv } from '../core/table.mjs'

const stepNames=labels(stepLabels)
const mm = (v) => fmt(v, 3) + ' mm'
const weight = (v) => (v == null ? '–' : fmt(v, 2) + ' g')
const manualColors = ['#54e6bd', '#ad8dfd', '#ffb04e', '#6ac9fb', '#f56d8e', '#f5e797', '#6bb9a2', '#f5eee4']
const control = (key, label, icon = '', cls = '', disabled = false) =>
  '<button type="button" class="btn ' +
  cls +
  '" data-cs="' +
  key +
  '"' +
  (disabled ? ' disabled' : '') +
  '>' +
  (icon ? ic(icon, 16) : '') +
  h(label) +
  '</button>'
const newModels = (parts) => {
  const group = uid()
  return parts.map((part) => makeModel(part.points, part.name, { placed: true, group, slot: part.slot }))
}
function sample(count) {
  const e = bed()
  const sheet = newPlate('Kite')
  sheet.models = newModels(printBadge({ x: e.cx, y: e.cy, slots: count }))
  sheet.processProfile = copyProcess()
  if (count > 1 && arrange(sheet, { rotate: false }).length)
    throw Error(lx('Auf der Platte ist zu wenig Platz für den Anhänger und den Spülturm.'))
  return sheet.models
}
function asPlate(plan) {
  const plate = newPlate((lx('Farbe ·')+' ') + stepNames[plan.mode])
  plate.models = newModels(plan.models)
  plate.events = clone(plan.events)
  plate.processProfile = copyProcess()
  return plate
}
function sourceModels(example) {
  const count = S.tools.length
  const settings = process()
  if (count === 2)
    throw Error(
      lx('Für automatische Wechsel einen Grundton und mindestens zwei Aufsatzfarben einrichten. Für Handwechsel nur einen Filamentplatz verwenden.')
    )
  if (
    S.meta.tandem ||
    String(settings.spiral_mode) === '1' ||
    +settings.raft_layers > 0 ||
    settings.print_sequence === 'by object'
  )
    throw Error(
      lx('Wähle schichtweisen Druck mit fester Schichthöhe ohne Raft, Spiralmodus oder gekoppelte Druckköpfe.')
    )
  if (!example && (S.plate.events.length || S.plate.braces || S.plate.calibration))
    throw Error(lx('Lege eine Platte ohne Schichtaktionen, Sonderstützen oder Kalibrierung an.'))
  const items = example ? sample(count) : S.models
  const sources = items.map((m) => ({
    name: m.name,
    slot: m.slot,
    role: m.role,
    points: world(m),
    printable: m.printable,
    hidden: m.hidden,
    locked: m.locked,
    settings: m.settings,
    volumeSettings: m.volumeSettings,
    paint: m.paint,
    heights: m.heights,
    ranges: m.ranges,
    ears: m.ears,
  }))
  const layout = inspectSteps(sources, {
    count,
    layer: +settings.layer_height,
    first: +settings.initial_layer_print_height,
  })
  return { sources, layout }
}

function partsNote(plan, names) {
  const lines = [
    (lx('Farbwechsel sparen ·')+' ') +
      stepNames[plan.mode] +
      ' · ' +
      mm(plan.layer) +
      (' '+lx('· Erste Schicht')+' ') +
      mm(plan.first),
    plan.manual
      ? lx('Manuell wechseln. Gleiches Material mit passenden Temperaturen verwenden. Die Farbe ist ein Planungshinweis.')
      : lx('Oberflächen und Deckkraft vor dem Drucken prüfen.'),
    lx('Bei Änderungen an Lage, Material oder Prozess den Farbplan neu prüfen.'),
  ]
  if (plan.mode === 'steps')
    lines.push(lx('Die Aufsätze enden auf verschiedenen Höhen. Untere Farben bleiben an den Seiten sichtbar.'))
  for (let [i, row] of plan.bands.entries()) {
    const begin = plan.manual
      ? (lx('Pause vor Schicht')+' ') + row.from + ' · Z ' + mm(plan.events[i].z)
      : (lx('Schicht')+' ') + row.from + '–' + row.to
    lines.push(begin + ' · ' + names(row.key) + (' '+lx('· oben')+' ') + mm(row.finish))
  }
  return lines.join('\n')
}

export async function colorSteps(v, b) {
  b?.closest?.('dialog')?.close()
  if (S.working) throw Error(lx('Die laufende Berechnung zuerst beenden.'))
  await call('navigate', 'prepare')
  const original = S.plate,
    serial = S.serial,
    meta = S.meta,
    tools = S.tools,
    empty =
      ((S.showcase && S.plates.length === 1) || !S.models.length) &&
      !S.plate.note &&
      !S.plate.events.length &&
      !S.plate.processProfile &&
      !S.plate.tower
  let example = empty || S.models.length < 3,
    state,
    order,
    cover,
    selected = 'steps',
    spread = false,
    results = {},
    plans = {},
    faults = {},
    colors = {}
  let working = false,
    aborted = false,
    testing = false,
    checking = false,
    sequence = 0,
    ready = false
  const d = modal({
    title: lx('Farbwechsel sparen'),
    subtitle:
      displayPrinter() +
      ' · ' +
      S.tools.length +
      (S.tools.length === 1 ? (' '+lx('Filamentplatz')) : (' '+lx('Filamentplätze'))) +
      ' · ' +
      mm(+process().layer_height),
    icon: 'layers-3',
    cls: 'color-steps',
    width: 1088,
    body:
      '<div class="cs-head"><div class="segment">' +
      control('source', lx('Aktuelle Platte'), 'layers-3', 'small') +
      control('sample', lx('Kite-Anhänger'), 'box', 'small') +
      '</div><span class="cs-description"></span></div>' +
      '<div class="cs-error" role="status" hidden></div>' +
      '<div class="cs-work" hidden><div class="cs-left"><div class="cs-scene"><div class="cs-canvas"></div>' +
      '<div class="cs-overlay">' +
      control('explode', lx('Schichten trennen'), 'layers-3', 'small') +
      control('home', lx('Ansicht'), 'rotate-ccw', 'small') +
      '</div></div>' +
      '<div class="cs-cost"></div><div class="cs-result" aria-live="polite"></div></div>' +
      '<div class="cs-right"><div class="cs-picks"></div><div class="cs-controls"></div>' +
      '<div class="cs-bands"></div><p class="cs-notice"></p>' +
      ('<label class="cs-accept" hidden><input type="checkbox" id="cs-confirm"><span>'+lx('Pausen in die Kopie übernehmen. Ich habe Pausenbefehl, Material und Wechselplan geprüft.')+'</span></label>') +
      '</div></div>',
    foot:
      control('csv', 'CSV', 'download', 'ghost small', true) +
      '<div class="cs-status grow" role="status"></div>' +
      btn('dismiss', lx('Schließen'), '', 'ghost') +
      control('trial', lx('Varianten slicen'), 'scale') +
      submitBtn(lx('Kopie einfügen'), 'plus'),
    submit: apply,
    onClose: () => {
      sequence++
      cancel()
      view?.dispose()
    },
  })
  const find = (key) => $('[data-cs="' + key + '"]', d)
  const el = (key) => $('.cs-' + key, d)
  const confirm = $('#cs-confirm', d),
    applyButton = $('[type=submit]', d)
  const view = new PartView(el('canvas'))
  const stable = () => {
    if (S.serial !== serial || S.plate !== original || meta !== S.meta || S.tools !== tools || S.working)
      throw Error(lx('Projekt geändert. Den Vergleich neu öffnen.'))
  }
  const name = (key) => {
    const label = state.layout.manual ? state.layout.items.find((i) => i.key === key)?.name : (lx('Platz')+' ') + key
    return (label || lx('Grundplatte')) + ' · ' + colors[key].toUpperCase()
  }
  const actionModes = () => Object.keys(plans)
  const compare = () => results[selected] && results.original
  function refresh() {
    find('source').classList.toggle('active', !example)
    find('sample').classList.toggle('active', example)
    find('source').disabled = working || empty
    find('sample').disabled = working
    const complete = ready && actionModes().length > 0 && actionModes().every((k) => results[k])
    find('trial').disabled = checking || !ready || (working && aborted)
    find('trial').innerHTML =
      ic(working ? 'x' : 'scale', 16) +
      (working ? lx('Test abbrechen') : complete ? lx('Neu vergleichen') : lx('Varianten slicen'))
    find('csv').disabled = working || !ready || !results[selected]
    const manual = !!state?.layout.manual
    for (const key of ['source', 'sample', 'explode', 'original', 'skin', 'steps']) {
      const button = find(key)
      if (button) button.setAttribute('aria-pressed', String(button.classList.contains('active')))
    }
    el('accept').hidden = !manual || selected !== 'steps'
    applyButton.disabled =
      !ready || working || !results[selected] || selected === 'original' || (manual && !confirm.checked)
    applyButton.innerHTML = ic('plus', 16) + (empty ? lx('Auf Platte einfügen') : lx('Neue Platte'))
    el('right').inert = working
    el('cost').inert = working
  }
  function message(text) {
    el('status').textContent = text
  }
  function invalid(error) {
    ready = false
    checking = false
    el('work').hidden = true
    el('error').hidden = false
    el('error').innerHTML =
      '<b>' +
      h(err(error)) +
      ('</b><p>'+lx('Geeignet sind flache Logos und Schilder aus einer Grundplatte mit mehreren frei stehenden, gleich hohen Aufsätzen. Sie brauchen senkrechte Seiten und vollen Kontakt zum Untergrund. Als Beispiel kannst du den Kite-Anhänger wählen.')+'</p>')
    message(lx('Keine Änderung am Projekt.'))
    refresh()
  }
  async function start(useSample) {
    if (working) return
    const token = ++sequence
    state = null
    ready = false
    checking = true
    example = useSample
    results = {}
    plans = {}
    faults = {}
    colors = {}
    spread = false
    confirm.checked = false
    el('description').textContent = example
      ? lx('Beispiel mit Öse und drei Feldern')
      : lx('Alle Teile der aktiven Druckplatte')
    el('work').hidden = true
    el('error').hidden = true
    message(lx('Auflage und Volumen prüfen …'))
    refresh()
    try {
      stable()
      const data = sourceModels(example)
      await task('colorContacts', { models: data.sources, layout: data.layout }, true)
      if (!d.open || token !== sequence) return
      state = data
      const { keys, maxLayers, manual, available } = state.layout
      if (manual && !maxLayers)
        throw Error(lx('Zu wenige Schichten für die Handwechsel. Kleinere Schichthöhe wählen.'))
      order = [...keys]
      cover = Math.min(2, maxLayers || available, available)
      selected = maxLayers ? 'steps' : 'skin'
      if (!maxLayers && available < 2)
        throw Error(lx('Mehrere Schichten für die Farbflächen nötig. Kleinere Schichthöhe wählen.'))
      if (manual) {
        colors[1] = color(tools[0].color)
        keys.forEach((v, i) => (colors[v] = manualColors[i]))
      } else tools.forEach((t, i) => (colors[i + 1] = color(t.color)))
      el('work').hidden = false
      ready = true
      checking = false
      message(lx('Erst vergleichen, dann die Kopie einfügen.'))
      view.resize()
      rebuild(true)
    } catch (e) {
      if (token === sequence && d.open) invalid(e)
    }
  }
  function rebuild(reset = false) {
    const { sources, layout } = state
    const previous = results
    results = {}
    plans = {}
    faults = {}
    confirm.checked = false
    if (previous.original) results.original = previous.original
    for (const mode of ['original', 'skin', 'steps']) {
      if ((mode === 'skin' && layout.manual) || (mode === 'steps' && layout.maxLayers < cover)) continue
      plans[mode] = stepPlan(sources, layout, { mode, order, cover })
    }
    if (!plans[selected]) selected = plans.steps ? 'steps' : 'skin'
    message(lx('Varianten mit den aktuellen Einstellungen berechnen.'))
    render(reset)
  }
  function showGeometry(reset = false) {
    const plan = plans[selected]
    const visual = plan.models.map((m) => {
      let points = m.points
      if (spread) {
        const first = points[2]
        let low = first
        for (let i = 5; i < points.length; i += 3) low = Math.min(low, points[i])
        const level = 1 + plan.bands.findIndex((row) => Math.abs(row.begin - low) < 0.0002)
        if (low > 0.001) {
          const n = level > 0 ? level : 1
          const core = plan.bands[0]?.begin > state.layout.low + 0.001 && level > 0
          const offset = (n + (core ? 1 : 0)) * Math.min(7, state.layout.base.b.w * 0.125)
          points = points.slice()
          for (let i = 2; i < points.length; i += 3) points[i] += offset
        }
      }
      return { points, color: colors[m.key] }
    })
    const frame = {
      u: [1, 0, 0],
      v: [0, 1, 0],
      n: [0, 0, 1],
      eye: spread ? [0.91, 0.54, 1.08] : [0.21, -0.51, 1.08],
    }
    view.set(visual, frame, { reset, layer: plan.layer })
    find('explode').classList.toggle('active', spread)
    find('explode').setAttribute('aria-pressed', String(spread))
    find('explode').innerHTML = ic('layers-3', 16) + (spread ? lx('Zusammensetzen') : lx('Schichten trennen'))
  }
  function matrixChoice() {
    if (!state || state.layout.manual || selected !== 'steps') return null
    const n = tools.length
    const matrix =
      [S.supply.matrix, meta.multi && meta.flush].find((v) => v?.length === n * n) ||
      defaultMatrix(tools.map((t) => t.color))
    return orderByFlush(state.layout, order, matrix, n)
  }
  function render(reset) {
    const { manual, available, maxLayers, base } = state.layout
    const plan = plans[selected]
    el('picks').innerHTML =
      ('<div class="cs-label">'+lx('Variante')+'</div><div class="segment">') +
      actionModes()
        .map((key) => control(key, stepNames[key], '', 'small ' + (selected === key ? 'active' : '')))
        .join('') +
      '</div>'
    const limit = manual ? maxLayers : available
    el('controls').innerHTML =
      '<div class="cs-setting"><label for="cs-cover">' +
      (manual ? lx('Schichten je Farbe') : lx('Deckschichten je Farbe')) +
      '</label>' +
      '<select id="cs-cover">' +
      Array.from({ length: Math.min(32, limit) }, (_, i) =>
        opt(i + 1, i + 1 + ' · ' + mm((i + 1) * plan.layer), cover)
      ).join('') +
      '</select></div>' +
      '<p>' +
      fmt(available, 0) +
      (' '+lx('Schichten im Aufsatz.')+' ') +
      (maxLayers >= cover
        ? (lx('Geplante Farbdicke je Stufe ·')+' ') + mm(cover * plan.layer) + '.'
        : lx('Zu wenige Schichten für alle Farbstufen.') +
          (maxLayers ? (' '+lx('Wähle höchstens')+' ') + maxLayers + '.' : '')) +
      '</p>'
    const v = selected === 'steps'
    const head = '<div class="cs-label">' + (v ? lx('Reihenfolge von unten nach oben') : lx('Aufbau')) + '</div>'
    const start =
      '<div class="cs-band start">' +
      chip(colors[base.slot], manual ? '' : base.slot) +
      ('<span><b>'+lx('Grundplatte')+'</b><small>') +
      mm(state.layout.low) +
      '</small></span></div>'
    const rows = measuredBands(plan, results[selected])
      .map((r, i) => {
        const first = state.layout.items.find((k) => k.key === r.key)
        const indicator = manual
          ? '<input type="color" aria-label="Farbe für ' +
            h(first.name) +
            '" data-pigment="' +
            r.key +
            '" value="' +
            h(colors[r.key]) +
            '">'
          : chip(colors[r.key], r.key)
        const sub =
          (manual ? (lx('Pause vor')+' ') + r.from : (lx('Schicht')+' ') + r.from + '–' + r.to) + (' '+lx('· bis')+' ') + mm(r.finish)
        return (
          '<div class="cs-band">' +
          indicator +
          '<span><b class="clip">' +
          h(first.name) +
          (state.layout.items.filter((k) => k.key === r.key).length > 1 ? (' '+lx('+ weitere')) : '') +
          '</b><small>' +
          h(sub) +
          '</small></span>' +
          (v
            ? '<button type="button" class="ib tiny" data-move="' +
              i +
              '" data-jump="-1" aria-label="'+lx('Früher drucken')+'" ' +
              (i === 0 ? 'disabled' : '') +
              '>' +
              ic('chevron-up', 15) +
              '</button>' +
              '<button type="button" class="ib tiny" data-move="' +
              i +
              '" data-jump="1" aria-label="'+lx('Später drucken')+'" ' +
              (i === order.length - 1 ? 'disabled' : '') +
              '>' +
              ic('chevron-down', 15) +
              '</button>'
            : '') +
          '</div>'
        )
      })
      .join('')
    const m = matrixChoice()
    const optimize = m
      ? '<div class="cs-order">' +
        control(
          'optimize',
          m.after + 0.01 < m.before ? lx('Spülfolge vorschlagen') : lx('Günstigste Spülfolge'),
          'droplets',
          'small',
          m.after + 0.01 >= m.before
        ) +
        ('<small title="'+lx('Summe der Übergänge laut Spülmatrix, vor dem Multiplikator. Tatsächlicher Verbrauch abhängig vom erzeugten G-Code.')+'">') +
        fmt(m.before, 0) +
        (m.after + 0.01 < m.before ? ' → ' + fmt(m.after, 0) : '') +
        ' mm³</small></div>'
      : ''
    el('bands').innerHTML = head + start + rows + optimize
    el('notice').textContent =
      selected === 'original'
        ? manual
          ? lx('Einfarbiger Ausgangsdruck ohne Pausen.')
          : lx('Alle Aufsätze sind voll durchgefärbt.')
        : v
          ? lx('Verschiedene Endhöhen. Die erste Farbe bildet den Untergrund für die folgenden. An den Seiten bleiben Farbstreifen sichtbar.') +
            (manual
              ? (' '+lx('Nur bei passender Firmware und kompatiblem Material von Hand wechseln. Die gewählten Farben dienen der Planung.'))
              : (' '+lx('Die Spülmatrix schlägt nur eine Reihenfolge vor.')))
          : lx('Die Außenmaße bleiben gleich. Die Grundfarbe reicht unter die Deckschichten und kann bei dünnem oder transluzentem Material durchscheinen.')
    showGeometry(reset)
    report()
  }
  function report() {
    const { manual } = state.layout
    const head =
      ('<div class="cs-cost-head"><b>'+lx('Variante')+'</b><span>') +
      (manual ? lx('Pausen') : lx('Wechsel')) +
      ('</span><span>'+lx('Gesamt')+'</span>') +
      (manual ? '' : ('<span>'+lx('Turm')+'</span>')) +
      ('<span>'+lx('Dauer')+'</span></div>')
    const row = (mode) => {
      const value = results[mode]
      const v = value
        ? [value.changed, weight(value.total), ...(manual ? [] : [weight(value.tower)]), time(value.seconds)]
        : null
      return (
        '<button class="cs-cost-row" type="button" aria-pressed="' +
        (mode === selected) +
        '" data-variant="' +
        mode +
        '"><b>' +
        h(stepNames[mode]) +
        '</b>' +
        (v
          ? v.map((k) => '<span>' + h(k) + '</span>').join('')
          : '<span class="cs-wait">' +
            h(faults[mode] ? lx('Prüfung fehlgeschlagen') : working ? lx('Wird berechnet …') : lx('Ausstehend')) +
            '</span>') +
        '</button>'
      )
    }
    el('cost').classList.toggle('manual', manual)
    el('cost').innerHTML = head + actionModes().map(row).join('')
    let description = ''
    const a = results.original,
      b = results[selected]
    if (faults[selected]) description = '<span class="cs-warning">' + h(faults[selected]) + '</span>'
    else if (compare() && selected !== 'original') {
      const diff = a.total - b.total,
        pct = (Math.abs(diff) / a.total) * 100,
        delta = a.seconds - b.seconds
      const words = manual ? lx('Pausen') : lx('Wechsel')
      const metric = (v, unit = '') =>
        v > 0 ? '−' + fmt(v, 0) + unit : v < 0 ? '+' + fmt(-v, 0) + unit : '±0' + unit
      description =
        '<strong>' +
        h(
          metric(a.changed - b.changed) +
            ' ' +
            words +
            ' · ' +
            (diff > 0.005 ? '−' : diff < -0.005 ? '+' : '') +
            weight(Math.abs(diff)) +
            (pct > 0.05 ? ' (' + fmt(pct, 1) + ' %)' : '') +
            ' · ' +
            (delta > 0 ? '−' : delta < 0 ? '+' : '') +
            time(Math.abs(delta))
        ) +
        '</strong>'
    }
    const note = manual
      ? lx('Slicer-Schätzung ohne Wartezeit und manuelles Spülen.')
      : lx('Gesamtgewicht inklusive Turm. Turmanteil aus den Bahnen geschätzt.')
    description += '<p>' + h(b?.warnings?.join(' ') || note) + '</p>'
    el('result').innerHTML = description
    refresh()
  }
  function cancel() {
    if (!working || aborted) return
    aborted = true
    if (testing) api.cancel().catch(() => {})
    if (d.open) {
      message(lx('Test wird abgebrochen …'))
      refresh()
    }
  }
  async function trial() {
    if (!ready || working) return
    stable()
    working = true
    aborted = false
    faults = {}
    confirm.checked = false
    if (actionModes().every((k) => results[k])) results = {}
    report()
    try {
      const modes = actionModes().filter((mode) => !results[mode])
      for (const [i, mode] of modes.entries()) {
        if (aborted || !d.open) return
        stable()
        message(i + 1 + ' '+lx('von')+' ' + modes.length + ' · ' + stepNames[mode] + ' …')
        try {
          testing = true
          const draft = asPlate(plans[mode])
          const estimate = await api.estimate({ ...job(draft), verifyColors: true })
          if (aborted || !d.open) return
          results[mode] = stepProof(plans[mode], estimate)
        } catch (error) {
          if (!aborted) faults[mode] = err(error)
        } finally {
          testing = false
        }
        if (!aborted && d.open) report()
      }
    } finally {
      working = false
      if (d.open) {
        message(
          aborted
            ? lx('Test abgebrochen.')
            : Object.keys(faults).length
              ? lx('Hinweise bei der Variante prüfen.')
              : lx('Vergleich abgeschlossen.')
        )
        render(false)
      }
    }
  }
  async function apply() {
    if (working || checking || !ready || selected === 'original' || !results[selected]) return false
    stable()
    const plan = plans[selected]
    if (plan.manual && !confirm.checked) throw Error(lx('Den Handwechsel zuerst bestätigen.'))
    if (!empty && S.plates.length >= 96)
      throw Error(lx('Im Projekt ist kein Platz für eine weitere Druckplatte.'))
    const plate = asPlate(plan)
    plate.note = partsNote({ ...plan, bands: measuredBands(plan, results[selected]) }, name)
    edit(
      lx('Farbwechsel sparen'),
      () => {
        if (!empty) {
          S.plates.push(plate)
          S.current = S.plates.length - 1
        } else S.plates[S.current] = plate
        select(plate.models, false)
        S.showcase = false
        S.tool = 'select'
        if (empty && S.name === lx('Unbenannt')) S.name = 'Kite · ' + stepNames[selected]
      },
      'plates'
    )
    S.renderer.view('focus')
    toast(manualMessage(plan))
    return true
  }
  function manualMessage(plan) {
    return plan.manual
      ? lx('Pausen eingeplant. Bitte im neuen Slicing prüfen.')
      : lx('Kopie angelegt. Druckbahnen und Deckkraft prüfen.')
  }
  async function exportReport() {
    if (!results[selected] || working) return
    const plan = plans[selected]
    const rows = [
      [lx('Drucker'), S.meta.model, lx('Schichthöhe [mm]'), plan.layer, lx('Erste [mm]'), plan.first],
      [
        lx('Variante'),
        plan.manual ? lx('Pausen') : lx('Wechsel'),
        lx('Gesamt [g]'),
        lx('Spülturm geschätzt [g]'),
        lx('Dauer [s]'),
        lx('Schichten'),
      ],
    ]
    for (const key of actionModes()) {
      const value = results[key]
      if (value)
        rows.push([
          stepNames[key],
          value.changed,
          value.total,
          value.tower == null ? '' : +value.tower.toFixed(3),
          value.seconds,
          value.layerCount,
        ])
    }
    rows.push(
      [],
      [lx('Plan'), stepNames[selected]],
      [lx('Farbe'), lx('Von Schicht'), lx('Bis Schicht'), lx('Ab [mm]'), lx('Bis [mm]'), lx('Pause vor Z [mm]')]
    )
    measuredBands(plan, results[selected]).forEach((v, i) =>
      rows.push([
        name(v.key),
        v.from,
        v.to,
        +v.begin.toFixed(4),
        +v.finish.toFixed(4),
        plan.events[i]?.z ?? '',
      ])
    )
    rows.push([], [lx('Teil'), lx('Farbe'), lx('Neue Höhe [mm]'), lx('Absenkung [mm]')])
    plan.tops.forEach((v) => rows.push([v.name, name(v.key), +v.z.toFixed(4), v.lowerBy]))
    if (await api.saveFile({ name: lx('Farbwechsel'), format: 'csv', data: csv(rows) }))
      toast(lx('Farbplan und Vergleich gespeichert.'))
  }
  const fail = (e) => {
    if (d.open) toast(err(e), 'error')
  }
  d.addEventListener('cancel', (e) => {
    if (working) {
      e.preventDefault()
      cancel()
    }
  })
  d.addEventListener('click', (e) => {
    const target = e.target.closest('button')
    if (!target || target.disabled) return
    const { cs, move, jump, variant } = target.dataset
    if (cs === 'trial') {
      if (working) cancel()
      else trial().catch(fail)
      return
    }
    if (working) return
    if (cs === 'source' || cs === 'sample') {
      start(cs === 'sample').catch(fail)
      return
    }
    if (!ready) return
    if (cs === 'home') {
      view.reset()
      return
    }
    if (cs === 'csv') {
      exportReport().catch(fail)
      return
    }
    if (cs === 'explode') {
      spread = !spread
      showGeometry(true)
      return
    }
    if (Object.hasOwn(plans, cs) || Object.hasOwn(plans, variant)) {
      selected = variant || cs
      confirm.checked = false
      render(spread)
      return
    }
    if (move != null) {
      const from = +move,
        to = from + +jump
      if (to < 0 || to >= order.length) return
      ;[order[to], order[from]] = [order[from], order[to]]
      rebuild(spread)
      return
    }
    if (cs === 'optimize') {
      const m = matrixChoice()
      if (m) {
        order = m.order
        rebuild(spread)
        message(lx('Geänderte Reihenfolge und Höhen erneut testen.'))
      }
    }
  })
  d.addEventListener('input', (e) => {
    if (working || !ready) return
    const key = e.target.dataset.pigment
    if (key) {
      colors[key] = color(e.target.value)
      confirm.checked = false
      showGeometry()
      refresh()
    }
  })
  d.addEventListener('change', (e) => {
    if (working || !ready) return
    if (e.target === confirm) {
      refresh()
      return
    }
    if (e.target.id === 'cs-cover') {
      cover = +e.target.value
      rebuild(spread)
    }
  })
  await start(example)
}

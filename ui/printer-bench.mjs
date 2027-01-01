import {lx} from './language.mjs'
import {
  S,
  $,
  $$,
  api,
  btn,
  h,
  ic,
  modal,
  field,
  fmt,
  opt,
  toggle,
  err,
  toast,
  shortProcess,
  shortMat,
} from './base.mjs'
import { job, meta } from './document.mjs'
import { printerImage, plateLabel } from './sidebar.mjs'
import {
  probeSource,
  sourceExample,
  sampleName,
  availableGoals,
  benchMaterials,
  prepareBench,
  benchResult,
  projectFor,
  benchCSV,
} from '../core/printer-bench.mjs'
import { envelope } from '../core/printer-finder.mjs'

const select = (key, label, values, current) =>
  field(
    label,
    '<select name="' +
      key +
      '">' +
      Object.entries(values)
        .map(([v, t]) => opt(v, key==='material'&&v!=='@stock'?t:lx(t), String(current)))
        .join('') +
      '</select>'
  )
const button = (key, title, icon, cls = '') =>
  '<button type="button" class="btn ' +
  cls +
  '" data-bench="' +
  key +
  '">' +
  ic(icon, 16) +
  h(title) +
  '</button>'
const duration = (n) => {
  const value = Math.round(n)
  return (
    (value >= 3600 ? Math.floor(value / 3600) + ' h ' : '') +
    Math.floor((value % 3600) / 60) +
    ' min ' +
    String(value % 60).padStart(2, '0') +
    ' s'
  )
}
const size = (box) => [box.width, box.depth, box.height].map((n) => fmt(n, 2)).join(' × ') + ' mm'
const label = (key, val) => '<div><dt>' + h(key) + '</dt><dd title="' + h(val) + '">' + h(val) + '</dd></div>'
function metric(label, v, max, format, who, comparison) {
  const ok = Number.isFinite(v) && v > 0
  const width = ok ? Math.max(1, (100 * v) / max) : 0
  const summary = who && comparison && ok ? ' · ' + format(v) + (' '+lx('gegenüber')+' ') + format(comparison) : ''
  return (
    '<div class="pc-metric ' +
    (who ? 'pc-min' : '') +
    '"><div class="line"><small>' +
    h(label) +
    '</small><b title="' +
    h(label + summary) +
    '">' +
    (ok ? h(format(v)) : '–') +
    '</b></div><i><em style="width:' +
    width.toFixed(2) +
    '%"></em></i></div>'
  )
}
function resultHTML(rows, row, index, busy) {
  const r = row.result
  if (!r) {
    const state = row.error ? 'error' : row.active ? 'active' : 'wait'
    const msg =
      row.error || (row.active ? lx('Kite berechnet die Druckwege…') : busy ? lx('Wartet…') : lx('Bereit zum Vergleich'))
    return (
      '<div class="pc-state is-' +
      state +
      '">' +
      ic(row.error ? 'triangle-alert' : row.active ? 'loader-circle' : 'layers-3', 21) +
      '<span>' +
      h(msg) +
      '</span></div>'
    )
  }
  const cases = rows.filter((x) => x.result)
  const bar = (key, title, format) => {
    const vs = cases.map((x) => x.result[key]).filter((n) => Number.isFinite(n) && n > 0)
    const min = Math.min(...vs),
      max = Math.max(...vs)
    return metric(title, r[key], max, format, !busy && vs.length > 1 && r[key] === min && min !== max, max)
  }
  const warning = r.warnings.length ? '<p class="pc-warning">' + h(r.warnings.join(' · ')) + '</p>' : ''
  return (
    '<div class="pc-metrics">' +
    bar('seconds', lx('Dauer'), duration) +
    bar('grams', 'Filament', (g) => fmt(g, 2) + ' g') +
    '</div>' +
    '<dl class="pc-values">' +
    label(lx('Prozess'), shortProcess(r.process)) +
    label(lx('Schichthöhe'), fmt(r.layer, 3) + ' mm') +
    label(lx('Erste Schicht'), r.first > 0 ? fmt(r.first, 3) + ' mm' : '–') +
    label(lx('Schichten'), r.layers) +
    label('Material', shortMat(r.material)) +
    label(
      lx('Druckplatte'),
      {
        'High Temp Plate': lx('Glatt · heiß'),
        'Textured PEI Plate': lx('PEI · texturiert'),
        'Cool Plate': lx('Kalt'),
        'Engineering Plate': lx('Technisch'),
      }[r.bed] ||
        plateLabel[r.bed] ||
        r.bed
    ) +
    label(lx('Drehung'), r.turned ? '90°' : '0°') +
    label(lx('Wechsel'), r.changes) +
    (r.towerGrams != null ? label(lx('Davon Turm'), '≈ ' + fmt(r.towerGrams, 2) + ' g') : '') +
    label(lx('Stützbahnen'), r.support ? fmt(r.support / 1000, 2) + ' m' : '–') +
    (r.loose != null ? label(lx('Frei hängend'), fmt(r.loose, 2) + ' mm') : '') +
    '</dl>' +
    warning +
    '<button type="button" data-pc-save="' +
    index +
    '" class="btn small soft" ' +
    (busy ? 'disabled' : '') +
    '>' +
    ic('save', 15) +
    (lx('3MF speichern')+'</button>')
  )
}
function headline(rows) {
  const complete = rows.filter((r) => r.result)
  if (!complete.length) return lx('Für diese Auswahl gibt es kein Ergebnis. Prüfe die Hinweise bei den Druckern.')
  const parts = [complete.length + ' von ' + rows.length + ' berechnet']
  for (const [key, title, format] of [
    ['seconds', lx('Zeit'), duration],
    ['grams', lx('Gewicht'), (n) => fmt(n, 2) + ' g'],
  ]) {
    const values = complete.map((r) => r.result[key]).filter((n) => n > 0)
    if (values.length < 2) continue
    const difference = Math.max(...values) - Math.min(...values)
    if (difference > 0.005) parts.push(title + ' · ' + format(difference))
  }
  return parts[0] + (parts.length > 1 ? ('   '+lx('/   Unterschied bei')+' ') + parts.slice(1).join('   /   ') : '')
}
export async function showBench(selection) {
  if (S.working) return
  if (selection.length < 2 || selection.length > 4) throw Error(lx('Zwei bis vier Drucker auswählen.'))
  const rows = await Promise.all(selection.map(async (v) => ({ ...v, meta: await meta(v.entry.id) })))
  const materials = benchMaterials(rows.map((row) => row.meta))
  const stock = Object.fromEntries(
    Object.entries(sampleName).filter(
      ([k]) => k !== 'plate' || S.models.some((m) => m.printable && m.role === 'part')
    )
  )
  const preferred = stock.plate && !S.showcase ? 'plate' : 'badge'
  let task = 0,
    busy = false,
    closed = false,
    running = false,
    model = null,
    options = null,
    finished = false,
    saving = false
  const source = () => value('model')
  const body =
    '<div class="pc-form">' +
    select('model', lx('Modell'), stock, preferred) +
    select('material', 'Material', materials, Object.hasOwn(materials, 'PLA') ? 'PLA' : '@stock') +
    select('goal', lx('Druckziel'), availableGoals, 'stock') +
    '<div class="pc-layer" hidden>' +
    select(
      'layer',
      lx('Schicht (mm)'),
      { 0.08: '0,08', 0.12: '0,12', 0.16: '0,16', 0.2: '0,20', 0.24: '0,24', 0.28: '0,28', 0.32: '0,32' },
      '0.2'
    ) +
    '</div>' +
    select('support', lx('Stützen'), { stock: lx('Nach Profil'), off: lx('Aus'), auto: lx('Automatisch') }, 'stock') +
    '</div><div class="pc-probe line"><span class="pc-box grow"></span><span class="pc-mono" hidden>' +
    toggle('mono', false, lx('Einfarbig testen')) +
    '</span>' +
    toggle('paths', true, lx('Auflage prüfen')) +
    toggle('rotate', true, lx('Bei Platzmangel drehen')) +
    '</div>' +
    '<div class="pc-columns" style="--pc-count:' +
    rows.length +
    '"></div>' +
    '<div class="pc-sum" role="status" aria-live="polite"></div>' +
    ('<details class="pc-limits"><summary>'+lx('So liest du den Vergleich')+'</summary><p>'+lx('Jeder Drucker verwendet sein eigenes Profil, passende Materialwerte und die erste Schicht der Vorlage. Auch bei gleicher Schichthöhe können Tempo, Wandstärken, Füllung und Startabläufe abweichen. Farben bleiben erhalten, leere Plätze entfallen. Materialprofile, Pausen, individuelle Prozesswerte und Schichtkurven der offenen Platte werden für die Probe zurückgesetzt.')+'</p>') +
    ('<p>'+lx('Kite verschiebt die Geometrie als Ganzes. Falls nötig, ist eine Drehung um 90° möglich. Volumen und Größe bleiben erhalten. Für einen schnelleren Vergleich kannst du die Prüfung der Auflage ausschalten. Die Zeiten sind Schätzungen. Der größte frei hängende Abschnitt ist ein Hinweis auf fehlende Auflage. Eine vorbereitete 3MF-Kopie enthält das verwendete lokale Druckprofil. Prüfe sie nach dem Öffnen und vor einem echten Druck.')+'</p></details>')
  const d = modal({
    title: lx('Drucker vergleichen'),
    subtitle: lx('Gleiche Geometrie mit passenden Profilen slicen. Deine offene Platte bleibt unverändert.'),
    icon: 'columns-2',
    cls: 'printer-bench',
    width: rows.length === 2 ? 844 : 1140,
    body,
    foot:
      button('csv', 'CSV', 'download', 'ghost') +
      ('<span class="small grow muted clip">'+lx('Schätzwerte · Keine Verbindung zum Gerät')+'</span>') +
      btn('dismiss', lx('Zurück')) +
      button('run', lx('Vergleich starten'), 'play', 'primary'),
    onClose: () => {
      closed = true
      task++
      if (running) api.cancel().catch(() => {})
    },
  })
  const at = (key) => $('[name="' + key + '"]', d)
  const value = (key) => at(key).value
  const run = $('[data-bench=run]', d),
    exportButton = $('[data-bench=csv]', d)
  const report = (msg, error = false) => {
    const area = $('.pc-sum', d)
    area.textContent = msg
    area.classList.toggle('warn', error)
  }
  function render() {
    if (closed) return
    for (const node of $$('.pc-form select,.pc-probe input', d)) node.disabled = busy || saving
    exportButton.disabled = !finished || busy || saving
    run.disabled = saving || !model
    run.innerHTML =
      ic(busy ? 'square' : finished ? 'refresh-cw' : 'play', 16) +
      (busy ? lx('Abbrechen') : finished ? lx('Neu berechnen') : lx('Vergleich starten'))
    const board = $('.pc-columns', d)
    if (!board.children.length)
      board.innerHTML = rows
        .map(
          ({ entry: e, device, name }) =>
            '<section class="pc-candidate"><div class="pc-top">' +
            printerImage(e, '', true, device || null, e.custom?.id) +
            '<div class="pc-ident"><b title="' +
            h(name) +
            '">' +
            h(name) +
            '</b><small title="' +
            h(e.machine) +
            '">' +
            h((name !== e.model ? e.model : e.system || lx('Düse')) + ' · ' + fmt(e.nozzle, 2) + ' mm') +
            '</small></div></div><div class="pc-spec">' +
            h(size(envelope(e))) +
            ' · ' +
            e.cap +
            (e.cap === 1 ? (' '+lx('Platz')) : (' '+lx('Plätze'))) +
            '</div><div class="pc-out"></div></section>'
        )
        .join('')
    rows.forEach((row, i) => {
      const area = $('.pc-out', board.children[i])
      area.innerHTML = resultHTML(rows, row, i, busy || saving)
      const save = $('[data-pc-save]', area)
      if (save) save.onclick = () => savePlate(row)
    })
  }
  function reset() {
    if (busy || saving) return
    for (const row of rows) {
      row.active = false
      row.result = null
      row.error = null
    }
    model = null
    finished = false
    options = null
    const usePlate = source() === 'plate'
    $('.pc-mono', d).hidden = !usePlate
    $('.pc-layer', d).hidden = value('goal') !== 'equal'
    $('.pc-form', d).classList.toggle('with-height', value('goal') === 'equal')
    try {
      if (usePlate) {
        const data = job()
        model = probeSource(
          data.models,
          data.tools.map((t) => t.color),
          at('mono').checked
        )
      } else model = sourceExample(source())
      options = {
        goal: value('goal'),
        layer: +value('layer'),
        material: value('material'),
        support: value('support'),
        rotate: at('rotate').checked,
      }
      $('.pc-box', d).textContent =
        size(model.box) + ' · ' + model.colors.length + (model.colors.length === 1 ? (' '+lx('Farbe')) : (' '+lx('Farben')))
      report(
        options.material === '@stock'
          ? lx('Die Drucker können verschiedene Materialarten vorgeben. Prüfe die verwendeten Materialprofile.')
          : usePlate
            ? lx('Die Probe übernimmt die Geometrie. Eigene Druckeinstellungen und Pausen entfallen.')
            : lx('Die Modelle werden in Originalgröße auf jede Platte gelegt.')
      )
    } catch (error) {
      $('.pc-box', d).textContent = ''
      report(err(error), true)
    }
    render()
  }
  const planFor = (row) => prepareBench(model, row.meta, options, row.entry.custom?.setup?.machine || {})
  async function savePlate(row) {
    if (!row.result || saving || busy) return
    saving = true
    render()
    try {
      const plan = planFor(row),
        title = lx(sampleName[source()])
      const file = await api.export3MF({
        name: title + ' - ' + row.entry.model,
        job: projectFor(plan, title),
      })
      if (file) toast((lx('3MF gespeichert ·')+' ') + file.name)
    } catch (e) {
      if (!closed) report(err(e), true)
    } finally {
      saving = false
      render()
    }
  }
  async function calculate() {
    if (saving || closed) return
    if (busy) {
      task++
      run.disabled = true
      if (running) await api.cancel().catch(() => {})
      return
    }
    reset()
    if (!model) return
    busy = true
    const key = ++task
    try {
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i]
        report((lx('Probeschnitt')+' ') + (i + 1) + ' von ' + rows.length + ' · ' + row.name)
        row.active = true
        render()
        try {
          if (key !== task || closed) return
          const plan = planFor(row)
          running = true
          const proof = at('paths').checked ? await api.study(plan.job) : await api.estimate(plan.job)
          if (key !== task || closed) return
          row.result = benchResult(plan, proof)
          if (options.material === '@stock') row.result.warnings.push((lx('Materialvorgabe ·')+' ') + plan.material)
        } catch (error) {
          if (key !== task || closed) return
          row.error = err(error)
        } finally {
          row.active = false
          running = false
        }
      }
      finished = true
      report(headline(rows), !rows.some((x) => x.result))
    } finally {
      busy = false
      if (!closed) {
        if (key !== task) {
          reset()
          report(lx('Vergleich abgebrochen. Die Platte ist unverändert.'))
        } else render()
      }
    }
  }
  for (const input of $$('.pc-form select,.pc-probe input', d)) input.onchange = reset
  run.onclick = () =>
    calculate().catch((e) => {
      if (!closed) report(err(e), true)
    })
  exportButton.onclick = async () => {
    if (!finished || busy || saving) return
    try {
      const saved = await api.saveFile({ name: 'Kite-Druckervergleich', format: 'csv', data: benchCSV(rows) })
      if (saved) toast(lx('Druckervergleich gespeichert.'))
    } catch (e) {
      report(err(e), true)
    }
  }
  reset()
  return d
}

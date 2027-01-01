import {
  S,
  api,
  $,
  $$,
  field,
  modal,
  confirmFoot,
  numberInput,
  ic,
  fmt,
  h,
  err,
  call,
  use,
  toast,
  opt,
} from './base.mjs'
import { world, bounds, edit, select, process, groupOf } from './document.mjs'
import { lineWidth } from '../core/overhang.mjs'
import {ledgeCSV} from '../core/ledge-log.mjs'
import { scopedComparison } from '../core/ledge-impact.mjs'
import { studyHeight } from '../core/study-height.mjs'
import { suggestedRamp } from '../core/ledges.mjs'
import { PartView } from './part-view.mjs'
import { comparisonTable, describeStudy, runLedgeStudy, ledgePlate, ledgeNames } from './ledge-study.mjs'

const examples = { shelf: 'Probe · Ausleger', flange: 'Probe · Flansch', double: 'Probe · T-Profil' }
const mm = (v, n = 2) => fmt(v, n) + ' mm'
const display = (kind, id) => (kind === 'collar' ? 'Flansch ' + (id + 1) : 'Kante ' + (id + 1))

function selected() {
  const part =
    S.chosen.length === 1 ? S.chosen[0] : S.chosen.length === 0 && S.models.length === 1 ? S.models[0] : null
  if (!part || part.role !== 'part' || groupOf(part).length > 1 || part.points.length > 3600000) return null
  const source = world(part).slice(),
    z = bounds(part).minZ
  for (let k = 2; k < source.length; k += 3) source[k] -= z
  return { name: part.name, slot: part.slot, source }
}
function triangle(plans) {
  if (!plans?.length) return ''
  const p = plans.reduce((a, b) => (a.height > b.height ? a : b))
  const reach = p.height * Math.tan((p.angle * Math.PI) / 180)
  const k = Math.min(105 / reach, 69 / p.height)
  const x = 41 + reach * k,
    y = 19 + p.height * k
  return (
    '<svg viewBox="0 0 289 106" role="img" aria-label="Seitenschnitt der größten Schräge">' +
    '<path d="M25 92V6H' +
    x +
    'V19H41V92Z" fill="#8099bc"/>' +
    '<path d="M41 19H' +
    x +
    'L41 ' +
    y +
    'Z" stroke="var(--accent)" fill="var(--accent)" fill-opacity=".72"/>' +
    '<path d="M' +
    x +
    ' 19V' +
    y +
    'H41" stroke="var(--muted)" stroke-dasharray="3 3" fill="none"/>' +
    '<g font-size="10.7" fill="var(--text)"><text x="159" y="23">Ausladung</text><text x="275" y="23" text-anchor="end">' +
    mm(reach) +
    '</text>' +
    '<text x="159" y="46">Höhe</text><text x="275" y="46" text-anchor="end">' +
    mm(p.height) +
    '</text>' +
    '<text x="159" y="69">Unterkante</text><text x="275" y="69" text-anchor="end">' +
    mm(p.bottom) +
    '</text>' +
    '<text x="159" y="92">Je Schicht</text><text x="275" y="92" text-anchor="end">' +
    mm(p.offset, 3) +
    '</text></g></svg>'
  )
}
function controls({ current, kind, angle, line, layer, first }) {
  const options = [
    ...(current ? [opt('part', 'Auswahl · ' + current.name, kind)] : []),
    ...Object.entries(examples).map(([v, n]) => opt(v, n, kind)),
  ]
  return (
    '<div class="lg-work"><div class="lg-left">' +
    '<div class="lg-scene"><div class="lg-model"></div><div class="lg-tools">' +
    '<div class="lg-views">' +
    ['base', 'full', 'ribs']
      .map(
        (mode) =>
          '<button type="button" class="btn small" data-lg-view="' +
          mode +
          '">' +
          ledgeNames[mode] +
          '</button>'
      )
      .join('') +
    '</div>' +
    '<div class="row"><button type="button" class="ib" data-lg="side" data-tip="Seitenansicht" aria-label="Seitenansicht">' +
    ic('panel-left', 16) +
    '</button>' +
    '<button type="button" class="ib" data-lg="reset" data-tip="Ansicht zurücksetzen" aria-label="Ansicht zurücksetzen">' +
    ic('rotate-ccw', 16) +
    '</button></div></div>' +
    '<div class="lg-legend"></div></div>' +
    '<div class="lg-results"><div class="line"><h3 class="lg-caption">Druckbahnen</h3><select class="lg-range" aria-label="Messbereich für freie Bahnen" hidden><option value="all">Gesamtes Bauteil</option><option value="inside">Schichten der Schräge</option></select>' +
    '<button type="button" class="btn small" data-lg="study">' +
    ic('layers', 15) +
    'Varianten berechnen</button></div>' +
    '<div class="lg-rows"></div><p class="lg-status" role="status"></p></div></div>' +
    '<div class="lg-side"><div class="lg-config">' +
    field('Modell', '<select name="item">' + options.join('') + '</select>') +
    '<div><div class="line"><h3>Unterseiten</h3><span class="lg-count"></span></div><div class="lg-list"></div></div>' +
    '<div><div class="line"><h3>Winkel zur Senkrechten</h3><button data-lg="suggest" type="button" class="btn ghost small">' +
    ic('rotate-ccw', 13) +
    angle +
    '°</button></div>' +
    '<div class="lg-angle"><input type="range" min="20" max="65" step="1" value="' +
    angle +
    '" aria-label="Neigung einstellen">' +
    numberInput('angle', angle, 20, 65, 1, '°', 'aria-label="Winkel zur Senkrechten" required') +
    '</div>' +
    '<div class="lg-sketch"></div><p class="lg-step"></p></div>' +
    '<div class="lg-rib"><div class="lg-fields">' +
    field(
      'Rippenbreite',
      numberInput('thickness', Math.max(1.6, Math.ceil(line * 20) / 10), 0.4, 12, 0.1, 'mm', 'required')
    ) +
    field('Lücke höchstens', numberInput('gap', 7, 1, 40, 0.5, 'mm', 'required')) +
    '</div><p class="lg-gaps"></p></div>' +
    '</div><p class="lg-error" role="alert"></p>' +
    '<details class="lg-notes"><summary>Profil und Grenzen</summary>' +
    '<p>Feste Schichten mit ' +
    mm(layer, 3) +
    ', zuerst ' +
    mm(first, 3) +
    '. Die Außenbahn ist rechnerisch ' +
    mm(line, 3) +
    ' breit. Je größer der Winkel, desto geringer die Überdeckung. Die Anzeige schätzt die Auflage zweier benachbarter Bahnen.</p>' +
    '<p>Die neue Platte enthält nur das gewählte Teil. Objektregeln, Bemalung, Höhenbereiche und Schichtaktionen bleiben auf dem Original. Die Kopie verwendet keine Stützen, kein Raft und keine automatische Konturänderung.</p>' +
    '<p>Die Tabelle zeigt die längsten erkannten Abschnitte mit einseitig fehlender Auflage und mit Auflage an beiden Enden. Bei „Schichten der Schräge“ werden ganze Schichten auf Höhe des Zusatzes mit einer angrenzenden Lage oben und unten ausgewertet. Zeit und Gewicht gelten immer für das gesamte Teil. Bei automatischen Stützen werden Zeit und Verbrauch verglichen. Das Ergebnis ist keine Aussage über Festigkeit oder Durchhang.</p><div class="lg-warnings"></div></details>' +
    '</div></div>'
  )
}
export async function ledges(input) {
  if (S.working) throw Error('Die laufende Berechnung zuerst abschließen.')
  if (S.view !== 'prepare') await call('navigate', 'prepare')
  const current = selected()
  let kind = Object.hasOwn(examples, input) ? input : 'part'
  if (kind === 'part' && !current)
    throw Error(
      'Ein einzelnes, ungruppiertes Bauteil mit bis zu 400.000 Dreiecken oder „Schrägen testen“ wählen.'
    )
  const layerProfile = process(),
    line = lineWidth(layerProfile, S.meta.nozzle)
  const { layer, first, before, adjusted } = studyHeight(S.meta, layerProfile)
  const adjustment = adjusted
    ? 'Erste Schicht für die Kopie auf ' +
      mm(first, 3) +
      ' angepasst. Im Profil sind ' +
      mm(before, 3) +
      ' hinterlegt.'
    : ''
  let suggested = suggestedRamp([], layer, line),
    autoAngle = true
  const config = { current, kind, layer, first, line, angle: suggested }
  const serial = S.serial
  let id = 0,
    timer,
    closed = false,
    loading = true,
    pending = true,
    firstView = true
  let worker,
    view,
    source,
    items = [],
    selectedIds = [],
    mode = 'full',
    results = {},
    rows = {},
    study = null
  let settings,
    name,
    slot,
    skipped = 0,
    reason = ''
  const d = modal({
    title: 'Selbsttragende Schrägen',
    subtitle: adjustment || 'Überhänge ohne abtrennbare Stützen · ' + mm(layer, 3) + ' pro Schicht',
    icon: 'triangle-right',
    cls: 'ledge-dialog',
    width: 1120,
    body: controls(config),
    foot:
      '<div class="lg-foot-note">' +
      ic('info', 16) +
      '<div>Der Zusatz bleibt am Teil. Passung und Freiraum prüfen.</div></div>' +
      '<button class="btn ghost small" type="button" data-lg="csv" disabled>'+ic('download',15)+'CSV</button>'+
      confirmFoot('Auf neue Platte', 'plus'),
    submit: apply,
    onClose() {
      closed = true
      clearTimeout(timer)
      study?.()
      worker?.terminate()
      view?.dispose()
    },
  })
  const el = (q) => $(q, d),
    fieldOf = (n) => el('[name="' + n + '"]')
  const submit = el('[type="submit"]'),
    test = el('[data-lg="study"]'),
    slider = el('input[type=range]')
  view = new PartView(el('.lg-model'))
  function setAngle(value) {
    suggested = value
    el('[data-lg="suggest"]').innerHTML = ic('rotate-ccw', 13) + value + '°'
    if (autoAngle) fieldOf('angle').value = slider.value = settings.angle = value
  }
  function available() {
    return selectedIds.length > 0 && selectedIds.every((id) => items.find((c) => c.id === id)?.ribs)
  }
  function lock() {
    submit.disabled = !!(
      pending ||
      study ||
      reason ||
      mode === 'base' ||
      !results[mode]?.points ||
      rows[mode]?.error
    )
    test.disabled = !study && (pending || !Object.values(results).some((r) => r?.points))
    el('.lg-config').inert = loading || !!study
    el('.lg-config').classList.toggle('lg-waiting', !!study)
    test.innerHTML = study ? ic('square', 13) + 'Abbrechen' : ic('layers', 15) + 'Varianten berechnen'
    for (const b of $$('.lg-views [data-lg-view]', d)) {
      b.disabled = loading || (b.dataset.lgView === 'ribs' && !available())
      b.setAttribute('aria-pressed', String(mode === b.dataset.lgView))
    }
    el('.lg-rib').hidden = !available()
    for (const i of $$('input', el('.lg-rib'))) i.disabled = !available()
  }
  function redraw() {
    if (!source) return
    const p = items.find((c) => selectedIds.includes(c.id))
    const out = p?.out || [1, 0],
      side = [out[1], -out[0], 0]
    const frame = {
      u: [out[0], out[1], 0],
      v: [0, 0, 1],
      n: side,
      eye: [side[0] + out[0] * 0.63, side[1] + out[1] * 0.63, -0.26],
    }
    const add = results[mode]?.addition
    view.set(
      [{ points: source, color: '#809cc4' }, ...(add ? [{ points: add, color: '#51e5c4' }] : [])],
      frame,
      { layer, reset: firstView }
    )
    firstView = false
  }
  function list() {
    el('.lg-count').textContent = items.length ? selectedIds.length + ' von ' + items.length : ''
    el('.lg-list').innerHTML =
      items
        .map(
          (c, i) =>
            '<label><input type="checkbox" data-lg-id="' +
            c.id +
            '" ' +
            (selectedIds.includes(c.id) ? 'checked' : '') +
            '><span>' +
            display(c.kind, i) +
            '</span><small>' +
            mm(c.reach) +
            ' · Z ' +
            mm(c.z) +
            '</small></label>'
        )
        .join('') ||
      '<p>Keine geeignete Unterseite. Wähle eine Probe oder ein Teil mit gerader Kante oder außenliegendem Flansch.</p>'
  }
  function table() {
    const range = el('.lg-range')
    const values = Object.values(rows).filter((r) => r.summary)
    el('[data-lg="csv"]').disabled=!!study||!!pending||!values.length
    range.hidden = !!study || !rows.base?.impact || !values.every((r) => r.impact)
    if (range.hidden) range.value = 'all'
    const local = range.value === 'inside'
    const comparison = scopedComparison(rows, local)
    el('.lg-rows').innerHTML = Object.keys(rows).length ? comparisonTable(results, comparison, mode) : ''
    const row = comparison[mode]
    el('.lg-status').textContent = study
      ? 'Der Vergleich läuft lokal. Es wird kein Druck gestartet.'
      : pending
        ? 'Geometrie prüfen …'
        : describeStudy(row, rows.base, rows.supports) ||
          'Original, Stützen und mögliche Schrägen mit dem gewählten Druckprofil vergleichen.'
    if (!study && row?.impact) {
      const area = local ? row.impact.inside : row.impact.all
      const other = row.impact.outside
      const location = (mark) => 'Schicht ' + mark.layer + ' · Z ' + mm(mark.z, 3)
      if (local && other.longestLoose > 0.02)
        el('.lg-status').textContent +=
          ' Außerhalb bis ' + mm(other.longestLoose) + ' in ' + location(other.critical) + '.'
      else if (area.longestLoose > 0.02)
        el('.lg-status').textContent += ' Kritisch bei ' + location(area.critical) + '.'
      else if (area.longest > 0.02)
        el('.lg-status').textContent += ' Längste Brücke in ' + location(area.bridge) + '.'
    }
    const warnings = [...new Set(Object.values(rows).flatMap((r) => r.warnings || []))]
    el('.lg-warnings').innerHTML = warnings.map((w) => '<p>' + h(w) + '</p>').join('')
  }
  function refresh() {
    lock()
    const geometry = results[mode],
      plans = geometry?.plans || [],
      plan = plans[0]
    const error = reason || (!items.length || pending ? '' : geometry?.error) || ''
    const conditional = mode === 'base' ? 'Originalansicht · Eine Variante für die Kopie wählen.' : null
    const base = '<span><i></i>Original</span>'
    el('.lg-legend').innerHTML = pending
      ? 'Geometrie prüfen …'
      : geometry?.addition
        ? base + '<span><i></i>Zusatz · ' + fmt(geometry.volume / 1000, 2) + ' cm³</span>'
        : base
    el('.lg-error').textContent = error
    el('.lg-error').hidden = !error
    el('.lg-sketch').innerHTML = triangle(plans)
    el('.lg-step').textContent =
      conditional ||
      (plan
        ? fmt(100 * plan.contact, 0) + ' % rechnerische Überdeckung bei ' + mm(layer, 3) + ' Schichthöhe.'
        : '')
    el('.lg-step').classList.toggle('lg-low', !!plan && plan.contact < 0.45)
    const strips = results.ribs?.plans
    el('.lg-gaps').textContent = strips
      ? strips.reduce((s, p) => s + p.ribCount, 0) +
        ' Rippen · größte Lücke ' +
        mm(Math.max(...strips.map((p) => p.space))) +
        '.'
      : results.ribs?.error !== error
        ? results.ribs?.error || ''
        : ''
    if (skipped && items.length) el('.lg-count').title = skipped + ' weitere Flächen ungeeignet'
    table()
    redraw()
  }
  function stop() {
    if (!study) return
    const cancel = study
    study = null
    cancel()
    rows = {}
    refresh()
    el('.lg-status').textContent = 'Vergleich abgebrochen.'
  }
  function error(text) {
    reason = text
    loading = false
    pending = false
    results = {}
    rows = {}
    refresh()
  }
  function configure(start = false) {
    if (closed || study) return
    clearTimeout(timer)
    const ticket = ++id
    pending = true
    results = {}
    rows = {}
    reason = ''
    if (start) {
      source = null
      items = []
      selectedIds = []
      firstView = true
      loading = true
      skipped = 0
      mode = 'full'
      const part = kind === 'part'
      name = part ? current.name : examples[kind]
      slot = part ? current.slot : S.slot || 1
      worker?.terminate()
      view.clear()
      view.draw()
      el('.lg-list').innerHTML = '<p>Unterseiten finden …</p>'
      el('.lg-count').textContent = ''
      worker = new Worker('/ui/ledge-worker.mjs', { type: 'module' })
      worker.onerror = () => {
        if (!closed)
          error('Die Modellanalyse konnte nicht abgeschlossen werden. Bitte ein anderes Modell wählen.')
      }
      worker.onmessage = ({ data }) => {
        if (closed || data.id !== id) return
        if (data.error) {
          error(data.error)
          return
        }
        if (data.items) {
          source = data.source
          items = data.items
          skipped = data.skipped
          selectedIds = items.slice(0, 12).map((m) => m.id)
          autoAngle = true
          setAngle(data.angle)
          list()
          redraw()
          return
        }
        loading = false
        pending = false
        results = data.results
        if (!available() && mode === 'ribs') mode = 'full'
        refresh()
      }
    } else if (!selectedIds.length) {
      error('Eine geeignete Unterseite auswählen.')
      return
    }
    if (!available() && mode === 'ribs') mode = 'full'
    const value = (n) => Number(fieldOf(n).value)
    settings = { layer, line, first, angle: value('angle'), thickness: value('thickness'), gap: value('gap') }
    if (
      !start &&
      (!fieldOf('angle').validity.valid ||
        (available() && ['thickness', 'gap'].some((n) => !fieldOf(n).validity.valid)))
    ) {
      error('Einen gültigen Wert im angezeigten Bereich eingeben.')
      return
    }
    refresh()
    const send = () => {
      if (!closed && ticket === id)
        worker.postMessage({
          id: ticket,
          settings,
          selection: selectedIds,
          ...(start ? (kind === 'part' ? { points: current.source } : { sample: kind }) : {}),
        })
    }
    if (start) send()
    else timer = setTimeout(send, 170)
  }
  function compare() {
    if (study) {
      stop()
      return
    }
    if (test.disabled) return
    rows = {}
    study = runLedgeStudy({
      source,
      results,
      slot,
      name,
      settings,
      onUpdate: (r) => {
        if (!closed) {
          rows = r
          table()
        }
      },
      onFinish: (r) => {
        if (!closed) {
          study = null
          rows = r
          refresh()
        }
      },
    })
    lock()
    table()
  }
  function apply() {
    if (submit.disabled || pending || study || !results[mode]?.points) return false
    if (S.serial !== serial) throw Error('Das Projekt hat sich geändert. Unterseiten neu prüfen.')
    const newPage =
      !(kind !== 'part' && S.showcase && S.plates.length === 1) &&
      !!(S.models.length || S.plate.note || S.plate.events.length || S.plate.tower || S.plate.processProfile)
    if (newPage && S.plates.length >= 96) throw Error('Zuerst eine Druckplatte freigeben.')
    const shape = results[mode]
    const plate = ledgePlate(name + ' · ' + ledgeNames[mode], slot, shape.points, mode, settings)
    plate.note = [
      'Selbsttragende Schrägen · ' + settings.angle + '° zur Senkrechten · ' + mm(layer, 3) + ' Schichthöhe',
      adjustment,
      'Das zusätzliche Material bleibt am Teil. Vor dem Druck Freiraum, Passung und freie Bahnen prüfen.',
      ...shape.plans.map(
        (p) =>
          'Unterkante ' +
          mm(p.bottom) +
          ' · Höhe ' +
          mm(p.height) +
          (p.ribCount ? ' · ' + p.ribCount + ' Rippen · Lücke ' + mm(p.space) : '')
      ),
      describeStudy(rows[mode], rows.base, rows.supports),
    ]
      .filter(Boolean)
      .join('\n')
    edit(
      'Selbsttragende Schrägen',
      () => {
        if (newPage) {
          S.plates.push(plate)
          S.current = S.plates.length - 1
        } else S.plates[S.current] = plate
        select(plate.models, false)
        S.showcase = false
        S.tool = 'select'
      },
      'plates'
    )
    S.renderer.view('focus')
    toast(ledgeNames[mode] + ' auf eigener Platte erstellt.')
    return true
  }
  d.addEventListener('click', (event) => {
    const button = event.target.closest('button')
    if (!button || button.disabled) return
    const { lg, lgView } = button.dataset
    if (lgView) {
      mode = lgView
      refresh()
      return
    }
    if (lg === 'reset' || lg === 'side') {
      view.reset(lg === 'side')
      return
    }
    if(lg==='csv'){
      api.saveFile({name:'Schrägen',format:'csv',data:ledgeCSV(results,rows,settings)}).then(ok=>{if(ok)toast('Vergleich gespeichert.')}).catch(e=>toast(err(e),'error'))
      return
    }
    if (lg === 'study') {
      compare()
      return
    }
    if (lg === 'suggest' && !study) {
      autoAngle = true
      fieldOf('angle').value = slider.value = suggested
      configure()
    }
  })
  el('.lg-list').addEventListener('change', (e) => {
    if (study || !e.target.matches('[data-lg-id]')) return
    if (e.target.checked && selectedIds.length >= 12) {
      e.target.checked = false
      toast('Höchstens zwölf Unterseiten auswählen.', 'warn')
      return
    }
    selectedIds = $$('[data-lg-id]:checked', d).map((c) => Number(c.dataset.lgId))
    el('.lg-count').textContent = selectedIds.length + ' von ' + items.length
    firstView = true
    setAngle(
      suggestedRamp(
        items.filter((i) => selectedIds.includes(i.id)),
        layer,
        line
      )
    )
    configure()
  })
  slider.oninput = () => {
    autoAngle = false
    fieldOf('angle').value = slider.value
    configure()
  }
  fieldOf('angle').oninput = () => {
    autoAngle = false
    slider.value = fieldOf('angle').value
    configure()
  }
  for (const n of ['gap', 'thickness']) fieldOf(n).oninput = () => configure()
  el('.lg-range').onchange = table
  fieldOf('item').onchange = () => {
    kind = fieldOf('item').value
    if (!fieldOf('angle').validity.valid) slider.value = fieldOf('angle').value = suggested
    if (!fieldOf('gap').validity.valid) fieldOf('gap').value = 7
    if (!fieldOf('thickness').validity.valid)
      fieldOf('thickness').value = Math.max(1.6, Math.ceil(line * 20) / 10)
    configure(true)
  }
  configure(true)
  return d
}
export function registerLedges() {
  use({
    ledges,
    openLedges: (v, b) => {
      b?.closest('dialog')?.close()
      return ledges(v)
    },
  })
}

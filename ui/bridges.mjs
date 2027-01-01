import { lx } from './language.mjs'
import {
  S,
  $,
  $$,
  api,
  field,
  modal,
  confirmFoot,
  ic,
  fmt,
  h,
  err,
  call,
  use,
  toast,
  opt,
  time,
} from './base.mjs'
import { newPlate, makeModel, copyProcess, process, arrange, checkPlate, job } from './document.mjs'
import { bridgeExample, bridgeExamples, sampleSettings } from '../core/bridge-example.mjs'
import { bridgeIssue, suggestions, refineAngles, compareBridge, bestBridge } from '../core/bridge-axis.mjs'
import { csv } from '../core/table.mjs'
import { mm, degrees, button, normalPlate, bridgeViews, drawViews, appendPlate } from './bridge-common.mjs'
import { bridgeParts } from './bridge-parts.mjs'
import { bridgeSample, sampleHint } from './bridge-lab.mjs'

const label = (c) => (c.base ? lx('Ausgang ·') + ' ' + degrees(c.angle) : degrees(c.angle))
const number = (x, unit) => (Number.isFinite(x) ? fmt(x, 2) + ' ' + unit : '–')
async function examplePlate(kind) {
  const m = makeModel(await bridgeExample(kind), lx(bridgeExamples[kind]))
  const p = newPlate(lx(bridgeExamples[kind]))
  p.models = [m]
  p.processProfile = copyProcess()
  Object.assign(p.processProfile.settings, sampleSettings())
  if (checkPlate(p).some((x) => x.level === 'block')) arrange(p, { only: [m], rotate: false, gap: 3 })
  return p
}
function note(before, c) {
  const m = c.proof
  return [
    lx('Brückenrichtung ·') + ' ' + degrees(m.angle) + ' · ' + m.planes + (' ' + lx('Brückenschichten')),
    lx('Längste freie Strecke der Brückenfüllung ·') + ' ' + mm(before.peak) + ' → ' + mm(m.peak),
    lx('Ohne beidseitige Auflage ·') + ' ' + mm(before.partial) + ' → ' + mm(m.partial),
    lx('Auf dem Profil berechnet. Schichten, Material, Kühlung und reale Auflage vor dem Druck prüfen.'),
  ].join('\n')
}
function exportRows(cases) {
  return csv([
    [
      lx('Variante'),
      lx('Winkel_Vorgabe_Grad'),
      lx('Richtung_Bahnen_Grad'),
      lx('Anteil_übereinstimmend'),
      lx('Brückenschichten'),
      lx('Freie_Strecken'),
      lx('Beidseitig'),
      lx('Längste_mm'),
      lx('Gewichtetes_Mittel_mm'),
      lx('Ohne_beidseitige_Auflage_mm'),
      lx('Beide_Enden_frei_mm'),
      lx('Summe_ohne_beidseitig_mm'),
      lx('Gesamt_längste_Brücke_mm'),
      lx('Gesamt_frei_mm'),
      lx('Stützbahnen_mm'),
      'Material_g',
      lx('Dauer_s'),
      lx('Empfehlung'),
      lx('Hinweis'),
    ],
    ...cases.map((c) => {
      const p = c.proof
      return [
        label(c),
        c.angle,
        p?.axes[0]?.axis,
        p?.confirmed,
        p?.planes,
        p?.count,
        p?.spans,
        p?.peak,
        p?.mean,
        p?.partial,
        p?.free,
        p?.loss,
        p?.wholeSpan,
        p?.wholeLoose,
        p?.supportLength,
        p?.mass,
        p?.seconds,
        c.best ? lx('Ja') : '',
        lx(c.error || c.check?.issue || c.check?.warning || ''),
      ]
    }),
  ])
}
function table(rows, selected) {
  return rows
    .map((c, index) => {
      const p = c.proof
      const flag =
        c.error || c.check?.issue
          ? lx('Nicht vergleichbar')
          : c.check?.warning
            ? lx('Prüfen')
            : c.best
              ? lx('Empfehlung')
              : c.base
                ? lx('Ausgang')
                : c.check?.better
                  ? lx('Vorteil')
                  : lx('Kein Vorteil')
      return (
        '<button type="button" data-bx-row="' +
        index +
        '" class="bx-row ' +
        (c.best ? 'bx-good' : '') +
        '" aria-pressed="' +
        (c === selected) +
        '"><span>' +
        ic(c.best ? 'check-circle-2' : c.error ? 'alert-triangle' : 'move-diagonal-2', 14) +
        h(degrees(c.angle)) +
        '</span><b>' +
        mm(p?.peak) +
        '</b><span>' +
        mm(p?.partial) +
        '</span><span>' +
        number(p?.mass, 'g') +
        '</span><span>' +
        (p?.seconds ? time(p.seconds) : '–') +
        '</span><small>' +
        flag +
        '</small></button>'
      )
    })
    .join('')
}
export async function bridges(input) {
  if (S.working) return
  if (input === 'parts' || input === 'pair') return bridgeParts(input)
  if (S.view !== 'prepare') await call('navigate', 'prepare')
  const real = S.models.some((m) => m.printable && m.role === 'part')
  const choices = { ...(real ? { plate: lx('Aktive Druckplatte') } : {}), ...bridgeExamples }
  const initial = Object.hasOwn(choices, input) ? input : real && !S.showcase ? 'plate' : 'corner'
  const serial = S.serial,
    origin = S.plate.id
  let busy = false,
    cancelled = false,
    running = false,
    board = null,
    cases = [],
    current = null,
    base = null,
    observer,
    finished = false,
    index = 0,
    best = null,
    refined = false,
    extra = false,
    saving = false
  const forms =
    '<div class="bx-controls">' +
    field(
      lx('Modell'),
      '<select name="item">' +
        Object.entries(choices)
          .map(([v, n]) => opt(v, lx(n), initial))
          .join('') +
        '</select>'
    ) +
    field(
      lx('Eigener Winkel · optional'),
      '<input type="number" placeholder="1 – 180°" name="manual" min="1" max="180" step="1">'
    ) +
    ('<label class="bx-no"><input type="checkbox" name="bare"> ' +
      lx('Kopie ohne Stützen prüfen') +
      '</label>') +
    button('run', lx('Richtungen prüfen'), 'play', 'primary') +
    '</div>'
  const d = modal({
    title: lx('Brücken optimieren'),
    subtitle: lx(
      'Gleiche Geometrie, andere Richtung der Brückenfüllung. Jeder Vergleich berechnet neue Druckbahnen.'
    ),
    icon: 'move-diagonal-2',
    width: 1010,
    cls: 'bx-dialog',
    body:
      forms +
      '<div class="bx-status" role="status" aria-live="polite"></div>' +
      bridgeViews() +
      ('<div class="bx-table"><div class="bx-row bx-label"><span>' +
        lx('Vorgabe') +
        '</span><span>' +
        lx('Längste') +
        '</span><span>' +
        lx('Auflage unklar') +
        '</span><span>' +
        lx('Gewicht') +
        '</span><span>' +
        lx('Dauer') +
        '</span><span>' +
        lx('Bewertung') +
        '</span></div><div class="bx-list"></div></div>') +
      ('<p class="bx-insight"></p><details class="bx-help"><summary>' +
        lx('Wie liest man die Werte?') +
        '</summary><p>' +
        lx(
          'Die Grafik zeigt einen Ausschnitt der freien Brückenfüllung von oben. Helle Bahnen markieren die längste freie Strecke im Ausschnitt. Bei vielen Bahnen ist die Zeichnung ausgedünnt. Die angegebenen Höchstwerte gelten für die gesamte Platte. Die Richtung der meisten Bahnen wird zur X-Achse angegeben. Eine Vorgabe von 180° entspricht der X-Richtung. Automatisch kann je nach Öffnung verschiedene Richtungen verwenden.'
        ) +
        '</p><p>' +
        lx(
          '„Auflage unklar“ zeigt die längste Strecke ohne erkennbaren Halt an beiden Enden. Kite prüft ein Raster der schon abgelegten Schichten. Benachbarte Linien derselben Schicht, Durchhang, Lüfter und Materialverhalten sind nicht abgebildet. Prüfe jede Variante in der Schichtvorschau und zunächst an einer kleinen Probe.'
        ) +
        '</p></details>'),
    foot:
      button('parts', lx('Bauteile einzeln'), 'layers', 'ghost') +
      button('sample', lx('Brückenprobe'), 'ruler', 'ghost') +
      button('csv', 'CSV', 'download', 'ghost') +
      button('fine', lx('Feinsuche'), 'scan-line', 'soft') +
      '<span class="grow"></span>' +
      confirmFoot(lx('Auf neue Platte'), 'copy-plus'),
    submit: () => apply(),
    onClose: () => {
      cancelled = true
      observer?.disconnect()
      if (running) api.cancel().catch(() => {})
    },
  })
  const el = (q) => $(q, d),
    at = (k) => el('[name="' + k + '"]')
  const item = at('item'),
    manual = at('manual'),
    bare = at('bare'),
    planes = at('plane')
  const run = el('[data-bx=run]'),
    save = el('[data-bx=csv]'),
    more = el('[data-bx=fine]'),
    submit = el('[type=submit]')
  const alive = () => !cancelled && d.open
  const valid = () => S.serial === serial && S.plate.id === origin
  function status(message, error = false) {
    el('.bx-status').textContent = lx(message)
    el('.bx-status').classList.toggle('is-error', error)
  }
  function lock() {
    const example = item.value !== 'plate'
    for (const node of [manual, item]) node.disabled = busy || saving
    bare.disabled = example || busy || saving
    el('[data-bx=parts]').disabled = el('[data-bx=sample]').disabled = busy || saving
    run.disabled = saving || (cancelled && busy)
    run.classList.toggle('primary', !busy)
    run.innerHTML = busy
      ? ic('square', 14) + (cancelled ? lx('Abbrechen…') : lx('Abbrechen'))
      : ic('play', 15) + lx('Richtungen prüfen')
    more.disabled = busy || saving || refined || !finished || !base?.count
    more.innerHTML = ic('scan-line', 14) + (refined ? lx('Feinsuche abgeschlossen') : lx('Feinsuche'))
    more.title = lx('Bis zu sechs zusätzliche Richtungen berechnen. Die bisherigen Werte bleiben erhalten.')
    save.disabled = busy || saving || !finished || !base?.count
    submit.disabled =
      busy ||
      saving ||
      !finished ||
      !current?.proof ||
      !!current.check?.issue ||
      !!current.check?.warning ||
      (!example && !extra && (current.base || !current.check?.better))
  }
  function plot() {
    const a = base?.important || [],
      b = current?.proof?.important || []
    const before = a[index],
      after = before ? b.find((m) => m.layer === before.layer && Math.abs(m.z - before.z) < 0.01) : null
    drawViews(el, before, after, cases[0], current)
  }
  function display() {
    const list = el('.bx-list'),
      oldTop = list.scrollTop
    list.innerHTML = table(cases, current)
    const active = el('[data-bx-row][aria-pressed=true]')
    list.scrollTop = oldTop
    if (active) {
      if (active.offsetTop < list.scrollTop) list.scrollTop = active.offsetTop
      else if (active.offsetTop + active.offsetHeight > list.scrollTop + list.clientHeight)
        list.scrollTop = active.offsetTop + active.offsetHeight - list.clientHeight
    }
    for (const b of $$('[data-bx-row]', d))
      b.onclick = () => {
        current = cases[+b.dataset.bxRow]
        display()
        el('[data-bx-row="' + b.dataset.bxRow + '"]')?.focus({ preventScroll: true })
      }
    const msg = current?.error || current?.check?.issue || current?.check?.warning
    const p = current?.proof
    let text = ''
    if (msg) text = lx(msg)
    else if (p) {
      if (current.check?.better && current.check.delta > 0.02)
        text = lx('Die längste freie Strecke sinkt um') + ' ' + mm(current.check.delta) + '. '
      if (current.check?.better && current.check.delta <= 0.02)
        text = lx('Weniger Brückenfüllung mit unklarer Auflage.') + ' '
      const shorter = cases
        .filter(
          (x) =>
            x.proof &&
            x.proof.peak < p.peak - 0.1 &&
            x.proof.partial > p.partial + 0.1 &&
            !x.base &&
            !x.check?.issue
        )
        .sort((a, b) => a.proof.peak - b.proof.peak)[0]
      if (current.best && shorter)
        text +=
          lx('Bei') +
          ' ' +
          degrees(shorter.angle) +
          (' ' + lx('wäre die Spannweite kürzer, aber auf bis zu') + ' ') +
          mm(shorter.proof.partial) +
          (' ' + lx('fehlt die beidseitige Auflage.') + ' ')
      else {
        text += !p.loss
          ? lx('Alle gemessenen Strecken haben an beiden Enden Auflage.') + ' '
          : lx('Unklare Auflage auf insgesamt') + ' ' + mm(p.loss) + '. '
        text += lx('Mittlere Spannweite nach Fläche') + ' ' + mm(p.mean) + '. '
      }
      if (p.support === '1') text += lx('Stützen sind im Profil eingeschaltet.') + ' '
      if (extra) text += lx('Die Kopie hat keine Stützen.') + ' '
      if (p.searched && p.searched < p.planes)
        text +=
          lx('Richtungssuche auf') +
          ' ' +
          p.searched +
          (' ' + lx('von') + ' ') +
          p.planes +
          (' ' + lx('Brückenschichten.') + ' ')
    }
    el('.bx-insight').textContent = text + (!msg && p ? sampleHint(board, p) : '')
    el('.bx-insight').classList.toggle('is-error', !!msg)
    plot()
    lock()
  }
  function reset() {
    finished = false
    current = base = board = best = null
    refined = false
    cases = []
    index = 0
    planes.hidden = true
    extra = false
    const example = item.value !== 'plate'
    bare.checked = example
    status(
      example
        ? lx('Die Probe ist 55 × 42 mm groß. Sie wird ohne Stützen auf einer Kopie berechnet.')
        : lx('Kite prüft die aktive Platte mit deinem Prozess. Deine Originalplatte bleibt erhalten.')
    )
    display()
  }
  async function calculate(data, scan) {
    running = true
    try {
      const proof = await api.study({ ...data, bridgeStudy: { scan } })
      if (!proof.bridge) throw Error(lx('Keine Daten zur Brückenrichtung erhalten.'))
      return { ...proof.bridge, used: proof.stats.used }
    } finally {
      running = false
    }
  }
  async function study() {
    if (busy || saving) return
    if (!manual.reportValidity()) return
    const own = manual.value === '' ? null : manual.valueAsNumber
    if (own != null && (!Number.isInteger(own) || own < 1 || own > 180)) return
    if (!valid()) {
      status(lx('Die Platte wurde verändert. Vergleich erneut öffnen.'), true)
      return
    }
    const without = bare.checked
    cancelled = false
    busy = true
    reset()
    bare.checked = without
    status(lx('Druckbahnen der Ausgangslage berechnen…'))
    try {
      const example = item.value !== 'plate'
      board = example ? await examplePlate(item.value) : normalPlate()
      if (!alive()) return
      if (without && !example) {
        extra = String(process(board).enable_support) === '1'
        board.processProfile.settings.enable_support = '0'
      }
      const blocked = checkPlate(board).find((x) => x.level === 'block')
      if (blocked) throw Error(blocked.text)
      const source = job(board)
      base = await calculate(source, true)
      if (!alive()) return
      const issue = bridgeIssue(base)
      current = { base: true, angle: base.angle, proof: base, check: { issue } }
      cases.push(current)
      planes.innerHTML = base.important
        .map((m, i) => opt(String(i), lx('Schicht') + ' ' + (m.layer + 1) + ' · ' + mm(m.z), '0'))
        .join('')
      planes.hidden = base.important.length < 2
      display()
      if (issue) {
        status(issue, true)
        return
      }
      const axes = suggestions(base, { base: base.angle, count: 4 })
      if (own && own !== base.angle && !axes.includes(own)) axes.unshift(own)
      await evaluate(source, axes)
    } catch (error) {
      if (alive()) status(err(error), true)
    } finally {
      busy = false
      if (d.open) {
        if (cancelled) {
          reset()
          status(lx('Vergleich abgebrochen. Die Platte bleibt unverändert.'))
        }
        display()
      }
    }
  }
  async function evaluate(source, axes) {
    for (const [i, angle] of axes.entries()) {
      if (!alive()) return
      status(
        lx('Variante') +
          ' ' +
          (i + 1) +
          (' ' + lx('von') + ' ') +
          axes.length +
          ' · ' +
          degrees(angle) +
          (' ' + lx('berechnen…'))
      )
      const row = { angle }
      try {
        row.proof = await calculate(
          { ...source, settings: { ...source.settings, bridge_angle: String(angle) } },
          false
        )
        row.check = compareBridge(base, row.proof, angle)
      } catch (error) {
        row.error = err(error)
      }
      if (!alive()) return
      cases.push(row)
      current = row
      display()
    }
    for (const row of cases) delete row.best
    best = bestBridge(
      base,
      cases.slice(1).filter((c) => c.proof)
    )
    if (best) best.best = true
    current = best || cases[0]
    finished = true
    if (best)
      status(
        lx('Empfehlung ·') +
          ' ' +
          degrees(best.angle) +
          (' ' + lx('· Längste freie Strecke') + ' ') +
          mm(base.peak) +
          ' → ' +
          mm(best.proof.peak) +
          lx('. Vor dem Druck prüfen.')
      )
    else if (!axes.length)
      status(lx('Die Richtungssuche fand keinen klaren Vorteil. Du kannst einen eigenen Winkel testen.'))
    else if (cases.slice(1).every((r) => r.error || r.check?.issue))
      status(lx('Keine verlässlich vergleichbare Variante. Öffne eine Zeile für den Grund.'), true)
    else
      status(
        lx(
          'Die Ausgangslage bleibt ausgewählt. Keine geprüfte Richtung verbessert die Messwerte ausreichend.'
        )
      )
  }
  async function refine() {
    if (busy || saving || refined || !finished || !valid()) return
    const axes = refineAngles(base, cases)
    if (!axes.length) return
    cancelled = false
    busy = true
    const keep = cases.length,
      last = current
    lock()
    try {
      await evaluate(job(board), axes)
      if (alive()) refined = true
    } catch (error) {
      if (alive()) status(err(error), true)
    } finally {
      busy = false
      if (d.open) {
        if (cancelled) {
          cases.length = keep
          current = last
          cancelled = false
          status(lx('Feinsuche abgebrochen. Die erste Auswertung bleibt erhalten.'))
        }
        display()
      }
    }
  }
  function apply() {
    if (submit.disabled || !board || !current?.proof || !valid()) return false
    if (S.plates.length >= 96) throw Error(lx('Zuerst eine Druckplatte freigeben.'))
    const p = board
    if (!current.base) p.processProfile.settings.bridge_angle = String(current.angle)
    p.name = (p.name.slice(0, 55) + ' · ' + degrees(current.angle)).slice(0, 80)
    p.note = [p.note, note(base, current)].filter(Boolean).join('\n')
    return appendPlate(p)
  }
  observer = new ResizeObserver(() => {
    if (d.open) plot()
  })
  observer.observe(el('.bx-both'))
  planes.onchange = () => {
    index = +planes.value || 0
    plot()
  }
  el('[data-bx=sample]').onclick = () =>
    bridgeSample({
      proof: current?.proof,
      onDone: () => d.close(),
      refresh: () => {
        if (d.open) display()
      },
    })
  el('[data-bx=parts]').onclick = () => {
    d.close()
    void bridgeParts(item.value === 'plate' ? 'parts' : 'pair')
  }
  item.onchange = reset
  bare.onchange = () => {
    const v = bare.checked
    reset()
    bare.checked = v
  }
  manual.oninput = () => {
    if (!busy && finished) {
      const v = bare.checked
      reset()
      bare.checked = v
    }
  }
  run.onclick = () => {
    if (!busy) return study()
    cancelled = true
    status(lx('Vergleich wird beendet…'))
    lock()
    if (running) api.cancel().catch(() => {})
  }
  more.onclick = refine
  save.onclick = async () => {
    if (save.disabled) return
    saving = true
    lock()
    try {
      const file = await api.saveFile({ name: 'Kite-Bruecken', format: 'csv', data: exportRows(cases) })
      if (file) toast(lx('Brückenvergleich gespeichert.'))
    } catch (error) {
      toast(err(error), 'error')
    } finally {
      saving = false
      lock()
    }
  }
  reset()
  if (initial !== 'plate') void study()
  return d
}
export function registerBridges() {
  use({
    bridges,
    bridgeSample: () => bridgeSample(),
    openBridges: (v, b) => {
      b?.closest('dialog')?.close()
      return bridges(v)
    },
  })
}

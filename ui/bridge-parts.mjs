import { lx } from './language.mjs'
import { bridgeSample, sampleHint } from './bridge-lab.mjs'
// Compare different bridge directions simultaneously. The source plate is
// snapshotted. A copy is available only for the last measured combination.
import { S, $, $$, api, field, modal, confirmFoot, ic, fmt, h, err, call, toast, opt, time } from './base.mjs'
import { newPlate, makeModel, copyProcess, checkPlate, job, bed, arrange } from './document.mjs'
import { bridgePair, sampleSettings, pairName } from '../core/bridge-example.mjs'
import { planPartAngles, verifyCombination, withPartAngles } from '../core/bridge-parts.mjs'
import { csv } from '../core/table.mjs'
import { mm, degrees, button, normalPlate, bridgeViews, drawViews, appendPlate } from './bridge-common.mjs'

async function twinPlate() {
  const e = bed()
  const models = await bridgePair(e.cx, e.cy)
  const p = newPlate(lx(pairName))
  p.models = models.map((m) => makeModel(m.points, lx(m.name), { placed: true }))
  p.processProfile = copyProcess()
  Object.assign(p.processProfile.settings, sampleSettings())
  if (checkPlate(p).some((x) => x.level === 'block')) arrange(p, { only: p.models, rotate: false, gap: 6 })
  return p
}
const delta = (a, b) => (a == null ? '–' : mm(a) + (b == null || a === b ? '' : ' → ' + mm(b)))
const marks = {
  start: 'Ausgangslage',
  compare: 'Richtungen je Bauteil',
  fine: 'Feinsuche',
  verify: 'Gesamte Platte mit allen Winkeln',
}
const which = (p) => (p.angle === 0 ? 'Auto' : degrees(p.angle))
const rowsCSV = (board, result) => {
  const models = board.models.filter((m) => m.printable)
  const lines = [
    [
      lx('Teil'),
      lx('Objekt'),
      'Phase',
      lx('Vorgabe_Grad'),
      lx('Hauptrichtung_Grad'),
      lx('Vorgabe_Anteil'),
      lx('Brückenbahnen'),
      lx('Beidseitig'),
      lx('Längste_mm'),
      lx('Auflage_unklar_mm'),
      lx('Summe_unklar_mm'),
      lx('Schichten_Platte'),
      lx('Platte_g'),
      lx('Platte_s'),
      lx('Globale_Vorgabe_Grad'),
      lx('Hinweis'),
    ],
  ]
  const add = (i, phase, angle, p, reason) =>
    lines.push([
      i + 1,
      models[i].name,
      phase,
      angle,
      p?.axes[0]?.axis,
      p?.confirmed,
      p?.count,
      p?.spans,
      p?.peak,
      p?.partial,
      p?.loss,
      p?.layerCount,
      p?.mass,
      p?.seconds,
      result.base.whole.angle,
      lx(reason),
    ])
  for (const row of result.rows) {
    const i = row.i
    for (const c of row.trials)
      add(
        i,
        c.base ? lx('Ausgang') : lx('Suche'),
        c.angle,
        c.proof,
        c.error ||
          c.check?.issue ||
          c.check?.warning ||
          (c.base ? row.issue : c.check?.better ? lx('Lokal verbessert') : '')
      )
    if (result.proof)
      add(
        i,
        lx('Gesamtprüfung'),
        result.angles[i] ?? row.base.angle,
        result.proof.parts[i],
        result.verified ? (result.angles[i] === null ? lx('Unverändert') : lx('Geprüft')) : result.reason
      )
  }
  return csv(lines)
}
export async function bridgeParts(input = 'parts') {
  if (S.working) return
  if (S.view !== 'prepare') await call('navigate', 'prepare')
  const real = S.models.filter((m) => m.printable).length >= 2
  const active = input !== 'pair' && real && !S.showcase
  const origin = S.plate.id,
    serial = S.serial
  let busy = false,
    saving = false,
    cancelled = false,
    running = false,
    observer,
    board,
    source,
    result,
    index = 0,
    dirty = false
  const d = modal({
    title: lx('Brücken je Bauteil'),
    subtitle: lx(
      'Kite testet die Winkel für jedes Bauteil einzeln. Anschließend prüft es die Druckbahnen der gesamten Platte.'
    ),
    icon: 'layers',
    width: 1040,
    cls: 'bx-dialog bp-dialog',
    body:
      '<div class="bx-controls bp-controls">' +
      field(
        lx('Druckplatte'),
        '<select name="item">' +
          (real ? opt('plate', lx('Aktive Druckplatte'), active ? 'plate' : 'pair') : '') +
          opt('pair', lx(pairName) + (' ' + lx('· Probe')), active ? 'plate' : 'pair') +
          '</select>'
      ) +
      ('<label class="bx-no"><input type="checkbox" name="fine"> ' + lx('Feinsuche') + '</label>') +
      '<span class="bp-count"></span>' +
      button('run', lx('Bauteile prüfen'), 'play', 'primary') +
      '</div>' +
      '<div class="bx-status" role="status" aria-live="polite"></div>' +
      bridgeViews() +
      ('<div class="bx-table"><div class="bx-row bx-label"><span>' +
        lx('Bauteil anzeigen') +
        '</span><span>' +
        lx('Bisher') +
        '</span><span>' +
        lx('Neu in °') +
        '</span><span>' +
        lx('Längste Strecke') +
        '</span><span>' +
        lx('Auflage unklar') +
        '</span><span>' +
        lx('Ergebnis') +
        '</span></div><div class="bx-list"></div></div>') +
      ('<p class="bx-insight"></p><details class="bx-help"><summary>' +
        lx('Wie prüfe ich eine eigene Kombination?') +
        '</summary><p>' +
        lx(
          'Klicke auf einen Bauteilnamen, um die freien Bahnen und die Auflage für dieses Teil zu sehen. Ein leeres Winkelfeld erhält die bisherige Einstellung. 0 bedeutet Automatik, 180° entspricht der X-Richtung. Du kannst einen Wert ändern oder löschen und alle Winkel zusammen prüfen. Eine Änderung wird nur bei gemessenem Vorteil und bestandener Gesamtprüfung auf eine neue Platte übernommen.'
        ) +
        '</p><p>' +
        lx(
          'Die Prüfung benötigt 2 bis 12 getrennte, ungruppierte Bauteile mit Abstand zwischen ihren Umrissrechtecken. Hilfskörper und Winkelvorgaben in einzelnen Höhenbereichen werden hier nicht aufgelöst. Die Auflage wird aus einem Raster vorheriger Schichten geschätzt. Prüfe Material, Lüftung und Durchhang an einem Probedruck.'
        ) +
        '</p></details>'),
    foot:
      button('single', lx('Gesamte Platte'), 'move-diagonal-2', 'ghost') +
      button('sample', lx('Brückenprobe'), 'ruler', 'ghost') +
      button('csv', 'CSV', 'download', 'ghost') +
      button('verify', lx('Winkel prüfen'), 'scan-line', 'soft') +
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
    at = (k) => el('[data-bx="' + k + '"]'),
    run = at('run'),
    save = at('csv'),
    verify = at('verify'),
    submit = el('[type=submit]'),
    kind = el('[name=item]'),
    fine = el('[name=fine]'),
    list = el('.bx-list'),
    planes = el('[name=plane]')
  const valid = () => S.serial === serial && S.plate.id === origin
  const alive = () => !cancelled && d.open && valid()
  const editors = () => $$('[data-angle]', list)
  function status(msg, error = false) {
    el('.bx-status').textContent = lx(msg)
    el('.bx-status').classList.toggle('is-error', error)
  }
  function lock() {
    kind.disabled = fine.disabled = at('single').disabled = at('sample').disabled = busy || saving
    run.disabled = saving || (busy && cancelled)
    run.classList.toggle('primary', !busy)
    run.innerHTML = busy
      ? ic('square', 14) + (cancelled ? lx('Abbrechen…') : lx('Abbrechen'))
      : ic('play', 15) + lx('Bauteile prüfen')
    verify.disabled = busy || saving || !result || !dirty
    submit.disabled = busy || saving || dirty || !result?.verified
    save.disabled = busy || saving || dirty || !result
    for (const node of editors()) node.disabled = busy || saving || !!result.rows[+node.dataset.angle].issue
  }
  function plot() {
    const row = result?.rows[index],
      a = row?.base,
      b = !dirty && result?.proof?.parts[index]
    const before = a?.important[+planes.value || 0]
    const after = before
      ? b?.important?.find((m) => m.layer === before.layer && Math.abs(m.z - before.z) < 0.01)
      : null
    const initial = row?.trials[0],
      last = b
        ? result.angles[index] === null && result.verified
          ? initial
          : { proof: b, angle: b.angle }
        : null
    drawViews(el, before, after, initial, last)
  }
  function focus(i) {
    index = i
    for (const b of $$('[data-part]', list)) b.setAttribute('aria-pressed', String(+b.dataset.part === index))
    const row = result?.rows[i]
    const items = row?.base.important || []
    planes.innerHTML = items
      .map((m, k) => opt(String(k), lx('Schicht') + ' ' + (m.layer + 1) + ' · ' + mm(m.z), '0'))
      .join('')
    planes.hidden = items.length < 2
    plot()
    const info = el('.bx-insight')
    if (!row) {
      info.textContent = lx(
        'Eigene Winkel für getrennte Teile. Der globale Winkel bleibt erhalten. Die Feinsuche berechnet bis zu sechs weitere Varianten.'
      )
      return
    }
    const n = source.models[i].name
    const trials = row.trials.slice(1),
      failed = trials.filter((t) => t.error).length
    info.textContent =
      n +
      ' · ' +
      (lx(row.issue) ||
        trials.length +
          (' ' + lx('geprüfte Richtungen')) +
          (failed ? ' · ' + failed + ' ' + lx('fehlgeschlagen') : '')) +
      ' · ' +
      (dirty
        ? lx('Geänderte Winkel erneut prüfen.')
        : result.proof
          ? lx('Gewicht der ganzen Platte') +
            ' ' +
            fmt(result.proof.whole.mass, 2) +
            ' g · ' +
            time(result.proof.whole.seconds) +
            (' ' + lx('· Winkel leeren, um ein Teil auszunehmen.'))
          : lx('Ein leeres Feld behält den bisherigen Wert.'))
    if (!dirty) info.textContent += sampleHint(board, result?.proof?.parts[index] || row?.base)
  }
  function reset() {
    result = source = board = null
    dirty = false
    list.innerHTML = ''
    focus(0)
    lock()
    el('.bp-count').textContent = fine.checked ? lx('Bis zu 12 Berechnungen') : lx('Bis zu 6 Berechnungen')
    status(
      kind.value === 'pair'
        ? lx('Zwei gleiche Kanäle, einer um 90° gedreht. Beide bleiben auf einer Platte.')
        : lx('Die Vergleichskopie übernimmt Stützen, Filamente und Ausrichtung der aktiven Platte.')
    )
  }
  function report() {
    const n = result.angles.filter((a) => a !== null).length,
      p = result.proof
    el('.bp-count').textContent = result.calls + (' ' + lx('Berechnungen'))
    status(
      result.verified
        ? n +
            (' ' + lx('von') + ' ') +
            result.rows.length +
            (' ' + lx('angepasst · Längste Brücke der Platte') + ' ') +
            delta(result.base.whole.peak, p.whole.peak) +
            (' ' + lx('· Gesamtprüfung bestanden.'))
        : result.reason,
      !!result.reason && n > 0
    )
    list.innerHTML = result.rows
      .map((row) => {
        const i = row.i,
          m = source.models[i],
          v = result.angles[i],
          b = row.base,
          q = p?.parts[i]
        const label = row.issue
          ? lx('Ausgelassen')
          : v === null
            ? lx('Unverändert')
            : result.verified
              ? lx('Geprüft')
              : lx('Prüfen')
        const name = i + 1 + ' · ' + m.name
        return (
          '<div class="bx-row bp-part"><button type="button" class="bp-name" data-part="' +
          i +
          '" title="' +
          h(name) +
          '">' +
          h(name) +
          '</button><span>' +
          h(which(b)) +
          '</span><input type="number" step="1" min="0" max="180" data-angle="' +
          i +
          '" placeholder="–" value="' +
          (v ?? '') +
          '" aria-label="' +
          lx('Winkel für') +
          ' ' +
          h(name) +
          '"><span data-mm="peak">' +
          delta(b.peak, q?.peak) +
          '</span><span data-mm="partial">' +
          delta(b.partial, q?.partial) +
          '</span><small>' +
          label +
          '</small></div>'
        )
      })
      .join('')
    for (const button of $$('[data-part]', list)) button.onclick = () => focus(+button.dataset.part)
    for (const node of editors())
      node.oninput = () => {
        if (!dirty) {
          dirty = true
          for (const row of $$('.bp-part', list)) {
            const b = result.rows[+$('[data-angle]', row).dataset.angle].base
            for (const metric of $$('[data-mm]', row)) metric.textContent = mm(b[metric.dataset.mm])
            $('small', row).textContent = lx('Offen')
          }
        }
        focus(+node.dataset.angle)
        status(lx('Mit „Winkel prüfen“ berechnest du die gemeinsamen Bahnen für deine Änderungen.'))
        lock()
      }
    focus(index)
    lock()
  }
  async function measure(data, opts) {
    running = true
    try {
      const proof = await api.study({ ...data, bridgeParts: opts })
      if (!proof.bridgeParts) throw Error(lx('Keine Daten für die einzelnen Bauteile erhalten.'))
      for (const p of proof.bridgeParts.parts) p.used = proof.stats.used
      return proof.bridgeParts
    } finally {
      running = false
    }
  }
  function progress({ phase, step, total, calls }) {
    el('.bp-count').textContent = lx('Berechnung') + ' ' + calls
    status(
      lx(marks[phase]) +
        (total > 1 ? ' · ' + step + (' ' + lx('von') + ' ') + total : '') +
        (' ' + lx('berechnen…'))
    )
  }
  async function study(again = false) {
    if (busy || saving) return
    if (!valid()) {
      status(lx('Die Platte wurde verändert. Vergleich erneut öffnen.'), true)
      return
    }
    let requested
    if (again) {
      if (!dirty || !result) return
      if (editors().some((n) => !n.reportValidity())) return
      requested = editors().map((n) => (n.value === '' ? null : n.valueAsNumber))
      if (requested.every((x) => x === null)) {
        status(lx('Alle Teile behalten ihre Vorgabe. Trage mindestens einen Winkel ein.'))
        return
      }
    } else reset()
    busy = true
    cancelled = false
    lock()
    try {
      if (again) {
        const trial = withPartAngles(source, requested)
        progress({ phase: 'verify', calls: result.calls + 1 })
        const proof = await measure(trial, { scan: false, draw: true })
        if (!alive()) return
        const reason = verifyCombination(result.base, proof, requested)
        result = { ...result, angles: requested, calls: result.calls + 1, verified: !reason, proof, reason }
        dirty = false
      } else {
        board = kind.value === 'pair' ? await twinPlate() : normalPlate()
        if (!alive()) return
        const blocked = checkPlate(board).find((x) => x.level === 'block')
        if (blocked) throw Error(blocked.text)
        source = job(board)
        const out = await planPartAngles(source, measure, { fine: fine.checked, progress, alive })
        if (!alive()) return
        result = out
        index = Math.max(
          0,
          result.angles.findIndex((x) => x !== null)
        )
      }
      report()
    } catch (e) {
      if (alive()) status(err(e), true)
    } finally {
      busy = false
      if (d.open) {
        if (cancelled) {
          if (!again) reset()
          status(lx('Abgebrochen. Die ursprüngliche Platte bleibt unverändert.'))
        }
        if (!valid()) status(lx('Platte geändert. Den Vergleich bitte erneut öffnen.'), true)
        lock()
      }
    }
  }
  function apply() {
    if (submit.disabled || !result?.verified || dirty || !valid()) return false
    if (S.plates.length >= 96) throw Error(lx('Zuerst eine Druckplatte freigeben.'))
    const checked = verifyCombination(result.base, result.proof, result.angles)
    if (checked) throw Error(checked)
    const models = board.models.filter((m) => m.printable)
    if (models.length !== result.angles.length)
      throw Error(lx('Die Zuordnung der Bauteile ist nicht mehr aktuell.'))
    const note = []
    for (const [i, angle] of result.angles.entries()) {
      if (angle === null) continue
      models[i].settings = { ...models[i].settings, bridge_angle: String(angle) }
      note.push(
        i +
          1 +
          ' · ' +
          models[i].name +
          ' · ' +
          degrees(angle) +
          ' · ' +
          delta(result.base.parts[i].peak, result.proof.parts[i].peak)
      )
    }
    board.name = board.name.slice(0, 51) + (' ' + lx('· Brücken je Bauteil'))
    board.note = [
      board.note,
      ...note,
      lx('Gemeinsame Druckbahnen berechnet. Vor dem Druck Schichten und Auflage prüfen.'),
    ]
      .filter(Boolean)
      .join('\n')
    return appendPlate(board)
  }
  observer = new ResizeObserver(() => {
    if (d.open) plot()
  })
  observer.observe(el('.bx-both'))
  planes.onchange = plot
  fine.onchange = kind.onchange = reset
  run.onclick = () => {
    if (!busy) return study()
    cancelled = true
    lock()
    status(lx('Vergleich wird beendet…'))
    if (running) api.cancel().catch(() => {})
  }
  verify.onclick = () => study(true)
  at('sample').onclick = () =>
    bridgeSample({
      proof: dirty ? null : result?.proof?.parts[index] || result?.rows[index]?.base,
      onDone: () => d.close(),
      refresh: () => {
        if (d.open) focus(index)
      },
    })
  at('single').onclick = () => {
    d.close()
    void call('bridges', kind.value === 'pair' ? 'corner' : 'plate')
  }
  save.onclick = async () => {
    if (save.disabled) return
    saving = true
    lock()
    try {
      const file = await api.saveFile({
        name: 'Kite-Bruecken-Bauteile',
        format: 'csv',
        data: rowsCSV(board, result),
      })
      if (file) toast(lx('Vergleich der Bauteile gespeichert.'))
    } catch (e) {
      toast(err(e), 'error')
    } finally {
      saving = false
      lock()
    }
  }
  reset()
  if (!active) void study()
  return d
}

import {
  S,
  $,
  $$,
  api,
  h,
  uid,
  ic,
  btn,
  opt,
  field,
  numberInput,
  modal,
  shortMat,
  shortProcess,
  fmt,
  date,
  time,
  toast,
  err,
  ask,
  call,
  saveSoon,
} from './base.mjs'
import { isEnglish, lx } from './language.mjs'
import {
  newPlate,
  makeModel,
  copyProcess,
  activeProcess,
  process,
  checkPlate,
  job,
  bed,
  edit,
  select,
} from './document.mjs'
import { materialAt } from '../core/variant.mjs'
import { csv } from '../core/table.mjs'
import {
  sampleSeries,
  sampleModels,
  sampleDefaults,
  sampleProfile,
  verifySample,
  sampleResult,
  sampleStatus,
  sampleContext,
  marks,
  findSample,
  inspectSample,
  inspectReadings,
} from '../core/bridge-sample.mjs'
import { displayPrinter } from './sidebar.mjs'

const tr = (de, en) => (isEnglish() ? en : de)
const title = () => tr('Brückenprobe', 'Bridge test')
const label = (v) => fmt(v, 2) + ' mm'
const code = (record) => '#' + record.uid.slice(0, 6).toUpperCase()
const ratingText = () => [
  tr('Offen', 'Unrated'),
  tr('Sauber', 'Clean'),
  tr('Durchhang', 'Sag'),
  tr('Gerissen', 'Broken'),
]
const blank = () => Array(5).fill('unrated')
const measurements = () => (S.profiles.measurements ??= [])
const waiting = () => (S.profiles.bridgeDrafts ??= [])
const button = (id, label, icon = '', cls = '') =>
  '<button type="button" class="btn ' +
  cls +
  '" data-bs="' +
  id +
  '">' +
  (icon ? ic(icon, 15) : '') +
  h(label) +
  '</button>'

function context(plate, slot) {
  const nozzle = S.meta.nozzles?.[slot - 1] ?? S.meta.nozzle
  return sampleContext({
    printer: S.meta.id,
    nozzle,
    slot,
    tool: S.tools[slot - 1],
    process: activeProcess(plate).process,
    bed: S.setup.bed,
    machine: S.setup.machine,
    settings: process(plate),
  })
}
const usedSlot = (proof) => (proof?.used?.length === 1 ? proof.used[0] + 1 : 0)

// A matched observation provides context for this comparison only. Its value
// never overrides a requested angle, removes supports or changes the ranking.
export function sampleHint(board, proof) {
  const slot = usedSlot(proof)
  if (
    !slot ||
    !S.tools[slot - 1] ||
    !board ||
    board.events?.length ||
    proof.truncated ||
    proof.coarse ||
    proof.skipped ||
    proof.passes !== 1 ||
    !S.profiles.measurements?.some((r) => r?.bridgeSample)
  )
    return ''
  const override = (o) => Object.keys(o || {}).some((k) => k !== 'bridge_angle')
  if (
    board.models.some(
      (m) =>
        m.printable &&
        (m.ranges?.length || m.heights?.length || override(m.settings) || override(m.volumeSettings))
    )
  )
    return ''
  const found = sampleStatus(measurements(), context(board, slot), proof)
  if (!found) return ''
  const start = ' · ' + title() + ' ' + code({ uid: String(found.id) }) + ' · ' + found.angle + '° · '
  if (found.status === 'none') return start + tr('Keine saubere Vergleichslänge.', 'No reliable clean span.')
  return (
    start +
    tr('Sauber bis ', 'Clean up to ') +
    label(found.nominal) +
    (found.status === 'contact'
      ? tr(' · Auflage prüfen', ' · Check contact')
      : found.status === 'longer'
        ? tr(' · Gemessene Bahn länger', ' · Toolpath exceeds reference')
        : found.status === 'near'
          ? tr(' · Nahe der Grenze, Probe prüfen', ' · Near limit, check the print')
          : tr(' · Innerhalb der Vergleichslänge', ' · Within reference span'))
  )
}

function validRecord(r) {
  const b = r?.bridgeSample
  if (
    r?.test !== 'bridge' ||
    !b ||
    b.version !== 1 ||
    typeof b.observed !== 'boolean' ||
    typeof b.context?.key !== 'string' ||
    !r.uid ||
    typeof r.uid !== 'string' ||
    r.uid.length > 90 ||
    !Number.isFinite(r.time) ||
    Math.abs(r.time) > 8640000000000000 ||
    !b.context?.key ||
    !Number.isInteger(b.plan?.angle) ||
    b.plan.angle < 1 ||
    b.plan.angle > 180
  )
    return false
  try {
    const spans = sampleSeries(b.plan)
    sampleResult(b.readings, b.ratings)
    return b.readings.every(
      (p, i) =>
        p.span === spans[i] && Number.isInteger(p.paths) && p.paths > 0 && Number.isFinite(p.z) && p.z > 0
    )
  } catch {
    return false
  }
}
const records = () => [...waiting(), ...measurements()].filter(validRecord).sort((a, b) => b.time - a.time)
const marker = (n) => {
  const dots = [
    [0, 0],
    [-1, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
  ]
  const face = [[0], [1, 2], [0, 1, 2], [1, 2, 3, 4], [0, 1, 2, 3, 4]][n - 1]
  return (
    '<svg class="bs-pips" aria-hidden="true" viewBox="0 0 24 24"><rect x="1" y="1" width="22" height="22" rx="5"/>' +
    face
      .map(
        (i) => '<circle cx="' + (12 + dots[i][0] * 5.7) + '" cy="' + (12 + dots[i][1] * 5.7) + '" r="1.85"/>'
      )
      .join('') +
    '</svg>'
  )
}
function gauge(grade, n, gap, max) {
  const w = Math.min(170, Math.max(9, (170 * gap) / max)),
    x = 105 - w / 2
  // Side view of the actual channel with a separate span indicator. The
  // three qualitative shapes are examples, not predicted sag measurements.
  let line = 'M' + x + ' 10 h' + w
  if (grade === 'sag') line = 'M' + x + ' 10 q' + w / 2 + ' 17 ' + w + ' 0'
  if (grade === 'failed') line = 'M' + x + ' 10 l' + w * 0.38 + ' 10 M' + (x + w) + ' 10 l-' + w * 0.38 + ' 7'
  return (
    '<div class="bs-picture" data-outcome="' +
    grade +
    '"><b>' +
    n +
    '</b>' +
    marker(n) +
    '<svg class="bs-beam" aria-hidden="true" viewBox="0 0 210 30" preserveAspectRatio="xMidYMid meet">' +
    '<path class="bs-floor" d="M1 26 H209"/><path class="bs-pier" d="M' +
    (x - 12) +
    ' 25 v-19 h12 v19 Z M' +
    (x + w) +
    ' 25 v-19 h12 v19 Z"/>' +
    '<path class="bs-line" d="' +
    line +
    '"/></svg></div>'
  )
}
function rows(spans, readings, ratings) {
  const lab = !!ratings
  const cells = [
    tr('Prüfkörper', 'Test piece'),
    tr('Öffnung', 'Opening'),
    tr('Freie Bahn', 'Free path'),
    ...(lab
      ? [tr('Dein Druck', 'Your print')]
      : [tr('Brückenlinien', 'Bridge lines'), tr('Erste Brücke', 'First bridge')]),
  ]
  const items = spans
    .map((gap, i) => {
      const m = readings?.[i],
        grade = ratings?.[i] || 'unrated'
      const buttons = lab
        ? '<div class="bs-ratings" role="group" aria-label="' +
          h(title() + ' ' + (i + 1)) +
          '">' +
          marks
            .map(
              (key, j) =>
                '<button type="button" data-rating="' +
                key +
                '" data-beam="' +
                i +
                '" aria-pressed="' +
                (grade === key) +
                '">' +
                ratingText()[j] +
                '</button>'
            )
            .join('') +
          '</div>'
        : ''
      return (
        '<div class="bs-line-item">' +
        gauge(grade, i + 1, gap, spans[4]) +
        '<strong>' +
        label(gap) +
        '</strong><span>' +
        (m ? label(m.peak) : '–') +
        '</span>' +
        (lab
          ? buttons
          : '<span>' +
            (m ? fmt(m.paths, 0) : '–') +
            '</span><span>' +
            (m ? 'Z ' + label(m.z) : '–') +
            '</span>') +
        '</div>'
      )
    })
    .join('')
  return (
    '<div class="bs-rows' +
    (lab ? ' is-review' : '') +
    '"><div class="bs-line-item bs-names">' +
    cells.map((t) => '<span>' + t + '</span>').join('') +
    '</div>' +
    items +
    '</div>'
  )
}
function measurementCard(p, summary, plan, slot) {
  const tool = S.tools[slot - 1],
    mat = materialAt(S.meta, tool.material, slot)
  const ctx = context(p, slot)
  return {
    uid: uid(),
    time: Date.now(),
    test: 'bridge',
    machine: displayPrinter(),
    printer: S.meta.id,
    process: ctx.process,
    material: ctx.material,
    slot,
    nozzle: ctx.nozzle,
    color: tool.color,
    spool: tool.spool,
    settings: {
      height: process(p).layer_height,
      temp: tool.overrides?.temp ?? mat.temp,
      flow: tool.overrides?.flow ?? mat.flow,
    },
    note: '',
    values: {},
    result: '',
    apply: null,
    bridgeSample: { ...summary, version: 1, context: ctx, plan, observed: false, ratings: blank() },
  }
}
function evaluationLabel(summary) {
  if (!summary.best) return tr('Keine durchgehend saubere Reihe', 'No continuous clean series')
  return tr('Sauber bis ', 'Clean up to ') + label(summary.nominal)
}
function describe(plan, record) {
  const steps = record.bridgeSample.readings.map((r, i) => i + 1 + ' · ' + label(r.span)).join('   /   ')
  return [
    title() + ' ' + code(record) + ' · ' + plan.angle + '°',
    steps,
    tr(
      'Die Punkte auf dem Steg kennzeichnen die Nummer. Prüfe nach dem Druck jede Unterseite und wähle in der Werkstatt die Probe mit dieser Nummer.',
      'Count the dots above a pier to identify the piece. After printing, check each underside and open this test number in Workshop.'
    ),
  ].join('\n')
}

// The observed series is local bookkeeping. Creating a plate only saves a
// pending card. No evidence is written to the project or inferred from a job.
export function bridgeSample({ proof, previous, slot: initialSlot, onDone, refresh } = {}) {
  if (S.working) return
  const origin = S.plate.id,
    serial = S.serial
  const possible =
    !proof &&
    !previous &&
    S.plate.models.length === 5 &&
    S.plate.models.every((m) => m.printable && m.points.length <= 6000)
  const existing = possible ? findSample(job()) : null
  const initial = existing ? { ...existing.plan } : sampleDefaults(proof?.peak, proof?.axes?.[0]?.axis)
  const index = initialSlot || usedSlot(proof) || existing?.slot || S.slot || 1
  let slot = S.tools[index - 1] ? index : 1
  const drafts = new Map()
  const remember = () => {
    if (current === 'plan') {
      for (const key of ['target', 'step', 'angle']) initial[key] = input(key).value
      slot = +input('slot').value
    } else if (last && input('note')) {
      drafts.set(last.uid, {
        ratings: ratings.slice(),
        note: input('note').value,
        checked: input('checked').checked,
      })
    }
  }
  let last = records().find((r) => r.uid === previous) || records()[0]
  let current = previous && last ? 'review' : 'plan'
  let running = false,
    cancelled = false,
    staged = null,
    ratings = blank(),
    changed = false,
    persisting = false
  const safe = () => S.serial === serial && S.plate.id === origin
  const machine = displayPrinter() + ' · ' + shortProcess(activeProcess().process)
  const d = modal({
    title: title(),
    subtitle: machine,
    icon: 'ruler',
    width: 887,
    cls: 'bs-dialog',
    body:
      '<div class="line bs-switch"><div class="segment">' +
      '<button type="button" data-bs="plan">' +
      tr('Probe erstellen', 'Create test') +
      '</button>' +
      '<button type="button" data-bs="review">' +
      tr('Druck auswerten', 'Rate print') +
      ' <span class="bs-counter"></span></button></div>' +
      '<div class="bs-chosen"></div></div><div class="bs-content"></div><div role="status" aria-live="polite" class="bs-info"></div>',
    foot:
      button('calculate', tr('Bahnen prüfen', 'Check paths'), 'play', 'outline') +
      button('discard', tr('Entfernen', 'Remove'), 'trash-2', 'ghost') +
      button('csv', 'CSV', 'download', 'ghost') +
      '<span class="grow"></span>' +
      btn('dismiss', lx('Zurück')) +
      '<button type="submit" class="btn primary"></button>',
    submit: () => (current === 'plan' ? append() : observe()),
    onClose: () => {
      if (running) api.cancel().catch(() => {})
      if (changed) refresh?.()
    },
  })
  const el = (q) => $(q, d),
    at = (k) => el('[data-bs="' + k + '"]'),
    form = el('form')
  const content = el('.bs-content'),
    save = el('[type=submit]'),
    bar = el('.bs-info')
  const input = (key) => el('[name="' + key + '"]')
  const info = (text, warn = false) => {
    bar.textContent = text
    bar.classList.toggle('is-error', warn)
  }
  const fail = (e) => {
    if (d.open) info(isEnglish() ? lx(err(e)) : err(e), true)
  }
  function lock() {
    const plan = current === 'plan',
      waiting = running || persisting
    const focus = el('.bs-chosen')
    for (const node of $$('input,textarea,select,button[data-rating]', content)) node.disabled = waiting
    for (const k of ['plan', 'review']) {
      at(k).classList.toggle('active', k === current)
      at(k).setAttribute('aria-pressed', String(k === current))
      at(k).disabled = waiting
    }
    if (at('use')) at('use').disabled = waiting
    at('calculate').hidden = !plan
    at('calculate').disabled = persisting || (running && cancelled)
    at('calculate').innerHTML =
      ic(running ? 'square' : 'play', 15) + (running ? lx('Abbrechen') : tr('Bahnen prüfen', 'Check paths'))
    at('csv').hidden = plan ? !staged : !last
    at('discard').hidden = plan || !last
    at('csv').disabled = at('discard').disabled = waiting
    save.hidden = !plan && !last
    save.disabled =
      waiting ||
      (plan ? !staged : !last || !input('checked')?.checked || !ratings.some((x) => x !== 'unrated'))
    save.innerHTML = plan
      ? ic('copy-plus', 15) + tr('Auf neue Platte', 'Copy to new plate')
      : ic('check', 15) + tr('Messung speichern', 'Save results')
    if (plan)
      focus.textContent = staged
        ? fmt(staged.record.bridgeSample.mass, 2) + ' g · ' + time(staged.record.bridgeSample.seconds)
        : tr('5 Teile · ohne Stützen', '5 parts · no supports')
    else
      focus.textContent = last
        ? last.bridgeSample.observed
          ? tr('Im Messbuch', 'In measurements')
          : tr('Noch nicht bewertet', 'Awaiting review')
        : ''
  }
  function render() {
    const all = records()
    el('.bs-counter').textContent = all.length ? ' · ' + all.length : ''
    if (current === 'plan') {
      content.innerHTML =
        '<div class="bs-params">' +
        field(
          tr('Zielweite', 'Target span'),
          numberInput('target', initial.target, 4, 100, 0.1, 'mm', 'required')
        ) +
        field(
          tr('Schrittweite', 'Step size'),
          numberInput('step', initial.step, 0.5, 16, 0.1, 'mm', 'required')
        ) +
        field(tr('Richtung', 'Direction'), numberInput('angle', initial.angle, 1, 180, 1, '°', 'required')) +
        field(
          'Filament',
          '<select name="slot">' +
            S.tools.map((v, i) => opt(i + 1, i + 1 + ' · ' + shortMat(v.material), slot)).join('') +
            '</select>'
        ) +
        '</div>' +
        '<div class="bs-table"></div><p class="bs-text"></p>'
      for (const a of $$('input,select', content)) a.oninput = preview
      if (existing) {
        const { plan } = existing
        content.insertAdjacentHTML(
          'afterbegin',
          '<div class="bs-found"><div><b>' +
            tr('Aktuelle Platte', 'Current plate') +
            ' · ' +
            plan.angle +
            '° · ' +
            label(sampleSeries(plan)[0]) +
            ' – ' +
            label(sampleSeries(plan)[4]) +
            '</b><span>' +
            tr(
              'Fünf passende Öffnungen. Prüfe die vorhandenen Teile, um sie später zu bewerten.',
              'Five matching openings. Check these pieces to rate them after printing.'
            ) +
            '</span></div>' +
            button('use', tr('Prüfen und vormerken', 'Check and save for review'), 'scan', 'outline') +
            '</div>'
        )
        at('use').onclick = () => fromPlate().catch(fail)
      }
      if (staged) {
        showProof(staged.record.bridgeSample, staged.warnings)
        lock()
      } else preview()
    } else if (!last || !all.length) {
      content.innerHTML =
        '<div class="bs-empty">' +
        ic('ruler', 30) +
        '<h3>' +
        tr('Noch keine Probe', 'No test pieces yet') +
        '</h3><p>' +
        tr(
          'Erstelle zuerst eine eigene Testplatte. Nach dem Druck kannst du die fünf Teile hier einzeln bewerten.',
          'Create a test plate first. After printing, rate the five pieces individually here.'
        ) +
        '</p></div>'
      info('')
      lock()
    } else {
      const sample = last.bridgeSample
      const draft = drafts.get(last.uid)
      ratings = (draft?.ratings || sample.ratings).slice()
      const choices = all
        .map((r) =>
          opt(
            r.uid,
            [
              code(r),
              date(r.time, true),
              r.machine,
              shortMat(r.material),
              r.bridgeSample.plan.angle + '°',
              r.bridgeSample.observed ? tr('Bewertet', 'Reviewed') : tr('Offen', 'Pending'),
            ].join(' · '),
            last.uid
          )
        )
        .join('')
      content.innerHTML =
        '<div class="bs-headrow">' +
        field(tr('Lokale Probe', 'Local test'), '<select name="record">' + choices + '</select>') +
        '<p class="bs-context">' +
        h([shortProcess(last.process), label(last.nozzle), lx('Platz') + ' ' + last.slot].join(' · ')) +
        '</p></div>' +
        '<div class="bs-table"></div><div class="bs-summary"></div>' +
        '<div class="bs-bottom">' +
        field(
          tr('Beobachtung', 'Observation'),
          '<input name="note" maxlength="400" value="' +
            h(draft?.note ?? last.note) +
            '" placeholder="' +
            tr('z. B. Lüfter, Raumtemperatur', 'e.g. fan or room temperature') +
            '">'
        ) +
        '<label class="bs-confirm"><input type="checkbox" name="checked">' +
        tr(
          'Ich habe diese Probe unverändert gedruckt und die Unterseiten geprüft.',
          'I printed this test unchanged and inspected the undersides.'
        ) +
        '</label></div>'
      input('checked').checked = !!draft?.checked
      input('record').onchange = () => {
        remember()
        last = all.find((r) => r.uid === input('record').value)
        render()
      }
      input('checked').onchange = lock
      rateView()
    }
  }
  function rateView() {
    const sample = last.bridgeSample
    el('.bs-table').innerHTML = rows(
      sample.readings.map((r) => r.span),
      sample.readings,
      ratings
    )
    const result = sampleResult(sample.readings, ratings)
    el('.bs-summary').textContent = result.graded
      ? evaluationLabel(result) + ' · ' + result.graded + tr(' von 5 bewertet', ' of 5 rated')
      : tr(
          'Ordne die fünf Teile anhand der Punkte zu. Prüfe jede Unterseite mit einer geraden Kante.',
          'Match the pieces by counting their dots. Check the undersides against a straight edge.'
        )
    for (const b of $$('[data-rating]', content))
      b.onclick = () => {
        const i = +b.dataset.beam,
          key = b.dataset.rating
        ratings[i] = key
        rateView()
        el('[data-beam="' + i + '"][data-rating="' + key + '"]').focus({ preventScroll: true })
      }
    info(
      result.irregular
        ? tr(
            'Nach einer Lücke oder einem Fehler zählen längere Stücke nicht mehr zur Vergleichslänge.',
            'Longer pieces after an unrated or failed piece do not extend the reference span.'
          )
        : tr(
            'Deine Beobachtungen bleiben lokal. Sie ändern weder Druckwerte noch Filamentbestand.',
            'Your observations stay local. Print settings and inventory remain unchanged.'
          ),
      result.irregular
    )
    lock()
  }
  function read() {
    return {
      target: input('target').valueAsNumber,
      step: input('step').valueAsNumber,
      angle: input('angle').valueAsNumber,
    }
  }
  function preview() {
    staged = null
    try {
      const plan = read(),
        spans = sampleSeries(plan)
      sampleProfile({}, plan.angle)
      el('.bs-table').innerHTML = rows(spans)
      el('.bs-text').textContent =
        tr(
          'Die Punkte auf jedem Teil markieren seine Nummer. Die Richtung der Brücke liegt bei ',
          'The dots on each part identify its number. The bridge direction is '
        ) +
        plan.angle +
        tr('°. 180° liegt entlang X, 90° entlang Y.', '°. Use 180° for X and 90° for Y.')
      const clamped = proof?.peak && (proof.peak < 4 || proof.peak > 100)
      info(
        clamped
          ? tr(
              'Die ausgewählte Strecke liegt außerhalb der Probe von 4 bis 100 mm.',
              'The selected span is outside the 4 to 100 mm test range.'
            )
          : tr(
              'Kite berechnet die Bahnen mit deinem Prozess. Erst am gedruckten Teil kannst du den Durchhang beurteilen.',
              'Kite checks the paths with your process. Inspect the printed part to assess sag.'
            ),
        !!clamped
      )
    } catch (e) {
      el('.bs-table').innerHTML = ''
      el('.bs-text').textContent = ''
      fail(e)
    }
    lock()
  }
  function showProof(proof, warnings) {
    const plan = read()
    el('.bs-table').innerHTML = rows(sampleSeries(plan), proof.readings)
    el('.bs-text').textContent = tr(
      'Die Öffnung ist das Modellmaß. „Freie Bahn“ ist die längste Strecke ohne Auflage im berechneten G-Code.',
      'Opening is the model dimension. “Free path” is the longest unsupported span in the calculated G-code.'
    )
    info(
      warnings ||
        tr(
          'Alle fünf Brücken sind laut Bahnenprüfung an beiden Enden verankert. Auf der neuen Platte vor dem Druck erneut slicen und prüfen.',
          'All five calculated bridges have contact at both ends. Slice the new plate and review it before printing.'
        ),
      !!warnings
    )
  }
  async function calculate() {
    if (running) {
      cancelled = true
      lock()
      await api.cancel().catch(() => {})
      return
    }
    if (!form.reportValidity() || persisting) return
    if (!safe()) throw Error(lx('Die Platte wurde verändert. Vergleich erneut öffnen.'))
    const plan = read(),
      n = +input('slot').value
    sampleSeries(plan)
    if (!S.tools[n - 1]) throw Error(lx('Platz prüfen.'))
    if (S.meta.tandem)
      throw Error(
        tr(
          'Für eine einzelne Probe den normalen Einzelbetrieb wählen.',
          'Select normal single-head mode for this test.'
        )
      )
    cancelled = false
    running = true
    staged = null
    info(
      tr(
        'Fünf Prüfkörper werden geslicet und getrennt vermessen…',
        'Slicing and checking five separate test pieces…'
      )
    )
    lock()
    try {
      const parts = await sampleModels(plan, bed(), n)
      if (!d.open || cancelled) return
      const plate = newPlate(title())
      plate.processProfile = copyProcess()
      plate.processProfile.settings = sampleProfile(plate.processProfile.settings, plan.angle)
      plate.models = parts.map((p) => makeModel(p.points, p.name, { slot: n, placed: true }))
      const blocked = checkPlate(plate).find((x) => x.level === 'block')
      if (blocked) throw Error(blocked.text)
      const data = await api.study({ ...job(plate), bridgeParts: {} })
      if (!d.open || cancelled) return
      if (!safe()) throw Error(lx('Die Platte wurde verändert. Vergleich erneut öffnen.'))
      const proof = verifySample(plan, data, n)
      const record = measurementCard(plate, proof, plan, n)
      plate.name = title() + ' ' + code(record) + ' · ' + plan.angle + '°'
      plate.note = describe(plan, record)
      staged = { record, plate, warnings: (data.warnings || []).slice(0, 2).join(' · ') }
      showProof(proof, staged.warnings)
    } catch (e) {
      if (!cancelled) throw e
    } finally {
      running = false
      if (d.open) {
        if (cancelled) preview()
        else lock()
      }
    }
  }
  async function fromPlate() {
    if (!existing || running || persisting || !safe()) return
    if (S.meta.tandem)
      throw Error(
        tr(
          'Für eine einzelne Probe den normalen Einzelbetrieb wählen.',
          'Select normal single-head mode for this test.'
        )
      )
    const blocked = checkPlate(S.plate).find((x) => x.level === 'block')
    if (blocked) throw Error(blocked.text)
    cancelled = false
    running = true
    lock()
    info(
      tr(
        'Die fünf Teile und ihre tatsächlichen Bahnen werden geprüft…',
        'Checking the five parts and their actual paths…'
      )
    )
    try {
      const source = job(S.plate)
      const candidate = await inspectSample(source)
      if (!d.open || cancelled) return
      if (!candidate)
        throw Error(
          tr(
            'Die Form weicht von der markierten Probe ab. Erstelle eine neue Probe.',
            'The shape differs from the original marked pieces. Create a new test.'
          )
        )
      const data = await api.study({ ...source, bridgeParts: {} })
      if (!d.open || cancelled) return
      if (!safe()) throw Error(lx('Die Platte wurde verändert. Vergleich erneut öffnen.'))
      const result = inspectReadings(candidate, data)
      const record = measurementCard(S.plate, result, candidate.plan, candidate.slot)
      const same = waiting().find(
        (r) =>
          validRecord(r) &&
          !r.bridgeSample.observed &&
          r.bridgeSample.context.key === record.bridgeSample.context.key &&
          r.bridgeSample.plan.angle === candidate.plan.angle &&
          r.bridgeSample.readings.every((x, i) => {
            const y = result.readings[i]
            return (
              x.span === y.span && x.paths === y.paths && x.z === y.z && Math.abs(x.peak - y.peak) < 0.002
            )
          })
      )
      if (!same) {
        if (waiting().length >= 96)
          throw Error(
            tr(
              'Entferne oder bewerte zuerst eine der 96 offenen Proben.',
              'Rate or remove one of the 96 pending samples first.'
            )
          )
        persisting = true
        lock()
        const old = waiting()
        S.profiles.bridgeDrafts = [record, ...old]
        try {
          await saveSoon(true)
        } catch (e) {
          S.profiles.bridgeDrafts = old
          throw e
        }
        changed = true
      }
      if (!d.open) return
      remember()
      current = 'review'
      last = same || record
      render()
      info(
        (same
          ? tr('Offene Probe wiedergefunden. ', 'Existing pending test found. ')
          : tr('Probe vorgemerkt. ', 'Test saved for review. ')) +
          tr('Erst nach dem Druck bewerten.', 'Rate only after printing.')
      )
    } catch (e) {
      if (!cancelled) throw e
    } finally {
      running = false
      persisting = false
      if (d.open) {
        if (cancelled) info(lx('Abgebrochen'))
        lock()
      }
    }
  }
  async function append() {
    if (!staged || !safe() || running || persisting) return false
    if (S.plates.length >= 96) throw Error(lx('Zuerst eine Druckplatte freigeben.'))
    if (waiting().length >= 96)
      throw Error(
        tr(
          'Entferne oder bewerte zuerst eine der 96 offenen Proben.',
          'Rate or remove one of the 96 pending samples first.'
        )
      )
    const { record, plate } = staged,
      b = record.bridgeSample
    if (
      context(plate, record.slot).key !== b.context.key ||
      JSON.stringify(read()) !== JSON.stringify(b.plan) ||
      +input('slot').value !== record.slot
    ) {
      preview()
      throw Error(tr('Einstellungen geändert. Bitte neu prüfen.', 'Settings changed. Check again.'))
    }
    const blocked = checkPlate(plate).find((x) => x.level === 'block')
    if (blocked) throw Error(blocked.text)
    edit(
      title(),
      () => {
        S.plates.push(plate)
        S.current = S.plates.length - 1
        S.tool = 'select'
        S.showcase = false
        S.analysis = false
        select(plate.models, false)
      },
      'plates'
    )
    waiting().unshift(record)
    saveSoon()
    d.close('ok')
    onDone?.()
    if (S.view !== 'prepare') await call('navigate', 'prepare')
    S.renderer.view('focus')
    toast(
      title() +
        ' ' +
        code(record) +
        ' · ' +
        tr('Nach dem Druck in der Werkstatt auswerten.', 'Rate in Workshop after printing.')
    )
    return true
  }
  async function update(list, next, activeId) {
    const oldDrafts = waiting(),
      oldMeasurements = measurements()
    const remaining = oldDrafts.filter((r) => r.uid !== activeId)
    const measured = oldMeasurements.filter((r) => r.uid !== activeId)
    if (!list.includes(last))
      throw Error(tr('Die Probe wurde inzwischen geändert.', 'This test changed since you opened it.'))
    if (next) measured.unshift(next)
    persisting = true
    lock()
    S.profiles.bridgeDrafts = remaining
    S.profiles.measurements = measured
    try {
      await saveSoon(true)
    } catch (e) {
      S.profiles.bridgeDrafts = oldDrafts
      S.profiles.measurements = oldMeasurements
      throw e
    } finally {
      persisting = false
      if (d.open) lock()
    }
    changed = true
    if (S.view === 'workshop') call('workshop')
  }
  async function observe() {
    if (!last || !input('checked')?.checked || running || persisting) return false
    const result = sampleResult(last.bridgeSample.readings, ratings)
    if (!result.graded) return false
    const next = {
      ...last,
      time: Date.now(),
      values: { best: result.limit },
      result: evaluationLabel(result) + ' · ' + last.bridgeSample.plan.angle + '° · ' + code(last),
      note: input('note').value.trim().slice(0, 400),
      bridgeSample: { ...last.bridgeSample, ratings: ratings.slice(), observed: true },
    }
    await update(records(), next, last.uid)
    toast(tr('Brückenprobe im Messbuch gespeichert.', 'Bridge test saved to measurements.'))
    return true
  }
  async function discard() {
    if (
      !last ||
      persisting ||
      !(await ask(
        tr('Probe entfernen?', 'Remove test?'),
        tr(
          'Der lokale Eintrag wird gelöscht. Die Modelle auf deinen Druckplatten bleiben erhalten.',
          'This removes the local record. Your build plates keep their models.'
        ),
        lx('Entfernen'),
        true
      ))
    )
      return
    if (!d.open) return
    await update(records(), null, last.uid)
    drafts.delete(last.uid)
    last = records()[0]
    render()
  }
  async function download() {
    const record = current === 'plan' ? staged?.record : last
    if (!record || persisting || running) return
    const b = record.bridgeSample
    const lines = [
      [
        title(),
        tr('Winkel_deg', 'Angle_deg'),
        tr('Teil', 'Part'),
        tr('Öffnung_mm', 'Opening_mm'),
        tr('Bahn_mm', 'Path_mm'),
        tr('Linien', 'Lines'),
        'Z_mm',
        tr('Gespeicherte Messung', 'Saved observation'),
      ],
    ]
    for (const [i, r] of b.readings.entries())
      lines.push([
        code(record),
        b.plan.angle,
        i + 1,
        r.span,
        r.peak,
        r.paths,
        r.z,
        b.observed ? ratingText()[marks.indexOf(b.ratings[i])] : '',
      ])
    if (
      await api.saveFile({ name: 'Kite-Bridge-' + record.uid.slice(0, 6), format: 'csv', data: csv(lines) })
    )
      toast(lx('CSV gespeichert.'))
  }
  at('calculate').onclick = () => calculate().catch(fail)
  at('csv').onclick = () => download().catch(fail)
  at('discard').onclick = () => discard().catch(fail)
  for (const tab of ['plan', 'review'])
    at(tab).onclick = () => {
      if (tab === current || running || persisting) return
      remember()
      current = tab
      render()
    }
  render()
}

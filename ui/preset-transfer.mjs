import {
  S,
  api,
  $,
  $$,
  uid,
  h,
  opt,
  fmt,
  grams,
  time,
  ic,
  btn,
  modal,
  toast,
  saveSoon,
  err,
  shortProcess,
} from './base.mjs'
import { activeProcess, edit, job } from './document.mjs'
import { sidebar, displayPrinter } from './sidebar.mjs'
import { options } from '../core/options.mjs'
import { otherOrcaPreset } from '../core/orca-files.mjs'
import { importOrca } from './orca-import.mjs'
import { readPrintProfiles } from '../core/preset-files.mjs'
import { presetReview, presetChanges, skipLabels, displayValue } from '../core/preset-transfer.mjs'

const riskLabels = { speed: 'Bewegung', slot: 'Filament', review: 'Prüfen' }
const optionsFor = (list) => list.map((p, i) => opt(i, p.name, i === 0 ? i : -1)).join('')
const compareItem = (stats, what) =>
  '<div><b>' +
  h(what) +
  '</b><strong>' +
  h(time(stats.seconds)) +
  '</strong><span>' +
  h(grams(stats.total)) +
  ' · ' +
  fmt(stats.layerCount, 0) +
  ' Schichten</span></div>'
function comparison(a, b) {
  const changes = []
  const g = b.stats.total - a.stats.total
  const t = b.stats.seconds - a.stats.seconds
  if (Math.abs(g) >= 0.005) changes.push((g < 0 ? '−' : '+') + grams(Math.abs(g)))
  if (Math.abs(t) >= 1) changes.push((t < 0 ? '−' : '+') + time(Math.abs(t)))
  return (
    '<div class="prj-cost">' +
    compareItem(a.stats, 'Aktive Platte') +
    compareItem(b.stats, 'Mit Auswahl') +
    '<div><b>Differenz</b><strong>' +
    h(changes.join(' · ') || 'Unverändert') +
    '</strong><span>Berechnete Schätzwerte</span></div></div>' +
    (b.warnings?.length
      ? '<details><summary>Hinweise zum neuen Profil (' +
        b.warnings.length +
        ')</summary>' +
        b.warnings
          .slice(0, 20)
          .map((s) => '<p>' + h(s) + '</p>')
          .join('') +
        '</details>'
      : '')
  )
}
function reasons(review) {
  const { ignored, notes, identical } = review
  if (!ignored.length && !notes.length && !identical) return ''
  const reasons = Object.keys(skipLabels)
    .map((reason) => {
      const all = ignored.filter((entry) => entry.reason === reason)
      if (!all.length) return ''
      return (
        '<p><b>' +
        h(skipLabels[reason]) +
        ' · ' +
        all.length +
        '</b><br>' +
        all
          .slice(0, 16)
          .map((entry) => h(entry.source))
          .join(', ') +
        (all.length > 16 ? ' …' : '') +
        '</p>'
      )
    })
    .join('')
  return (
    '<details class="prj-notes"><summary>' +
    [
      ignored.length + ' übersprungen',
      identical + ' bereits gleich',
      ...(notes.length ? [notes.length + ' Hinweise'] : []),
    ].join(' · ') +
    '</summary>' +
    notes.map((note) => '<p>' + h(note) + '</p>').join('') +
    reasons +
    '</details>'
  )
}
export async function importSettings(input) {
  if (S.working) return
  let file = input?.data ? input : null
  if (!file) {
    const data = await api.chooseFiles('preset')
    if (!data?.files?.length) return
    if (data.recent) S.boot.recent = data.recent
    file = data.files[0]
  }
  if (otherOrcaPreset(file)) return importOrca([file])
  const profiles = readPrintProfiles(file)
  const meta = S.meta,
    plate = S.plate,
    serial = S.serial,
    count = S.tools.length
  const scope = plate.processProfile ? 'Platte ' + (S.current + 1) : 'Projekt'
  const { byKey } = options(meta.engine)
  let review,
    selected,
    rows = [],
    pending = false,
    stop = false,
    testing = false,
    original
  const d = modal({
    title: 'Druckprofil übernehmen',
    icon: 'file-input',
    cls: 'preset-transfer',
    width: 936,
    subtitle: file.name + ' · ' + displayPrinter(meta) + ' · ' + fmt(meta.nozzle, 2) + ' mm · ' + scope,
    body:
      '<div class="prj-controls"><label>Profil in der Datei' +
      '<select id="prj-entry" aria-label="Profil in der Datei"' +
      (profiles.length === 1 ? ' disabled' : '') +
      '>' +
      optionsFor(profiles) +
      '</select></label>' +
      '<label>Übernahme<select id="prj-mode"><option value="merge">Einzelne Werte ergänzen</option><option value="full">Profil vollständig laden</option></select></label></div>' +
      '<div class="prj-info"></div>' +
      '<div class="prj-tools"><b aria-live="polite"></b><span class="grow"></span><input id="prj-filter" type="search" placeholder="Feld suchen …" aria-label="Einstellungen durchsuchen">' +
      '<button type="button" class="btn small" id="prj-normal">Vorauswahl</button><button type="button" class="btn small" id="prj-clear">Abwählen</button></div>' +
      '<div class="prj-table"><div class="prj-grid prj-title"><span></span><b>Prozesseinstellung</b><b>Aktuell</b><b>Vorschlag</b></div><div class="prj-rows"></div></div>' +
      '<div class="prj-details"></div>' +
      '<div class="prj-answer" aria-live="polite"></div>' +
      '<div class="prj-save"><label><input id="prj-only" type="checkbox"> Als eigenes Profil speichern, ohne die Platte zu ändern</label>' +
      '<input id="prj-name" maxlength="100" placeholder="Profilname" aria-label="Neuer Profilname" hidden></div>',
    foot:
      btn('dismiss', 'Abbrechen', '', 'ghost') +
      '<button type="button" id="prj-trial" class="btn soft"></button>' +
      '<span class="grow"></span><button type="submit" class="btn primary" id="prj-submit"></button>',
    submit: () => apply(),
    onClose: () => {
      if (pending) cancel()
    },
  })
  const el = (k) => $('#prj-' + k, d),
    dest = $('.prj-rows', d),
    answer = $('.prj-answer', d),
    submit = el('submit'),
    trial = el('trial')
  const full = () => el('mode').value === 'full'
  function ensureStable() {
    if (S.serial !== serial || S.meta !== meta || S.plate !== plate || S.tools.length !== count)
      throw Error('Das Projekt hat sich geändert. Bitte öffne das Profil noch einmal.')
  }
  function changes() {
    ensureStable()
    return presetChanges(review, meta, count, selected, full())
  }
  function selectProfile() {
    review = presetReview(profiles[Number(el('entry').value)], meta, count, activeProcess())
    el('mode').value = 'merge'
    el('mode').disabled = !review.exact
    el('name').value = review.preset.name.slice(0, 100)
    el('filter').value = ''
    $('.prj-details', d).innerHTML = reasons(review)
    reset()
  }
  function reset() {
    const entire = full()
    rows = entire ? review.replace : review.choices
    selected = new Set(rows.filter((r) => entire || !r.risk).map((r) => r.key))
    el('normal').disabled = el('clear').disabled = entire
    const restricted = rows.some((r) => r.risk)
    $('.prj-info', d).innerHTML =
      '<p><b>' +
      h(review.preset.kind) +
      ' · </b>' +
      (entire
        ? 'Die Grundvorlage „' +
          h(shortProcess(review.preset.base)) +
          '“ und alle gespeicherten Werte ersetzen die bisherigen Anpassungen. Prüfe auch die Bewegungswerte.'
        : 'Nur markierte Werte ändern sich. Alle übrigen Einstellungen bleiben erhalten.' +
          (restricted
            ? ' Bewegung, Filamentplätze und besonders gekennzeichnete Werte bitte einzeln prüfen.'
            : '')) +
      '</p>' +
      '<p>Druckerbefehle, Gerätezugänge und Materialprofile werden ausgelassen.</p>'
    render()
    dest.scrollTop = 0
    update()
  }
  function render() {
    const q = el('filter').value.toLowerCase().trim()
    const matching = rows.filter((r) =>
      [r.label, r.source, r.key, r.group, riskLabels[r.risk]].join(' ').toLowerCase().includes(q)
    )
    if (!matching.length) {
      dest.innerHTML =
        '<div class="prj-empty">' +
        h(
          q
            ? 'Keine Treffer. Suche nach Bezeichnung oder Feldname.'
            : review.ignored.length && !review.identical && !review.exact
              ? 'Keine übertragbaren Prozesswerte. Prüfe unten, welche Angaben ausgelassen wurden.'
              : 'Diese Werte entsprechen bereits der aktuellen Einstellung.'
        ) +
        '</div>'
      return
    }
    dest.innerHTML = matching
      .map((r) => {
        const field = byKey[r.key],
          entire = full()
        return (
          '<label class="prj-grid"><input type="checkbox" value="' +
          h(r.key) +
          '"' +
          (selected.has(r.key) ? ' checked' : '') +
          (entire ? ' disabled' : '') +
          '>' +
          '<span><b>' +
          h(r.label) +
          '</b>' +
          (r.risk ? '<em>' + h(riskLabels[r.risk]) + '</em>' : '') +
          '<small>' +
          h(r.group) +
          (S.mode === 'expert'
            ? ' · ' + h((r.source || 'Grundvorlage') + (r.source && r.source !== r.key ? ' → ' + r.key : ''))
            : '') +
          '</small></span>' +
          '<span>' +
          h(displayValue(field, r.before)) +
          '</span><span>' +
          h(displayValue(field, entire ? r.full : r.after)) +
          '</span></label>'
        )
      })
      .join('')
  }
  function update(clear = true) {
    if (clear) answer.replaceChildren()
    $('.prj-tools b', d).textContent = selected.size + ' von ' + rows.length + ' Änderungen'
    const only = el('only').checked
    el('name').hidden = !only
    const allowed = selected.size > 0 || (full() && review.exact)
    submit.disabled = pending || !allowed || (only && !el('name').value.trim())
    submit.innerHTML =
      ic(only ? 'save' : 'check', 16) +
      (only ? 'Kopie speichern' : full() ? 'Profil ersetzen' : 'Auswahl übernehmen')
    trial.disabled = pending ? stop : !allowed || !plate.models.some((m) => m.printable && m.role === 'part')
    trial.innerHTML = pending
      ? ic('square', 16) + (stop ? 'Abbruch …' : 'Test abbrechen')
      : ic('scale', 16) + 'Auf Platte vergleichen'
  }
  function cancel() {
    if (!pending || stop) return
    stop = true
    if (testing) api.cancel().catch(() => {})
    update(false)
  }
  function lock(value) {
    pending = value
    $('.dialog-body', d).inert = value
    for (const button of $$('[data-a="dismiss"]', d)) button.disabled = value
    update(false)
  }
  async function calculate(changed, step) {
    if (stop || !d.open) throw Error('Abgebrochen.')
    ensureStable()
    answer.textContent = step
    testing = true
    try {
      return await api.estimate({ ...job(plate), ...changed })
    } finally {
      testing = false
    }
  }
  trial.onclick = async () => {
    if (pending) {
      cancel()
      return
    }
    if (S.working) return
    stop = false
    lock(true)
    try {
      const next = changes()
      original ??= await calculate({}, '1 von 2 · Aktuelle Druckplatte berechnen …')
      const after = await calculate(
        { process: next.process, settings: next.settings },
        '2 von 2 · Auswahl mit denselben Modellen berechnen …'
      )
      if (stop || !d.open) throw Error('Abgebrochen.')
      ensureStable()
      answer.innerHTML = comparison(original, after)
    } catch (e) {
      answer.textContent = stop ? 'Vergleich abgebrochen.' : err(e)
    } finally {
      lock(false)
      answer.scrollIntoView({ block: 'nearest' })
    }
  }
  function apply() {
    if (pending || submit.disabled || S.working) return false
    let next
    try {
      next = changes()
      if (el('only').checked) {
        const name = el('name').value.trim()
        if (!name) return false
        const list = (S.profiles.processes ??= [])
        if (list.some((x) => x.id === meta.id && x.name.toLowerCase() === name.toLowerCase())) {
          el('name').focus()
          throw Error('Dieser Profilname ist bereits belegt. Wähle einen anderen Namen.')
        }
        list.push({
          uid: uid(),
          id: meta.id,
          name,
          process: next.process,
          settings: next.settings,
          intent: null,
        })
        saveSoon()
        sidebar()
        toast('Druckprofil gespeichert. Deine Platte bleibt unverändert.')
      } else {
        edit(
          'Druckprofil übernehmen',
          () => {
            Object.assign(activeProcess(plate), next)
          },
          'settings'
        )
        toast('Profil für ' + scope + ' übernommen.')
      }
    } catch (e) {
      answer.textContent = err(e)
      return false
    }
  }
  d.addEventListener('cancel', (e) => {
    if (pending) {
      e.preventDefault()
      cancel()
    }
  })
  dest.addEventListener('change', (e) => {
    if (!e.target.matches('input[type="checkbox"]') || full()) return
    const k = e.target.value
    if (e.target.checked) selected.add(k)
    else selected.delete(k)
    update()
  })
  el('entry').onchange = selectProfile
  el('mode').onchange = reset
  el('normal').onclick = reset
  el('clear').onclick = () => {
    selected.clear()
    render()
    update()
  }
  el('filter').oninput = render
  el('filter').onkeydown = (e) => {
    if (e.key === 'Enter') e.preventDefault()
  }
  el('only').onchange = () => {
    update(false)
    if (el('only').checked) el('name').select()
  }
  el('name').oninput = () => update(false)
  selectProfile()
}

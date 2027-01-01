import {lx} from './language.mjs'
import {
  S,
  api,
  $,
  $$,
  h,
  ic,
  tag,
  opt,
  fmt,
  grams,
  chip,
  time,
  modal,
  toast,
  err,
  shortMat,
  color,
  clone,
  clamp,
  btn,
  call,
} from './base.mjs'
import { newPlate, copyModels, copyProcess, edit, select, process, job, checkPlate } from './document.mjs'
import { navigate } from './shell.mjs'
import { feedCurves } from '../core/reach.mjs'
import {
  maxRolls,
  relayProfile,
  relayCandidates,
  relayLimit,
  planRelay,
  proveRelay,
  relayReport,
} from '../core/spool-relay.mjs'
import { rememberRelay } from './relay-session.mjs'
import { SpoolView } from './spool-view.mjs'

const numeric = (v) => {
  const s = String(v).trim().replace(',', '.')
  return /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s) ? Number(s) : NaN
}
const decimal = (v) => (Number.isFinite(v) ? String(v).replace('.', ',') : '')
const colors = ['#337E99', '#F39D59', '#327C71', '#D4C1E5', '#EB635F', '#4F6CCE', '#DCA949', '#465361']
const button = (id, label, icon = '', cls = '') =>
  '<button type="button" class="btn small ' +
  cls +
  '" id="rr-' +
  id +
  '">' +
  (icon ? ic(icon, 15) : '') +
  h(label) +
  '</button>'
const amount = (id, label, value) =>
  '<label>' +
  label +
  '<input autocomplete="off" inputmode="decimal" maxlength="12" value="' +
  h(decimal(value)) +
  '" id="rr-' +
  id +
  '"></label>'
const iconButton = (id, key, label, icon, off = false) =>
  '<button type="button" class="ib" data-' +
  key +
  '="' +
  id +
  '" aria-label="' +
  label +
  '" title="' +
  label +
  '"' +
  (off ? ' disabled' : '') +
  '>' +
  ic(icon, 15) +
  '</button>'
const localNote = (plate, rolls, plan, commands) =>
  [
    (lx('Restrollen · Handwechsel,')+' ') + commands.join(' / ') + (' '+lx('· Bestand nach dem Druck prüfen.')),
    ...plan.steps.map(
      (s) =>
        (lx('Schicht')+' ') +
        s.from +
        '–' +
        s.to +
        ' · ' +
        rolls[s.index].color +
        ' · ' +
        grams(s.required) +
        (' '+lx('inkl. Puffer'))
    ),
    (lx('Reserve')+' ') + fmt(plan.reserve, 3) + (' '+lx('% · je Wechsel zusätzlich')+' ') + grams(plan.prime),
    plate.note || '',
  ]
    .join('\n')
    .trim()
    .slice(0, 1000)

export function relayAllowed(p, groups) {
  if (groups.length !== 1) return false
  try {
    relayProfile(p, groups[0])
    return true
  } catch {
    return false
  }
}
export function spoolRelay(p, input = {}) {
  if (p !== S.preview || S.view !== 'preview' || !p?.layerFlow?.length)
    throw Error(lx('Zuerst eine Platte mit einem Filament slicen und die Vorschau öffnen.'))
  call('stopPreview')
  const groups = feedCurves(p, S.inventory.spools)
  if (!relayAllowed(p, groups))
    throw Error(lx('Restrollen lassen sich für einen Druck mit genau einem verwendeten Filament planen.'))
  const group = groups[0],
    profile = relayProfile(p, group),
    plate = S.plate,
    serial = S.serial
  const candidates = () => (p.external ? [] : relayCandidates(S.inventory, profile))
  const all = candidates(),
    linked = all.find((r) => r.id === group.spool)
  const reserve = clamp(Number(input.reserve ?? S.config.rates?.reserve) || 0, 0, 1000)
  const limit = relayLimit(p, plate, p.external ? {} : process())
  let manual = 0,
    rolls = [],
    plan,
    view,
    busy = false,
    aborted = false,
    proof = null,
    problem = '',
    scheduled
  function manualRoll(stock, tone) {
    const n = ++manual
    return {
      name: (lx('Rolle')+' ') + n,
      color: color(tone, colors[(n - 1) % colors.length]),
      stock: stock ?? NaN,
      raw: decimal(stock),
    }
  }
  if (linked && (input.stock === undefined || input.stock === linked.stock)) rolls.push(linked)
  else rolls.push(manualRoll(input.stock, profile.color))

  const d = modal({
    title: lx('Restrollen kombinieren'),
    subtitle: shortMat(profile.material) || profile.type || lx('Vorschau'),
    icon: 'spool',
    cls: 'rr-modal',
    width: 1074,
    body:
      '<div class="rr-grid"><section class="rr-plan">' +
      ('<div class="rr-stage"><div class="rr-model"></div><div class="rr-head"><strong>'+lx('Farben je Schicht')+'</strong>') +
      iconButton(0, 'home', lx('Ansicht zurücksetzen'), 'rotate-ccw') +
      '</div><div class="rr-scale"><input type="range" min="1" value="' +
      p.layers.length +
      '" max="' +
      p.layers.length +
      ('" id="rr-through" aria-label="'+lx('Bis Schicht anzeigen')+'"><output id="rr-layer"></output></div></div>') +
      '<div id="rr-banner" aria-live="polite"></div><div id="rr-steps"></div></section>' +
      ('<section class="rr-options"><div class="line"><h3>'+lx('Verfügbare Rollen')+'</h3>') +
      tag(grams(group.mass) + (' '+lx('Bedarf'))) +
      '</div>' +
      ('<p class="rr-copy">'+lx('Nur gleiches Material für dasselbe Druckprofil verwenden. Netto wiegen, ohne Spulenkörper.')+'</p>') +
      '<div id="rr-list"></div><div class="rr-add">' +
      button('add', lx('Eigene Rolle'), 'plus') +
      ('<select id="rr-inventory" aria-label="'+lx('Restrolle aus Bestand übernehmen')+'"></select></div>') +
      '<p class="rr-info" id="rr-match"></p>' +
      '<div class="rr-settings">' +
      amount('reserve', lx('Reserve in %'), reserve) +
      amount('prime', lx('Extra je Wechsel in g'), 0) +
      '</div>' +
      ('<label class="rr-choice"><input type="checkbox" id="rr-order" checked> '+lx('Möglichst wenige Wechsel')+'</label>') +
      '<label class="rr-choice"><input type="checkbox" id="rr-first" ' +
      (linked || Number.isFinite(input.stock) ? 'checked' : '') +
      ('> '+lx('Mit der obersten Rolle beginnen')+'</label>') +
      '<div id="rr-proof" role="status"></div><label class="rr-choice rr-confirm" hidden><input type="checkbox" id="rr-ok"><span></span></label>' +
      ('<details><summary>'+lx('Wie wird geplant?')+'</summary><p>'+lx('Die Vorschau zählt nur ganze Schichten. Grau markiert ungedeckte Bereiche. Die Reserve ist ein Aufschlag auf den Bedarf. Für das Einlegen jeder weiteren Rolle kannst du zusätzliches Material in Gramm einrechnen.')+'</p><p>'+lx('Bei fester Reihenfolge überspringt Kite Rollen, die die nächste Schicht nicht schaffen. Mit der ersten Rolle als Pflicht bleibt der Plan dann offen. Bei wenigen Wechseln bevorzugt Kite unter gleich guten Lösungen die kleinste Summe geladener Restmengen.')+'</p><p>'+lx('Die 3D-Ansicht zeigt Wunschfarben. Pausen ändern weder Materialprofil noch Temperatur. Wartezeiten sind unbekannt. Keine Reservierung oder Abbuchung. Bei einem Druck mit automatischer Verbrauchserfassung die Zuordnung vor jedem Wechsel prüfen.')+'</p></details></section></div>'),
    foot:
      button('csv', 'CSV', 'download', 'ghost') +
      ('<span class="rr-foot grow">'+lx('Nur Planung · Bestand bleibt unverändert')+'</span>') +
      btn('dismiss', lx('Schließen'), '', 'ghost') +
      button('test', lx('Pausen testen'), 'play', 'primary') +
      button('create', lx('Kopie anlegen'), 'copy', 'primary'),
    onClose: () => {
      cancelAnimationFrame(scheduled)
      view?.dispose()
      if (busy && !aborted) cancel()
    },
  })
  const el = (id) => $('#rr-' + id, d),
    curr = () => p === S.preview && S.view === 'preview' && S.serial === serial && S.plate === plate
  const list = el('list'),
    confirm = el('ok'),
    test = el('test'),
    create = el('create'),
    info = el('proof'),
    through = el('through')
  function draw() {
    cancelAnimationFrame(scheduled)
    el('layer').value = (lx('Schicht')+' ') + through.value + ' / ' + p.layers.length
    scheduled = requestAnimationFrame(() => {
      if (d.open) view?.show(plan, rolls, +through.value)
    })
  }
  function stable() {
    if (!curr()) throw Error(lx('Das Projekt hat sich geändert. Die aktuelle Platte neu slicen.'))
    const eligible = candidates()
    for (const r of rolls)
      if (
        r.id &&
        !eligible.some(
          (v) => v.id === r.id && v.stock === r.stock && v.color === r.color && v.name === r.name
        )
      )
        throw Error(lx('Der Bestand hat sich geändert. Die Restrollen bitte neu öffnen.'))
  }
  function row(r, i) {
    const label = h(r.name),
      tone = color(r.color)
    const flag = r.id ? ' disabled' : ''
    return (
      '<div class="rr-roll">' +
      '<input aria-label="Farbe Rolle ' +
      (i + 1) +
      '" type="color" data-color="' +
      i +
      '" value="' +
      tone +
      '"' +
      flag +
      '>' +
      (r.id
        ? '<span class="clip rr-bound" title="' + label + '">' + label + '</span>'
        : '<input class="rr-title" aria-label="Name Rolle ' +
          (i + 1) +
          '" data-title="' +
          i +
          '" maxlength="65" value="' +
          label +
          '">') +
      '<label class="rr-mass"><input inputmode="decimal" aria-label="Restmenge Rolle ' +
      (i + 1) +
      ' in Gramm" autocomplete="off" data-stock="' +
      i +
      '" maxlength="12" value="' +
      h(r.raw ?? decimal(r.stock)) +
      '"' +
      flag +
      '>g</label>' +
      iconButton(i, 'up', lx('Nach oben'), 'chevron-up', !i) +
      iconButton(i, 'down', lx('Nach unten'), 'chevron-down', i === rolls.length - 1) +
      iconButton(i, 'remove', lx('Rolle entfernen'), 'x') +
      '</div>'
    )
  }
  function rows() {
    list.innerHTML = rolls.map(row).join('')
    const remaining = all.map((r, i) => ({ r, i })).filter(({ r }) => !rolls.some((s) => s.id === r.id))
    const menu = el('inventory')
    menu.innerHTML =
      opt('', (lx('Aus Bestand ·')+' ') + remaining.length) +
      remaining.map(({ r, i }) => opt(i, r.name + ' · ' + grams(r.stock))).join('')
    menu.disabled = rolls.length >= maxRolls || !remaining.length
    el('add').disabled = rolls.length >= maxRolls
    el('match').textContent = p.external
      ? lx('Externe Datei · nur manuelle Testmengen.')
      : !all.length
        ? lx('Keine freie Rolle mit passenden Profildaten.')
        : profile.type + ' · ' + fmt(profile.diameter, 3) + ' mm · ' + fmt(profile.density, 3) + ' g/cm³'
    update()
  }
  function actions() {
    const enough = plan?.complete && plan.events.length > 0 && !limit
    const allowed = !!proof && !busy
    test.hidden = !!proof
    test.disabled = !enough && !busy
    create.hidden = !proof
    create.disabled = !allowed || !confirm.checked
    confirm.closest('label').hidden = !allowed
    el('csv').disabled = busy || !plan
    info.className = problem ? 'rr-failed' : proof ? 'rr-good' : ''
    info.textContent = busy
      ? lx('Pausen und Verbrauch mit dem Druckerprofil nachrechnen …')
      : problem ||
        limit ||
        (proof
          ? proof.commands.join(' / ') +
            ' · ' +
            plan.events.length +
            (plan.events.length === 1 ? (' '+lx('Pausenbefehl gefunden.')) : (' '+lx('Pausenbefehle gefunden.'))) +
            (' '+lx('Der Materialauftrag der jeweiligen Schicht beginnt danach.'))
          : enough
            ? lx('Pausen vor den markierten Schichten am gewählten Profil prüfen.')
            : '')
    if (proof)
      $('span', confirm.closest('label')).textContent =
        (lx('Ich kann mit')+' ') +
        proof.commands.join(' / ') +
        (' '+lx('am Gerät von Hand wechseln und habe die Materialzuordnung geprüft.'))
  }
  function update() {
    proof = null
    problem = ''
    confirm.checked = false
    plan = null
    const banner = el('banner'),
      steps = el('steps')
    steps.replaceChildren()
    try {
      plan = planRelay(group, rolls, {
        reserve: numeric(el('reserve').value),
        prime: numeric(el('prime').value),
        keepFirst: el('first').checked,
        optimize: el('order').checked,
      })
      const n = plan.steps.length
      banner.className = plan.complete ? 'rr-good' : 'rr-warn'
      const why = plan.complete
        ? (lx('Alle')+' ') + p.layers.length + (' '+lx('Schichten ·')+' ') + (n - 1) + (' '+lx('Wechsel'))
        : plan.firstBlocked
          ? lx('Erste Rolle zu knapp')
          : (lx('Offen ab Schicht')+' ') + (plan.missing.i + 1)
      const extra = plan.complete
        ? grams(plan.required) + (' '+lx('inkl. Puffer'))
        : (n ? (lx('Weitere Rolle mit')+' ') : (lx('Eine Rolle mit')+' ')) +
          fmt(Math.ceil((plan.additional - 1e-8) * 100) / 100, 2) +
          (' '+lx('g für den Rest'))
      banner.innerHTML = '<div class="line"><b>' + why + '</b><span>' + extra + '</span></div>'
      const end = p.layers.length
      banner.innerHTML +=
        '<div class="rr-bar">' +
        plan.steps
          .map(
            (s) =>
              '<i style="left:' +
              ((s.from - 1) * 100) / end +
              '%;width:' +
              ((s.to - s.from + 1) * 100) / end +
              '%;background:' +
              color(rolls[s.index].color) +
              '"></i>'
          )
          .join('') +
        '</div>'
      steps.innerHTML =
        plan.steps
          .map((s, i) => {
            const roll = rolls[s.index]
            return (
              '<button type="button" data-until="' +
              s.to +
              '">' +
              chip(roll.color, i + 1) +
              '<span><b class="clip">' +
              h(roll.name || (lx('Rolle')+' ') + (s.index + 1)) +
              ('</b><small>'+lx('Schicht')+' ') +
              s.from +
              '–' +
              s.to +
              '</small></span><span><b>' +
              (i ? (lx('Pause vor')+' ') + s.from : lx('Druckbeginn')) +
              '</b><small>Z ' +
              fmt(s.z, 3) +
              ' mm' +
              (s.start ? (' '+lx('· ca.')+' ') + time(s.start) : '') +
              '</small></span><span><b>' +
              grams(s.required) +
              '</b><small>' +
              grams(s.remaining) +
              ' frei</small></span></button>'
            )
          })
          .join('') +
        (plan.unused.length
          ? ('<p class="rr-info">'+lx('Nicht eingeplant ·')+' ') +
            h(plan.unused.map((i) => rolls[i].name || (lx('Rolle')+' ') + (i + 1)).join(', ')) +
            '</p>'
          : '')
    } catch (e) {
      banner.className = 'rr-empty'
      banner.textContent = err(e)
    }
    actions()
    draw()
  }
  function draft() {
    const copy = newPlate(((lx('Restrollen ·')+' ') + plate.name).slice(0, 78))
    copy.models = copyModels(plate.models, true)
    copy.tower = clone(plate.tower)
    copy.processProfile = copyProcess()
    copy.events = clone(plan.events)
    return copy
  }
  function lock(on) {
    busy = on
    for (const el of $$('input,button,select', d)) {
      if (el === test || el === through || el.hasAttribute('data-home')) continue
      if (on) {
        if (!el.disabled) el.dataset.resume = '1'
        el.disabled = true
      } else if (el.dataset.resume) {
        el.disabled = false
        delete el.dataset.resume
      }
    }
    test.innerHTML = on ? lx('Abbrechen') : ic('play', 15) + lx('Pausen testen')
    actions()
  }
  function cancel() {
    if (busy && !aborted) {
      aborted = true
      api.cancel().catch(() => {})
    }
  }
  async function trial() {
    if (busy) {
      cancel()
      return
    }
    if (!plan?.events.length || limit) return
    stable()
    aborted = false
    problem = ''
    proof = null
    const copy = draft(),
      block = checkPlate(copy).find((v) => v.level === 'block')
    if (block) throw Error(block.text)
    lock(true)
    try {
      const result = await api.estimate({ ...job(copy), verifyRelay: true })
      if (aborted || !d.open) return
      stable()
      proof = { copy, commands: proveRelay(p, plan, result) }
    } catch (e) {
      problem = err(e)
    } finally {
      if (aborted) problem = lx('Test abgebrochen.')
      if (d.open) {
        lock(false)
        if (proof) confirm.closest('label').scrollIntoView({ block: 'nearest' })
      } else busy = false
    }
  }
  async function accept() {
    if (busy || !confirm.checked || !proof || !plan?.complete || !plan.events.length || limit) return
    stable()
    if (S.plates.length >= 96) throw Error(lx('Für die Kopie ist keine Druckplatte mehr frei.'))
    const copy = proof.copy
    copy.note = localNote(plate, rolls, plan, proof.commands)
    const remembered=rememberRelay(copy,p,rolls,plan)
    d.close()
    await navigate('prepare')
    if (S.serial !== serial || S.plate !== plate) throw Error(lx('Das Projekt hat sich geändert.'))
    edit(
      lx('Restrollen kombinieren'),
      () => {
        S.plates.push(copy)
        S.current = S.plates.length - 1
        select(copy.models, false)
        S.showcase = false
        S.tool = 'select'
      },
      'plates'
    )
    S.renderer.view('focus')
    toast(
      (lx('Kopie mit')+' ') +
        copy.events.length +
        (' '+lx('Pausen angelegt.')+' ') + (remembered?lx('Für einen Spulenbeleg jetzt neu slicen und auf Datenträger kopieren.'):lx('Wechselplan in der Plattennotiz. Vor dem Drucken neu slicen und prüfen.')),
      'info',
      6600
    )
  }
  async function report() {
    if (!plan || busy) return
    if (await api.saveFile({ name: lx('Restrollen'), format: 'csv', data: relayReport(group, rolls, plan) }))
      toast(lx('Wechselplan gespeichert.'))
  }
  const fail = (e) => {
    if (d.open) {
      proof = null
      confirm.checked = false
      problem = err(e)
      actions()
    } else toast(err(e), 'error')
  }
  test.onclick = () => trial().catch(fail)
  create.onclick = () => accept().catch(fail)
  confirm.onchange = actions
  el('csv').onclick = () => report().catch(fail)
  el('inventory').onchange = (e) => {
    if (busy || e.target.value === '' || rolls.length >= maxRolls) return
    const r = all[+e.target.value]
    if (!r || rolls.some((v) => v.id === r.id)) return
    const i = rolls.findIndex((v) => !v.id && !Number.isFinite(v.stock) && !v.raw)
    if (i >= 0) rolls[i] = r
    else rolls.push(r)
    rows()
  }
  el('add').onclick = () => {
    if (rolls.length >= maxRolls || busy) return
    rolls.push(manualRoll())
    rows()
    $('[data-stock="' + (rolls.length - 1) + '"]', d).focus()
  }
  d.addEventListener('click', (e) => {
    const target = e.target.closest('button')
    if (!target || target.disabled) return
    const a = target.dataset
    if (a.home != null) view?.reset()
    if (a.until) {
      through.value = a.until
      draw()
      return
    }
    if (busy) return
    if (a.remove != null) {
      rolls.splice(+a.remove, 1)
      rows()
    }
    if (a.up != null || a.down != null) {
      const from = +(a.up ?? a.down),
        to = from + (a.up != null ? -1 : 1)
      if (to < 0 || to >= rolls.length) return
      ;[rolls[from], rolls[to]] = [rolls[to], rolls[from]]
      el('order').checked = false
      rows()
    }
  })
  d.addEventListener('input', (e) => {
    const t = e.target,
      a = t.dataset
    if (busy || t === confirm || t === el('inventory')) return
    if (t === through) {
      draw()
      return
    }
    if (a.color != null) rolls[+a.color].color = color(t.value)
    if (a.title != null) rolls[+a.title].name = t.value
    if (a.stock != null) {
      const r = rolls[+a.stock]
      r.raw = t.value
      r.stock = numeric(t.value)
    }
    update()
  })
  d.addEventListener('cancel', (e) => {
    if (busy) {
      e.preventDefault()
      cancel()
    }
  })
  const host = $('.rr-model', d)
  try {
    if (p.segments > 1200000) throw Error('detail')
    view = new SpoolView(host)
    view.load(p)
  } catch {
    view?.dispose()
    view = null
    host.textContent = lx('Für diese Vorschau steht der Schichtplan ohne zusätzliche 3D-Ansicht zur Verfügung.')
    $('.rr-stage', d).classList.add('rr-lite')
  }
  rows()
}

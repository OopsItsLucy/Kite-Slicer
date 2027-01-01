import {
  S,
  api,
  $,
  $$,
  h,
  ic,
  btn,
  chip,
  fmt,
  grams,
  time,
  modal,
  toast,
  err,
  shortMat,
  clamp,
} from './base.mjs'
import { relayAllowed, spoolRelay } from './spool-relay.mjs'
import { feedCurves, reachAt, reachPlan, reachCSV, pauseLimit } from '../core/reach.mjs'

const slots = (g) => g.slots.map((s) => s.index + 1).join(' + ')
const label = (g) => g.name || shortMat(g.slots[0]?.material) || 'Filament'
const layerText = (i) => 'Schicht ' + fmt(i + 1, 0)
const xy = (x, y) => Number(x).toFixed(1) + ' ' + Number(y).toFixed(1)
const amount = (n) => (n === null ? '–' : grams(n))
const amountInput = (n) => (n === null ? '' : String(+n.toFixed(5)).replace('.', ','))
const statusText = {
  enough: 'Reicht aus',
  reserve: 'Reserve knapp',
  short: 'Wechsel nötig',
  unknown: 'Menge offen',
}
const stamp = (p) => (p?.start > 0 ? ' · ca. ' + time(p.start) + ' nach Beginn' : '')

function graph(g, plan, p) {
  if (g.untracked || !g.points.length) return ''
  const end = p.layers.length,
    W = 700,
    H = 172,
    left = 60,
    right = 15,
    top = 13,
    bottom = 145
  const x = (n) => left + (n / end) * (W - right - left)
  const ceiling = Math.max(0.001, g.mass, Math.min(plan.available ?? 0, g.mass * 1.14)) * 1.09
  const y = (q) => bottom - (q / ceiling) * (bottom - top)
  let lastPixel = -1,
    curve = 'M' + xy(left, bottom)
  for (let j = 0; j < g.points.length; j++) {
    const point = g.points[j],
      pixel = Math.round(x(point.i + 1))
    if (pixel === lastPixel && j !== g.points.length - 1) continue
    if (g.points.length < 170)
      curve += ' H' + x(point.i + 1).toFixed(1) + ' V' + y(point.cumulative).toFixed(1)
    else curve += ' L' + xy(x(point.i + 1), y(point.cumulative))
    lastPixel = pixel
  }
  curve += ' H' + x(end)
  const lines = [0, 0.5, 1]
    .map(
      (r) =>
        '<path d="M' +
        xy(left, y(g.mass * r)) +
        'H' +
        x(end) +
        '" class="rg-grid"/><text x="' +
        (left - 9) +
        '" y="' +
        (y(g.mass * r) + 4) +
        '" text-anchor="end">' +
        h(amount(g.mass * r)) +
        '</text>'
    )
    .join('')
  const line =
    plan.available !== null && plan.available < ceiling
      ? '<path class="rg-limit" d="M' + xy(left, y(plan.available)) + 'H' + x(end) + '"/>'
      : ''
  const mark = plan.risk
    ? '<path class="rg-band" d="M' +
      xy(x(plan.risk.i), top) +
      'H' +
      x(end) +
      'V' +
      bottom +
      'H' +
      x(plan.risk.i) +
      'Z"/>'
    : ''
  return (
    '<svg class="reach-chart" viewBox="0 0 ' +
    W +
    ' ' +
    H +
    '" aria-label="Kumulierter Verbrauch in Gramm bis zur jeweiligen Schicht" role="img">' +
    '<defs><linearGradient id="reach-fill" x1="0" x2="0" y1="0" y2="1"><stop stop-color="var(--accent)" stop-opacity=".26"/><stop offset="1" stop-color="var(--accent)" stop-opacity=".015"/></linearGradient></defs>' +
    lines +
    mark +
    '<path d="' +
    curve +
    'V' +
    bottom +
    'Z" fill="url(#reach-fill)"/><path d="' +
    curve +
    '" class="rg-actual"/>' +
    line +
    '<text x="' +
    left +
    '" y="165">Start</text><text x="' +
    (W - right) +
    '" y="165" text-anchor="end">' +
    layerText(end - 1) +
    '</text>' +
    '<path id="rg-marker" class="rg-marker"/><circle id="rg-disk" r="4.3" stroke="var(--base)" stroke-width="2" fill="var(--accent)"/></svg>'
  )
}
function reason(g, q, typed) {
  let text = ''
  if (q.situation === 'unknown')
    text = 'Restmenge eintragen oder eine Spule mit dem Materialplatz verknüpfen.'
  if (q.situation === 'enough')
    text = 'Nach dem Druck bleiben voraussichtlich ' + amount(q.balance) + ' auf der Spule.'
  if (q.situation === 'reserve')
    text =
      'Für den Druck selbst reicht das Material rechnerisch. Für die gewünschte Reserve fehlen ' +
      amount(q.short) +
      '.'
  if (q.situation === 'short')
    text =
      'Für den Druck fehlen ca. ' +
      amount(-q.balance) +
      '.' +
      (q.reserve ? ' Einschließlich Reserve fehlen ' + amount(q.short) + '.' : '')
  if (g.untracked) text += ' Für einen Teil des Verbrauchs ist die Schicht unbekannt.'
  let top = q.risk
    ? (q.risk.i === 0 ? 'Bedarf schon in Schicht 1' : 'Vor ' + layerText(q.risk.i) + ' prüfen') +
      stamp(q.risk)
    : statusText[q.situation]
  return (
    '<div class="reach-note ' +
    q.situation +
    '">' +
    ic(
      q.situation === 'enough' ? 'circle-check' : q.situation === 'unknown' ? 'info' : 'triangle-alert',
      20
    ) +
    '<div><b>' +
    h(top) +
    '</b><p>' +
    h(text) +
    '</p></div></div>' +
    '<div class="reach-values">' +
    [
      ['Bedarf', amount(g.mass)],
      ['Mit Reserve', amount(q.needed)],
      [typed ? 'Testmenge' : g.spool ? 'Lagerbestand' : 'Restmenge', amount(q.stock)],
      [
        'Ohne Reserve bis',
        q.empty
          ? 'Vor ' + layerText(q.empty.i)
          : q.situation === 'enough' || q.situation === 'reserve'
            ? 'Druckende'
            : '–',
      ],
    ]
      .map(([key, v]) => '<span><small>' + h(key) + '</small><b>' + h(v) + '</b></span>')
      .join('') +
    '</div>'
  )
}
export function layerReach(p, current, spiral, go) {
  const groups = feedCurves(p, S.inventory.spools)
  let reserve = clamp(Number(S.config.rates?.reserve) || 0, 0, 1000),
    group,
    plan,
    limit
  const sim = new Map()
  const cards = groups
    .map(
      (g, i) =>
        '<button type="button" class="rg-tool" data-rg-tool="' +
        i +
        '">' +
        chip(g.slots[0].color, slots(g)) +
        '<span><b class="clip">' +
        h(label(g)) +
        '</b><small>' +
        h(amount(g.mass)) +
        ' · ' +
        (g.spool ? 'Platz ' + slots(g) : 'Ohne Spule') +
        '</small></span></button>'
    )
    .join('')
  const d = modal({
    title: 'Reicht die Spule?',
    icon: 'spool',
    cls: 'reach',
    width: 795,
    subtitle: fmt(p.layers.length, 0) + ' Schichten · ' + time(p.stats.seconds) + ' · Vorschau',
    body:
      '<div class="reach-list">' +
      cards +
      '</div><div class="reach-fields">' +
      '<label>Restmenge in g<input id="rg-stock" inputmode="decimal" placeholder="z. B. 50" maxlength="12" autocomplete="off"></label>' +
      '<label>Reserve in %<input id="rg-reserve" inputmode="decimal" maxlength="8" value="' +
      h(amountInput(reserve)) +
      '"></label>' +
      '<button class="btn small" type="button" id="rg-reset">Zurücksetzen</button><small>Reine Planung. Dein Bestand bleibt unverändert.</small></div>' +
      '<div class="rg-summary" aria-live="polite"></div>' +
      '<div class="rg-plot"><div class="rg-legend"><span>Verbrauch</span><span id="rg-key">Verfügbar mit Reserve</span></div><div class="rg-figure"></div>' +
      '<input id="rg-layer" type="range" min="1" max="' +
      p.layers.length +
      '" step="1" aria-label="Schicht für den Verbrauch wählen">' +
      '<div class="rg-reading"><b></b><small></small></div></div>' +
      '<div class="rg-remark"></div><details><summary>Wie wird gerechnet?</summary>' +
      '<p>Die Vorschau verteilt das Gewicht jedes Platzes auf seine Schichten. Sie nutzt dafür die extrudierten Längen einschließlich erkennbarer Spülbewegungen. Bei fehlenden Angaben wird das Gewicht aus Länge, Durchmesser und Dichte geschätzt. Jede mit mehreren Plätzen verknüpfte Spule zählt nur einmal.</p>' +
      '<p>Die Reserve erhöht den geplanten Bedarf prozentual. Messfehler, Startlinien, interne Spülvorgänge oder nicht erfasste Wechsel können das Ergebnis verschieben. Wäge knappe Spulen nach und plane einen Wechsel frühzeitig. Diese Ansicht startet keinen Wechsel.</p></details>',
    foot:
      '<button type="button" class="btn small ghost" id="rg-csv">' +
      ic('download', 15) +
      'CSV</button>' +
      (relayAllowed(p, groups)
        ? '<button type="button" class="btn small" id="rg-rolls">Restrollen kombinieren</button>'
        : '') +
      '<span class="grow"></span>' +
      btn('dismiss', 'Schließen', '', 'ghost') +
      '<button type="button" class="btn" id="rg-jump">Schicht zeigen</button>' +
      '<button type="button" class="btn primary" id="rg-action">' +
      ic('list-plus', 16) +
      'Schichtaktion prüfen</button>',
  })
  const el = (k) => $('#rg-' + k, d),
    stock = el('stock'),
    pad = el('reserve'),
    slider = el('layer')
  function goTo(i, action) {
    if (p !== S.preview || S.view !== 'preview') {
      d.close()
      return
    }
    d.close()
    go(i, action)
  }
  function updateCursor() {
    const index = Number(slider.value) - 1
    const dose = reachAt(group, index),
      n = index + 1,
      row = p.layers[index]
    if (dose === null || !row) return
    const ceiling = Math.max(0.001, group.mass, Math.min(plan.available ?? 0, group.mass * 1.14)) * 1.09
    const x = 60 + (n / p.layers.length) * 625,
      y = 145 - (dose / ceiling) * 132
    el('marker')?.setAttribute('d', 'M' + xy(x, 13) + 'V145')
    el('disk')?.setAttribute('cx', x)
    el('disk')?.setAttribute('cy', y)
    $('.rg-reading b', d).textContent = layerText(index) + ' · Z ' + fmt(row.z, 3) + ' mm'
    $('.rg-reading small', d).textContent =
      'Verbraucht ' +
      amount(dose) +
      (plan.stock === null ? '' : ' · Saldo ' + amount(plan.stock - dose)) +
      (row.elapsed ? ' · ' + time(row.elapsed) : '')
  }
  function read(input) {
    const v = input.value.trim().replace(',', '.')
    return /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(v) ? Number(v) : NaN
  }
  function refresh(focusRisk) {
    const raw = stock.value.trim()
    const available = raw === amountInput(group.stock) ? group.stock : raw ? read(stock) : null,
      r = read(pad)
    const summary = $('.rg-summary', d),
      plot = $('.rg-plot', d),
      remark = $('.rg-remark', d)
    const invalid = (available !== null && !Number.isFinite(available)) || !Number.isFinite(r) || r > 1000
    if (el('rolls')) el('rolls').disabled = invalid
    el('csv').disabled = el('jump').disabled = invalid || group.untracked > 0
    el('action').hidden = plot.hidden = invalid || group.untracked > 0
    if (invalid) {
      summary.textContent = 'Bitte Restmenge ab 0 g und Reserve zwischen 0 und 1.000 % eintragen.'
      remark.textContent = ''
      return
    }
    reserve = r
    const typed = available !== group.stock
    if (typed) sim.set(group.key, available)
    else sim.delete(group.key)
    plan = reachPlan(group, available, reserve)
    limit = pauseLimit(p, plan, S.plate?.events || [], spiral)
    summary.innerHTML = reason(group, plan, typed)
    el('action').hidden = !plan.risk || !!limit
    if (plan.risk && !limit)
      el('action').innerHTML = ic('list-plus', 16) + 'Aktion vor ' + layerText(plan.risk.i)
    const notes = [
      group.estimated ? 'Gewicht aus den Bewegungen geschätzt.' : '',
      group.slots.length > 1 ? 'Gemeinsame Spule für die Plätze ' + slots(group) + '.' : '',
      limit,
    ].filter(Boolean)
    remark.textContent = notes.join(' ')
    if (!plot.hidden) {
      el('key').hidden = plan.available === null || plan.available > group.mass * 1.23
      el('key').textContent = reserve ? 'Verfügbar nach Reserve' : 'Restmenge zu Beginn'
      $('.rg-figure', d).innerHTML = graph(group, plan, p)
      if (focusRisk) slider.value = 1 + (plan.risk?.i ?? current)
      updateCursor()
    }
  }
  function select(index) {
    group = groups[index]
    for (const entry of $$('.rg-tool', d))
      entry.setAttribute('aria-pressed', String(+entry.dataset.rgTool === index))
    stock.value = amountInput(sim.has(group.key) ? sim.get(group.key) : group.stock)
    pad.value = amountInput(reserve)
    refresh(true)
  }
  for (const entry of $$('.rg-tool', d)) entry.onclick = () => select(+entry.dataset.rgTool)
  el('reset').onclick = () => {
    sim.delete(group.key)
    reserve = clamp(Number(S.config.rates?.reserve) || 0, 0, 1000)
    select(groups.indexOf(group))
  }
  stock.oninput = pad.oninput = () => refresh(true)
  slider.oninput = updateCursor
  $('.rg-figure', d).onclick = (e) => {
    const svg = $('.reach-chart', d)
    if (!svg) return
    const b = svg.getBoundingClientRect()
    slider.value = clamp(
      Math.round(((((e.clientX - b.left) * 700) / b.width - 60) / 625) * p.layers.length),
      1,
      p.layers.length
    )
    updateCursor()
  }
  el('jump').onclick = () => goTo(+slider.value - 1, false)
  el('action').onclick = () => {
    if (!limit && plan.risk) goTo(plan.risk.i, true)
  }
  if (el('rolls'))
    el('rolls').onclick = () => {
      if (p !== S.preview || !plan) return
      d.close()
      try {
        spoolRelay(p, { stock: plan.stock, reserve })
      } catch (e) {
        toast(err(e), 'error')
      }
    }
  el('csv').onclick = async () => {
    try {
      if (
        await api.saveFile({
          name: 'Reichweite-Platz-' + slots(group).replaceAll(' + ', '-'),
          format: 'csv',
          data: reachCSV(group, plan),
        })
      )
        toast('Verbrauchsverlauf gespeichert.')
    } catch (e) {
      toast(err(e), 'error')
    }
  }
  const shortage = groups.findIndex((g) => g.stock !== null && g.stock < g.mass * (1 + reserve / 100))
  select(Math.max(0, shortage))
}

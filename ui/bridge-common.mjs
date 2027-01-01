import { lx } from './language.mjs'
import { S, h, fmt, clone, ic, toast } from './base.mjs'
import { newPlate, copyModels, copyProcess, edit, select, checkPlate } from './document.mjs'
import { diagram } from './bridge-view.mjs'

const mm = (v) => (Number.isFinite(v) ? fmt(v, 2) + ' mm' : '–')
const degrees = (v) => (v == null ? '–' : v === 0 ? lx('Automatisch') : fmt(v, 1) + '°')
const button = (key, title, icon, cls = '') =>
  '<button type="button" class="btn ' +
  cls +
  '" data-bx="' +
  key +
  '">' +
  ic(icon, 15) +
  h(title) +
  '</button>'
function normalPlate() {
  const src = S.plate
  const p = newPlate(src.name)
  p.models = copyModels(src.models, true)
  p.tower = clone(src.tower)
  p.events = clone(src.events)
  p.processProfile = copyProcess(src)
  p.note = src.note || ''
  return p
}
function summary(c) {
  const p = c?.proof
  if (!p || !p.count) return ''
  return (
    '<span>' +
    lx('Richtung') +
    ' ' +
    degreesAxis(p.axes[0]?.axis) +
    '</span><span>' +
    p.spans +
    ' / ' +
    p.count +
    ' ' +
    lx('beidseitig') +
    '</span><strong>' +
    mm(p.peak) +
    '</strong>'
  )
}
const degreesAxis = (x) => (x == null ? '–' : fmt(x, 0) + '°')
function map(title, k) {
  return (
    '<section class="bx-map"><header><b data-bx-title="' +
    k +
    '">' +
    h(title) +
    '</b><span data-bx-layer="' +
    k +
    '"></span></header><canvas class="bx-canvas" data-bx-map="' +
    k +
    '" role="img"></canvas><div class="bx-measures" data-bx-info="' +
    k +
    '"></div></section>'
  )
}

const bridgeViews = () =>
  '<div class="bx-both">' +
  map(lx('Ausgang'), 'left') +
  map(lx('Vergleich'), 'right') +
  '</div>' +
  ('<div class="bx-legend"><span>' +
    lx('Auflage darunter') +
    '</span><span>' +
    lx('Beide Enden aufliegend') +
    '</span><span>' +
    lx('Auflage unklar') +
    '</span><span>' +
    lx('Längste Strecke') +
    '</span><select aria-label="' +
    lx('Brückenschicht') +
    '" name="plane" hidden></select></div>')
function drawViews(el, before, after, original, current) {
  for (const [side, layer, c] of [
    ['left', before, original],
    ['right', after, current],
  ]) {
    const canvas = el('[data-bx-map="' + side + '"]')
    const info = el('[data-bx-info="' + side + '"]')
    const name =
      side === 'left'
        ? lx('Ausgang') + (c ? ' · ' + degrees(c.angle) : '')
        : c && c !== original
          ? lx('Variante ·') + ' ' + degrees(c.angle)
          : c
            ? lx('Ausgang beibehalten')
            : lx('Vergleich')
    el('[data-bx-title="' + side + '"]').textContent = name
    el('[data-bx-layer="' + side + '"]').textContent = layer ? 'Z ' + mm(layer.z) : ''
    info.innerHTML = summary(c)
    canvas.setAttribute(
      'aria-label',
      name +
        (layer
          ? ' ' +
            lx('· Schicht') +
            ' ' +
            (layer.layer + 1) +
            (' ' + lx('· längste Strecke') + ' ') +
            mm(layer.longest)
          : ' ' + lx('· keine Daten'))
    )
    diagram(canvas, layer)
  }
}

function appendPlate(p) {
  const blocked = checkPlate(p).find((x) => x.level === 'block')
  if (blocked) throw Error(blocked.text)
  edit(
    lx('Brückenrichtung'),
    () => {
      S.plates.push(p)
      S.current = S.plates.length - 1
      select(
        p.models.filter((m) => m.printable && m.role === 'part'),
        false
      )
      S.showcase = false
      S.tool = 'select'
    },
    'plates'
  )
  S.renderer.view('focus')
  toast(lx('Vergleichskopie erstellt. Vor dem Druck neu slicen und prüfen.'))
  return true
}

export { mm, degrees, button, normalPlate, bridgeViews, drawViews, appendPlate }

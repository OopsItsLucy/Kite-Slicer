import {lx} from './language.mjs'
import { S, h, ic, $, $$, readable, clamp } from './base.mjs'
import { pictureButton, connectPicture } from './image-source.mjs'
import { printerArt } from './printer-art.mjs'
import { deviceForLabel } from '../core/printer-name.mjs'
import {
  pictureKey,
  normalizePicture,
  suggestedMonogram,
  cropArea,
  getPicture,
} from '../core/printer-picture.mjs'

const swatches = ['#1D7166', '#346B98', '#5351AA', '#A83864', '#B34C28', '#EEB549', '#45536C']
function illustration(e, pic, eager = true) {
  if (pic?.kind === 'photo') return '<img class="pp-photo" src="' + h(pic.url) + '" alt="">'
  if (pic?.kind === 'badge')
    return (
      '<span class="pp-badge" aria-hidden="true" style="--dye:' +
      pic.tint +
      ';--pp-text:' +
      readable(pic.tint) +
      ';--pp-em:' +
      ([...pic.text].length > 3 ? 25 : [...pic.text].length === 3 ? 33 : 44) +
      'cqi">' +
      h(pic.text) +
      '</span>'
    )
  const index = e?.cover || S.boot.catalog.find((x) => x.id === e?.id)?.cover
  return index
    ? '<img loading="' +
        (eager ? 'eager' : 'lazy') +
        '" decoding="async" src="/covers/' +
        h(index) +
        '.png" alt="">'
    : printerArt(e || {}) || ic('printer', 28)
}
export function printerImage(e, cls = '', eager = cls !== 'large', device, variant = e?.custom?.id) {
  if (device === undefined) device = deviceForLabel(S.devices || [], e?.id, variant, S.config.device)
  const key = pictureKey(e?.id, variant, device?.id)
  const pic = getPicture(S.config.printerPictures, key)
  return (
    '<span class="printer-pic ' +
    cls +
    (pic ? ' pp-local' : '') +
    '" data-picture-key="' +
    h(key) +
    '">' +
    illustration(e, pic, eager) +
    '</span>'
  )
}
export function refreshPictures(key, e) {
  const pic = getPicture(S.config.printerPictures, key)
  for (const node of $$('.printer-pic[data-picture-key]'))
    if (node.dataset.pictureKey === key) {
      node.classList.toggle('pp-local', !!pic)
      node.innerHTML = illustration(e, pic)
    }
}

function range(id, label, lo, hi, value) {
  return (
    '<label>' +
    label +
    '<input id="pp-' +
    id +
    '" type="range" min="' +
    lo +
    '" max="' +
    hi +
    '" value="' +
    value +
    '"></label>'
  )
}
export function editorMarkup() {
  return (
    '<div class="pp-box"><div class="pp-preview printer-pic" aria-hidden="true"></div>' +
    ('<div class="pp-options"><div class="pp-switch" role="group" aria-label="'+lx('Druckerbild')+'">') +
    [
      ['original', lx('Modellbild')],
      ['badge', lx('Kürzel')],
      ['photo', lx('Foto')],
    ]
      .map(([value, label]) => '<button type="button" data-portrait="' + value + '">' + label + '</button>')
      .join('') +
    ('</div><div class="pp-hint" data-panel="original">'+lx('Das Bild aus dem Druckerkatalog verwenden.')+'</div>') +
    ('<div data-panel="badge" hidden><div class="pp-letters"><input id="pp-code" aria-label="'+lx('Kürzel')+'" placeholder="K1" maxlength="8" autocomplete="off"><input type="color" id="pp-dye" aria-label="'+lx('Farbe des Kürzels')+'"></div><div class="pp-swatches">') +
    swatches
      .map(
        (t) =>
          '<button type="button" style="--dye:' +
          t +
          '" data-tint="' +
          t +
          '" aria-label="Farbe ' +
          t +
          '"></button>'
      )
      .join('') +
    '</div></div>' +
    '<div data-panel="photo" hidden>' +
    pictureButton(lx('Eigenes Foto')) +
    '</div></div>' +
    '<div class="pp-range" hidden>' +
    range('scale', 'Zoom', 100, 400, 100) +
    range('x', lx('Seitlich'), 0, 100, 50) +
    range('y', lx('Vertikal'), 0, 100, 50) +
    '</div>' +
    ('<p class="pp-hint pp-private" hidden>'+lx('Kite speichert nur den sichtbaren Ausschnitt auf diesem Computer. Das Bild bleibt aus Projekten und exportierten Sicherungen heraus.')+'</p></div>')
  )
}

export function linkEditor(d, e, key, name, notify) {
  const previous = getPicture(S.config.printerPictures, key)
  const preview = $('.pp-preview', d),
    zone = $('[data-panel="photo"]', d),
    code = $('#pp-code', d),
    dye = $('#pp-dye', d)
  const scale = $('#pp-scale', d),
    x = $('#pp-x', d),
    y = $('#pp-y', d)
  const cropped = document.createElement('canvas')
  cropped.width = cropped.height = 256
  let mode = previous?.kind || 'original',
    source,
    drag,
    typed = mode === 'badge'
  dye.value = previous?.tint || swatches[0]
  code.value = previous?.text || suggestedMonogram(name.value)
  function resetCrop() {
    scale.value = 100
    x.value = 50
    y.value = 50
  }
  function paint() {
    const area = cropArea(
      source.width,
      source.height,
      Number(scale.value) / 100,
      Number(x.value) / 100,
      Number(y.value) / 100
    )
    x.disabled = area.edge >= source.width
    y.disabled = area.edge >= source.height
    const draw = cropped.getContext('2d')
    draw.imageSmoothingQuality = 'high'
    draw.clearRect(0, 0, 256, 256)
    draw.drawImage(source, area.x, area.y, area.edge, area.edge, 0, 0, 256, 256)
    if (preview.firstChild !== cropped) preview.replaceChildren(cropped)
  }
  function value() {
    if (mode === 'original') return null
    if (mode === 'badge') return normalizePicture({ kind: 'badge', text: code.value, tint: dye.value })
    if (!source) {
      if (previous?.kind === 'photo') return previous
      throw Error(lx('Bitte ein Foto wählen oder zurück zum Modellbild wechseln.'))
    }
    for (const quality of [0.86, 0.74, 0.56]) {
      const url = cropped.toDataURL('image/webp', quality)
      if (url.length <= 65536) return normalizePicture({ kind: 'photo', url })
    }
    throw Error(lx('Der Bildausschnitt ist zu groß. Ein anderes Foto wählen.'))
  }
  function render() {
    notify('')
    for (const b of $$('[data-portrait]', d))
      b.setAttribute('aria-pressed', String(mode === b.dataset.portrait))
    for (const area of $$('[data-panel]', d)) area.hidden = area.dataset.panel !== mode
    for (const b of $$('[data-tint]', d))
      b.setAttribute('aria-pressed', String(b.dataset.tint.toLowerCase() === dye.value))
    $('.pp-range', d).hidden = mode !== 'photo' || !source
    $('.pp-private', d).hidden = mode !== 'photo'
    preview.classList.toggle('pp-local', mode !== 'original')
    if (mode === 'photo' && source) return paint()
    let pic
    try {
      pic = value()
    } catch {}
    preview.innerHTML =
      pic || mode === 'original' ? illustration(e, pic) : ic(mode === 'photo' ? 'image' : 'type', 34)
  }
  const release = connectPicture(zone, {
    side: 1024,
    error: notify,
    load: (img) => {
      source = document.createElement('canvas')
      source.width = img.width
      source.height = img.height
      source.getContext('2d').putImageData(new ImageData(img.data, img.width, img.height), 0, 0)
      resetCrop()
      render()
    },
  })
  d.addEventListener('close', release, { once: true })
  d.addEventListener('click', (ev) => {
    const b = ev.target.closest('button')
    if (!b) return
    if (b.dataset.portrait) {
      mode = b.dataset.portrait
      render()
    }
    if (b.dataset.tint) {
      dye.value = b.dataset.tint
      render()
    }
  })
  for (const v of [scale, x, y, dye, code])
    v.oninput = () => {
      if (v === code) typed = true
      render()
    }
  name.addEventListener('input', () => {
    if (!typed) {
      code.value = suggestedMonogram(name.value)
      if (mode === 'badge') render()
    }
  })
  cropped.onpointerdown = (ev) => {
    if (ev.button !== 0 || !source) return
    cropped.setPointerCapture(ev.pointerId)
    drag = { id: ev.pointerId, startX: ev.clientX, startY: ev.clientY, x: +x.value, y: +y.value }
  }
  cropped.onpointermove = (ev) => {
    if (!drag || drag.id !== ev.pointerId) return
    const { edge } = cropArea(source.width, source.height, +scale.value / 100, 0, 0)
    const units = (100 * edge) / Math.max(1, cropped.clientWidth)
    if (!x.disabled)
      x.value = clamp(drag.x - ((ev.clientX - drag.startX) * units) / (source.width - edge), 0, 100)
    if (!y.disabled)
      y.value = clamp(drag.y - ((ev.clientY - drag.startY) * units) / (source.height - edge), 0, 100)
    paint()
  }
  cropped.onlostpointercapture = () => {
    drag = undefined
  }
  cropped.ondblclick = () => {
    resetCrop()
    paint()
  }
  render()
  return { value, previous }
}

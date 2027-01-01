// Plan view of the measured free spans between contact patches. The
// underlying layer comes from the same height raster as the analysis.
import { fmt } from './base.mjs'
function drawImage(c, img, scale, tx, ty) {
  const { w, h, pitch, x, y, pixels } = img
  const surface = document.createElement('canvas')
  surface.width = w
  surface.height = h
  const s = surface.getContext('2d')
  const rgba = s.createImageData(w, h)
  for (let row = 0; row < h; row++)
    for (let col = 0; col < w; col++) {
      const p = pixels[row * w + col]
      if (!p) continue
      const i = ((h - 1 - row) * w + col) * 4
      rgba.data[i] = p === 1 ? 52 : 92
      rgba.data[i + 1] = p === 1 ? 76 : 79
      rgba.data[i + 2] = p === 1 ? 89 : 130
      rgba.data[i + 3] = 255
    }
  s.putImageData(rgba, 0, 0)
  c.imageSmoothingEnabled = false
  c.drawImage(surface, tx(x), ty(y + h * pitch), w * pitch * scale, h * pitch * scale)
}
export function diagram(canvas, layer) {
  const ratio = Math.min(2, window.devicePixelRatio || 1)
  const w = canvas.clientWidth,
    H = canvas.clientHeight
  if (!(w > 0 && H > 0)) return
  canvas.width = Math.round(w * ratio)
  canvas.height = Math.round(H * ratio)
  const c = canvas.getContext('2d')
  c.scale(ratio, ratio)
  c.fillStyle = '#11191f'
  c.fillRect(0, 0, w, H)
  if (!layer?.image) return
  const { x, y, pitch, w: n, h: m } = layer.image
  const scale = Math.min((w - 26) / (pitch * n), (H - 28) / (pitch * m))
  if (!(scale > 0)) return
  const centre = [x + (pitch * n) / 2, y + (pitch * m) / 2]
  const tx = (u) => w * 0.5 + (u - centre[0]) * scale,
    ty = (v) => H * 0.5 - (v - centre[1]) * scale
  // Reference lattice at 5, 10 or 50 mm depending on physical scale.
  const step = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500].find((k) => k * scale >= 20) || 1000
  c.beginPath()
  for (let u = tx(0) % (step * scale); u < w; u += step * scale) {
    c.moveTo(u, 0)
    c.lineTo(u, H)
  }
  for (let v = ty(0) % (step * scale); v < H; v += step * scale) {
    c.moveTo(0, v)
    c.lineTo(w, v)
  }
  c.lineWidth = 0.6
  c.strokeStyle = '#24303a'
  c.stroke()
  drawImage(c, layer.image, scale, tx, ty)
  const paths = layer.samples.slice().sort((a, b) => (b[4] === 3) - (a[4] === 3))
  let longest = null,
    peak = 0
  // Keep the actual endpoints. Tint the group softly and emphasise a
  // spaced selection of real parallel paths so the angle stays legible.
  const every = Math.max(1, Math.ceil(paths.length / 31))
  let drawn = 0
  for (const p of paths) {
    const [x, y, X, Y, banks] = p
    const span = Math.hypot(X - x, Y - y),
      ok = banks === 3
    if (span > peak) {
      peak = span
      longest = p
    }
    c.beginPath()
    c.moveTo(tx(x), ty(y))
    c.lineTo(tx(X), ty(Y))
    const show = !ok || drawn++ % every === 0
    c.lineWidth = ok ? (show ? 1.5 : Math.max(0.7, Math.min(1, 0.12 * scale))) : 2.1
    c.strokeStyle = ok ? (show ? '#6de8c5' : 'rgba(104,224,201,.14)') : '#ff9b72'
    c.stroke()
  }
  if (longest) {
    const [x, y, X, Y, banks] = longest
    const color = banks === 3 ? '#e1fff6' : '#ffca96'
    c.lineWidth = 2
    c.strokeStyle = color
    c.fillStyle = color
    c.beginPath()
    c.moveTo(tx(x), ty(y))
    c.lineTo(tx(X), ty(Y))
    c.stroke()
    for (const [a, b, contact] of [
      [x, y, banks & 1],
      [X, Y, banks & 2],
    ]) {
      c.beginPath()
      c.arc(tx(a), ty(b), 3.2, 0, Math.PI * 2)
      c.fillStyle = contact ? color : '#11191f'
      c.fill()
      c.stroke()
    }
  }
  c.lineWidth = 1.5
  c.strokeStyle = '#8499a5'
  c.fillStyle = '#c2d0d5'
  c.font = '11px "Segoe UI",sans-serif'
  const length = step * scale
  if (length + 70 < w) {
    c.fillStyle = 'rgba(17,25,31,.85)'
    c.fillRect(6, H - 25, length + 64, 21)
    c.beginPath()
    c.moveTo(14, H - 17)
    c.lineTo(14, H - 12)
    c.lineTo(14 + length, H - 12)
    c.lineTo(14 + length, H - 17)
    c.stroke()
    c.fillStyle = '#c2d0d5'
    c.fillText(fmt(step, 1) + ' mm', 21 + length, H - 11)
  }
}

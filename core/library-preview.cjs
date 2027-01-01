'use strict'
// A small orthographic renderer for the isolated library worker. Preview
// pixels always come from validated local geometry, never from a PNG, SVG,
// URL or script supplied in an imported collection.
const { deflateSync, crc32 } = require('node:zlib')
const { solids, worldMesh } = require('./library-model.mjs')
const { readMask } = require('./annotations.mjs')

function png(w, h, rgba) {
 const chunk = (name, data) => {
  const b = Buffer.alloc(12 + data.length)
  b.writeUInt32BE(data.length, 0)
  b.write(name, 4)
  data.copy(b, 8)
  b.writeUInt32BE(crc32(b.subarray(4, -4)), 8 + data.length)
  return b
 }
 const info = Buffer.alloc(13)
 info.writeUInt32BE(w); info.writeUInt32BE(h, 4)
 info[8] = 8; info[9] = 6
 const scan = Buffer.alloc(h * (1 + w * 4))
 for (let y = 0; y < h; y++) rgba.copy(scan, y * (1 + w * 4) + 1, y * w * 4, (y + 1) * w * 4)
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', info), chunk('IDAT', deflateSync(scan)), chunk('IEND', Buffer.alloc(0))])
}

function renderCover(doc, index, view = 0) {
 const models = solids(doc.plates[index]?.models || [])
 if (!models.length) return null
 const W = 720, H = 480
 const angle = (31 + view * 90) * Math.PI / 180
 const c = Math.cos(angle), s = Math.sin(angle), v = .596, h = Math.sqrt(1 - v * v)
 const colors = (doc.plates[index].materialProfile || doc.setup).tools.map(t => [1,3,5].map(i => parseInt(t.color.slice(i, i + 2), 16)))
 const transformed = new Map()
 let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, z0 = -Infinity
 let cached = 0
 function project(model) {
  const points = worldMesh(model)
  for (let i = 0; i < points.length; i += 3) {
   const a = points[i], b = points[i + 1], z = points[i + 2], q = s * a - c * b
   const x = c * a + s * b, y = q * v - z * h, depth = q * h + z * v
   minX = Math.min(minX, x); maxX = Math.max(maxX, x)
   minY = Math.min(minY, y); maxY = Math.max(maxY, y)
   z0 = Math.max(z0, depth)
   points[i] = x; points[i + 1] = y; points[i + 2] = depth
  }
  return points
 }
 for (const m of models) {
  const points = project(m)
  if (cached + points.byteLength <= 64 * 1024 ** 2) {
   transformed.set(m, points)
   cached += points.byteLength
  }
 }
 const scale = Math.min(W / (maxX - minX || 1), H / (maxY - minY || 1)) * .895
 const tx = (W - (minX + maxX) * scale) / 2, ty = (H - (minY + maxY) * scale) / 2
 const depth = new Float32Array(W * H).fill(-Infinity)
 const frame = new Uint8ClampedArray(W * H * 3)
 let cost = 0
 for (const m of models) {
  const p = transformed.get(m) || project(m)
  transformed.delete(m)
  for (let j = 0; j < p.length; j += 3) {
   p[j] = p[j] * scale + tx
   p[j + 1] = p[j + 1] * scale + ty
   p[j + 2] = (p[j + 2] - z0) * scale
  }
  for (let i = 0; i < p.length; i += 9) {
   const x = p[i], y = p[i+1], z = p[i+2]
   const ax = p[i+3] - x, ay = p[i+4] - y, az = p[i+5] - z
   const bx = p[i+6] - x, by = p[i+7] - y, bz = p[i+8] - z
   const det = ax * by - ay * bx
   if (Math.abs(det) < 1e-8) continue
   const left = Math.max(0, Math.ceil(x + Math.min(ax, bx, 0) - .5))
   const right = Math.min(W-1, Math.floor(x + Math.max(ax, bx, 0) - .5))
   const top = Math.max(0, Math.ceil(y + Math.min(ay, by, 0) - .5))
   const bottom = Math.min(H-1, Math.floor(y + Math.max(ay, by, 0) - .5))
   if (right < left || bottom < top) continue
   // Bound pathological inputs made up of millions of overlapping faces.
   cost += (right - left + 1) * (bottom - top + 1)
   if (cost > 120e6) return null
   const mask = m.paint.detail?.color?.[i/9]
   const slot = (mask ? readMask(mask, 32).dominant : m.paint.color[i/9]) || m.slot
   const [r, g, b] = colors[slot - 1] || colors[0]
   const dx = (az * by - ay * bz) / det, dy = (ax * bz - az * bx) / det
   const normal = Math.sqrt(1 + dx * dx + dy * dy)
   const light = Math.max(0, (.44 * dx + .71 * dy + .55) / normal)
   const value = .6 + .47 * light
   const edge = 8 + 22 * Math.pow(1 - 1 / normal, 3) + 12 * light * light
   const R = r * value + edge, G = g * value + edge, B = b * value + edge
   for (let row = top; row <= bottom; row++) {
    const py = row + .5 - y
    for (let col = left; col <= right; col++) {
     const px = col + .5 - x
     const u = (px * by - py * bx) / det
     if (u < -1e-7 || u > 1.0000001) continue
     const t = (py * ax - px * ay) / det
     if (t < -1e-7 || t + u > 1.0000001) continue
     const id = row * W + col, d = z + u * az + t * bz
     if (d <= depth[id]) continue
     depth[id] = d
     const offset = id * 3
     frame[offset] = R; frame[offset + 1] = G; frame[offset + 2] = B
    }
   }
  }
 }
 // Mild contact contrast between adjoining faces and 2x supersampling.
 const rgba = Buffer.alloc(W * H)
 const neighbors = [-W * 3, W * 3, -3, 3]
 for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
  const base = y * W + x
  let r = 0, g = 0, b = 0, n = 0
  for (let off = 0; off < 4; off++) {
   const k = base + (off >> 1) * W + (off & 1)
   if (depth[k] === -Infinity) continue
   let shade = 1
   for (const delta of neighbors) {
    const gap = depth[k + delta] - depth[k]
    if (gap > 4 && gap < 45) shade -= .055
   }
   r += frame[k * 3] * shade; g += frame[k * 3 + 1] * shade; b += frame[k * 3 + 2] * shade; n++
  }
  if (!n) continue
  const i = y * W + x * 2
  rgba[i] = Math.round(r/n); rgba[i + 1] = Math.round(g/n); rgba[i + 2] = Math.round(b/n); rgba[i + 3] = Math.round(255*n/4)
 }
 return png(W/2, H/2, rgba)
}
module.exports = { renderCover }

import { Shape, Path, ExtrudeGeometry } from '../lib/three.js'

// An original badge. The four meshes form one assembly; their interfaces
// coincide at 2.4 mm. The cutout belongs to the base, not an extra modifier.
function outline(vertices, r) {
  const path = new Shape()
  const from = (a, b) => {
    const length = Math.hypot(a[0] - b[0], a[1] - b[1])
    const t = Math.min(0.38, r / length)
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  }
  for (let i = 0; i < vertices.length; i++) {
    const p = vertices[i],
      a = from(p, vertices.at(i - 1)),
      b = from(p, vertices[(i + 1) % vertices.length])
    if (!i) path.moveTo(...a)
    else path.lineTo(...a)
    path.quadraticCurveTo(...p, ...b)
  }
  path.closePath()
  return path
}

export function printBadge({ x = 0, y = 0, slots = 1 } = {}) {
  const base = outline(
    [
      [0, 35],
      [27, 17],
      [27, -14],
      [0, -30],
      [-27, -14],
      [-27, 17],
    ],
    4
  )
  const hole = new Path()
  hole.absarc(0, 26.8, 2.7, 0, Math.PI * 2, false)
  base.holes.push(hole)
  const top = outline(
    [
      [0, 20.8],
      [21, 9],
      [0, -2.8],
      [-21, 9],
    ],
    0.9
  )
  const strip = (y, w, h) =>
    outline(
      [
        [-w, y],
        [0, y - 11.9],
        [w, y],
        [w, y - h],
        [0, y - h - 11.9],
        [-w, y - h],
      ],
      0.8
    )
  const parts = [
    ['Kite · Anhänger', base, 0, 2.4],
    ['Kite · Fläche', top, 2.4, 1.2],
    ['Kite · Falte', strip(5.8, 21, 5.6), 2.4, 1.2],
    ['Kite · Kante', strip(-3.7, 19.5, 5.3), 2.4, 1.2],
  ]
  return parts.map(([name, shape, z, height], i) => {
    const geometry = new ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 18 })
    geometry.translate(x, y, z)
    const points = geometry.attributes.position.array.slice()
    geometry.dispose()
    const slot = !i || slots < 2 ? 1 : 2 + ((i - 1) % Math.min(3, slots - 1))
    return { points, name, slot, group: 'kite-badge' }
  })
}

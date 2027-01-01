// Downward horizontal facets with one straight attachment or one enclosed,
// convex shaft. Distances are in world millimetres. A supported bridge,
// through-slot or concavity must never be treated as an empty rectangle.
import { facets, topology } from './inspect.mjs'
const EPS = 0.00015
const limit = 2048
const valid = (value, reason) => {
  if (!value) throw Error(reason)
}
const dx = (a, b) => a[0] - b[0]
const dy = (a, b) => a[1] - b[1]
const len = (a, b) => Math.hypot(dx(a, b), dy(a, b))
const turn = (a, b, c) => dx(b, a) * dy(c, a) - dy(b, a) * dx(c, a)
const dot = (p, q, o) => dx(p, o) * q[0] + dy(p, o) * q[1]
const at = (p, idx) => [p[idx * 3], p[idx * 3 + 1]]
export function planarArea(ring) {
  let area = 0
  for (let i = 2; i < ring.length; i++) area += turn(ring[0], ring[i - 1], ring[i])
  return area / 2
}
function hull(points) {
  const sorted = [...points].sort((a, b) => dx(a, b) || dy(a, b))
  const half = (rows) => {
    let out = []
    for (const p of rows) {
      while (out.length >= 2 && turn(out.at(-2), out.at(-1), p) <= 1e-8) out.pop()
      out.push(p)
    }
    out.pop()
    return out
  }
  return [...half(sorted), ...half(sorted.reverse())]
}
function graph(edges) {
  const seen = new Set(),
    adj = new Map()
  const add = (a, b) => {
    if (!adj.has(a)) adj.set(a, [])
    adj.get(a).push(b)
  }
  for (const e of edges) {
    add(e.i, e.j)
    add(e.j, e.i)
  }
  let components = 0,
    ends = 0
  for (const [id, entries] of adj) {
    if (entries.length === 1) ends++
    if (entries.length > 2) return null
    if (seen.has(id)) continue
    components++
    const stack = [id]
    while (stack.length) {
      const v = stack.pop()
      if (seen.has(v)) continue
      seen.add(v)
      stack.push(...adj.get(v))
    }
  }
  return { components, ends }
}
function separation(p, a, b) {
  const t = Math.max(0, Math.min(1, (dx(p, a) * dx(b, a) + dy(p, a) * dy(b, a)) / (len(b, a) ** 2 || 1)))
  return Math.hypot(dx(p, a) - dx(b, a) * t, dy(p, a) - dy(b, a) * t)
}
const near = (a, b) => Math.abs(a - b) <= Math.max(0.0005, Math.abs(b) * 0.000013)
const perimeter = (points) => points.reduce((s, p, i) => s + len(p, points[(i + 1) % points.length]), 0)
function classify(boundary, area) {
  const inner = boundary.filter((e) => e.under),
    rim = boundary.filter((e) => !e.under)
  const g = graph(inner),
    external = graph(rim)
  if (!g || !external || g.components !== 1 || external.components !== 1 || g.ends !== external.ends)
    return null
  const outer = hull(boundary.map((e) => e.a))
  if (outer.length < 3 || outer.length > limit) return null
  const baseArea = planarArea(outer)
  const wallLength = inner.reduce((s, e) => s + len(e.a, e.b), 0)
  const rimLength = rim.reduce((s, e) => s + len(e.a, e.b), 0)
  if (!g.ends) {
    const support = hull(inner.map((e) => e.a))
    if (
      support.length < 3 ||
      support.length > limit ||
      !near(area, baseArea - planarArea(support)) ||
      !near(wallLength, perimeter(support)) ||
      !near(rimLength, perimeter(outer))
    )
      return null
    // Exclude a recess with walls around its outside, which would plug a bore.
    if (!near(planarArea(hull(rim.map((e) => e.a))), baseArea)) return null
    let reach = 0
    for (const p of outer) {
      let gap = Infinity
      for (let j = 0; j < support.length; j++)
        gap = Math.min(gap, separation(p, support[j], support[(j + 1) % support.length]))
      reach = Math.max(reach, gap)
    }
    if (reach < 0.5) return null
    return { kind: 'collar', outer, support, reach, width: wallLength, ribs: false }
  }
  if (g.ends !== 2 || !near(area, baseArea) || !near(rimLength + wallLength, perimeter(outer))) return null
  const wall = inner.flatMap((e) => [e.a, e.b])
  const first = wall[0]
  const far = (p) => wall.reduce((v, t) => (len(p, v) > len(p, t) ? v : t), first)
  const a = far(first),
    b = far(a),
    width = len(a, b)
  if (width < 0.8 || !near(width, wallLength)) return null
  const along = [dx(b, a) / width, dy(b, a) / width]
  let out = [-along[1], along[0]]
  if (wall.some((p) => Math.abs(dot(p, out, a)) > EPS)) return null
  if (outer.reduce((s, p) => s + dot(p, out, a), 0) < 0) out = out.map((x) => -x)
  let reach = 0,
    depth = 0,
    rectangle = true
  for (const p of outer) {
    const u = dot(p, along, a),
      v = dot(p, out, a)
    if (v < -EPS) return null
    reach = Math.max(reach, separation(p, a, b))
    depth = Math.max(depth, v)
    if (u < -EPS || u > width + EPS) rectangle = false
  }
  if (depth < 0.5) return null
  const ribs = rectangle && near(width * depth, area) && near(depth, reach)
  return { kind: 'ledge', outer, support: [a, b], reach, depth, width, along, out, ribs }
}
export function findLedges(points) {
  valid(
    points?.length > 0 &&
      points.length % 9 === 0 &&
      points.length <= 3600000 &&
      points.every(Number.isFinite),
    'Bitte einen geschlossenen Körper mit bis zu 400.000 Dreiecken auswählen.'
  )
  const { n, area, volume, b, normals, broken } = facets(points)
  valid(
    !broken && Math.abs(volume) > 0.0001,
    'Ungültige Dreiecke oder kein Volumen. Bitte zuerst das Netz reparieren.'
  )
  const { open, nonmanifold, reverse, adj, idx } = topology(points, true)
  valid(
    !open && !nonmanifold && !reverse,
    'Für die Analyse wird ein geschlossenes Netz mit einheitlicher Orientierung benötigt.'
  )
  const down = new Uint8Array(n),
    visited = new Uint8Array(n),
    orientation = Math.sign(volume)
  for (let j = 0; j < n; j++) {
    const z = points[j * 9 + 2]
    if (
      normals[j * 3 + 2] * orientation < -0.99999 &&
      Math.abs(z - points[j * 9 + 5]) < EPS &&
      Math.abs(z - points[j * 9 + 8]) < EPS &&
      z > b.minZ + 0.5
    )
      down[j] = 1
  }
  const items = []
  let skipped = 0
  for (let start = 0; start < n; start++) {
    if (visited[start] || !down[start]) continue
    const queue = [start],
      boundary = []
    const z = points[start * 9 + 2]
    visited[start] = 1
    let flat = 0,
      ok = true
    while (queue.length) {
      const face = queue.pop()
      flat += area[face]
      if (Math.abs(points[face * 9 + 2] - z) > EPS) ok = false
      for (let side = 0; side < 3; side++) {
        const edge = face * 3 + side,
          j = adj[edge]
        if (j < 0) {
          ok = false
          continue
        }
        if (down[j]) {
          if (!visited[j]) {
            visited[j] = 1
            queue.push(j)
          }
          continue
        }
        if (!ok || boundary.length >= limit) {
          ok = false
          continue
        }
        const under = Math.min(points[j * 9 + 2], points[j * 9 + 5], points[j * 9 + 8]) < z - EPS
        if (under && Math.abs(normals[j * 3 + 2]) > 0.00006) {
          ok = false
          continue
        }
        const other = face * 3 + ((side + 1) % 3)
        boundary.push({ i: idx[edge], j: idx[other], a: at(points, edge), b: at(points, other), under })
      }
    }
    if (flat < 1) continue
    const desc = ok && classify(boundary, flat)
    if (desc) items.push({ ...desc, id: start, z, area: flat })
    else skipped++
  }
  items.sort((a, b) => b.area - a.area || a.z - b.z || a.id - b.id)
  return { items, skipped, box: b, volume: Math.abs(volume) }
}
export function ledgeRibs(item, width, gap) {
  valid(item?.ribs, 'Rippen benötigen eine rechteckige Unterseite an einer geraden Wand.')
  valid(
    Number.isFinite(width) && width >= 0.4 && width <= 12 && Number.isFinite(gap) && gap >= 1 && gap <= 40,
    'Breite oder Zwischenraum liegt außerhalb des Einstellbereichs.'
  )
  const n = Math.max(2, Math.ceil((item.width + gap - 1e-7) / (width + gap)))
  const space = (item.width - width * n) / (n - 1)
  valid(
    n <= 64 && space >= 0.45,
    'Kein Platz für getrennte Rippen. Breite und Abstand anpassen oder die volle Schräge wählen.'
  )
  const point = (u, v) => item.support[0].map((x, i) => x + item.along[i] * u + item.out[i] * v)
  const strips = Array.from({ length: n }, (_, i) => {
    const left = i * (width + space),
      right = left + width
    const support = [point(left, 0), point(right, 0)]
    const outer = [...support, point(right, item.depth), point(left, item.depth)]
    if (planarArea(outer) < 0) outer.reverse()
    return { ...item, outer, support, width, ribs: false }
  })
  return { strips, count: n, space }
}

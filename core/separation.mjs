// A certificate of planar separation, expressed as two half-planes. Each
// candidate direction must separate every vertex of both sets of triangles.
// This can prove clearance even when the axis-aligned bounds overlap.
// Failure or an exhausted work budget is inconclusive, never proof of safety.
function axes() {
  const list = []
  for (const step of [45, 15, 5, 1]) {
    for (let i = step; i < 180; i += step) if (!list.includes(i)) list.push(i)
  }
  return list.map((angle) => {
    const r = (angle * Math.PI) / 180
    return [Math.cos(r), Math.sin(r)]
  })
}
const directions = axes()
export function separationCheck(limit = 3500000) {
  let left = Math.min(25000000, Math.max(0, Number.isFinite(limit) ? Math.floor(limit) : 0))
  function footprint(meshes) {
    if (!Array.isArray(meshes) || !meshes.length || meshes.some((m) => !m?.length || m.length % 9))
      return null
    const cost = meshes.reduce((n, m) => n + m.length / 3, 0)
    return { meshes, cost, cache: [] }
  }
  function extent(shape, i) {
    if (shape.cache[i]) return shape.cache[i]
    if (left < shape.cost) return null
    left -= shape.cost
    const [dx, dy] = directions[i]
    let low = Infinity,
      high = -Infinity
    for (const points of shape.meshes) {
      for (let j = 0; j < points.length; j += 3) {
        const t = points[j] * dx + points[j + 1] * dy
        if (!Number.isFinite(t)) return null
        low = Math.min(low, t)
        high = Math.max(high, t)
      }
    }
    return (shape.cache[i] = { low, high })
  }
  function between(a, b, gap = 1.5) {
    if (!a || !b || !Number.isFinite(gap) || gap < 0) return null
    for (let i = 0; i < directions.length; i++) {
      const u = extent(a, i),
        v = extent(b, i)
      if (!u || !v) return null
      const [x, y] = directions[i]
      if (v.low - u.high > gap + 1e-5) return { x, y, end: (v.low + u.high) / 2 }
      if (u.low - v.high > gap + 1e-5) return { x: -x, y: -y, end: -(u.low + v.high) / 2 }
    }
    return null
  }
  return { footprint, between }
}

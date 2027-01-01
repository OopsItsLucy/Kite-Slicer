// Compare complete layers at the heights of the added geometry, keeping the
// global maximum and the remaining risks above and below it available.
export function ledgeBands(plans, layer) {
  if (!Number.isFinite(layer) || layer <= 0 || !plans?.length) return []
  // Z is the extrusion top. A ledge that lands exactly on a layer's
  // sampling plane can first appear in the following slice. For example
  // at .16 mm and a .24 mm first layer a 24 mm roof starts at Z 24.24.
  return plans.map((p) => [Math.max(0, p.bottom - layer), p.bottom + p.height + layer * 1.5])
}
const empty = () => ({ count: 0, longest: 0, longestLoose: 0, critical: null, bridge: null })
function include(s, row) {
  s.count++
  if (row.loose > s.longestLoose) {
    s.longestLoose = row.loose
    s.critical = { layer: row.layer + 1, z: row.z }
  }
  if (row.longest > s.longest) {
    s.longest = row.longest
    s.bridge = { layer: row.layer + 1, z: row.z }
  }
}
export function ledgeImpact(report, bands) {
  if (
    !Array.isArray(bands) ||
    !bands.length ||
    bands.length > 12 ||
    !bands.every(
      (b) => Array.isArray(b) && b.length === 2 && b.every(Number.isFinite) && b[0] >= 0 && b[0] < b[1]
    )
  )
    return null
  const all = empty(),
    inside = empty(),
    outside = empty()
  for (const r of report.rows) {
    include(all, r)
    const here = bands.some(([a, b]) => r.z >= a - 1e-5 && r.z <= b + 1e-5)
    include(here ? inside : outside, r)
  }
  return inside.count ? { all, inside, outside } : null
}
export function scopedComparison(rows, local) {
  if (!local) return rows
  const selected = {}
  for (const [key, row] of Object.entries(rows)) {
    selected[key] =
      row.summary && row.impact?.inside ? { ...row, summary: { ...row.summary, ...row.impact.inside } } : row
  }
  return selected
}

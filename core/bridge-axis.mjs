// Ray tests only shortlist directions. A printable candidate must be sliced
// again, and all comparisons below use its measured toolpaths.
const round = (n) => Math.round(n * 1000) / 1000
const mod = (n) => ((n % 180) + 180) % 180
export const axisDistance = (a, b) => Math.min(mod(a - b), mod(b - a))
export function commandAngle(axis) {
  if (!Number.isFinite(axis)) throw Error('Ungültige Brückenrichtung.')
  return mod(Math.round(axis)) || 180
}
function axisOf({ x, y, X, Y }) {
  return mod(Math.round((Math.atan2(Y - y, X - x) * 180) / Math.PI))
}
function series() {
  return Array.from({ length: 36 }, (_, k) => {
    const angle = k * 5,
      r = (angle * Math.PI) / 180
    return { angle, dx: Math.cos(r), dy: Math.sin(r), peak: 0, loss: 0, sum: 0, weight: 0 }
  })
}
function estimate(angles, lines, { grid, nx, ny, gx, gy, cell }, budget) {
  // Probe the centre and flanks of actual unsupported segments. The profile
  // grid still contains only earlier layers. Areas outside the new surface
  // might also have a bank, so this is strictly a search heuristic.
  let longest = 0
  for (const g of lines) longest = Math.max(longest, g.span)
  const limit = Math.min(160, Math.max(14, longest * 1.4))
  const target = Math.min(120, Math.floor(budget / angles.length / 3 / 2 / 440))
  if (!target || !lines.length) return 0
  const stride = Math.max(1, Math.ceil(lines.length / target))
  let used = 0
  for (let i = 0; i < lines.length; i += stride) {
    let g = lines[i]
    for (let k = i + 1; k < Math.min(lines.length, i + stride); k++) if (lines[k].span > g.span) g = lines[k]
    const step = Math.max(cell * 0.9, Math.min(0.2, g.width * 0.42), limit / 440)
    const count = Math.ceil(limit / step)
    const amount = Math.min(3, Math.max(1, Math.ceil(g.span / 4)))
    for (let j = 0; j < amount; j++) {
      const t = amount === 1 ? 0.5 : amount === 2 ? 0.22 + 0.56 * j : 0.12 + 0.38 * j
      const x = (g.x + (g.X - g.x) * t - gx) / cell,
        y = (g.y + (g.Y - g.y) * t - gy) / cell
      for (const a of angles) {
        const dx = (a.dx * step) / cell,
          dy = (a.dy * step) / cell
        let mm = 0,
          miss = false
        for (let d = -1; d <= 1; d += 2) {
          let X = x,
            Y = y,
            found = false
          for (let q = 1; q <= count; q++) {
            X += d * dx
            Y += d * dy
            const u = Math.round(X),
              v = Math.round(Y)
            if (u < 0 || v < 0 || u >= nx || v >= ny) break
            const z = grid[u + v * nx]
            if (z >= g.depth || (z < 0 && -z >= g.depth - g.gap)) {
              mm += q * step
              found = true
              break
            }
          }
          if (!found) {
            miss = true
            break
          }
        }
        const w = (g.width * g.span) / amount
        a.weight += w
        if (miss) a.loss += w
        else a.peak = Math.max(a.peak, mm)
        a.sum += w * (miss ? limit : mm)
        used += 2 * count
      }
    }
  }
  return used
}
function ranked(options) {
  return options
    .filter((a) => a.weight > 0 && a.loss < a.weight * 0.98)
    .map((a) => {
      const loss = a.loss / a.weight,
        mean = a.sum / a.weight
      return {
        angle: a.angle,
        peak: round(a.peak),
        loss: round(loss),
        mean: round(mean),
        score: round((a.peak + 0.18 * mean) * (1 + loss) + loss * 80),
      }
    })
    .sort((a, b) => a.score - b.score || a.angle - b.angle)
}
const choose = (v, w) => v.partial > w.partial || (v.partial === w.partial && v.longest > w.longest)
// Coarse background image for the diagram only. The classification and ray
// tests above use the original (finer) grid, never this drawing.
function footprint(lines, { grid, nx, ny, gx, gy, cell }) {
  let x = Infinity,
    y = Infinity,
    X = -Infinity,
    Y = -Infinity,
    d = Infinity,
    b = Infinity
  for (const g of lines) {
    x = Math.min(x, g.x, g.X)
    X = Math.max(X, g.x, g.X)
    y = Math.min(y, g.y, g.Y)
    Y = Math.max(Y, g.y, g.Y)
    d = Math.min(d, g.depth)
    b = Math.min(b, g.depth - g.gap)
  }
  const scale = Math.max(X - x, Y - y),
    pad = Math.max(2, scale * 0.09)
  const pitch = Math.max(cell, (scale + 2 * pad) / 192)
  const w = Math.min(192, Math.ceil((X - x + 2 * pad) / pitch)),
    h = Math.min(192, Math.ceil((Y - y + 2 * pad) / pitch))
  x -= pad
  y -= pad
  const pixels = new Uint8Array(w * h)
  for (let row = 0; row < h; row++) {
    const v = Math.round((y + (row + 0.5) * pitch - gy) / cell)
    if (v < 0 || v >= ny) continue
    for (let col = 0; col < w; col++) {
      const u = Math.round((x + (col + 0.5) * pitch - gx) / cell)
      if (u < 0 || u >= nx) continue
      const z = grid[u + v * nx]
      if (z >= d) pixels[row * w + col] = 1
      else if (z < 0 && -z >= b) pixels[row * w + col] = 2
    }
  }
  return { x, y, pitch, w, h, pixels }
}
export function bridgeProbe({ scan = false, draw = false, rayBudget = 54000000, previews = 8 } = {}) {
  const positions = Array(180).fill(0),
    heights = []
  const options = scan ? series() : []
  let budget = Math.max(0, Math.min(54000000, rayBudget)),
    n = 0,
    spans = 0,
    lines = [],
    planes = 0,
    max = 0,
    loss = 0,
    partial = 0,
    free = 0,
    length = 0,
    weighted = 0,
    squared = 0,
    truncated = false,
    searched = 0
  const important = []
  function gap(g) {
    if (++n > 250000 || lines.length >= 45000) {
      truncated = true
      return
    }
    lines.push(g)
    const span = g.span
    positions[axisOf(g)] += span
    max = Math.max(max, span)
    length += span
    if (g.left && g.right) spans++
    else {
      partial = Math.max(partial, span)
      loss += span
      if (!g.left && !g.right) free = Math.max(free, span)
    }
    weighted += span * g.width
    squared += span * span * g.width
  }
  function finishLayer(raster) {
    if (!lines.length) return
    planes++
    let longest = 0,
      partial = 0,
      main
    for (const g of lines) {
      longest = Math.max(longest, g.span)
      if (!g.left || !g.right) partial = Math.max(partial, g.span)
      if (!main || g.span > main.span) main = g
    }
    const m = {
      layer: raster.layer,
      z: round(raster.z),
      count: lines.length,
      longest: round(longest),
      partial: round(partial),
    }
    if (heights.length < 4096) heights.push([m.layer, m.z, m.longest, m.partial])
    else truncated = true
    if (previews && (important.length < previews || choose(m, important.at(-1)))) {
      const skip = Math.ceil(lines.length / 320)
      if (draw) m.image = footprint(lines, raster)
      m.samples = []
      for (let i = 0; i < lines.length; i++) {
        const g = lines[i]
        if (i % skip && g !== main && ((g.left && g.right) || g.span !== partial)) continue
        if (i % skip && m.samples.length > 360 && g !== main) continue
        m.samples.push([round(g.x), round(g.y), round(g.X), round(g.Y), (g.left ? 1 : 0) + (g.right ? 2 : 0)])
      }
      important.push(m)
      important.sort((a, b) => b.partial - a.partial || b.longest - a.longest || a.layer - b.layer)
      important.length = Math.min(important.length, previews)
    }
    if (options.length) {
      const work = estimate(options, lines, raster, budget)
      budget -= work
      if (work) searched++
    }
    lines = []
  }
  function result() {
    const axes = positions
      .map((length, axis) => ({ axis, length: round(length) }))
      .filter((a) => a.length > 0)
      .sort((a, b) => b.length - a.length || a.axis - b.axis)
    return {
      count: n,
      area: round(weighted),
      heights,
      spans,
      planes,
      peak: round(max),
      partial: round(partial),
      free: round(free),
      loss: round(loss),
      length: round(length),
      mean: weighted ? round(squared / weighted) : 0,
      axes,
      ranked: ranked(options),
      searched,
      truncated,
      important,
    }
  }
  return { gap, finishLayer, result }
}
export function suggestions(analysis, { count = 4, base = 0 } = {}) {
  if (!analysis?.count || analysis.truncated || analysis.peak < 1) return []
  const used = [],
    all = analysis.ranked
  if (
    !base &&
    analysis.searched === analysis.planes &&
    !analysis.partial &&
    all[0]?.peak >= analysis.peak * 0.98
  )
    return []
  const main = analysis.axes[0]
  const single = main && main.length >= analysis.length * 0.9
  const consider = (deg, spacing) => {
    if (used.length >= count || used.some((a) => axisDistance(a, deg) < spacing)) return
    if (base > 0 && axisDistance(deg, base) < 1) return
    if (single && axisDistance(main.axis, deg) < 2) return
    used.push(commandAngle(deg))
  }
  if (base > 0) used.push(0)
  if (all.length) {
    consider(all[0].angle, 1)
    const nearby = all.find(
      (a) => axisDistance(a.angle, all[0].angle) === 5 && a.score <= all[0].score * 1.12 + 1
    )
    if (nearby) consider(nearby.angle, 1)
  }
  for (const a of all) {
    if (a.score > all[0].score * 1.15 + 1) break
    consider(a.angle, 19)
  }
  for (const a of all) {
    if (a.score > all[0].score * 1.13 + 1) break
    consider(a.angle, 10)
  }
  if (used.length < count)
    for (const a of all) {
      if (a.score > all[0].score * 1.28 + 2) break
      consider(a.angle, 5)
    }
  return used
}

export function bridgeOutput(probe, report, parsed, code, override) {
  const b = probe.result(),
    s = parsed.stats
  const configured = Number(code.match(/^;[ \t]*bridge_angle[ \t]*=[ \t]*(\d+\.?\d*|\.\d+)[ \t]*$/im)?.[1])
  const on = code.match(/^;[ \t]*enable_support[ \t]*=[ \t]*([01])[ \t]*$/im)?.[1]
  const direction = override ?? configured
  const angle = Number.isFinite(direction) && direction >= 0 && direction <= 360 ? direction : null
  const same = b.axes.reduce((n, a) => n + (angle > 0 && axisDistance(a.axis, angle) <= 2 ? a.length : 0), 0)
  return {
    ...b,
    angle,
    support: on ?? null,
    supportLength: round((s.roleLengths?.[10] || 0) + (s.roleLengths?.[11] || 0)),
    confirmed: b.length > 0 && angle > 0 ? round(Math.min(1, same / b.length)) : null,
    grid: report.grid,
    passes: report.passes,
    skipped: report.skipped,
    coarse: report.coarse,
    wall: s.wallBounds?.slice() || null,
    wholeSpan: report.longest,
    wholeLoose: report.longestLoose,
    wholeLoss: report.unanchored,
    mass: s.total,
    seconds: s.seconds,
    layerCount: parsed.layers.length,
  }
}
export function bridgeIssue(p, expected) {
  if (
    !p ||
    p.angle == null ||
    p.support == null ||
    !p.wall?.every(Number.isFinite) ||
    p.wall.length !== 6 ||
    !(p.mass > 0) ||
    !(p.layerCount > 0)
  )
    return 'Druckwege oder Profileinstellungen unvollständig.'
  if (p.skipped || p.passes !== 1 || p.coarse || p.truncated)
    return 'Mehrere Druckdurchgänge oder unvollständiges Messraster. Die Auswertung reicht für eine Empfehlung nicht aus.'
  if (!p.count || !p.heights.length || p.peak < 1)
    return 'Keine Außenbrücke mit mindestens 1 mm freier Strecke gefunden.'
  if (expected != null && expected !== p.angle) return 'Der berechnete Winkel weicht von der Vorgabe ab.'
  if (expected > 0 && !(p.confirmed >= 0.8)) return 'Die Brückenbahnen folgen der Vorgabe nur teilweise.'
  return null
}
export function compareBridge(base, p, expected, { local = false } = {}) {
  const issue = bridgeIssue(base) || bridgeIssue(p, expected)
  if (issue) return { issue }
  if (base.layerCount !== p.layerCount || base.wall.some((v, i) => Math.abs(p.wall[i] - v) > 0.08))
    return { issue: 'Schichtzahl oder äußere Wandgrenzen weichen ab.' }
  if (
    base.support !== p.support ||
    Math.abs(base.supportLength - p.supportLength) > Math.max(0.5, base.supportLength * 0.04)
  )
    return { issue: 'Die Stützbahnen haben sich geändert.' }
  if (Math.abs(p.area - base.area) > Math.max(0.5, base.area * 0.2))
    return { issue: 'Die erkannte Brückenfläche weicht zu stark ab.' }
  const tol = Math.max(0.16, base.grid * 2, p.grid * 2)
  const delta = round(base.peak - p.peak),
    lossDelta = round(base.loss - p.loss)
  const warn = (warning) => ({ warning, delta, lossDelta })
  if (
    !local &&
    (p.wholeSpan > Math.max(base.wholeSpan, base.wholeLoose) + tol ||
      p.wholeLoose > base.wholeLoose + tol ||
      p.wholeLoss > base.wholeLoss + Math.max(1, base.wholeLoss * 0.02))
  )
    return warn('Anderswo entstehen längere oder zusätzliche freie Bahnen.')
  if (
    p.partial > base.partial + tol ||
    p.free > base.free + tol ||
    p.loss > base.loss + Math.max(0.6, base.loss * 0.02)
  )
    return warn('Einzelne Bahnen haben weniger Halt an den Enden.')
  if (p.peak > base.peak + tol) return warn('Die größte Spannweite nimmt zu.')
  if (p.mean > base.mean + Math.max(0.4, base.mean * 0.09))
    return warn('Die mittlere Spannweite nimmt deutlich zu.')
  if (
    p.planes !== base.planes ||
    base.heights.some(([layer, z, peak, partial], i) => {
      const m = p.heights[i]
      return !m || m[0] !== layer || Math.abs(m[1] - z) > 0.01 || m[2] > peak + tol || m[3] > partial + tol
    })
  )
    return warn('Die Überbrückung verschlechtert oder verschiebt sich in einzelnen Schichten.')
  const better =
    delta >= Math.max(0.45, base.peak * 0.025) ||
    base.partial - p.partial >= Math.max(0.6, base.partial * 0.1) ||
    lossDelta >= Math.max(1, base.loss * 0.15)
  return { better, delta, lossDelta }
}
// The plate is sliced for every additional trial. Only measured directions
// with reliable angle metadata can seed the second pass. Bound the total
// extra work independently of model size or the number of openings.
export function refineAngles(base, cases) {
  if (bridgeIssue(base) || !cases.length) return []
  const used = new Set(cases.map((c) => c.angle))
  const result = []
  const add = (v) => {
    const angle = commandAngle(v)
    if (used.has(angle) || result.length >= 6) return
    used.add(angle)
    result.push(angle)
  }
  const rated = cases.filter((c) => !c.base && c.angle > 0 && c.proof && !c.error && !c.check?.issue)
  if (rated.length) {
    const anchors = [...rated].sort(
      (a, b) =>
        a.proof.loss - b.proof.loss || a.proof.partial - b.proof.partial || a.proof.peak - b.proof.peak
    )[0].angle
    const shortest = [...rated].sort((a, b) => a.proof.peak - b.proof.peak || a.proof.loss - b.proof.loss)[0]
      .angle
    for (const a of [anchors, shortest]) {
      add(a + 1)
      add(a - 1)
    }
    for (const a of [anchors, shortest]) {
      add(a + 2)
      add(a - 2)
    }
  }
  const axis = base.ranked[0]?.angle ?? base.axes[0]?.axis
  if (axis != null) {
    for (const offset of [1, -1, 2, -2, 5, -5]) add(axis + offset)
  }
  return result
}
// Keep the previous setting unless a result improves on its measurements.
// Among improved samples prefer less unsupported length, then shorter spans.
export function bestBridge(base, cases, options) {
  return preferredBridge(cases.filter((c) => compareBridge(base, c.proof, c.angle, options).better))
}
// The stock report also uses the same ordering on its prechecked trials.
export function preferredBridge(eligible) {
  const cost = (p) => p.peak + p.partial + Math.min(p.peak, p.loss * 0.25) + p.mean * 0.08
  let chosen = null
  for (const c of eligible) {
    const clean = (p) => p.partial === 0
    if (
      !chosen ||
      (clean(c.proof) && !clean(chosen.proof)) ||
      (clean(c.proof) === clean(chosen.proof) && cost(c.proof) < cost(chosen.proof))
    )
      chosen = c
  }
  return chosen
}

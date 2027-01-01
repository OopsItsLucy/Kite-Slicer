// Keep each object's own angle while measuring the assembled plate. Attribution
// depends on disjoint envelopes and checks both endpoints of every emitted gap.
// A global bridge_angle comment cannot prove an object's direction.
import { extent } from './inspect.mjs'
import { separationCheck } from './separation.mjs'
import {
  bridgeOutput,
  bridgeProbe,
  bridgeIssue,
  compareBridge,
  suggestions,
  refineAngles,
  bestBridge,
} from './bridge-axis.mjs'

const padding = 0.7
const hasAngle = (o) => o && Object.hasOwn(o, 'bridge_angle')
export function partLayout({ models, settings }) {
  if (!Array.isArray(models) || models.length < 2 || models.length > 12)
    throw Error('Wähle eine Platte mit 2 bis 12 getrennten, druckbaren Bauteilen.')
  if (settings?.print_sequence === 'by object' || String(settings?.spiral_mode) === '1')
    throw Error('Wähle schichtweisen Druck ohne Vasenmodus.')
  const boxes = models.map((m, i) => {
    const label = 'Teil ' + (i + 1)
    if (m.group || (m.role && m.role !== 'part'))
      throw Error(
        label +
          ' ist gruppiert oder ein Hilfskörper. Für diese Prüfung sind getrennte Einzelteile erforderlich.'
      )
    if (hasAngle(m.volumeSettings) || m.ranges?.some((r) => hasAngle(r.settings)))
      throw Error(label + ' verwendet bereits eine eigene Brückenrichtung in einem Bereich oder Volumen.')
    if (!m.points?.length || m.points.length % 9)
      throw Error(label + ' hat keine vollständige Dreiecksgeometrie.')
    const { minX, minY, minZ, maxX, maxY, maxZ } = extent(m.points)
    if (
      ![minX, minY, minZ, maxX, maxY, maxZ].every(Number.isFinite) ||
      !(minX < maxX && minY < maxY && minZ < maxZ)
    )
      throw Error(label + ' hat ungültige Abmessungen.')
    const override = hasAngle(m.settings) ? Number(m.settings.bridge_angle) : null
    if (override !== null && (!Number.isFinite(override) || override < 0 || override > 360))
      throw Error(label + ' hat eine ungültige Brückenrichtung.')
    return {
      i,
      sides: [],
      minX: minX - padding,
      minY: minY - padding,
      maxX: maxX + padding,
      maxY: maxY + padding,
      override,
    }
  })
  const check = separationCheck(15000000)
  const shapes = models.map((m) => check.footprint([m.points]))
  for (const a of boxes)
    for (const b of boxes.slice(0, a.i)) {
      if (a.maxX < b.minX || b.maxX < a.minX || a.maxY < b.minY || b.maxY < a.minY) continue
      const line = check.between(shapes[a.i], shapes[b.i])
      if (!line)
        throw Error(
          'Die Umrisse von Teil ' +
            (b.i + 1) +
            ' und ' +
            (a.i + 1) +
            ' sind nicht sicher trennbar. Lege sie mit mehr als 1,5 mm Abstand an.'
        )
      a.sides.push(line)
      b.sides.push({ x: -line.x, y: -line.y, end: -line.end })
    }
  return boxes
}

export function partProbe(job, { scan = false, draw = false, machine } = {}) {
  // G-code is in carriage coordinates for a profile with one offset nozzle.
  // Never infer a shift from a mismatched print or accept one from a project.
  const [offsetX, offsetY] =
    machine?.nozzles?.length === 1 && machine.offsets?.length === 1 ? machine.offsets[0] : [0, 0]
  if (![offsetX, offsetY].every(Number.isFinite)) throw Error('Ungültiger Düsenversatz.')
  const boxes = partLayout(job)
  const all = bridgeProbe({ previews: 0 })
  const parts = boxes.map(() =>
    bridgeProbe({
      scan,
      draw,
      previews: draw ? Math.min(5, Math.floor(20 / boxes.length)) : 0,
      rayBudget: Math.floor(54000000 / boxes.length),
    })
  )
  let unknown = 0
  const contains = (b, x, y) =>
    x >= b.minX &&
    x <= b.maxX &&
    y >= b.minY &&
    y <= b.maxY &&
    b.sides.every((line) => line.x * x + line.y * y < line.end)
  function gap(g) {
    all.gap(g)
    const x = g.x + offsetX,
      y = g.y + offsetY
    const X = g.X + offsetX,
      Y = g.Y + offsetY
    const b = boxes.find((b) => contains(b, x, y) && contains(b, X, Y))
    if (b) parts[b.i].gap(g)
    else unknown++
  }
  function finishLayer(raster) {
    all.finishLayer(raster)
    for (const p of parts) p.finishLayer(raster)
  }
  function output(report, parsed, code) {
    const whole = bridgeOutput(all, report, parsed, code)
    return {
      unknown,
      whole,
      parts: parts.map((p, i) => bridgeOutput(p, report, parsed, code, boxes[i].override)),
    }
  }
  return { gap, finishLayer, output }
}

// null retains the existing inheritance or object value. Explicit 0 switches
// one object to automatic even if the existing plate has a fixed angle.
export function withPartAngles(job, angles) {
  if (!Array.isArray(angles) || angles.length !== job.models.length)
    throw Error('Die Zuordnung der Bauteile hat sich geändert.')
  return {
    ...job,
    models: job.models.map((m, i) => {
      const a = angles[i]
      if (a === null) return m
      if (!Number.isInteger(a) || a < 0 || a > 180) throw Error('Ungültiger Winkel für Teil ' + (i + 1) + '.')
      return { ...m, settings: { ...m.settings, bridge_angle: String(a) } }
    }),
  }
}
function integrity(p, n) {
  if (
    !p ||
    !Array.isArray(p.parts) ||
    p.parts.length !== n ||
    !p.whole ||
    p.unknown !== 0 ||
    p.parts.some((x) => !x || x.truncated || !Number.isInteger(x.count) || x.count < 0 || x.angle == null) ||
    p.parts.reduce((s, x) => s + x.count, 0) !== p.whole.count
  )
    return 'Brücken lassen sich den Teilen nicht eindeutig zuordnen.'
  return bridgeIssue(p.whole)
}
function samePart(a, b) {
  if (a.angle !== b.angle || a.count !== b.count || a.spans !== b.spans || a.planes !== b.planes) return false
  if (['peak', 'partial', 'mean', 'loss', 'length', 'free', 'area'].some((k) => Math.abs(a[k] - b[k]) > 0.1))
    return false
  if (
    a.axes.length !== b.axes.length ||
    a.axes.some((d, i) => d.axis !== b.axes[i]?.axis || Math.abs(d.length - b.axes[i].length) > 0.1)
  )
    return false
  return a.heights.every(([layer, z, peak, partial], i) => {
    const row = b.heights[i]
    return (
      row &&
      layer === row[0] &&
      z === row[1] &&
      Math.abs(peak - row[2]) <= 0.1 &&
      Math.abs(partial - row[3]) <= 0.1
    )
  })
}

// No independent trial can be transferred to the document. Re-slice the
// combination with all untouched objects restored, then check every object
// and the whole plate again, including non-bridge roles.
export function verifyCombination(base, proof, angles) {
  const error = integrity(base, angles.length) || integrity(proof, angles.length)
  if (error) return error
  if (!angles.some((v) => v !== null)) return 'Keine Änderung zur Prüfung ausgewählt.'
  if (proof.whole.angle !== base.whole.angle) return 'Die globale Brückenrichtung wurde verändert.'
  const check = compareBridge(base.whole, proof.whole)
  if (check.issue || check.warning) return check.issue || check.warning
  for (const [i, a] of angles.entries()) {
    const b = base.parts[i],
      p = proof.parts[i],
      name = 'Teil ' + (i + 1) + ' · '
    if (a === null) {
      if (!samePart(b, p)) return name + 'Brückenbahnen eines unveränderten Bauteils weichen ab.'
    } else {
      const c = compareBridge(b, p, a)
      if (!c.better)
        return name + (c.issue || c.warning || 'Kein messbarer Vorteil bei der Abschlussprüfung.')
    }
  }
  return null
}

const local = { local: true }
export async function planPartAngles(
  source,
  measure,
  { fine = false, progress = () => {}, alive = () => true } = {}
) {
  const boxes = partLayout(source)
  let calls = 0
  const check = () => {
    if (!alive()) throw Error('Vergleich abgebrochen.')
  }
  async function run(job, phase, step = 1, total = 1) {
    check()
    progress({ phase, step, total, calls: ++calls })
    const data = await measure(job, {
      scan: phase === 'start',
      draw: phase === 'start' || phase === 'verify',
    })
    check()
    const issue = integrity(data, boxes.length)
    if (issue) throw Error(issue)
    return data
  }
  const base = await run(source, 'start')
  const rows = base.parts.map((p, i) => ({
    i,
    base: p,
    issue: bridgeIssue(p),
    trials: [{ base: true, proof: p, angle: p.angle }],
  }))
  async function batch(sets, phase) {
    const max = Math.max(...sets.map((a) => a.length))
    for (let k = 0; k < max; k++) {
      const angles = sets.map((s) => s[k] ?? null)
      const job = withPartAngles(source, angles)
      let proof, error
      try {
        proof = await run(job, phase, k + 1, max)
        if (proof.whole.angle !== base.whole.angle)
          throw Error('Unerwartete Änderung der globalen Brückenrichtung.')
      } catch (e) {
        check()
        error = String(e.message || e)
      }
      for (const row of rows) {
        const angle = angles[row.i]
        if (angle === null) continue
        const part = proof?.parts[row.i]
        row.trials.push(
          error
            ? { angle, error }
            : { angle, proof: part, check: compareBridge(row.base, part, angle, local) }
        )
      }
    }
  }
  await batch(
    rows.map((r) => (r.issue ? [] : suggestions(r.base, { base: r.base.angle }))),
    'compare'
  )
  if (fine)
    await batch(
      rows.map((r) => (r.issue ? [] : refineAngles(r.base, r.trials))),
      'fine'
    )
  for (const row of rows)
    row.best = bestBridge(
      row.base,
      row.trials.slice(1).filter((t) => t.proof),
      local
    )
  const angles = rows.map((r) => r.best?.angle ?? null)
  const result = { base, rows, angles, calls, verified: false, fine }
  if (!angles.some((v) => v !== null)) {
    result.reason = rows.some((r) => r.trials.some((t) => t.error))
      ? 'Keine bestätigte Kombination. Mindestens eine Berechnung ist fehlgeschlagen.'
      : 'Die bestehende Einstellung bleibt für alle Bauteile erhalten.'
    return result
  }
  const finalJob = withPartAngles(source, angles)
  try {
    result.proof = await run(finalJob, 'verify')
    result.reason = verifyCombination(base, result.proof, angles)
    result.verified = !result.reason
  } catch (e) {
    check()
    result.reason = String(e.message || e)
  }
  result.calls = calls
  return result
}

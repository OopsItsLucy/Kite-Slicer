// Permanent self-supporting ramps. Take the convex hull of a supported edge
// (or a whole core) and the top polygon. A bound on the one-way distance
// between these two footprints bounds the outward travel between layers.
import { backend, create, asPoints } from './solid.mjs'
import { extent, topology, facets } from './inspect.mjs'
import { findLedges, ledgeRibs, planarArea } from './ledge-detection.mjs'

const rad = Math.PI / 180
const check = (value, reason) => {
  if (!value) throw Error(reason)
}
const between = (value, min, max) => Number.isFinite(value) && value >= min && value <= max
export function ledgeAngle(layer, line, contact = 0.55) {
  check(
    between(layer, 0.02, 3) && between(line, 0.08, 6) && between(contact, 0.1, 0.9),
    'Schichthöhe und Linienbreite prüfen.'
  )
  return Math.max(20, Math.min(55, Math.floor(Math.atan((line * (1 - contact)) / layer) / rad)))
}
function minimumAngle(item, layer, bedZ) {
  return Math.ceil(Math.atan(item.reach / Math.max(0.00001, item.z - bedZ - Math.max(0.25, layer))) / rad)
}
// Aim for 55% nominal overlap. Where the bed limits the available height,
// accept a slightly larger angle only if at least 45% would still overlap.
export function suggestedRamp(items, layer, line, bedZ = 0) {
  const ideal = Math.min(42, ledgeAngle(layer, line))
  const fit = items.reduce((a, item) => Math.max(a, minimumAngle(item, layer, bedZ)), ideal)
  return fit <= 65 && layer * Math.tan(fit * rad) <= 0.55 * line ? fit : ideal
}
export function ledgePlan(item, options, bedZ = 0) {
  const { mode = 'full', angle = 42, layer = 0.2, line = 0.42, thickness = 1.6, gap = 7 } = options
  check(item && ['full', 'ribs'].includes(mode), 'Bitte eine Schräge auswählen.')
  check(
    between(angle, 20, 65) && between(layer, 0.02, 3) && between(line, 0.08, 6) && Number.isFinite(bedZ),
    'Winkel, Schichthöhe oder Linienbreite prüfen.'
  )
  const height = item.reach / Math.tan(angle * rad)
  const bottom = item.z - height
  const min = minimumAngle(item, layer, bedZ)
  check(
    bottom >= bedZ + Math.max(0.25, layer) - 0.00001,
    min <= 65
      ? 'Zu wenig Höhe. Hier werden mindestens ' + min + '° zur Senkrechten benötigt.'
      : 'Der Überhang ist für eine Schräge über dem Druckbett zu tief.'
  )
  check(height >= 2 * layer, 'Für eine Schräge werden mindestens zwei Schichten benötigt.')
  const offset = (layer * item.reach) / height,
    contact = Math.max(0, 1 - offset / line)
  check(contact > 0, 'Die folgende Bahn hätte keine Auflage. Kleineren Winkel oder dünnere Schichten wählen.')
  if (mode === 'ribs')
    check(thickness >= line * 2 - 0.00001, 'Die Rippen müssen mindestens zwei Außenbahnen breit sein.')
  const ribs = mode === 'ribs' ? ledgeRibs(item, thickness, gap) : null
  return {
    id: item.id,
    kind: item.kind,
    mode,
    angle,
    layer,
    line,
    height,
    bottom,
    contact,
    offset,
    ribCount: ribs?.count || 0,
    space: ribs?.space || 0,
    parts: ribs?.strips || [item],
  }
}
const translated = (poly, z) => poly.map((p) => [p[0], p[1], z])
function inside(original, solid, keep, reason) {
  const volume = solid.volume()
  const missing = keep(solid.subtract(original))
  check(
    volume > 1e-6 &&
      missing.status() === 'NoError' &&
      Math.abs(missing.volume()) < Math.max(0.000025, volume * 0.0015),
    reason
  )
}
function ramp(m, part, plan, original, keep) {
  const { height, bottom } = plan,
    { z, outer, support, kind, out } = part
  const section = (ring) => keep(new m.CrossSection([planarArea(ring) > 0 ? ring : ring.slice().reverse()]))
  const lift = (shape, h, base) => keep(keep(shape.extrude(h)).translate([0, 0, base]))
  let shape = keep(m.Manifold.hull([...translated(outer, z), ...translated(support, bottom)]))
  let top = section(outer),
    wall
  const witness = 0.04
  if (kind === 'collar') {
    const core = section(support)
    const cutter = lift(core, height + 0.4, bottom - 0.2)
    shape = keep(shape.subtract(cutter))
    top = keep(top.subtract(core))
    wall = keep(core.subtract(keep(core.offset(-witness))))
  } else {
    const rear = support.map((p) => p.map((x, i) => x - witness * out[i]))
    wall = section([...support, ...rear.reverse()])
  }
  check(
    shape.status() === 'NoError' && !shape.isEmpty() && shape.volume() > 0.001,
    'Keine geschlossene Schräge für diese Fläche.'
  )
  // Thin witnesses test the entire contact footprint, including holes and steps
  // that are not visible at the original underside.
  inside(
    original,
    lift(wall, height, bottom),
    keep,
    'Die Wand trägt die Schräge nicht über die ganze Höhe. Auf Bohrungen und Absätze prüfen.'
  )
  inside(original, lift(top, witness, z), keep, 'Die obere Anlage ist zu dünn oder unterbrochen.')
  const barrier = keep(shape.translate([0, 0, -Math.max(0.16, plan.layer)]))
  for (const obj of [shape, barrier]) {
    const collision = keep(obj.intersect(original))
    check(
      collision.status() === 'NoError' &&
        Math.abs(collision.volume()) <= Math.max(0.00005, shape.volume() * 0.00001),
      'Die Schräge berührt ein anderes Teil der Geometrie oder lässt darunter zu wenig Luft.'
    )
  }
  return shape
}
function sameBox(a, b) {
  return ['minX', 'maxX', 'minY', 'maxY', 'minZ', 'maxZ'].every((k) => Math.abs(a[k] - b[k]) < 0.0005)
}
export async function makeLedges(points, settings = {}, selection = [], detected = findLedges(points)) {
  check(
    Array.isArray(selection) &&
      selection.length > 0 &&
      selection.length <= 12 &&
      new Set(selection).size === selection.length,
    'Eine bis zwölf verschiedene Unterseiten auswählen.'
  )
  const plans = selection.map((id) =>
    ledgePlan(
      detected.items.find((i) => i.id === id),
      settings,
      detected.box.minZ
    )
  )
  check(plans.reduce((a, b) => a + b.parts.length, 0) <= 80, 'Höchstens 80 Rippen in einem Schritt erzeugen.')
  const m = await backend()
  const resources = [],
    keep = (o) => {
      resources.push(o)
      return o
    }
  try {
    const original = keep(create(m, points))
    const solids = original.decompose()
    resources.push(...solids)
    check(
      solids.length === 1,
      'Nur einen zusammenhängenden Körper auswählen. Getrennte Schalen zuerst aufteilen.'
    )
    const shapes = []
    let total = 0
    for (const plan of plans) {
      plan.volume = 0
      for (const part of plan.parts) {
        const s = ramp(m, part, plan, original, keep)
        shapes.push(s)
        plan.volume += s.volume()
      }
      total += plan.volume
      delete plan.parts
    }
    const combined = keep(m.Manifold.union([original, ...shapes]))
    const volume = combined.volume()
    check(
      combined.status() === 'NoError' &&
        Number.isFinite(volume) &&
        Math.abs(volume - detected.volume - total) <= Math.max(0.0005, total * 0.00002),
      'Die Schrägen überschneiden sich. Unterseiten einzeln prüfen.'
    )
    const parts = combined.decompose()
    resources.push(...parts)
    check(parts.length === 1, 'Die Schräge ist nicht durchgehend verbunden.')
    const result = asPoints(combined)
    check(result && sameBox(extent(result), detected.box), 'Die Änderung würde die Außenmaße überschreiten.')
    const { open, nonmanifold, reverse } = topology(result)
    check(
      !open && !nonmanifold && !reverse && !facets(result).broken,
      'Die Verbindung erzeugt eine unstetige Kante. Andere Fläche oder einen anderen Winkel wählen.'
    )
    const copy = keep(create(m, result))
    check(
      Math.abs(copy.volume() - volume) <= Math.max(0.001, volume * 0.00002),
      'Das Ergebnis ist nach der Umwandlung nicht mehr maßhaltig.'
    )
    const addition = asPoints(keep(m.Manifold.union(shapes)))
    return { points: result, addition, volume: total, plans }
  } finally {
    for (const r of resources.reverse()) r.delete()
  }
}

export async function ledgeExample(kind = 'shelf') {
  const m = await backend()
  const resources = [],
    keep = (o) => {
      resources.push(o)
      return o
    }
  const box = (x, y, z, w, d, h) => keep(keep(m.Manifold.cube([w, d, h])).translate([x, y, z]))
  const cylinder = (z, h, r) => keep(keep(m.Manifold.cylinder(h, r, r, 64)).translate([0, 0, z]))
  try {
    let body
    if (kind === 'flange') {
      const neck = cylinder(0, 21, 10),
        cap = cylinder(20, 4, 22)
      body = keep(keep(neck.add(cap)).subtract(cylinder(-1, 26, 4)))
    } else if (kind === 'shelf' || kind === 'double') {
      const base = box(-12, -19, 0, 8, 38, 25)
      const top = kind === 'double' ? box(-24, -19, 24, 36, 38, 4) : box(-12, -19, 24, 24, 38, 4)
      body = keep(base.add(top))
    } else throw Error('Unbekannter Probekörper.')
    return asPoints(body)
  } finally {
    for (const r of resources.reverse()) r.delete()
  }
}

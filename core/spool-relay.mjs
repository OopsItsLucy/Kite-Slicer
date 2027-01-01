// Plan a manual refill only between two complete layers. This is a dry run.
// All mass inputs refer to net filament (without an empty spool).
import { feedCurves } from './reach.mjs'
import { csv } from './table.mjs'
import { acceptsPause } from './print-pause.mjs'
import { isActive } from './ledger.mjs'

const eps = 1e-8
export const maxRolls = 8
const ok = (n, lo, hi) => Number.isFinite(n) && n >= lo && n <= hi
const requireValue = (test, msg) => {
  if (!test) throw Error(msg)
}
const hex = /^#[0-9a-f]{6}$/i
const sameType = (s) =>
  String(s || '')
    .trim()
    .toUpperCase()
const num = (n, places = 4) => (Number.isFinite(n) ? Number(n.toFixed(places)) : '')
export function relayProfile(p, g) {
  requireValue(
    g?.slots.length === 1 &&
      !p.stats.tandem &&
      !g.untracked &&
      g.points.length &&
      !p.stats.changes &&
      p.stats.used?.length === 1 &&
      p.stats.used[0] === g.slots[0].index,
    'Für Restrollen eine Platte mit genau einem verwendeten Filament und vollständigem Schichtverbrauch wählen.'
  )
  const slot = g.slots[0].index,
    t = p.tools?.[slot] || {}
  return {
    slot,
    type: t.type || p.stats.types?.[slot] || '',
    material: t.material || '',
    diameter: p.stats.diameter?.[slot] || t.diameter,
    density: p.stats.density?.[slot] || t.density,
    color: t.color,
    spool: g.spool,
  }
}
// Never suggest an assigned spool from another bay or one involved in a running job.
export function relayCandidates(inv, profile) {
  const { type, diameter, density, spool, material } = profile
  if (!sameType(type) || !ok(diameter, 0.5, 5) || !ok(density, 0.1, 10)) return []
  const active = new Set((inv.jobs || []).filter(isActive).map((j) => j.device))
  const assigned = new Set(
    Object.values(inv.assignments || {})
      .filter((x) => x && (x.spool !== spool || active.has(x.device)))
      .map((x) => x.spool)
  )
  return (inv.spools || [])
    .filter(
      (r) =>
        r.id &&
        !assigned.has(r.id) &&
        !r.archived &&
        ok(r.remaining, 0.000001, 200000) &&
        sameType(r.type) === sameType(type) &&
        (!r.profile || r.profile === material) &&
        Math.abs(r.density - density) < 0.00001 &&
        Math.abs(r.diameter - diameter) < 0.00001 &&
        hex.test(r.color)
    )
    .map((r) => ({ id: r.id, name: r.name, color: r.color, stock: r.remaining }))
    .sort(
      (a, b) =>
        Number(b.id === spool) - Number(a.id === spool) || a.stock - b.stock || a.name.localeCompare(b.name)
    )
}
export function relayLimit(preview, plate, process = {}) {
  if (preview.stats?.pellet) return 'Granulat wird nach Volumen extrudiert. Spulenwechsel sind hier nicht verfügbar.'
  if (preview.external) return 'Für die geöffnete Druckdatei ist nur die Planung verfügbar.'
  if (preview.plate !== plate?.id) return 'Zuerst die aktuelle Druckplatte slicen.'
  if (preview.pause?.issue) return preview.pause.issue
  if (preview.stats.tandem || process.spiral_mode === '1' || process.print_sequence === 'by object')
    return 'Gekoppelte Köpfe, Spiralmodus und objektweiser Druck eignen sich nicht für diesen Pausenplan.'
  if (plate.events?.length || preview.stats.events?.length || plate.calibration || plate.braces)
    return 'Für die Pausenkopie eine normale Platte ohne vorhandene Schichtaktionen wählen.'
  if (
    preview.layers.some((r, i, a) => !Number.isFinite(r.z) || r.z < 0.01 || (i && r.z <= a[i - 1].z + 0.001))
  )
    return 'Bei mehrdeutigen Schichthöhen ist nur die Planung verfügbar.'
  return ''
}
function endAt(points, start, capacity) {
  if (capacity <= 0) return start
  const boundary = (start ? points[start - 1].cumulative : 0) + capacity + eps
  let lo = start,
    hi = points.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (points[mid].cumulative <= boundary) lo = mid + 1
    else hi = mid
  }
  return lo
}
export function planRelay(group, rolls, { reserve = 0, prime = 0, keepFirst = false, optimize = true } = {}) {
  requireValue(
    Array.isArray(rolls) && rolls.length && rolls.length <= maxRolls,
    'Eine bis acht Rollen auswählen.'
  )
  requireValue(
    ok(reserve, 0, 1000) && ok(prime, 0, 1000),
    'Reserve und zusätzliche Wechselmenge müssen zwischen 0 und 1000 liegen.'
  )
  requireValue(
    group.slots?.length === 1 && !group.untracked && group.points?.length && ok(group.mass, 0.0000001, 1e9),
    'Schichtverbrauch für genau einen Platz erforderlich.'
  )
  const ids = new Set()
  for (const r of rolls) {
    requireValue(ok(r.stock, 0, 200000), 'Für jede Rolle eine gültige Netto-Restmenge in Gramm eintragen.')
    if (r.id) {
      requireValue(!ids.has(r.id), 'Dieselbe Spule kann nur einmal eingeplant werden.')
      ids.add(r.id)
    }
  }
  const scale = 1 + reserve / 100,
    points = group.points
  let prev = -1,
    mass = 0
  for (const p of points) {
    requireValue(
      Number.isInteger(p.i) &&
        p.i > prev &&
        ok(p.cumulative, 0, 1e9) &&
        p.cumulative > mass &&
        Number.isFinite(p.z),
      'Unvollständige Verbrauchskurve.'
    )
    prev = p.i
    mass = p.cumulative
  }
  requireValue(
    Math.abs(group.mass - mass) < eps,
    'Die Schichtsummen stimmen nicht mit dem Gesamtgewicht überein.'
  )
  const better = (x, y) =>
    !y ||
    x.end > y.end ||
    (x.end === y.end &&
      (x.steps.length < y.steps.length ||
        (x.steps.length === y.steps.length &&
          (x.loaded < y.loaded - eps || (Math.abs(x.loaded - y.loaded) <= eps && x.key < y.key)))))
  const advance = (state, i) => {
    const start = state.end,
      r = rolls[i],
      extra = start ? prime : 0,
      end = endAt(points, start, (r.stock - extra) / scale)
    if (end === start) return null
    const first = points[start],
      last = points[end - 1],
      grams = last.cumulative - (start ? points[start - 1].cumulative : 0),
      required = grams * scale + extra
    const step = {
      index: i,
      from: first.i + 1,
      to: last.i + 1,
      z: first.z,
      finish: last.z,
      start: first.start,
      material: grams,
      required,
      prime: extra,
      remaining: Math.max(0, r.stock - required),
    }
    return { end, loaded: state.loaded + r.stock, steps: [...state.steps, step], key: state.key + i }
  }
  const seed = { end: 0, loaded: 0, steps: [], key: '' }
  let best = seed
  if (!optimize) {
    for (let i = 0; i < rolls.length && best.end < points.length; i++) {
      const next = advance(best, i)
      if (next) best = next
      else if (i === 0 && keepFirst) break
    }
  } else {
    // For a subset a farther prefix dominates. Any later roll can reach at
    // least the same endpoint from there, or be omitted if already covered.
    const table = new Array(1 << rolls.length)
    table[0] = seed
    for (let mask = 0; mask < table.length; mask++) {
      const current = table[mask]
      if (!current || current.end === points.length) continue
      for (let i = 0; i < rolls.length; i++) {
        const bit = 1 << i
        if (mask & bit || (!mask && keepFirst && i !== 0)) continue
        const next = advance(current, i)
        if (next && better(next, table[mask | bit])) {
          table[mask | bit] = next
          if (better(next, best)) best = next
        }
      }
    }
  }
  const { steps, end } = best,
    used = new Set(steps.map((v) => v.index)),
    covered = end ? points[end - 1].cumulative : 0
  const missing = points[end] || null
  const additional = missing ? (group.mass - covered) * scale + (end ? prime : 0) : 0
  return {
    steps,
    covered,
    complete: !missing,
    missing,
    additional,
    firstBlocked: !!(keepFirst && !steps.length),
    unused: rolls.flatMap((_, i) => (used.has(i) ? [] : [i])),
    reserve,
    prime,
    keepFirst,
    optimize,
    required: steps.reduce((s, v) => s + v.required, 0),
    mass: group.mass,
    events: missing ? [] : steps.slice(1).map((s) => ({ type: 'pause', z: s.z })),
  }
}

export function relayReport(group, rolls, plan) {
  const records = [
    [
      'Restrollen · Schätzung',
      'Druckbedarf [g]',
      num(plan.mass),
      'Reserve [%]',
      plan.reserve,
      'Je Wechsel zusätzlich [g]',
      plan.prime,
    ],
    [
      plan.complete ? 'Gedeckt' : 'Unvollständig',
      'Zusätzliche Rolle ab Schicht',
      plan.missing ? plan.missing.i + 1 : '',
      'Dafür mit Puffer [g]',
      num(plan.additional),
    ],
    [],
    [
      'Reihenfolge',
      'Rolle',
      'Farbe',
      'Netto [g]',
      'Ab Schicht',
      'Bis Schicht',
      'Z [mm]',
      'Ab Drucksekunde',
      'Slicing [g]',
      'Wechsel [g]',
      'Mit Reserve und Wechsel [g]',
      'Frei nach Puffer [g]',
      'Platz',
    ],
  ]
  for (const [i, s] of plan.steps.entries()) {
    const r = rolls[s.index]
    records.push([
      i + 1,
      r.name,
      r.color,
      r.stock,
      s.from,
      s.to,
      s.z,
      num(s.start, 1),
      num(s.material),
      s.prime,
      num(s.required),
      num(s.remaining),
      group.slots[0].index + 1,
    ])
  }
  for (const i of plan.unused)
    records.push(['Nicht eingeplant', rolls[i].name, rolls[i].color, rolls[i].stock])
  records.push(
    [],
    [
      'Nur ein Plan. Gewichte, Material, Pausenfunktion und Zuordnung am Gerät prüfen. Wartezeiten nicht enthalten.',
    ]
  )
  return csv(records)
}

export function relayEvidence(parsed) {
  return {
    z: parsed.layers.map((l) => l.z),
    flow: parsed.layerFlow,
    pauses: parsed.stats.events
      .filter((e) => e.type === 'pause')
      .map(({ layer, z, line, command }) => ({
        layer,
        z,
        command,
        before: line < parsed.layers[layer - 1]?.feedLine,
      })),
  }
}

// A positive proof requires matching commands, layer heights and material
// amounts after a real re-slice. Firmware behavior is outside this check.
export function proveRelay(preview, plan, result) {
  requireValue(
    plan.complete && plan.events.length && plan.events.length === plan.steps.length - 1,
    'Kein vollständiger Wechselplan.'
  )
  const proof = result?.relay
  requireValue(
    proof?.pauses?.length === plan.events.length &&
      proof.z?.length === preview.layers.length &&
      result.stats?.layerCount === preview.layers.length,
    'Pausen oder Schichtzahl weichen vom Plan ab.'
  )
  requireValue(
    !result.stats.tandem && !result.stats.changes && !result.stats.badArcs,
    'Werkzeugwege nach dem Test prüfen.'
  )
  for (let i = 0; i < proof.z.length; i++)
    requireValue(
      Number.isFinite(proof.z[i]) && Math.abs(proof.z[i] - preview.layers[i].z) < 0.00001,
      'Die Schichthöhen haben sich beim Test geändert.'
    )
  const [g, ...more] = feedCurves({
    layers: preview.layers,
    tools: preview.tools,
    stats: result.stats,
    layerFlow: proof.flow,
  })
  const original = feedCurves(preview)[0]
  requireValue(
    g.slots.length === 1 &&
      !more.length &&
      !g.untracked &&
      g.slots[0].index === original.slots[0].index &&
      g.points.length === original.points.length &&
      g.points.every(
        (p, i) =>
          p.i === original.points[i].i && Math.abs(p.cumulative - original.points[i].cumulative) < 0.000001
      ),
    'Der Schichtverbrauch hat sich beim Test geändert.'
  )
  const commands = proof.pauses.map((p, i) => {
    const planned = plan.steps[i + 1]
    requireValue(
      p.before === true &&
        p.layer === planned.from &&
        Number.isFinite(p.z) &&
        Math.abs(p.z - planned.z) < 0.00001 &&
        acceptsPause(preview.pause, p.command),
      'Pause vor Schicht ' + planned.from + ' konnte nicht bestätigt werden.'
    )
    return p.command
  })
  return [...new Set(commands)]
}

// An accepted change schedule stays in memory until a fresh slice proves
// its heights, quantities and pause commands. The local receipt retains
// only the short list of intervals. Nothing is written to a project.
import { proveRelay } from './spool-relay.mjs'
import { acceptsPause } from './print-pause.mjs'
import { lengthFromMass } from './cost.mjs'
const check = (v, msg) => {
  if (!v) throw Error(msg)
}
const finite = (v, min, max) => Number.isFinite(v) && v >= min && v <= max
const positive = (v) => finite(v, 1e-8, 200000)
const close = (a, b) => Math.abs(a - b) < 0.00001
const key = (v) => typeof v === 'string' && /^[a-z0-9_-]{1,100}$/i.test(v)
const hex = (v) => typeof v === 'string' && /^#[a-f0-9]{6}$/i.test(v)
const round = (x) => Math.round(x * 1e6) / 1e6
const sameList = (a, b) =>
  Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i])
const fields = ['grams', 'density', 'diameter', 'used', 'colors', 'types', 'slots']
const name = (s) =>
  String(s || '')
    .trim()
    .toUpperCase()

export function relayTemplate(p, rolls, plan) {
  check(
    !p.external &&
      p.id &&
      !p.stats.estimate &&
      !p.stats.pellet &&
      p.pause?.command &&
      p.stats.used?.length === 1,
    'Für die Spulenübernahme fehlt eine eindeutige Druckvorlage.'
  )
  const index = p.stats.used[0]
  const data = {
    version: 1,
    command: p.pause.command,
    slot: index + 1,
    reserve: plan.reserve,
    prime: plan.prime,
    steps: plan.steps.map((s) => {
      const roll = rolls[s.index]
      return {
        from: s.from,
        to: s.to,
        z: s.z,
        color: roll.color.toUpperCase(),
        spool: roll.id || null,
        material: s.material,
      }
    }),
  }
  check(
    validRelay(data, p.layers.length, p.stats.grams[index], index + 1),
    'Die Abschnitte des Wechselplans sind nicht vollständig.'
  )
  const stats = Object.fromEntries(fields.map((k) => [k, p.stats[k]?.slice() || []]))
  return {
    id: p.id,
    hardware: p.hardware,
    process: p.process,
    before: {
      stats,
      pause: { command: p.pause.command },
      layers: p.layers.map((l) => ({ z: l.z })),
      layerFlow: p.layerFlow.slice(),
      tools: p.tools.map((t) => ({
        material: t.material,
        type: t.type,
        color: t.color,
        density: t.density,
        diameter: t.diameter,
      })),
    },
    plan: {
      complete: plan.complete,
      steps: structuredClone(plan.steps),
      events: structuredClone(plan.events),
    },
    data,
  }
}

export function confirmRelay(t, p) {
  const same =
    p &&
    !p.external &&
    p.id === t.id &&
    p.process === t.process &&
    p.hardware === t.hardware &&
    p.pause?.command === t.data.command &&
    !p.stats?.estimate &&
    !p.stats?.pellet &&
    fields.every((k) => sameList(t.before.stats[k], p.stats?.[k] || []))
  check(same, 'Druckprofil, Material oder Mengen haben sich seit dem Pausentest geändert.')
  const commands = proveRelay(t.before, t.plan, p)
  check(commands.length === 1 && commands[0] === t.data.command, 'Die Pausen passen nicht mehr zum Plan.')
  return structuredClone(t.data)
}

export function validRelay(v, layers, grams, slot) {
  if (
    !v ||
    v.version !== 1 ||
    !Number.isInteger(layers) ||
    layers < 1 ||
    !Number.isInteger(slot) ||
    slot < 1 ||
    slot > 64 ||
    v.slot !== slot ||
    !Array.isArray(v.steps) ||
    v.steps.length < 2 ||
    v.steps.length > 8 ||
    !positive(grams) ||
    !finite(v.reserve, 0, 1000) ||
    !finite(v.prime, 0, 1000) ||
    typeof v.command !== 'string' ||
    !acceptsPause({ command: v.command }, v.command)
  )
    return false
  let to = 0,
    z = -1,
    sum = 0
  const ids = new Set()
  for (const s of v.steps) {
    if (
      !s ||
      !Number.isInteger(s.from) ||
      !Number.isInteger(s.to) ||
      s.from <= to ||
      s.to < s.from ||
      s.to > layers ||
      !positive(s.material) ||
      !hex(s.color) ||
      !finite(s.z, 0, 1e6) ||
      s.z <= z
    )
      return false
    if (s.spool != null) {
      if (!key(s.spool) || ids.has(s.spool)) return false
      ids.add(s.spool)
    }
    to = s.to
    z = s.z
    sum += s.material
  }
  return close(sum, grams)
}

// Called only for a locally verified media copy. Whitelist all fields so
// neither the original toolpaths nor an arbitrary object can persist here.
export function receiptRelay(t, r, inventory) {
  const l = r.usage?.[0]
  if (
    !t ||
    r.incomplete ||
    r.tandem ||
    r.pellet ||
    r.usage?.length !== 1 ||
    !positive(l.grams) ||
    !close(l.grams, r.grams) ||
    !validRelay(t, r.layers, l.grams, l.slot) ||
    !l.type ||
    !positive(l.diameter) ||
    !positive(l.density)
  )
    return null
  const spools = new Map(inventory.spools?.map((s) => [s.id, s]))
  const { version, slot, reserve, prime, command } = t
  return {
    version,
    slot,
    reserve,
    prime,
    command,
    steps: t.steps.map((step) => {
      const { from, to, z, color, material, spool } = step
      const s = spools.get(spool)
      const linked =
        s &&
        !s.archived &&
        name(s.type) === name(l.type) &&
        name(s.color) === name(color) &&
        close(s.density, l.density) &&
        close(s.diameter, l.diameter) &&
        (!s.profile || s.profile === l.material)
      return {
        from,
        to,
        z,
        color,
        material,
        spool: linked ? spool : null,
        price: linked && finite(s.price, 0, 9999) ? s.price : null,
      }
    }),
  }
}

export function hasRelay(r) {
  const l = r.usage?.[0]
  return !!(
    r.relay &&
    r.usage?.length === 1 &&
    !r.incomplete &&
    !r.pellet &&
    !r.tandem &&
    positive(l.grams) &&
    positive(l.density) &&
    positive(l.diameter) &&
    close(l.grams, r.grams) &&
    validRelay(r.relay, r.layers, l.grams, l.slot)
  )
}

// The form uses a sequential row number. Physical slot numbers stay
// separate to avoid turning the second spool into a second extruder.
export function usageLines(r, withPrime = false) {
  if (!hasRelay(r)) return r.usage
  const l = r.usage[0]
  return r.relay.steps.map((s, i) => {
    const extra = i > 0 ? r.relay.prime : 0
    const grams = round(s.material + (withPrime ? extra : 0))
    return {
      ...l,
      slot: i + 1,
      source: l.slot,
      from: s.from,
      to: s.to,
      part: round(s.material),
      extra,
      color: s.color,
      spool: s.spool,
      price: s.price,
      grams,
      mm: round(1000 * lengthFromMass(grams, l.diameter, l.density)),
    }
  })
}

// Relative feed at each layer is scaled once to the mass reported by the
// slicer for its physical filament. It is not a sensor measurement.
import { massFromLength } from './cost.mjs'
import { tandemTools } from './tandem.mjs'
const positive = (n) => (Number.isFinite(n) && n > 0 ? n : 0)
const quantity = (n) => (Number.isFinite(n) && n >= 0 ? n : null)
const eps = 1e-8

export function feedCurves(preview, spools = []) {
  const { stats, layers, layerFlow } = preview
  if (stats?.pellet) throw Error('Für Granulat steht die Spulenplanung nicht zur Verfügung.')
  if (!layers?.length || !(layerFlow instanceof Float64Array) || layerFlow.length % 4) {
    throw Error('Für diese Vorschau stehen keine Verbrauchsdaten je Schicht zur Verfügung.')
  }
  const tools = tandemTools(preview.tools || [], stats.tandem, spools)
  const inputs = new Map()
  function stream(index) {
    if (!inputs.has(index)) inputs.set(index, { index, print: 0, flush: 0, samples: [] })
    return inputs.get(index)
  }
  let previous = -1
  for (let k = 0; k < layerFlow.length; k += 4) {
    const at = layerFlow[k],
      tool = layerFlow[k + 1],
      print = layerFlow[k + 2],
      flush = layerFlow[k + 3]
    if (
      !Number.isInteger(at) ||
      at < previous ||
      at >= layers.length ||
      !Number.isInteger(tool) ||
      tool < 0 ||
      tool > 63 ||
      quantity(print) === null ||
      quantity(flush) === null
    )
      throw Error('Verbrauchsdaten passen nicht zur Druckvorschau.')
    previous = at
    if (!print && !flush) continue
    const channel = stream(tool)
    channel.print += print
    channel.flush += flush
    channel.samples.push([at, print + flush])
  }
  if (stats.tandem && inputs.size === 1 && inputs.has(0)) inputs.set(1, { ...inputs.get(0), index: 1 })
  for (const [i, g] of (stats.grams || []).slice(0, 64).entries()) if (positive(g)) stream(i)
  const groups = new Map()
  for (const channel of [...inputs.values()].sort((a, b) => a.index - b.index)) {
    const { index, print, flush, samples } = channel,
      tool = tools[index] || {}
    const spool = tool.spool && spools.find((s) => !s.archived && s.id === tool.spool)
    const key = spool ? 'r/' + spool.id : 't/' + index
    if (!groups.has(key))
      groups.set(key, {
        key,
        spool: spool?.id,
        stock: quantity(spool?.remaining),
        name: spool?.name,
        slots: [],
        mass: 0,
        estimated: false,
        untracked: 0,
        flush: false,
        series: new Map(),
      })
    const group = groups.get(key)
    const length = print + flush
    const declared = positive(stats.grams?.[index])
    const estimate = !!stats.estimate || !declared
    const density = positive(stats.density?.[index]) || positive(tool.density) || 1.24
    const diameter = positive(stats.diameter?.[index]) || positive(tool.diameter) || 1.75
    const mass = estimate && length > 0 ? massFromLength(length, diameter, density) : declared
    if (!(mass > 0 && Number.isFinite(mass))) continue
    group.mass += mass
    group.estimated = group.estimated || estimate
    group.flush = group.flush || flush > 0
    group.slots.push({ index, mass, material: tool.material, color: tool.color })
    if (!length) {
      group.untracked += mass
      continue
    }
    for (const [at, len] of samples) group.series.set(at, (group.series.get(at) || 0) + (len / length) * mass)
  }
  const result = []
  for (const group of groups.values()) {
    if (!group.mass) continue
    let sum = 0
    const points = [...group.series.keys()]
      .sort((a, b) => a - b)
      .map((i) => {
        const dose = group.series.get(i)
        const start = i ? quantity(layers[i - 1].elapsed) : 0
        const elapsed = quantity(layers[i].elapsed)
        sum += dose
        return { i, dose, cumulative: sum, z: layers[i].z, start, elapsed }
      })
    if (points.length && !group.untracked) points.at(-1).cumulative = group.mass
    delete group.series
    result.push({ ...group, points })
  }
  if (!result.length) throw Error('Keine Materialbewegungen für die Reichweite erkannt.')
  return result
}
function upper(points, predicate) {
  let lo = 0,
    hi = points.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (predicate(points[mid])) lo = mid + 1
    else hi = mid
  }
  return lo
}
export function reachAt(group, i) {
  if (group.untracked) return null
  const found = upper(group.points, (item) => item.i <= i)
  return found ? group.points[found - 1].cumulative : 0
}
export function reachPlan(group, stock = group.stock, reserve = 0) {
  if (stock !== null && quantity(stock) === null)
    throw Error('Bitte die verfügbare Restmenge in Gramm eintragen.')
  if (quantity(reserve) === null || reserve > 1000) throw Error('Bitte eine gültige Reserve wählen.')
  const scale = 1 + reserve / 100,
    needed = group.mass * scale
  const firstAbove = (amount) =>
    stock === null || group.untracked
      ? null
      : group.points[upper(group.points, (p) => p.cumulative <= amount + eps)] || null
  const risk = firstAbove(stock / scale),
    empty = firstAbove(stock)
  const gap = stock === null ? null : Math.max(0, needed - stock)
  return {
    stock,
    reserve,
    needed,
    risk,
    empty,
    short: gap !== null && gap <= eps ? 0 : gap,
    available: stock === null ? null : stock / scale,
    balance: stock === null ? null : stock - group.mass,
    situation:
      stock === null ? 'unknown' : stock + eps < group.mass ? 'short' : gap > eps ? 'reserve' : 'enough',
  }
}
export function pauseLimit(preview, plan, events = [], spiral = false) {
  if (!plan.risk) return ''
  if (preview.external) return 'Geöffnete Druckdateien bleiben unverändert.'
  if (spiral) return 'Im Spiralmodus sind Schichtpausen ungeeignet.'
  if (preview.stats.tandem) return 'Bei gekoppelten Köpfen beide Spulen vor dem Start prüfen.'
  if (!plan.risk.i) return 'Bereits ab Schicht 1 eine andere Spule einplanen.'
  const rows = preview.layers
  if (rows.some((r, i) => !Number.isFinite(r.z) || r.z < 0.01 || (i && r.z <= rows[i - 1].z + 0.001)))
    return 'Mehrdeutige Schichthöhen. Die Vorschau zeigt nur den Bedarf.'
  if (events.some((ev) => rows.findIndex((l) => l.z >= ev.z - 0.001) === plan.risk.i))
    return 'An dieser Höhe ist bereits eine Aktion geplant.'
  return ''
}
export function reachCSV(group, plan) {
  if (group.untracked || !group.points.length) throw Error('Keine vollständigen Verbrauchsdaten verfügbar.')
  const number = (n, d = 3) => (Number.isFinite(n) ? n.toFixed(d).replace('.', ',') : '')
  const slots = group.slots.map((s) => s.index + 1).join(' + ')
  const lines = [
    'Plätze;Schicht;Z [mm];Beginn [s];Ende [s];Verbrauch [g];Kumuliert [g];Reserve [%];Bedarf mit Reserve [g];Bestand [g];Saldo [g];Schätzung aus Länge',
  ]
  for (const p of group.points) {
    lines.push(
      [
        slots,
        p.i + 1,
        number(p.z),
        number(p.start, 1),
        number(p.elapsed, 1),
        number(p.dose, 5),
        number(p.cumulative, 5),
        number(plan.reserve, 2),
        number(p.cumulative * (1 + plan.reserve / 100), 5),
        number(plan.stock),
        number(plan.stock === null ? null : plan.stock - p.cumulative, 5),
        group.estimated ? 'Ja' : 'Nein',
      ].join(';')
    )
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n'
}

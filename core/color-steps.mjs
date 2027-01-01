// Plan a colour skin or a set of stepped extrusions. All coordinates in mm.
// The original is immutable. A plan uses only ordinary part volumes and
// optional typed pause events. Nothing here edits a generated toolpath.
import { extent } from './inspect.mjs'
import { breakdown } from './production.mjs'
const eps = 0.0001
const fix = (z) => Number(z.toFixed(5))
const fail = (message) => {
  throw Error(message)
}
const nonempty = (v) => !!v && Object.keys(v).length > 0
const validPitch = (x) => Number.isFinite(x) && x >= 0.02 && x <= 2
export const stepNames = { original: 'Original', skin: 'Gleiche Höhe', steps: 'Farbstufen' }
export const stepZ = (n, first, layer) => (n <= 0 ? 0 : fix(first + (n - 1) * layer))
function rectangularSides(p, b) {
  // 2-level prism, possibly with holes and multiple islands.
  // Reject bevels and sloped sides before changing the thickness.
  const low = new Set(),
    high = new Set()
  for (let i = 0; i < p.length; i += 9) {
    let bottom = 0
    for (let j = i; j < i + 9; j += 3) {
      const z = p[j + 2],
        key = Math.round(p[j] * 1e4) + ',' + Math.round(p[j + 1] * 1e4)
      if (Math.abs(z - b.minZ) < eps) {
        bottom++
        low.add(key)
      } else if (Math.abs(z - b.maxZ) < eps) high.add(key)
      else return false
    }
    if (bottom && bottom < 3) {
      const a = p[i + 3] - p[i],
        u = p[i + 4] - p[i + 1],
        v = p[i + 6] - p[i],
        w = p[i + 7] - p[i + 1]
      if (Math.abs(a * w - u * v) > eps * Math.max(1, Math.hypot(a, u), Math.hypot(v, w))) return false
    }
  }
  return low.size === high.size && [...low].every((k) => high.has(k))
}

export function inspectSteps(models, { layer, first = layer, count } = {}) {
  if (!validPitch(first) || !validPitch(layer))
    fail('Feste Höhe für die erste und alle weiteren Schichten einstellen.')
  if (!Number.isInteger(count) || count < 1 || count > 64) fail('Richte zuerst Filamentplätze ein.')
  if (!Array.isArray(models) || models.length < 3 || models.length > 49)
    fail('Eine Grundplatte und zwei bis 48 erhabene Teile auf einer eigenen Druckplatte auswählen.')
  let total = 0
  const parts = models.map((m, i) => {
    if (
      (m.role && m.role !== 'part') ||
      m.printable === false ||
      m.hidden ||
      m.locked ||
      m.ears ||
      m.ranges?.length ||
      m.heights?.length ||
      nonempty(m.settings) ||
      nonempty(m.volumeSettings) ||
      ['color', 'support', 'seam'].some((k) => nonempty(m.paint?.[k]) || nonempty(m.paint?.detail?.[k]))
    )
      fail(
        'Nur sichtbare, frei bearbeitbare Teile ohne Bemalung, Modifikatoren oder eigene Druckeinstellungen verwenden.'
      )
    if (!Number.isInteger(m.slot) || m.slot < 1 || m.slot > count) fail('Ein Filamentplatz fehlt.')
    const p = m.points
    if (
      !(p instanceof Float32Array) ||
      !p.length ||
      p.length % 9 ||
      (total += p.length / 9) > 120000 ||
      !p.every(Number.isFinite)
    )
      fail('Geschlossene Geometrie mit insgesamt höchstens 120.000 Dreiecken verwenden.')
    const b = extent(p)
    if (b.h < 0.02 || b.w < 0.02 || b.d < 0.02 || Math.max(b.w, b.h, b.d) > 5000)
      fail('Abmessungen der Aufsätze prüfen.')
    return { i, b, slot: m.slot, name: m.name || 'Teil ' + (i + 1) }
  })
  const bottom = parts.filter((p) => Math.abs(p.b.minZ) < eps)
  if (bottom.length !== 1) fail('Genau ein Teil muss direkt auf der Druckplatte liegen.')
  const base = bottom[0],
    items = parts.filter((p) => p !== base)
  const low = base.b.maxZ,
    top = items[0].b.maxZ
  for (const item of items) {
    const b = item.b
    if (Math.abs(b.maxZ - top) > eps || Math.abs(b.minZ - low) > eps)
      fail('Alle Aufsätze müssen direkt auf der Grundfläche beginnen und gleich hoch sein.')
    if (!rectangularSides(models[item.i].points, b))
      fail('Die Aufsätze brauchen ebene Deckflächen und senkrechte Seiten ohne Fasen.')
  }
  const manual = count === 1
  const slots = new Set()
  for (const [i, item] of items.entries()) {
    item.key = manual ? i + 2 : item.slot
    if (!manual && item.slot === base.slot)
      fail('Den Aufsätzen andere Filamentplätze als der Grundplatte zuordnen.')
    slots.add(item.key)
  }
  if (slots.size < 2 || slots.size > 8)
    fail(
      manual
        ? 'Für Handwechsel zwei bis acht Aufsätze wählen.'
        : 'Zwei bis acht unterschiedliche Aufsatzfarben einrichten. Für Handwechsel nur einen Filamentplatz verwenden.'
    )
  // The slicing plane lies halfway down a layer. At an exact half-pitch
  // the upper boundary is outside the model. At the interface we leave
  // the ambiguous layer with the substrate. Suppress Float32 round-off.
  const reach = (z, tie) => Math.max(1, Math.floor((fix(z) - first) / layer + 0.5 + tie * 1e-5) + 1)
  const start = reach(low, 1),
    end = reach(top, -1),
    available = end - start
  if (end > 4096) fail('Für den Farbvergleich höchstens 4.096 Schichten verwenden.')
  if (low < first - 0.001 || available < 1)
    fail('Die Grundplatte und jeder Aufsatz müssen mindestens eine Schicht hoch sein.')
  const keys = [...slots].sort((a, b) => a - b)
  const maxLayers = Math.floor(available / keys.length)
  return { base, items, manual, low, top, layer, first, start, end, available, keys, maxLayers }
}

export async function checkStepContacts(models, layout) {
  // An area test catches overlapping letters as well as overhanging glyphs
  // across a hole. A thin witness volume must fit inside the supporting base.
  const { backend, create } = await import('./solid.mjs')
  const m = await backend()
  const solids = [],
    keep = (v) => {
      solids.push(v)
      return v
    }
  try {
    const base = keep(create(m, models[layout.base.i].points))
    const features = []
    for (const item of layout.items) {
      const s = keep(create(m, models[item.i].points)),
        vol = s.volume()
      if (!Number.isFinite(vol) || vol < 1e-5) fail('Ein Aufsatz hat kein messbares Volumen.')
      const depth = Math.min(0.04, item.b.h * 0.5, layout.low * 0.5)
      const below = keep(s.translate([0, 0, -depth]))
      const actual = keep(below.intersect(base))
      const needed = (vol * depth) / item.b.h
      if (
        actual.status() !== 'NoError' ||
        !Number.isFinite(actual.volume()) ||
        Math.abs(needed - actual.volume()) > Math.max(0.00002, needed * 0.00025)
      )
        fail('Ein Aufsatz liegt nicht vollständig auf der Grundplatte. Kanten und Aussparungen prüfen.')
      for (const prior of features) {
        const a = prior.b,
          b = item.b
        if (
          a.maxX <= b.minX + eps ||
          a.minX >= b.maxX - eps ||
          a.maxY <= b.minY + eps ||
          a.minY >= b.maxY - eps
        )
          continue
        const both = s.intersect(prior.s)
        try {
          if (both.status() !== 'NoError' || !(Math.abs(both.volume()) < 0.00002))
            fail('Zwei Aufsätze überschneiden sich.')
        } finally {
          both.delete()
        }
      }
      features.push({ s, b: item.b })
    }
    return true
  } finally {
    for (const s of solids.reverse()) s.delete()
  }
}

export function stepPlan(models, layout, { mode = 'steps', order = layout.keys, cover = 2 } = {}) {
  const { base, items, manual, low, top, layer, first, start, end, keys, available } = layout
  if (!Object.hasOwn(stepNames, mode) || (manual && mode === 'skin'))
    fail('Bei Handwechseln kann nur eine Farbe pro Schicht gedruckt werden.')
  if (!Array.isArray(order) || order.length !== keys.length || keys.some((key) => !order.includes(key)))
    fail('Jede Aufsatzfarbe genau einmal einplanen.')
  const cost = mode === 'steps' ? keys.length : 1
  if (mode !== 'original' && (!Number.isInteger(cover) || cover < 1 || cover * cost > available))
    fail(
      'Die Aufsätze sind für diese Aufteilung zu dünn. Weniger Deckschichten oder eine kleinere Schichthöhe wählen.'
    )
  const group = 'colour-steps'
  const output = [],
    events = [],
    bands = [],
    tops = []
  function add(item, key, z0, z1) {
    const m = models[item.i]
    if (z1 - z0 < eps) fail('Keine Höhe für diese Farbe verfügbar.')
    const points = m.points.slice()
    if (item !== base)
      for (let k = 2; k < points.length; k += 3) points[k] = Math.abs(points[k] - item.b.minZ) < eps ? z0 : z1
    const slot = manual ? 1 : key
    output.push({
      name:
        String(item.name).slice(0, 164) +
        (item === base || mode === 'original' ? '' : ' · ' + fix(z1) + ' mm'),
      points,
      group,
      slot,
      key,
    })
  }
  add(base, base.slot, 0, low)
  if (mode === 'original') {
    for (const item of items) add(item, item.slot, low, top)
  } else {
    const split = end - cost * cover
    const floor = split === start ? low : stepZ(split, first, layer)
    if (floor > low + eps) for (const item of items) add(item, base.slot, low, floor)
    if (mode === 'skin') {
      for (const item of items) add(item, item.slot, floor, top)
      for (const key of order) bands.push({ key, from: split + 1, to: end, begin: floor, finish: top })
    } else {
      let z = floor
      for (const [i, key] of order.entries()) {
        const last = split + (i + 1) * cover
        const upper = i === order.length - 1 ? top : stepZ(last, first, layer)
        const from = last - cover + 1
        bands.push({ key, from, to: last, begin: z, finish: upper })
        if (manual) events.push({ type: 'pause', z: stepZ(from, first, layer) })
        for (const item of items) if (order.indexOf(item.key) >= i) add(item, key, z, upper)
        z = upper
      }
    }
    for (const item of items) {
      const mark = bands.find((b) => b.key === item.key)
      tops.push({ key: item.key, name: item.name, z: mark.finish, lowerBy: fix(top - mark.finish) })
    }
  }
  return {
    mode,
    models: output,
    events,
    bands,
    tops,
    manual,
    cover: mode === 'original' ? 0 : cover,
    first,
    layer,
    end,
    top,
  }
}

// Costs are directed and refer to a single sequence of colours, before the
// profile multiplier. A cheaper matrix path is not a measured saving.
export function orderByFlush(layout, initial, matrix, count) {
  const list = layout.keys
  if (
    layout.manual ||
    list.length > 8 ||
    !Array.isArray(initial) ||
    initial.length !== list.length ||
    !list.every((k) => initial.includes(k)) ||
    !Array.isArray(matrix) ||
    matrix.length !== count * count ||
    !matrix.every((v) => Number.isFinite(v) && v >= 0)
  )
    return null
  const cost = (a, b) => matrix[(a - 1) * count + b - 1]
  const sum = (seq) => seq.reduce((v, k, i) => v + cost(i ? seq[i - 1] : layout.base.slot, k), 0)
  const before = sum(initial)
  let after = before,
    order = [...initial]
  function visit(mask, last, used, path) {
    if (used >= after) return
    if (path.length === list.length) {
      after = used
      order = [...path]
      return
    }
    for (let i = 0; i < list.length; i++) {
      const bit = 1 << i
      if ((mask & bit) !== 0) continue
      path.push(list[i])
      visit(mask | bit, list[i], used + cost(last, list[i]), path)
      path.pop()
    }
  }
  visit(0, layout.base.slot, 0, [])
  return { order, before, after }
}

export function measuredBands(plan, proof) {
  return plan.bands.map((b) =>
    b.to === plan.end && proof?.layerCount === plan.end + 1 ? { ...b, to: proof.layerCount } : b
  )
}
export function stepProof(plan, estimate) {
  const { stats, pauses = [], paths = [], warnings = [] } = estimate
  if (!stats || !(stats.total > 0) || !(stats.seconds > 0) || !Number.isInteger(stats.layerCount))
    fail('Kein vollständiger Druckvergleich verfügbar.')
  // At an exact half-pitch, two native tessellations may legitimately
  // differ by one final slice. Confirm all paths on that slice as well.
  const midpoint = stepZ(plan.end, plan.first, plan.layer) + plan.layer / 2
  const extra = stats.layerCount === plan.end + 1 && Math.abs(plan.top - midpoint) < 0.00001
  if (stats.layerCount !== plan.end && !extra)
    fail('Die berechneten Schichten weichen vom Plan ab. Feste Schichthöhen, Skalierung und Raft prüfen.')
  if (
    pauses.length !== plan.events.length ||
    plan.events.some(
      (ev, i) =>
        pauses[i]?.layer !== plan.bands[i].from ||
        Math.abs(pauses[i]?.z - ev.z) > 0.002 ||
        !Number.isFinite(pauses[i]?.z)
    )
  )
    fail('Die Pausen konnten für dieses Profil nicht an den geplanten Schichten nachgewiesen werden.')
  if (!Array.isArray(paths) || paths.length !== stats.layerCount || paths.length > 4096)
    fail('Für das Prüfmodell fehlen Schichtdaten oder es ist höher als 4.096 Schichten.')
  for (const band of measuredBands(plan, stats)) {
    for (let n = band.from; n <= band.to; n++) {
      const [z, ...tools] = paths[n - 1]
      const wanted = plan.manual ? 1 : band.key
      if (
        !Number.isFinite(z) ||
        Math.abs(z - stepZ(n, plan.first, plan.layer)) > 0.002 ||
        !tools.includes(wanted - 1)
      )
        fail(
          'Schicht ' +
            n +
            ' enthält die geplante Farbe nicht an der erwarteten Höhe. Feine Konturen und Prozess prüfen.'
        )
      if (plan.mode === 'steps' && tools.some((tool) => tool !== wanted - 1))
        fail('Auf Schicht ' + n + ' sind noch mehrere Objektfarben aktiv.')
    }
  }
  const needed = new Set(plan.models.map((m) => m.slot - 1))
  for (const t of needed) {
    if (!stats.used?.includes(t) || !(stats.grams?.[t] > 0))
      fail('Mindestens eine Farbe fehlt in den berechneten Bahnen. Strichstärken und Düse prüfen.')
  }
  const { tower, uncertain } = breakdown(stats)
  return {
    changed: plan.manual ? pauses.length : stats.changes || 0,
    total: stats.total,
    seconds: stats.seconds,
    tower: uncertain ? null : tower,
    layerCount: stats.layerCount,
    warnings: [
      ...warnings,
      ...(extra
        ? ['Die Oberkante liegt auf der Schnittebene. Die letzte Farbe erhält eine zusätzliche Schicht.']
        : []),
    ],
  }
}

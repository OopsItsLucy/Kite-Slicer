// Five short test bridges. Each stud is above the left pier, so it can be
// counted after removal without changing the open span or its first layer.
import { backend, asPoints } from './solid.mjs'
import { sampleSettings } from './bridge-example.mjs'
import { bridgeIssue, axisDistance, commandAngle } from './bridge-axis.mjs'

const pier = 9.6,
  depth = 10,
  pitch = 15
const studs = [
  [[0, 0]],
  [
    [-1, 1],
    [1, -1],
  ],
  [
    [-1, 1],
    [0, 0],
    [1, -1],
  ],
  [
    [-1, 1],
    [1, 1],
    [-1, -1],
    [1, -1],
  ],
  [
    [-1, 1],
    [1, 1],
    [0, 0],
    [-1, -1],
    [1, -1],
  ],
]
const tenth = (n) => Math.round(n * 10) / 10
export function sampleSeries({ target, step }) {
  if (
    ![target, step].every((n) => Number.isFinite(n) && tenth(n) === n) ||
    target < 4 ||
    target > 100 ||
    step < 0.5 ||
    step > 16
  )
    throw Error('Ziel 4 bis 100 mm und Abstand 0,5 bis 16 mm mit höchstens einer Nachkommastelle wählen.')
  // Shift by entire steps so the requested span is always among the five.
  const goal = Math.round(target * 10),
    delta = Math.round(step * 10)
  const before = Math.floor((goal - 40) / delta),
    after = Math.floor((1000 - goal) / delta)
  const index = Math.max(4 - after, Math.min(2, before))
  return studs.map((_, i) => (goal + (i - index) * delta) / 10)
}
export function sampleDefaults(peak, axis) {
  const target = Number.isFinite(peak) && peak > 0 ? Math.max(4, Math.min(100, tenth(peak))) : 20
  return {
    target,
    step: target < 12 ? 1 : target <= 24 ? 3 : 5,
    angle: commandAngle(Number.isFinite(axis) ? axis : 0),
  }
}
function checkAngle(angle) {
  if (!Number.isInteger(angle) || angle < 1 || angle > 180)
    throw Error('Den Winkel als ganze Zahl von 1 bis 180° angeben.')
}
export function sampleProfile(settings, angle) {
  checkAngle(angle)
  return {
    ...settings,
    ...sampleSettings(),
    bridge_angle: String(angle),
    brim_type: 'no_brim',
    skirt_loops: '0',
    fuzzy_skin: 'none',
    ironing_type: 'no ironing',
  }
}
export function sampleFrame(angle) {
  checkAngle(angle)
  const theta = angle === 180 ? 0 : (angle * Math.PI) / 180
  return { c: Math.cos(theta), s: Math.sin(theta) }
}
export async function sampleModels(plan, { cx, cy }, slot = 1) {
  const spans = sampleSeries(plan)
  const { c, s } = sampleFrame(plan.angle)
  if (![cx, cy].every(Number.isFinite) || !Number.isInteger(slot) || slot < 1 || slot > 64)
    throw Error('Bauraum und Filamentplatz prüfen.')
  const { Manifold: M } = await backend()
  return spans.map((span, i) => {
    const temp = [],
      keep = (m) => (temp.push(m), m)
    // The opening runs straight through, from the bed to Z = 4 mm.
    const box = (w, z, h) =>
      keep(keep(M.cube([w, depth + (z < 0 ? 2 : 0), h], true)).translate([0, 0, z + h / 2]))
    try {
      const beam = keep(box(span + 2 * pier, 0, 5.6).subtract(box(span, -1, 5)))
      const dots = studs[i].map(([x, y]) =>
        keep(keep(M.cylinder(1, 1.08, 1.08, 20)).translate([-(span + pier) / 2 + 2.55 * x, 2.55 * y, 5.4]))
      )
      const points = asPoints(keep(M.union([beam, ...dots])))
      for (let j = 0; j < points.length; j += 3) {
        const x = points[j],
          y = points[j + 1] + (i - 2) * pitch
        points[j] = cx + x * c - y * s
        points[j + 1] = cy + x * s + y * c
      }
      return { points, slot, name: i + 1 + ' · ' + span + ' mm' }
    } finally {
      for (const t of temp.reverse()) t.delete()
    }
  })
}

// Accept a measurement only when all five spans can be located independently
// in the generated paths, with no supports and no doubtful end contacts.
// Recognise only the five numbered Kite meshes. Dimensions are used to find the
// candidate. The original triangles and the actual toolpaths are checked again
// before a local record can be created. Neither part names nor notes are trusted.
export function findSample(job) {
  const { models, events, settings } = job || {}
  if (
    !Array.isArray(models) ||
    models.length !== 5 ||
    events?.length ||
    String(settings?.enable_support) !== '0'
  )
    return null
  const angle = Number(settings?.bridge_angle)
  if (!Number.isInteger(angle) || angle < 1 || angle > 180) return null
  const { c, s } = sampleFrame(angle)
  const slot = models[0]?.slot
  const list = []
  if (!Number.isInteger(slot) || slot < 1 || slot > 64) return null
  for (const [index, m] of models.entries()) {
    if (
      !m ||
      m.slot !== slot ||
      (m.role && m.role !== 'part') ||
      m.group ||
      m.ears?.length ||
      m.ranges?.length ||
      m.heights?.length ||
      Object.keys(m.settings || {}).length ||
      Object.keys(m.volumeSettings || {}).length ||
      Object.values(m.paint || {}).some((p) => p && Object.keys(p).length)
    )
      return null
    const a = m.points
    if (!a?.length || a.length % 9 || a.length > 6000) return null
    let x = Infinity,
      X = -Infinity,
      y = Infinity,
      Y = -Infinity,
      z = Infinity,
      Z = -Infinity
    for (let i = 0; i < a.length; i += 3) {
      const u = a[i] * c + a[i + 1] * s,
        v = a[i + 1] * c - a[i] * s,
        w = a[i + 2]
      if (!Number.isFinite(u) || !Number.isFinite(v) || !Number.isFinite(w)) return null
      x = Math.min(x, u)
      X = Math.max(X, u)
      y = Math.min(y, v)
      Y = Math.max(Y, v)
      z = Math.min(z, w)
      Z = Math.max(Z, w)
    }
    const width = X - x - 2 * pier,
      span = tenth(width)
    if (
      Math.abs(span - width) > 0.002 ||
      Math.abs(Y - y - depth) > 0.002 ||
      Math.abs(z) > 0.002 ||
      Math.abs(Z - 6.4) > 0.002
    )
      return null
    list.push({ index, span })
  }
  list.sort((a, b) => a.span - b.span)
  const plan = { angle, target: list[2].span, step: tenth(list[1].span - list[0].span) }
  try {
    if (!sampleSeries(plan).every((span, i) => list[i].span === span)) return null
  } catch {
    return null
  }
  return { plan, slot, order: list.map((x) => x.index) }
}

export async function inspectSample(job) {
  const candidate = findSample(job)
  if (!candidate) return null
  const { plan, slot, order } = candidate
  const templates = await sampleModels(plan, { cx: 0, cy: 0 }, slot)
  for (const [i, index] of order.entries()) {
    const src = job.models[index].points,
      ref = templates[i].points
    if (src.length !== ref.length) return null
    const dx = src[0] - ref[0],
      dy = src[1] - ref[1]
    for (let k = 0; k < src.length; k += 3) {
      if (
        Math.abs(src[k] - ref[k] - dx) > 0.002 ||
        Math.abs(src[k + 1] - ref[k + 1] - dy) > 0.002 ||
        Math.abs(src[k + 2] - ref[k + 2]) > 0.002
      )
        return null
    }
  }
  return candidate
}

export function inspectReadings({ plan, slot, order }, data) {
  if (
    !Array.isArray(order) ||
    order.length !== 5 ||
    new Set(order).size !== 5 ||
    order.some((i) => !Number.isInteger(i) || i < 0 || i > 4) ||
    data?.bridgeParts?.parts?.length !== 5
  )
    throw Error('Die fünf Teile der Brückenprobe konnten nicht zugeordnet werden.')
  const bridgeParts = { ...data.bridgeParts, parts: order.map((i) => data.bridgeParts.parts[i]) }
  return verifySample(plan, { ...data, bridgeParts }, slot)
}

// Used by the reproducible stock study and the desktop profile viewer.
// No saved tool overrides or user setup enter this project.
export const benchmarkProbe = Object.freeze({ target: 20, step: 3, angle: 46 })
export async function probeJob(meta, plan = benchmarkProbe, process = meta?.proc) {
  if (
    !meta?.id ||
    meta.personal ||
    meta.block ||
    !meta.fil ||
    !process ||
    (meta.processes && !meta.processes.some((x) => x.name === process))
  )
    throw Error('Serienprofil der Brückenprobe prüfen.')
  return {
    id: meta.id,
    process,
    models: await sampleModels(plan, meta),
    bed: meta.bed,
    tools: [{ material: meta.fil, color: '#58E5C4', overrides: {} }],
    settings: sampleProfile({}, plan.angle),
  }
}

export function verifySample(plan, data, slot = 1) {
  const { bridgeParts: p, stats } = data || {}
  const spans = sampleSeries(plan)
  checkAngle(plan.angle)
  const missing = 'Fünf getrennte, beidseitig aufliegende Brücken konnten nicht bestätigt werden.'
  if (!p || p.unknown !== 0 || !Array.isArray(p.parts) || p.parts.length !== 5 || !p.whole)
    throw Error(missing)
  if (!Number.isInteger(slot) || slot < 1 || stats?.used?.length !== 1 || stats.used[0] !== slot - 1)
    throw Error('Die Druckbahnen nutzen einen anderen Filamentplatz als die Probe.')
  if (
    stats.badArcs ||
    bridgeIssue(p.whole, plan.angle) ||
    p.whole.support !== '0' ||
    p.whole.supportLength > 0 ||
    p.whole.loss > 0
  )
    throw Error(missing)
  const readings = p.parts.map((v, i) => {
    const g = spans[i],
      n = i + 1
    if (
      !v ||
      bridgeIssue(v, plan.angle) ||
      v.count < 4 ||
      v.spans !== v.count ||
      v.planes !== 1 ||
      v.heights.length !== 1 ||
      !Number.isFinite(v.heights[0]?.[1]) ||
      v.loss !== 0 ||
      v.partial !== 0 ||
      v.confirmed < 0.98 ||
      !Number.isFinite(v.mean) ||
      !Number.isFinite(v.peak) ||
      Math.abs(v.peak - g) > 0.65 ||
      Math.abs(v.mean - g) > 0.85 ||
      !v.axes?.length ||
      v.axes.some((row) => !Number.isFinite(row.axis) || axisDistance(row.axis, plan.angle) > 2)
    )
      throw Error(missing + ' (' + n + ')')
    return { span: g, peak: v.peak, paths: v.count, z: v.heights[0][1] }
  })
  if (
    readings.some(
      (v, i) => i > 0 && (v.peak <= readings[i - 1].peak || Math.abs(v.z - readings[0].z) > 0.01)
    ) ||
    readings.reduce((sum, r) => sum + r.paths, 0) !== p.whole.count ||
    Math.abs(readings[4].peak - p.whole.peak) > 0.005
  )
    throw Error(missing)
  return { readings, mass: p.whole.mass, seconds: p.whole.seconds, layers: p.whole.layerCount }
}

export const marks = ['unrated', 'clean', 'sag', 'failed']
export function sampleResult(readings, ratings) {
  if (!Array.isArray(readings) || readings.length !== 5 || !Array.isArray(ratings) || ratings.length !== 5)
    throw Error('Bitte die fünf Ergebnisse der Probe prüfen.')
  let graded = 0,
    stopped = false,
    irregular = false,
    best = 0,
    nominal = 0,
    limit = 0,
    firstIssue = 0
  for (let i = 0; i < 5; i++) {
    const row = readings[i],
      value = ratings[i]
    if (
      !marks.includes(value) ||
      !Number.isFinite(row?.span) ||
      !Number.isFinite(row.peak) ||
      row.span < 4 ||
      row.span > 100 ||
      Math.abs(row.peak - row.span) > 0.65 ||
      (i > 0 && (readings[i - 1].span >= row.span || readings[i - 1].peak >= row.peak))
    )
      throw Error('Bitte die fünf Ergebnisse der Probe prüfen.')
    if (value !== 'unrated') graded++
    if (value === 'clean') {
      if (stopped) irregular = true
      else {
        best = i + 1
        nominal = row.span
        limit = Math.floor(Math.min(row.span, row.peak) * 100 + 0.000001) / 100
      }
    } else {
      stopped = true
      if (value !== 'unrated' && !firstIssue) firstIssue = i + 1
    }
  }
  return { graded, best, nominal, limit, irregular, firstIssue }
}

// A different material setting, profile, nozzle or machine must not inherit a
// printed result. Only typed print data is considered, never connection information.
const canonical = (data) => {
  if (Array.isArray(data)) return data.map(canonical)
  if (data && typeof data === 'object')
    return Object.fromEntries(
      Object.keys(data)
        .sort()
        .filter((k) => data[k] != null)
        .map((k) => [k, canonical(data[k])])
    )
  return data
}
export function sampleContext({ printer, nozzle, slot, tool, process, bed, machine, settings }) {
  if (
    !printer ||
    !Number.isFinite(nozzle) ||
    nozzle <= 0 ||
    !Number.isInteger(slot) ||
    slot < 1 ||
    !tool?.material ||
    !process ||
    !settings
  )
    throw Error('Drucker, Filament und Prozess der Probe prüfen.')
  const current = Object.fromEntries(
    Object.entries(settings).filter(
      ([k, v]) =>
        k !== 'bridge_angle' &&
        k !== 'enable_support' &&
        k !== 'make_overhang_printable' &&
        k !== 'print_sequence' &&
        !/^(skirt_|brim_|raft_|support_|tree_support_|ironing_|fuzzy_skin|enable_prime_tower|wipe_tower|prime_tower)/.test(
          k
        ) &&
        ['string', 'number', 'boolean'].includes(typeof v)
    )
  )
  const keys = [
    'offset',
    'zOffset',
    'retraction_length',
    'retraction_speed',
    'deretraction_speed',
    'z_hop',
    'sequence',
    'feed',
    'operation',
  ]
  const machineValues = Object.fromEntries(keys.map((k) => [k, machine?.[k]]))
  const { material, overrides, color, spool } = tool
  const key = JSON.stringify(
    canonical({
      version: 1,
      printer,
      nozzle,
      slot,
      material,
      bed,
      process,
      machine: machineValues,
      overrides: overrides || {},
      color: String(color || '').toUpperCase(),
      spool: spool || '',
      settings: current,
    })
  )
  return { printer, nozzle, slot, material, process, key }
}
export function sampleStatus(measurements, context, proof) {
  if (
    !context?.key ||
    !Number.isSafeInteger(proof?.count) ||
    proof.count < 1 ||
    !Number.isFinite(proof.peak) ||
    proof.peak <= 0 ||
    !Array.isArray(proof.axes) ||
    !proof.axes.length ||
    !Array.isArray(measurements)
  )
    return null
  const angle = proof.axes[0]?.axis
  if (
    !Number.isFinite(angle) ||
    proof.axes.some((v) => !Number.isFinite(v?.axis) || axisDistance(v.axis, angle) > 2)
  )
    return null
  for (const entry of measurements) {
    const sample = entry?.bridgeSample
    if (
      entry?.test !== 'bridge' ||
      sample?.version !== 1 ||
      sample?.observed !== true ||
      sample.context?.key !== context.key ||
      !sample.plan ||
      !Number.isInteger(sample.plan.angle) ||
      axisDistance(sample.plan.angle, angle) > 2 ||
      proof.axes.some((v) => axisDistance(v.axis, sample.plan.angle) > 2)
    )
      continue
    try {
      checkAngle(sample.plan.angle)
      const spans = sampleSeries(sample.plan)
      const result = sampleResult(sample.readings, sample.ratings)
      if (!result.graded || sample.readings.some((r, i) => r.span !== spans[i])) continue
      // Surface visual uncertainty around the reference. The raster and the
      // rounded model opening cannot distinguish hundredths of a millimetre.
      const reference = sample.readings[result.best - 1]?.peak ?? 0
      const status = !result.limit
        ? 'none'
        : proof.spans !== proof.count || proof.loss !== 0
          ? 'contact'
          : proof.peak > Math.max(result.nominal, reference) + 0.15
            ? 'longer'
            : proof.peak >= result.limit - 0.15
              ? 'near'
              : 'within'
      return { id: entry.uid, time: entry.time, angle: sample.plan.angle, status, reference, ...result }
    } catch {
      /* Ignore incomplete measurement records from older backups. */
    }
  }
  return null
}

// Compare identical geometry using each candidate's own machine, process and
// material records. The result is a separate project. No device is contacted.
import { readMask, remapSlots } from './annotations.mjs'
import { bedCheck, customBed, planBed, towerPosition, towerSize, rect } from './bed.mjs'
import { defaultMatrix } from './channels.mjs'
import { towerUse } from './tower-clearance.mjs'
import { breakdown } from './production.mjs'
import { printBadge } from './kite-sample.mjs'
import { testCube } from './machine.mjs'
import { materialIssue } from './material-guard.mjs'
import { materialForSlot } from './variant.mjs'
import { intent } from './options.mjs'
import { csv } from './table.mjs'

const blank = () => ({ color: {}, seam: {}, support: {} })
const defaults = ['#38BAA5', '#254280', '#FF9F43', '#F4F4ED']
const scale = (n) => Math.round(n * 1e5) / 1e5
export const sampleName = {
  badge: 'Kite-Anhänger',
  colour: 'Anhänger · vier Farben',
  cube: 'Testwürfel',
  plate: 'Aktive Platte',
}
export const availableGoals = {
  stock: 'Standard je Profil',
  equal: 'Gleiche Schichthöhe',
  detail: 'Feine Details',
  speed: 'Schnell',
  finish: 'Oberfläche',
}
export function sourceExample(key) {
  if (key === 'cube') {
    const bed = {
      W: 200,
      D: 200,
      H: 200,
      cx: 0,
      cy: 0,
      minX: -100,
      minY: -100,
      maxX: 100,
      maxY: 100,
      rectangle: true,
    }
    return probeSource([testCube(bed).model], defaults)
  }
  if (!['badge', 'colour'].includes(key)) throw Error('Beispiel nicht verfügbar.')
  return probeSource(printBadge({ slots: key === 'colour' ? 4 : 1 }), defaults)
}
function limits(models) {
  let x = Infinity,
    y = Infinity,
    z = Infinity,
    X = -Infinity,
    Y = -Infinity,
    Z = -Infinity
  let found = false
  for (const m of models) {
    if (!m.points?.length || m.points.length % 9) throw Error('Eine Geometrie ist unvollständig.')
    if (m.role !== 'part') continue
    found = true
    const p = m.points
    for (let i = 0; i < p.length; i += 3) {
      x = Math.min(x, p[i])
      X = Math.max(X, p[i])
      y = Math.min(y, p[i + 1])
      Y = Math.max(Y, p[i + 1])
      z = Math.min(z, p[i + 2])
      Z = Math.max(Z, p[i + 2])
    }
  }
  if (!found || ![x, y, z, X, Y, Z].every(Number.isFinite) || x >= X || y >= Y || z >= Z)
    throw Error('Keine gültige Druckgeometrie auf der Platte.')
  if (Math.abs(z) > 0.002) throw Error('Die Unterseite muss auf der Druckplatte liegen.')
  return { cx: (x + X) / 2, cy: (y + Y) / 2, width: scale(X - x), depth: scale(Y - y), height: scale(Z) }
}
// Keep negative volumes, welded groups and surface colours. Per-object
// overrides, pauses and layer curves belong to the previous machine.
export function probeSource(models, colours = [], mono = false) {
  const used = new Set()
  const add = (value) => {
    if (!Number.isInteger(value) || value < 1 || value > 32) throw Error('Ein Filamentplatz ist ungültig.')
    used.add(value)
  }
  const copies = models
    .filter((m) => m.printable !== false)
    .map((m) => {
      if (m.ears) throw Error('Für einen fairen Vergleich zuerst die Haftohren entfernen.')
      const role = m.role || 'part'
      if (!['part', 'negative', 'enforce', 'block'].includes(role))
        throw Error(
          'Die Platte enthält Modifikatoren. Wähle ein Beispiel oder eine Platte ohne Modifikatoren.'
        )
      const changes = !mono && role === 'part'
      const paint = m.paint ? structuredClone(m.paint) : blank()
      if (!changes) {
        paint.color = {}
        if (paint.detail) paint.detail.color = {}
      }
      const slot = changes ? (m.slot ?? 1) : 1
      if (role === 'part') {
        add(slot)
        for (const n of Object.values(paint.color || {})) if (n) add(n)
        for (const raw of Object.values(paint.detail?.color || {}))
          for (const n of readMask(raw, 32).stats.keys()) if (n) add(n)
      }
      return { role, name: m.name || 'Modell', group: m.group, points: m.points, slot, paint }
    })
  const box = limits(copies)
  const order = [...used].sort((a, b) => a - b)
  const map = (n) => (n === 0 ? 0 : order.indexOf(n) + 1)
  for (const m of copies) {
    if (m.role !== 'part') continue
    m.slot = map(m.slot)
    remapSlots(m.paint, map)
  }
  const colors = order.map((n, i) =>
    /^#[\da-f]{6}$/i.test(colours[n - 1]) ? colours[n - 1] : defaults[i % defaults.length]
  )
  return { models: copies, box, colors, order }
}
function positioned(sample, e, rotate, profile, matrix) {
  const test = bedCheck(e, sample.colors.length)
  const n = sample.colors.length
  const { width: w, depth: d } = sample.box
  const reserved = []
  let tower
  if (n > 1 && !e.towerUnsupported && String(profile.enable_prime_tower) !== '0') {
    const activity = { ...towerUse(sample.models, profile, []), matrix, colors: sample.colors }
    const dim = towerSize(e, n, profile, activity)
    // Prefer a tower away from the assembly. On compact beds, reserve
    // its footprint first and move the complete assembly as one unit.
    try {
      tower = towerPosition(e, n, dim, [rect(e.cx - w / 2, e.cy - d / 2, w, d)])
    } catch {
      tower = towerPosition(e, n, dim)
    }
    reserved.push(rect(tower.x + dim.dx, tower.y + dim.dy, dim.w, dim.d))
  }
  const find = (turn) =>
    planBed(e, [{ id: 1, w: turn ? d : w, d: turn ? w : d }], {
      n,
      reserved,
      rotate: false,
      gap: 6,
      margin: 1,
    }).arranged[0]
  const spot = find(false) || null
  const other = !spot && rotate ? find(true) : null
  if (!spot && !other && reserved.length) throw Error('Kein Platz für die Probe und den Spülturm zusammen.')
  const where = spot || other
  const cx = where ? (where.minX + where.maxX) * 0.5 : e.cx,
    cy = where ? (where.minY + where.maxY) * 0.5 : e.cy
  const place = (turn) =>
    sample.models.map((m) => {
      const original = m.points
      const p = new Float32Array(original.length)
      for (let i = 0; i < p.length; i += 3) {
        const x = original[i] - sample.box.cx,
          y = original[i + 1] - sample.box.cy
        p[i] = cx + (turn ? -y : x)
        p[i + 1] = cy + (turn ? x : y)
        p[i + 2] = original[i + 2]
        if (!Number.isFinite(p[i] + p[i + 1] + p[i + 2])) throw Error('Ungültige Koordinaten.')
        if (m.role === 'part') {
          const bad = test.point(p[i], p[i + 1], p[i + 2])
          if (bad) throw Error(bad)
          if (i % 9 === 6 && test.zones.length) {
            const issue = test.triangle(p, i - 6)
            if (issue) throw Error(issue)
          }
        }
      }
      return { ...m, points: p }
    })
  if (!other)
    try {
      return { models: place(false), turned: false, tower }
    } catch (error) {
      if (!rotate || spot) throw error
    }
  return { models: place(true), turned: true, tower }
}
export function benchFamily(m) {
  const name = String(m.type || '')
    .trim()
    .toUpperCase()
  // The Artillery material library names its unmodified PLA "PLA Basic".
  // Keep matte, reinforced, tough, silk and specialty grades separate.
  return name === 'PLA BASIC' ? 'PLA' : name
}
export function benchMaterials(printers) {
  const types = new Map()
  for (const e of printers) {
    for (const name of new Set(e.materials.map(benchFamily).filter(Boolean)))
      types.set(name, (types.get(name) || 0) + 1)
  }
  const popular = ['PLA', 'PETG', 'ABS', 'ASA', 'TPU']
  const priority = (name) => (popular.indexOf(name) === -1 ? 99 : popular.indexOf(name))
  const sorted = [...types].sort(([x, n], [y, m]) => priority(x) - priority(y) || m - n || x.localeCompare(y))
  return Object.fromEntries([
    ...sorted.map(([name, count]) => [
      name,
      name + (count < printers.length ? ' · ' + count + '/' + printers.length : ''),
    ]),
    ['@stock', 'Jeweils Vorgabe'],
  ])
}
export function matchingMaterial(e, type, count) {
  const list = e.materials.filter((m) => (type === '@stock' ? m.name === e.fil : benchFamily(m) === type))
  if (!list.length) throw Error('Kein Profil für ' + type + ' mit dieser Düse.')
  const rank = (m) => (m.name === e.fil ? 0 : /generic/i.test(m.name) ? 1 : 2)
  let problem = ''
  for (const m of list.sort((a, b) => rank(a) - rank(b))) {
    const beds = [...new Set([...(m.beds || []), e.bed])].sort(
      (a, b) => Number(b === e.bed) - Number(a === e.bed)
    )
    for (const bed of beds) {
      if (!m.beds?.includes(bed) && m.beds?.length) continue
      let ok = true
      for (let i = 0; i < count; i++) {
        const slot = materialForSlot(m, i + 1)
        if (slot.beds?.length && !slot.beds.includes(bed)) {
          ok = false
          break
        }
        const issue = materialIssue(e, slot, bed, {}, count)
        if (issue) {
          ok = false
          problem ||= issue
          break
        }
      }
      if (ok) return { bed, material: m.name }
    }
  }
  throw Error(problem || 'Keine geeignete Druckplatte für ' + type + '.')
}
function settingsFor(e, goal, layer) {
  if (!Object.hasOwn(availableGoals, goal)) throw Error('Unbekanntes Druckziel.')
  if (goal === 'equal') {
    if (!Number.isFinite(layer) || layer < e.minLayer - 1e-6 || layer > e.maxLayer + 1e-6)
      throw Error('Schichthöhe außerhalb des Bereichs ' + e.minLayer + ' bis ' + e.maxLayer + ' mm.')
    const distance = (p) => Math.abs(parseFloat(p.layer_height) - layer)
    const nearest = e.processes
      .filter((p) => Number.isFinite(distance(p)))
      .sort((a, b) => distance(a) - distance(b) || Number(b.name === e.proc) - Number(a.name === e.proc))[0]
    if (!nearest) throw Error('Keine Prozessvorlage mit Schichthöhe.')
    return { process: nearest.name, settings: { layer_height: String(layer) }, intent: null }
  }
  if (goal === 'stock') return { process: e.proc, settings: {}, intent: 'standard' }
  return intent(e, goal)
}
export function prepareBench(sample, meta, opts = {}, machine = {}) {
  if (meta.block) throw Error('Profil deaktiviert · ' + meta.block)
  const e = customBed(meta, machine)
  if (sample.colors.length > e.cap)
    throw Error(
      'Die Probe braucht ' + sample.colors.length + ' Filamentplätze. Verfügbar sind ' + e.cap + '.'
    )
  const selection = matchingMaterial(e, opts.material || 'PLA', sample.colors.length)
  const { process, settings, intent: which } = settingsFor(e, opts.goal || 'stock', opts.layer)
  const p = e.processes.find((t) => t.name === process)
  if (!p) throw Error('Die Prozessvorlage ist nicht verfügbar.')
  if (opts.support === 'auto') Object.assign(settings, { enable_support: '1', support_type: 'normal(auto)' })
  else if (opts.support === 'off') settings.enable_support = '0'
  const matrix = defaultMatrix(sample.colors)
  const { models, turned, tower } = positioned(
    sample,
    e,
    opts.rotate !== false,
    { ...p, ...settings },
    matrix
  )
  const tools = sample.colors.map((color) => ({ material: selection.material, color, overrides: {} }))
  const job = {
    id: e.id,
    machine,
    process,
    settings,
    bed: selection.bed,
    tools,
    models,
    tower,
    matrix,
    autoTower: !tower,
    events: [],
  }
  return {
    job,
    turned,
    layer: parseFloat(settings.layer_height || p.layer_height),
    first: parseFloat(p.initial_layer_print_height),
    material: selection.material,
    intent: which,
  }
}
export function benchResult(plan, result) {
  const { stats: s, summary, warnings = [] } = result
  if (
    !s ||
    !(s.total > 0) ||
    !Number.isFinite(s.total) ||
    !Number.isInteger(s.layerCount) ||
    s.layerCount < 1
  )
    throw Error('Die Berechnung ergab keine verwertbaren Schichten.')
  const split = plan.job.tools.length > 1 ? breakdown(s) : null
  const support = (s.roleLengths?.[10] || 0) + (s.roleLengths?.[11] || 0)
  return {
    process: plan.job.process,
    material: plan.material,
    bed: plan.job.bed,
    layer: s.configuredLayer ?? plan.layer,
    first: s.configuredFirst ?? plan.first,
    slots: plan.job.tools.length,
    turned: plan.turned,
    grams: s.total,
    towerGrams:
      split && !split.uncertain && split.tower > 0 && split.tower <= s.total ? scale(split.tower) : null,
    seconds: s.seconds > 0 && Number.isFinite(s.seconds) ? s.seconds : null,
    layers: s.layerCount,
    changes: s.changes ?? 0,
    support: scale(support),
    loose: summary?.scanned ? summary.longestLoose : null,
    warnings: [...warnings],
  }
}
export function projectFor(plan, name) {
  const { process, settings } = plan.job
  return {
    plates: [{ ...plan.job, independent: false, intent: plan.intent, plateName: name }],
    current: 0,
    base: { process, settings, intent: plan.intent },
    includeProfile: true,
  }
}
export function benchCSV(rows) {
  const data = [
    [
      'Drucker',
      'Profil',
      'Düse_mm',
      'Prozess',
      'Materialprofil',
      'Platte',
      'Gedreht_Grad',
      'Filamentplätze',
      'Schicht_mm',
      'Erste_Schicht_mm',
      'Schichten',
      'Dauer_s',
      'Masse_g',
      'Werkzeugwechsel',
      'Davon_Spülturm_geschätzt_g',
      'Stützbahnen_mm',
      'Längste_freie_Bahn_mm',
      'Hinweise',
    ],
  ]
  for (const row of rows) {
    const r = row.result
    data.push([
      row.name,
      row.entry.machine,
      row.entry.nozzle,
      r?.process,
      r?.material,
      r?.bed,
      r ? (r.turned ? 90 : 0) : '',
      r?.slots,
      r?.layer,
      r?.first,
      r?.layers,
      r?.seconds,
      r?.grams,
      r?.changes,
      r?.towerGrams,
      r?.support,
      r?.loose,
      row.error || r?.warnings.join(' · ') || '',
    ])
  }
  return csv(data)
}

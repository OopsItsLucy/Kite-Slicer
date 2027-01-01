// Field-by-field transfer. No expressions are evaluated, no inherited profile
// files are opened and all values go through the target nozzle's schema.
import { options, effective, check, groups } from './options.mjs'
import { aliasedKey, processInput, isSpeed } from './interchange.mjs'

const curaNames = {
  layer_height: 'layer_height',
  layer_height_0: 'initial_layer_print_height',
  wall_line_count: 'wall_loops',
  top_layers: 'top_shell_layers',
  bottom_layers: 'bottom_shell_layers',
  line_width: 'line_width',
  wall_line_width_0: 'outer_wall_line_width',
  wall_line_width_x: 'inner_wall_line_width',
  infill_sparse_density: 'sparse_infill_density',
  infill_pattern: 'sparse_infill_pattern',
  speed_wall_0: 'outer_wall_speed',
  speed_wall_x: 'inner_wall_speed',
  speed_travel: 'travel_speed',
  speed_infill: 'sparse_infill_speed',
  speed_support: 'support_speed',
  speed_layer_0: 'initial_layer_speed',
  support_enable: 'enable_support',
  support_type: 'support_on_build_plate_only',
  support_xy_distance: 'support_object_xy_distance',
  ironing_enabled: 'ironing_type',
  ironing_line_spacing: 'ironing_spacing',
  ironing_flow: 'ironing_flow',
  skirt_line_count: 'skirt_loops',
  skirt_gap: 'skirt_distance',
  brim_width: 'brim_width',
}
const flag = (value) =>
  /^(true|1)$/i.test(String(value)) ? '1' : /^(false|0)$/i.test(String(value)) ? '0' : null
function curaValue(k, v, engine) {
  if (k === 'support_type') return v === 'buildplate' ? '1' : v === 'everywhere' ? '0' : null
  if (k === 'ironing_enabled') return flag(v) === '0' ? 'no ironing' : flag(v) === '1' ? 'top' : null
  if (k === 'infill_pattern') {
    if (v === 'lines') return 'line'
    if (v === 'zigzag') return engine === 'cp' ? 'zig-zag' : 'zigzag'
    if (v === 'trihexagon') return 'tri-hexagon'
  }
  return v
}
const widths = new Set([
  'line_width',
  'inner_wall_line_width',
  'outer_wall_line_width',
  'initial_layer_line_width',
  'sparse_infill_line_width',
])
export const skipLabels = {
  unsupported: 'Kein passendes Prozessfeld',
  formula: 'Berechnung oder Ausdruck',
  ambiguous: 'Mehrere unterschiedliche Werte',
  invalid: 'Außerhalb der zulässigen Auswahl',
  conflict: 'Widersprüchliche Angaben',
  external: 'An die Quellmaschine gebunden',
}
const detailGroups = new Map(groups.map((g) => [g.id, g.label]))
export function presetReview(preset, meta, toolCount, current) {
  const { values, kind } = preset
  const same = kind === 'Kite' && meta.id === preset.id
  const compatible = same && meta.processes.some((p) => p.name === preset.base)
  const { all, byKey } = options(meta.engine)
  const before = effective(meta, current.process, current.settings)
  const notes = [...preset.notes],
    ignored = [],
    byName = new Map(),
    conflicts = new Set()
  if (kind === 'Kite' && !compatible)
    notes.push(
      'Anderer Drucker oder fehlende Grundvorlage. Die Übernahme bezieht sich nur auf kompatible Einzelwerte.'
    )
  for (const [source, raw] of Object.entries(values)) {
    const name = kind === 'Cura' ? (Object.hasOwn(curaNames, source) ? curaNames[source] : null) : source
    const key = name && aliasedKey(name)
    const ignore = (reason) => ignored.push({ source, reason })
    if (!key || !Object.hasOwn(byKey, key)) {
      ignore('unsupported')
      continue
    }
    if (Array.isArray(raw) && (!raw.length || raw.some((x) => x !== raw[0]))) {
      ignore('ambiguous')
      continue
    }
    let v = Array.isArray(raw) ? raw[0] : raw
    if (!['number', 'string', 'boolean'].includes(typeof v) || String(v).length > 80) {
      ignore('invalid')
      continue
    }
    if (typeof v === 'string') {
      v = v.trim()
      if (v.startsWith('=')) {
        ignore('formula')
        continue
      }
    }
    if (kind === 'Cura') v = curaValue(source, v, meta.engine)
    const o = byKey[key]
    if (o.kind === 'bool' || name === 'ironing') v = flag(v)
    if (v === null) {
      ignore('invalid')
      continue
    }
    // A relative extrusion width can refer to a different dimension in the source.
    if (!same && widths.has(key) && (/%$/.test(String(v)) || Number(v) === 0)) {
      ignore('external')
      continue
    }
    const out = processInput({ [name]: v }, meta, toolCount, 'process', !same && !widths.has(key))
    const value = out.settings[key]
    if (value === undefined) {
      const supported = processInput({ [name]: v }, meta, toolCount).settings[key] !== undefined
      ignore(supported ? 'external' : 'invalid')
      continue
    }
    const previous = byName.get(key)
    if (conflicts.has(key) || (previous && previous.value !== value)) {
      if (previous) ignored.push({ source: previous.source, reason: 'conflict' })
      byName.delete(key)
      conflicts.add(key)
      ignore('conflict')
      continue
    }
    if (!previous) byName.set(key, { value, source })
  }
  const delta = Object.fromEntries([...byName.entries()].map(([key, entry]) => [key, entry.value]))
  const merged = effective(meta, current.process, { ...current.settings, ...delta })
  const exact = compatible && ignored.length === 0
  const restored = exact ? effective(meta, preset.base, delta) : null
  const rows = all.map((o) => {
    const k = o.key,
      entry = byName.get(k)
    const risk =
      isSpeed(k) || o.section === 'speed'
        ? 'speed'
        : o.kind === 'slot' || o.section === 'multi'
          ? 'slot'
          : widths.has(k) || o.section === 'special' || k === 'spiral_mode'
            ? 'review'
            : ''
    return {
      key: k,
      section: o.section,
      group: detailGroups.get(o.section) || 'Weitere',
      label: o.label,
      risk,
      source: entry?.source,
      before: before[k],
      after: merged[k],
      full: restored?.[k],
    }
  })
  const choices = rows.filter((r) => r.source && r.before !== r.after)
  const replace = rows.filter((r) => exact && r.full !== r.before)
  return {
    preset,
    choices,
    replace,
    identical: byName.size - choices.length,
    ignored,
    notes,
    exact,
    delta,
    base: current.process,
    old: { ...current.settings },
    target: meta.id,
    toolCount,
  }
}
export function presetChanges(review, meta, toolCount, keys, replace = false) {
  if (review.target !== meta.id || review.toolCount !== toolCount)
    throw Error('Die Zielmaschine oder Materialbelegung hat sich geändert. Bitte öffne das Profil erneut.')
  if (replace && !review.exact) throw Error('Die Grundvorlage passt nicht vollständig zum gewählten Gerät.')
  const selection = new Set(keys || [])
  const process = replace ? review.preset.base : review.base
  if (!meta.processes.some((p) => p.name === process)) throw Error('Das Zielprofil ist nicht mehr verfügbar.')
  const allowed = new Set(review.choices.map((row) => row.key))
  if (!replace) {
    if (!selection.size) throw Error('Wähle mindestens eine Änderung aus.')
    if ([...selection].some((k) => !allowed.has(k))) throw Error('Bitte die Auswahl prüfen.')
  }
  const settings = replace ? {} : { ...review.old }
  for (const [key, value] of Object.entries(review.delta)) {
    if (replace || selection.has(key)) settings[key] = check(key, value, meta, toolCount)
  }
  return { settings, process, intent: null, processUid: null }
}
export function displayValue(o, value) {
  if (value == null || value === '') return '–'
  if (o.kind === 'bool') return value === '1' ? 'An' : 'Aus'
  if (o.kind === 'enum') return o.choices.find((c) => c.value === value)?.label || value
  if (o.kind === 'slot') return value === '0' ? 'Automatisch' : 'Platz ' + value
  const number = String(value).replace('.', ',')
  return number + (o.unit && !number.endsWith('%') ? ' ' + o.unit : '')
}

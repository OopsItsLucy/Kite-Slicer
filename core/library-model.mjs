// Data shared by the library worker and the editor. No filesystem, network
// or renderer dependencies. Names are plain text and are escaped in the UI.
import { readToolEvents, safeFields } from './archive.mjs'
import { exchangeSetup, processProfile } from './plate-exchange.mjs'
import { towerUse } from './tower-clearance.mjs'
import { earFields } from './ears-record.mjs'
import { recipe } from './recipe.mjs'

export const kinds = Object.freeze({ selection: 'Bauteile', plate: 'Druckplatte', project: 'Projekt' })
export const isKind = kind => typeof kind === 'string' && Object.hasOwn(kinds, kind)
export const limits = Object.freeze({ title: 100, tags: 16, tag: 32, notes: 6000, label: 180 })
export const text = (value, n = 120) => typeof value === 'string'
 ? value.replace(/[\x00-\x1f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, n)
 : ''
export const note = value => typeof value === 'string'
 ? value.replace(/\r\n?/g, '\n').replace(/[\x00-\x09\x0b-\x1f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, limits.notes)
 : ''
export const fold = value => String(value || '').normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '').replaceAll('ß', 'ss').trim()
export function tags(input) {
 const values = Array.isArray(input) ? input : String(input || '').split(/[,;\n]/)
 const known = new Map()
 for (const raw of values) {
  const name = text(raw, limits.tag + 2).replace(/^#+/, '').trim()
  if (!name) continue
  if (name.length > limits.tag) throw Error('Ein Schlagwort darf bis zu ' + limits.tag + ' Zeichen haben.')
  if (!known.has(fold(name))) known.set(fold(name), name)
 }
 if (known.size > limits.tags) throw Error('Bitte höchstens ' + limits.tags + ' Schlagwörter eingeben.')
 return [...known.values()]
}
export function metadata(value) {
 const title = text(value.title, limits.title)
 if (!title) throw Error('Bitte einen Namen für den Eintrag eingeben.')
 return { title, tags: tags(value.tags), notes: note(value.notes), star: value.star === true }
}
export function matchesEntry(item, query = '', tag = '') {
 if (tag && !item.tags.some(t => fold(t) === fold(tag))) return false
 if (!query.trim()) return true
 const s = item.latest?.summary || {}
 const words = [item.title, item.notes, ...item.tags, kinds[item.kind], item.latest?.label,
  s.printer, s.process, ...s.tools?.flatMap(t => [t.type, t.material, t.color]) || [], ...s.materialNames || [], ...s.names || []]
 const haystack = fold(words.join(' '))
 return fold(query).split(/\s+/).every(term => haystack.includes(term))
}
const network = /(?:\b(?:https?|file|ftp|smb|wss?|mqtt):|\\\\|[a-z]:[\\/]|(?:\d{1,3}\.){3}\d{1,3}|\b(?:api[ _-]?key|token|password|serial|bearer|secret)[ :=])/i
const reference = (value, fallback = '') => {
 const name = text(value, 260)
 return name && !network.test(name) ? name : fallback
}
const allowedSource = (value, max) => Number.isFinite(value) && value > 0 && value <= max ? value : null
export function sourceInfo(raw = {}) {
 raw ||= {}
 const types = values => Array.isArray(values) ? values.slice(0, 32).map(v => {
  const clean = text(v, 32)
  return /^[a-z0-9+ _\/.-]+$/i.test(clean) && !network.test(clean) ? clean : ''
 }) : []
 const local = Array.isArray(raw.plateMaterials) ? raw.plateMaterials.slice(0, 200).map(types) : []
 return {
  personal: raw.personal === true,
  nozzle: allowedSource(raw.nozzle, 5),
  materials: types(raw.materials),
  ...(local.some(t => t.length) ? {plateMaterials: local} : {}),
 }
}

// Model and process settings are restricted to recognized process fields.
// Neither local connection information nor arbitrary machine changes, spool
// IDs, custom script text, prices or stored machine commands survive here.
const fields = raw => {
 const values = processProfile({ process: 'Slicer', settings: safeFields(raw) }).settings
 for (const [k, v] of Object.entries(values)) if (typeof v === 'string' && network.test(v)) delete values[k]
 return values
}
function cleanProfile(raw, personal) {
 const p = processProfile(raw)
 return p ? { ...p, process: personal ? 'Individuelle Einstellungen' : reference(p.process,'Individuelle Einstellungen'), settings: fields(p.settings) } : null
}
function cleanModel(raw, group, toolCount) {
 if (raw.slot > toolCount) throw Error('Ein Bauteil verwendet einen fehlenden Filamentplatz.')
 const m = {
  name: text(raw.name, 200) || 'Bauteil', role: raw.role, slot: raw.slot, group,
  points: raw.points, position: raw.position, rotation: raw.rotation, scale: raw.scale,
  paint: raw.paint, settings: fields(raw.settings), volumeSettings: fields(raw.volumeSettings),
  ranges: raw.ranges.map(r => ({ from: r.from, to: r.to, settings: fields(r.settings) })),
  heights: raw.heights, hidden: raw.hidden, locked: raw.locked, printable: raw.printable, smooth: raw.smooth,
 }
 Object.assign(m, earFields(raw))
 if (raw.recipe) m.recipe = recipe(raw.recipe)
 return m
}
export function cleanDocument(doc, source, { includeNotes = true } = {}) {
 const original = exchangeSetup(doc.setup)
 const id = reference(original.id)
 const personal = source.personal || !id || id === 'Slicer/Individuelles Profil'
 const supply = (profile, types = []) => ({
  matrix: profile.matrix,
  tools: profile.tools.map((tool, i) => ({
   color: tool.color.toUpperCase(),
   material: personal ? types[i] || 'Filament' : reference(tool.material, types[i] || 'Filament'),
   overrides: tool.overrides,
  })),
 })
 const setup = {
  id: personal ? 'Slicer/Individuelles Profil' : id,
  process: personal ? 'Individuelle Einstellungen' : reference(original.process,'Individuelle Einstellungen'),
  intent: original.intent || null,
  settings: fields(original.settings), bed: reference(original.bed),
  machine: {}, ...supply(original, source.materials),
 }
 let positive = 0
 const plates = doc.plates.map((p, index) => {
  const groups = new Map()
  const models = p.models.map(m => {
   if (m.role === 'part') positive++
   if (m.group && !groups.has(m.group)) groups.set(m.group, 'g' + (groups.size + 1))
   return cleanModel(m, m.group ? groups.get(m.group) : null, setup.tools.length)
  })
  const events = readToolEvents(p.events).filter(e => e.type !== 'temp' || e.temp >= 150 && e.temp <= 260)
  const process = cleanProfile(p.processProfile, personal)
  const local = p.materialProfile && supply(exchangeSetup({ ...doc.setup, tools: p.materialProfile.tools, matrix: p.materialProfile.matrix }), source.plateMaterials?.[index])
  const use = towerUse(models, process?.settings || setup.settings, events)
  if (use.slots.some(n => !Number.isInteger(n) || n < 1 || n > setup.tools.length)) throw Error('Die Farbzuordnung einer Platte ist unvollständig.')
  return {
   name: text(p.name, 160) || 'Druckplatte ' + (index + 1), events, models,
   tower: p.tower && Math.max(Math.abs(p.tower.x), Math.abs(p.tower.y)) < 10000 ? { x: p.tower.x, y: p.tower.y } : null,
   ...(local ? {materialProfile: local} : {}),
   processProfile: process, note: includeNotes ? note(p.note).slice(0, 2400) : '',
   calibration: text(p.calibration, 36),
  }
 })
 if (!positive) throw Error('Bitte ein Projekt oder eine Auswahl mit mindestens einem Bauteil verwenden.')
 return { name: text(doc.name, 160) || 'Projekt', setup, plates, current: doc.current }
}

// Matches the editor's XYZ Euler angles and nonuniform per-axis scale.
// Transforming the vertices directly gives true world dimensions for
// rotated and mirrored meshes, including rigid multipart assemblies.
export function worldMesh(m) {
 const [rx, ry, rz] = m.rotation.map(v => v * Math.PI / 180)
 const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz)
 const [sx, sy, sz] = m.scale, [tx, ty, tz] = m.position
 const xx = c * e * sx, xy = -c * f * sy, xz = d * sz
 const yx = (a * f + b * d * e) * sx, yy = (a * e - b * d * f) * sy, yz = -b * c * sz
 const zx = (b * f - a * d * e) * sx, zy = (b * e + a * d * f) * sy, zz = a * c * sz
 const p = m.points, out = new Float32Array(p.length)
 for (let i = 0; i < p.length; i += 3) {
  const x = p[i], y = p[i + 1], z = p[i + 2]
  out[i] = xx * x + xy * y + xz * z + tx
  out[i + 1] = yx * x + yy * y + yz * z + ty
  out[i + 2] = zx * x + zy * y + zz * z + tz
 }
 return out
}
export function solids(models) {
 const all = models.filter(m => !m.role || m.role === 'part')
 const enabled = all.filter(m => m.printable !== false)
 return enabled.length ? enabled : all
}
export function dimensions(models) {
 let x = Infinity, y = Infinity, z = Infinity, X = -Infinity, Y = -Infinity, Z = -Infinity
 for (const model of solids(models)) {
  const p = worldMesh(model)
  for (let i = 0; i < p.length; i += 3) {
   x = Math.min(x, p[i]); X = Math.max(X, p[i])
   y = Math.min(y, p[i + 1]); Y = Math.max(Y, p[i + 1])
   z = Math.min(z, p[i + 2]); Z = Math.max(Z, p[i + 2])
  }
 }
 if (x === Infinity) return null
 if (![x, y, z, X, Y, Z].every(Number.isFinite) || Math.max(X - x, Y - y, Z - z) >= 1e6) throw Error('Die Abmessungen des Modells sind unplausibel.')
 return [X - x, Y - y, Z - z].map(n => Math.round(n * 1000) / 1000)
}
export function summarizeDocument(doc, source) {
 const names = new Set()
 let models = 0, parts = 0, triangles = 0
 const summarizeTools = (profile, types = []) => profile.tools.map((t, i) => ({ slot: i + 1, type: types[i] || '', color: t.color, material: t.material }))
 const materialNames = new Set()
 const plates = doc.plates.map((p, index) => {
  names.add(p.name)
  const use = towerUse(p.models, p.processProfile?.settings || doc.setup.settings, p.events)
  const count = p.models.filter(m => m.role === 'part').length
  parts += count; models += p.models.length
  for (const m of p.models) {
   if (names.size < 80) names.add(m.name)
   triangles += m.points.length / 9
  }
  const tools = p.materialProfile && summarizeTools(p.materialProfile, source.plateMaterials?.[index])
  if (tools) for (const t of tools) for (const word of [t.type, t.color, t.material]) if (word) materialNames.add(word)
  return {
   ...(tools ? {tools} : {}),
   name: p.name, parts: count, models: p.models.length, dims: dimensions(p.models), slots: use.slots,
   events: p.events.length, independent: !!p.processProfile,
   process: p.processProfile?.process || doc.setup.process,
  }
 })
 const cover = plates[doc.current]?.parts ? doc.current : plates.findIndex(p => p.parts)
 const tools = summarizeTools(doc.setup, source.materials)
 return {
  source, name: doc.name, printer: doc.setup.id.split('/').slice(1).join('/') || doc.setup.id,
  profile: doc.setup.id, process: doc.setup.process, nozzle: source.nozzle,
  models, parts, triangles, plates, tools, cover,
  ...(materialNames.size ? { materialNames: [...materialNames] } : {}),
  names: [...names].slice(0, 80),
 }
}

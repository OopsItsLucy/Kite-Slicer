// Read local print-process deltas. A bundle never imports machine definitions,
// device endpoints, firmware commands or credentials. All archives stay in RAM.
import { unpack } from './archive.mjs'
const MAX = 4 * 1024 * 1024
const badKeys = new Set(['constructor', 'prototype', '__proto__'])
const allowed = (k) => /^[a-z][a-z0-9_]{0,80}$/.test(k) && !badKeys.has(k)
const label = (v, fallback = 'Druckprofil') =>
  (typeof v === 'string'
    ? v
        .replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 120)
    : '') || fallback
const object = (v) => v && typeof v === 'object' && !Array.isArray(v)
const unique = (values) => [...new Set(values)]
function decode(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '')
  } catch {
    throw Error('Das Profil muss als UTF-8 gespeichert sein.')
  }
}
function sections(text) {
  let part
  const parts = []
  function make(name) {
    if (parts.length > 8192) throw Error('Zu viele Abschnitte im Druckprofil.')
    part = { name, values: Object.create(null) }
    parts.push(part)
  }
  make('')
  const lines = text.split(/\r\n?|\n/)
  if (lines.length > 55000) throw Error('Zu viele Zeilen im Druckprofil.')
  for (const line of lines) {
    // Ignore comments and indented continuation lines in configuration files.
    if (!line || /^[\s#;]/.test(line)) continue
    if (line.startsWith('[')) {
      const section = line.trim().match(/^\[([^\]\r\n]{1,250})\]$/)
      if (!section) throw Error('Fehlerhafter Abschnitt in der Profildatei.')
      make(section[1].trim())
      continue
    }
    const pos = line.indexOf('=')
    if (pos <= 0 || pos > 100) continue
    const key = line.slice(0, pos).trim()
    if (!allowed(key)) continue
    if (Object.hasOwn(part.values, key)) throw Error('Doppelte Angabe im Profil · ' + key)
    const raw = line.slice(pos + 1).trim()
    part.values[key] = raw.length > 480 ? null : raw
  }
  return parts
}
function asCandidate(values, name, kind, notes = [], extra = {}) {
  const entries = Object.entries(values)
  if (entries.length > 2400) throw Error('Zu viele Felder im Druckprofil.')
  return {
    name: label(name),
    kind,
    notes: unique(notes),
    values: Object.fromEntries(entries.filter(([k]) => allowed(k))),
    ...extra,
  }
}
function jsonProfiles(text, fallback) {
  let data
  try {
    data = JSON.parse(text, (key, value) => (badKeys.has(key) ? undefined : value))
  } catch {
    throw Error('Die Datei enthält kein lesbares JSON-Druckprofil.')
  }
  if (
    !object(data) ||
    (data.format && data.format !== 'Slicer preset') ||
    (data.type && !['process', 'print'].includes(data.type))
  ) {
    throw Error('Bitte ein Druckprofil laden. Drucker, Filamente und Sicherungen haben eigene Importwege.')
  }
  if (data.format === 'Slicer preset') {
    if (
      data.version !== 2 ||
      !object(data.settings) ||
      typeof data.id !== 'string' ||
      typeof data.process !== 'string'
    ) {
      throw Error('Das Kite-Druckprofil ist unvollständig oder hat eine unbekannte Version.')
    }
    return [
      asCandidate(data.settings, data.name || fallback, 'Kite', [], { base: data.process, id: data.id }),
    ]
  }
  if (data.settings != null && !object(data.settings))
    throw Error('Die Prozesswerte haben ein unbekanntes Format.')
  const notes = data.inherits
    ? [
        'Nur die hier gespeicherten Werte sind verfügbar. Fehlende Werte des übergeordneten Profils bleiben bei deiner Vorlage.',
      ]
    : []
  const values = data.settings || data
  const meta = new Set([
    'name',
    'type',
    'version',
    'inherits',
    'from',
    'instantiation',
    'print_settings_id',
    'compatible_printers',
    'compatible_printers_condition',
    'setting_id',
    'description',
  ])
  return [
    asCandidate(
      Object.fromEntries(Object.entries(values).filter(([k]) => !meta.has(k))),
      data.name || fallback,
      'JSON',
      notes
    ),
  ]
}
function printProfiles(parts, fallback) {
  const named = parts.filter((p) => /^print(?::.+)?$/i.test(p.name))
  if (!named.length) {
    if (!Object.keys(parts[0].values).length)
      throw Error('Kein Druckprofil gefunden. Drucker- und Filamentabschnitte werden ausgelassen.')
    return [asCandidate(parts[0].values, fallback, 'INI')]
  }
  if (named.length > 1024) throw Error('Bitte höchstens 1.024 Druckprofile zugleich einlesen.')
  const lookup = new Map()
  for (const p of named) {
    const key = p.name.replace(/^print:?/i, '').trim()
    if ((!key && named.length > 1) || lookup.has(key)) throw Error('Mehrdeutige Namen im Profilpaket.')
    lookup.set(key, p.values)
  }
  let volume = 0,
    work = 0
  const memo = new Map()
  const entries = [...lookup.keys()].filter((name) => !/^\*.*\*$/.test(name))
  if (!entries.length) throw Error('Diese Datei enthält nur interne Grundvorlagen.')
  const resolve = (name, seen = new Set()) => {
    if (seen.size > 18 || seen.has(name)) return null
    if (memo.has(name)) return memo.get(name)
    const values = lookup.get(name)
    if (!values) return { data: {}, missing: true }
    seen.add(name)
    const merged = Object.create(null)
    const parents = (values.inherits || '')
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean)
    let missing = values.inherits === null
    for (const parent of parents) {
      const item = resolve(parent, seen)
      if (!item) return null
      if ((work += Object.keys(item.data).length + 1) > 1500000)
        throw Error('Das Profilpaket ist zu komplex.')
      Object.assign(merged, item.data)
      missing = missing || item.missing
    }
    seen.delete(name)
    Object.assign(merged, values)
    delete merged.inherits
    if ((volume += Object.keys(merged).length) > 350000)
      throw Error('Das Profilpaket enthält zu viele Felder.')
    const record = { data: merged, missing }
    memo.set(name, record)
    return record
  }
  return entries.map((key) => {
    const result = resolve(key),
      notes = []
    if (!result) notes.push('Zyklische oder zu lange Vererbung. Es werden nur die eigenen Werte angeboten.')
    if (result?.missing)
      notes.push('Ein übergeordnetes Profil fehlt. Die fehlenden Werte bleiben bei deiner Vorlage.')
    const values = { ...(result?.data || lookup.get(key)) }
    delete values.inherits
    return asCandidate(values, key || fallback, 'INI', notes)
  })
}
function curaProfiles(containers, fallback) {
  let global = null
  const heads = new Map()
  for (const parts of containers) {
    function read(name) {
      const same = parts.filter((p) => p.name === name)
      if (same.length > 1) throw Error('Doppelter Abschnitt im Cura-Profil.')
      return same[0]?.values
    }
    const settings = read('values')
    const metadata = read('metadata') || {},
      general = read('general') || {}
    if (!settings || (metadata.type && !['quality', 'quality_changes', 'user'].includes(metadata.type)))
      throw Error('Kein lesbares Cura-Druckprofil in diesem Paket.')
    const spec = { name: general.name, settings }
    if (Object.hasOwn(metadata, 'position')) {
      const pos = metadata.position
      if (!/^(?:0|[1-9]\d?)$/.test(pos) || +pos >= 32 || heads.has(+pos))
        throw Error('Mehrdeutige Extrudernummer im Cura-Profil.')
      heads.set(+pos, spec)
    } else if (!global) global = spec
    else throw Error('Das Paket enthält mehrere globale Cura-Profile. Bitte die Profile einzeln öffnen.')
  }
  const notes = [
    'Übernommen werden feste Prozesswerte mit passender Einheit. Berechnete Formeln und maschinenspezifische Angaben bleiben außen vor.',
  ]
  if (heads.size) {
    notes.push(
      'Die Werte des ausgewählten Extruders ergänzen die allgemeinen Werte für den gesamten Zielprozess. Die Materialplätze bleiben unverändert.'
    )
    return [...heads]
      .sort((a, b) => a[0] - b[0])
      .map(([pos, head]) =>
        asCandidate(
          { ...global?.settings, ...head.settings },
          label(global?.name || head.name, fallback).slice(0, 94) + ' · Extruder ' + (pos + 1),
          'Cura',
          notes
        )
      )
  }
  if (!global) throw Error('Das Cura-Profil ist leer.')
  return [asCandidate(global.settings, global.name || fallback, 'Cura', notes)]
}
function curaZip(bytes, fallback) {
  let n = 0,
    total = 0
  const files = unpack(bytes, (key, length) => {
    if (key.endsWith('/')) return false
    total += length
    if (++n > 33 || length > 512 * 1024 || total > MAX) throw Error('Das Profilpaket ist zu groß.')
    return true
  })
  return curaProfiles(
    Object.values(files).map((b) => sections(decode(b))),
    fallback
  )
}
export function readPrintProfiles({ name, data }) {
  if (!(data instanceof Uint8Array) || data.length > MAX || !data.length)
    throw Error('Bitte eine Profildatei mit bis zu 4 MB öffnen.')
  const fallback = label(String(name || '').replace(/\.[^.]+$/, ''))
  const isCura = /\.curaprofile$/i.test(name)
  if (isCura && data[0] === 80 && data[1] === 75) return curaZip(data, fallback)
  const text = decode(data)
  if (/\.json$/i.test(name)) return jsonProfiles(text, fallback)
  if (!isCura && !/\.ini$/i.test(name))
    throw Error('Erwartet wird ein Druckprofil als JSON, INI oder CURAPROFILE.')
  const parts = sections(text)
  if (isCura || (parts.some((p) => p.name === 'values') && parts.some((p) => p.name === 'general')))
    return curaProfiles([parts], fallback)
  return printProfiles(parts, fallback)
}

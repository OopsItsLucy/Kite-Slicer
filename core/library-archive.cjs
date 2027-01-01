'use strict'
// A portable collection is a manifest plus deduplicated, normalized Slicer
// snapshots. A collection never carries a source path or a rendered image.
const { createHash } = require('node:crypto')
const { zipSync, strToU8, strFromU8 } = require('../lib/fflate.js')
const { packProject, unpackProject, unpack } = require('./archive.mjs')
const { unpack3MF: verifiedZip } = require('./three-mf-integrity.mjs')
const { cleanDocument, sourceInfo, metadata, limits, isKind, text, summarizeDocument } = require('./library-model.mjs')

const MiB = 1024 ** 2
const MAX_FILE = 310 * MiB
const MAX_SNAPSHOT = 214 * MiB
const MAX_ITEMS = 2000, MAX_REVISIONS = 10000
const MAX_MANIFEST = 12 * MiB
const identifier = /^[a-f0-9]{64}$/
const digest = data => createHash('sha256').update(data).digest('hex')
const zip = (files, level = 0) => zipSync(files, { level, mtime: new Date(2000, 0, 1, 0, 0, 0) })
const invalid = () => { throw Error('Sammlung beschädigt oder unvollständig. Die Bibliothek wurde nicht geändert.') }

function checked(bytes, accept, budget) {
 if (!(bytes instanceof Uint8Array) || bytes.length < 22 || bytes.length > MAX_FILE) invalid()
 try {
  return verifiedZip(bytes, (name, length) => {
   if (!accept(name, length) || (budget.remaining -= length) < 0) invalid()
   return true
  })
 } catch { invalid() }
}
function canonical(doc, source) {
 // Normalize ZIP times and order for reproducible equality comparisons.
 const files = unpack(packProject(doc, 0))
 // A profile may have the same generic name with different materials or
 // nozzle sizes. Preserve those distinctions when deduplicating snapshots.
 const project = JSON.parse(strFromU8(files['project.json']))
 project.librarySource = source
 files['project.json'] = strToU8(JSON.stringify(project))
 if (files['project.json'].length > 48 * MiB) throw Error('Zu viele Eintragsdetails für einen Bibliotheksstand.')
 const result = zip(files, 5)
 if (result.length > MAX_SNAPSHOT) throw Error('Ein Bibliotheksstand darf bis zu 214 MB groß sein. Bitte weniger Druckplatten auswählen.')
 return result
}
function snapshot(bytes, input, options = {}) {
 const budget = options.budget || { remaining: 640 * MiB }
 if (!(bytes instanceof Uint8Array) || bytes.length > MAX_SNAPSHOT) invalid()
 const files = checked(bytes, (name, size) => name === 'project.json' ? size <= 48 * MiB : /^mesh\/[1-9]\d{0,6}\.f32$/.test(name) && size > 0 && size <= 72000000 && size % 36 === 0, budget)
 const source = sourceInfo(input)
 const doc = cleanDocument(unpackProject(zip(files)), source, options)
 source.personal = doc.setup.id === 'Slicer/Individuelles Profil'
 source.materials = source.materials.slice(0,doc.setup.tools.length)
 if (source.plateMaterials) {
  source.plateMaterials = doc.plates.map((p, i) => p.materialProfile ? (source.plateMaterials[i] || []).slice(0, p.materialProfile.tools.length) : [])
  if (!source.plateMaterials.some(t => t.length)) delete source.plateMaterials
 }
 const data = canonical(doc, source), hash = digest(data)
 // Recognize an explicitly exported copy even when plate notes were left
 // out for privacy. This comparison does not expose a note or its digest.
 const publicHash = doc.plates.some(p=>p.note) ? digest(canonical({
  ...doc, plates: doc.plates.map(p=>({...p,note:''})),
 }, source)) : hash
 return { hash, publicHash, bytes: data, summary: summarizeDocument(doc, source), doc }
}
function archive(entries, get, { includeNotes = false, history = true } = {}) {
 if (!entries.length || entries.length > MAX_ITEMS) throw Error('Bitte zuerst Einträge für die Sammlung auswählen.')
 const files = {}, sources = {}, aliases = new Map(), budget = { remaining: 640 * MiB }
 let total = 0
 const items = entries.map(entry => {
  const versions = (history ? entry.versions : entry.versions.slice(-1)).map(v => {
   if (!aliases.has(v.asset)) {
    const { bytes, source } = get(v.asset)
    // Repack on every export and include only fields explicitly admitted by
    // the library. Private notes are optional for both items and plates.
    let clean
    try { clean = snapshot(bytes, source, { includeNotes, budget }) }
    catch(e) {
     if (budget.remaining < 0) throw Error('Zu viele Modelldaten. Bitte weniger Einträge oder nur aktuelle Stände sichern.')
     throw e
    }
    aliases.set(v.asset, clean.hash)
    if (!sources[clean.hash]) {
     total += clean.bytes.length
     if (total > MAX_FILE || Object.keys(sources).length >= 2999) throw Error('Sammlung zu groß. Bitte weniger Einträge oder nur aktuelle Stände sichern.')
     sources[clean.hash] = clean.summary.source
     files['snapshots/' + clean.hash + '.slicer'] = clean.bytes
    }
   }
   return { asset: aliases.get(v.asset), number: v.number, when: v.when, label: includeNotes ? v.label : '' }
  })
  return { ...metadata(entry), notes: includeNotes ? entry.notes : '', kind: entry.kind, versions }
 })
 const manifest = strToU8(JSON.stringify({ format: 'SlicerLibrary', version: 1, items, sources }))
 if (manifest.length > MAX_MANIFEST) throw Error('Zu viele Eintragsdetails für eine Sammlung.')
 const bytes = zip({ 'library.json': manifest, ...files })
 if (bytes.length > MAX_FILE) throw Error('Bitte die Sammlung auf mehrere Dateien mit höchstens 310 MB aufteilen.')
 return bytes
}
function readCollection(bytes) {
 const files = checked(bytes, (name, size) =>
  name === 'library.json' ? size <= MAX_MANIFEST : /^snapshots\/[a-f0-9]{64}\.slicer$/.test(name) && size <= MAX_SNAPSHOT,
 { remaining: MAX_FILE })
 let manifest
 try {
  manifest = JSON.parse(strFromU8(files['library.json']), (k, v) => ['__proto__', 'constructor', 'prototype'].includes(k) ? undefined : v)
 } catch { invalid() }
 if (manifest?.format !== 'SlicerLibrary' || manifest.version !== 1) throw Error('Diese Version der Sammlung wird nicht unterstützt.')
 const { items, sources } = manifest
 if (!Array.isArray(items) || !items.length || items.length > MAX_ITEMS || !sources || typeof sources !== 'object' || Array.isArray(sources)) invalid()
 const aliases = new Map(), blobs = new Map(), budget = { remaining: 640 * MiB }
 let count = 0
 const records = items.map(raw => {
  if (!raw || !isKind(raw.kind) || !Array.isArray(raw.versions) || !raw.versions.length || (count += raw.versions.length) > MAX_REVISIONS) invalid()
  let last = 0
  const versions = raw.versions.map(v => {
   const key = v?.asset
   if (typeof key !== 'string' || !identifier.test(key) || !Object.hasOwn(sources, key)) invalid()
   if (!aliases.has(key)) {
    const data = files['snapshots/' + key + '.slicer']
    if (!data || digest(data) !== key) invalid()
    const { hash, publicHash, bytes, summary } = snapshot(data, sources[key], { budget })
    aliases.set(key, hash)
    blobs.set(hash, { hash, publicHash, bytes, summary })
   }
   const asset = aliases.get(key)
   if (raw.kind !== 'project' && blobs.get(asset).summary.plates.length !== 1) invalid()
   const when = Number.isSafeInteger(v.when) && v.when >= 0 && v.when <= Date.now() + 86400000 ? v.when : 0
   const number = v.number ?? last+1
   if (!Number.isSafeInteger(number) || number <= last || number > 1e9) invalid()
   last = number
   return { asset, number, when, label: text(v.label, limits.label) }
  })
  return { ...metadata(raw), kind: raw.kind, versions }
 })
 if (aliases.size !== Object.keys(sources).length || aliases.size + 1 !== Object.keys(files).length) invalid()
 return { records, blobs }
}
module.exports = { archive, readCollection, snapshot, digest, identifier, MAX_FILE, MAX_ITEMS, MAX_REVISIONS }

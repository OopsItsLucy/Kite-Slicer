'use strict'
// A single worker owns all index transitions. Snapshot and thumbnail files
// are immutable, addressed by the normalized snapshot digest. Files are
// staged first, the index is atomically replaced, and only then are obsolete
// references released. No user folder is traversed.
const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { replace } = require('./storage.cjs')
const { unpackProject } = require('./archive.mjs')
const { metadata, limits, isKind, text, fold } = require('./library-model.mjs')
const { renderCover } = require('./library-preview.cjs')
const { archive, readCollection, snapshot, digest, identifier, MAX_FILE, MAX_ITEMS, MAX_REVISIONS } = require('./library-archive.cjs')

const MAX_INDEX = 48 * 1024 ** 2
const stamp = () => Date.now()
const fresh = () => ({ format: 'SlicerLibraryIndex', version: 1, generation: 0, items: [], assets: {}, pending: [] })
const latest = item => item.versions.at(-1)
const numberOf = items => items.reduce((n, item) => n + item.versions.length, 0)
const unique = values => [...new Set(values)]
const missing = () => { throw Error('Eintrag oder Version nicht mehr vorhanden. Bitte die Bibliothek neu öffnen.') }
const stale = () => { throw Error('Dieser Eintrag wurde inzwischen geändert. Bitte die Bibliothek neu öffnen.') }
const damaged = () => { throw Error('Der Bibliotheksindex ist beschädigt. Die gespeicherten Modelle bleiben unverändert.') }
const incomplete = () => { throw Error('Dieser Stand fehlt oder ist beschädigt. Bitte einen anderen Stand oder eine Sicherung wählen.') }
const validKey = key => typeof key === 'string' && identifier.test(key)
const validID = id => typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id)
function regular(file, max) {
 const info = fs.lstatSync(file)
 if (!info.isFile() || info.isSymbolicLink() || info.size > max || !info.size) throw Error('Datei fehlt, ist leer oder überschreitet die zulässige Größe.')
 return fs.readFileSync(file)
}
function guard(dir) {
 if (fs.existsSync(dir)) {
  const stat = fs.lstatSync(dir)
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('Der lokale Ordner der Bibliothek ist ungültig.')
 }
}
function checkIndex(db) {
 if (db?.version !== 1 || db.format !== 'SlicerLibraryIndex' || !Number.isSafeInteger(db.generation) || db.generation<0) damaged()
 if (!Array.isArray(db.items) || db.items.length > MAX_ITEMS || !db.assets || !Array.isArray(db.pending)) damaged()
 if (!db.pending.every(validKey)) damaged()
 const seen = new Set()
 let count = 0
 for (const [hash, blob] of Object.entries(db.assets)) {
  if (!validKey(hash) || !blob?.summary || !Array.isArray(blob.summary.plates) || !Number.isSafeInteger(blob.bytes)) damaged()
  if (blob.thumbnail && !validKey(blob.thumbnail) || blob.publicHash && !validKey(blob.publicHash)) damaged()
  if (blob.bytes<=0 || !Number.isSafeInteger(blob.imageBytes) || blob.imageBytes<0 || !blob.summary.plates[blob.summary.cover]) damaged()
 }
 for (const item of db.items) {
  if (!validID(item?.id) || seen.has(item.id) || !isKind(item.kind) || !Array.isArray(item.versions) || !item.versions.length || !Array.isArray(item.tags)) damaged()
  if (!Number.isSafeInteger(item.serial) || item.serial<1 || typeof item.title!=='string') damaged()
  seen.add(item.id)
  let number=0
  for (const v of item.versions) {
   if (!validID(v?.id) || !validKey(v.asset) || !Object.hasOwn(db.assets, v.asset) || ++count > MAX_REVISIONS) damaged()
   if (!Number.isSafeInteger(v.number) || v.number<=number || !Number.isSafeInteger(v.when)) damaged()
   number=v.number
  }
 }
 return db
}
function encodeIndex(db) {
 const content = JSON.stringify(db)
 const bytes = Buffer.from(JSON.stringify({ checksum: digest(content), data: db }))
 if (bytes.length > MAX_INDEX) throw Error('Der lokale Katalog ist voll. Bitte ältere Stände bereinigen oder eine Sammlung sichern.')
 return bytes
}
function loadIndex(file) {
 if (!fs.existsSync(file)) return fresh()
 try {
  const obj = JSON.parse(regular(file, MAX_INDEX).toString('utf8'))
  if (!obj?.data || digest(JSON.stringify(obj.data)) !== obj.checksum) damaged()
  return checkIndex(obj.data)
 } catch { damaged() }
}
function locate(db, payload, allowTrash = false) {
 const entry = db.items.find(row => row.id === payload.id)
 if (!entry || !allowTrash && entry.trashed) missing()
 if (payload.expected != null && entry.serial !== payload.expected) stale()
 return entry
}
function revision(item, value) {
 return value == null ? latest(item) : item.versions.find(v => v.id === value) || missing()
}
function view(db, item, detail = false) {
 const { versions, ...base } = item
 const present = (v, full) => {
  const blob = db.assets[v.asset]
  const { plates, ...summary } = blob.summary
  const p = plates[summary.cover]
  return {
   id: v.id, number: v.number, when: v.when, label: v.label, bytes: blob.bytes,
   preview: !!blob.thumbnail,
   summary: { ...summary, ...(!full && p?.tools ? { tools: p.tools } : {}), plateCount: plates.length, dims: p?.dims || null, slots: p?.slots || [], ...(full ? { plates } : {}) },
  }
 }
 const keys = new Set(versions.map(v => v.asset))
 return {
  ...base, count: versions.length, latest: present(latest(item), false),
  bytes: [...keys].reduce((n, k) => n + db.assets[k].bytes + db.assets[k].imageBytes, 0),
  ...(detail ? { versions: versions.slice().reverse().map(v => present(v, true)) } : {}),
 }
}
function usage(db, indexBytes) {
 const live = db.items.filter(item => !item.trashed)
 const active = new Set(live.flatMap(i => i.versions.map(v => v.asset)))
 const current = new Set(live.map(i => latest(i).asset))
 const recycled = new Set(db.items.filter(i => i.trashed).flatMap(i => i.versions.map(v => v.asset)))
 const bytes = { snapshots: 0, images: 0, older: 0, trash: 0, shared: 0, index: indexBytes }
 for (const [hash, blob] of Object.entries(db.assets)) {
  bytes.snapshots += blob.bytes; bytes.images += blob.imageBytes
  const size = blob.bytes + blob.imageBytes
  if (!active.has(hash)) bytes.trash += size
  else if (!current.has(hash) && !recycled.has(hash)) bytes.older += size
 }
 const logical = db.items.reduce((n, item) => n + item.versions.reduce((m, v) => m + db.assets[v.asset].bytes + db.assets[v.asset].imageBytes, 0), 0)
 bytes.shared = Math.max(0, logical - bytes.snapshots - bytes.images)
 bytes.total = bytes.snapshots + bytes.images + bytes.index
 return {
  items: live.length, trashed: db.items.length - live.length, starred: live.filter(i => i.star).length,
  versions: numberOf(live), unique: Object.keys(db.assets).length, bytes,
 }
}
const version = (asset, number, label, when = stamp()) => ({
 id: randomUUID(), number, asset, when, label: text(label, limits.label),
})
function createEntry(values, versions) {
 if (!isKind(values.kind)) throw Error('Bitte Projekt, Druckplatte oder Bauteile wählen.')
 const now = stamp()
 return { id: randomUUID(), kind: values.kind, ...metadata(values), serial: 1, created: now, updated: now, trashed: 0, versions }
}
function selected(ids, candidates) {
 if (!Array.isArray(ids) || !ids.length || ids.length > MAX_ITEMS || unique(ids).length !== ids.length) throw Error('Bitte gültige Einträge auswählen.')
 const chosen = new Set(ids)
 const rows = candidates.filter(item => chosen.has(item.id))
 if (rows.length !== chosen.size) missing()
 return rows
}

class LibraryStore {
 constructor(root) {
  this.root = path.resolve(root)
  this.index = path.join(this.root, 'index.json')
  this.blobs = path.join(this.root, 'objects')
  this.tickets = new Map()
  this.db = null
 }
 load() {
  guard(this.root); guard(this.blobs)
  this.db ||= loadIndex(this.index)
  return this.db
 }
 unchanged() {
  const disk=loadIndex(this.index)
  if (disk.generation!==this.db.generation) {
   this.db=disk
   stale()
  }
 }
 file(hash, preview = false) {
  if (!validKey(hash)) damaged()
  return path.join(this.blobs, hash + (preview ? '.png' : '.slicer'))
 }
 read(hash, image = false) {
  const blob = this.db.assets[hash]
  if (!blob) incomplete()
  if (image && !blob.thumbnail) return null
  const size = image ? blob.imageBytes : blob.bytes
  try {
   const bytes = regular(this.file(hash, image), size)
   if (bytes.length !== size || digest(bytes) !== (image ? blob.thumbnail : hash)) incomplete()
   return bytes
  } catch { incomplete() }
 }
 cleanup(keys, assets) {
  const pending = []
  for (const hash of unique(keys)) {
   if (Object.hasOwn(assets, hash)) continue
   for (const image of [false, true]) {
    try { fs.unlinkSync(this.file(hash, image)) }
    catch (e) { if (e.code !== 'ENOENT') pending.push(hash) }
   }
  }
  return unique(pending)
 }
 commit(items, staged = new Map()) {
  const current = this.load()
  this.unchanged()
  if (items.length > MAX_ITEMS || numberOf(items) > MAX_REVISIONS) throw Error('Bitte ältere Stände bereinigen. Die Bibliothek unterstützt 2.000 Einträge und 10.000 Versionen.')
  const used = new Set(items.flatMap(item => item.versions.map(v => v.asset)))
  const db = { ...fresh(), generation: current.generation + 1, items }
  const created = []
  try {
   for (const hash of used) {
    const row = staged.get(hash), prior = current.assets[hash]
    if (prior && !row) { db.assets[hash] = prior; continue }
    if (!row || digest(row.bytes) !== hash) incomplete()
    if (prior) {
     try {
      this.read(hash)
      if (prior.thumbnail) this.read(hash, true)
      db.assets[hash] = prior
      continue
     } catch { /* A deliberate recapture can repair a missing copy. */ }
    }
    const preview = renderCover(row.doc || unpackProject(row.bytes), row.summary.cover)
    if (!prior) created.push(hash)
    replace(this.file(hash), row.bytes)
    if (preview) replace(this.file(hash, true), preview)
    db.assets[hash] = {
     bytes: row.bytes.length, thumbnail: preview ? digest(preview) : null,
     imageBytes: preview?.length || 0, publicHash: row.publicHash, summary: row.summary,
    }
   }
   db.pending = unique([...current.pending, ...Object.keys(current.assets)]).filter(k => !used.has(k))
   replace(this.index, encodeIndex(checkIndex(db)))
  } catch (e) {
   this.cleanup(created, current.assets)
   throw e
  }
  this.db = db
  db.pending = this.cleanup(db.pending, db.assets)
  return db
 }
 saveItem(db, updated, staged) {
  const old = db.items.findIndex(i => i.id === updated.id)
  const items = db.items.slice()
  if (old < 0) items.push(updated)
  else {
   updated.serial++; updated.updated = stamp()
   items[old] = updated
  }
  this.commit(items, staged)
  return view(this.db, updated, true)
 }
 capture(p) {
  const db = this.load()
  const old = p.id ? locate(db, p) : null
  if (old && old.kind !== p.kind) throw Error('Der neue Stand muss dieselbe Art von Inhalt haben.')
  const entry = old ? { ...old, ...metadata({ ...old, ...p }), versions: old.versions.slice() } : createEntry(p, [])
  const row = snapshot(p.data, p.source)
  if (entry.kind !== 'project' && row.summary.plates.length !== 1) throw Error('Bitte genau eine Platte aufnehmen.')
  const unchanged = latest(entry)?.asset === row.hash
  if (!unchanged) entry.versions.push(version(row.hash, (latest(entry)?.number || 0) + 1, p.label))
  return { item: this.saveItem(db, entry, new Map([[row.hash, row]])), unchanged }
 }
 edit(p) {
  const db = this.load()
  const item = locate(db, p, p.op === 'recover')
  const next = { ...item, versions: item.versions.slice() }
  if (p.op === 'restore') {
   const old = revision(item, p.version)
   if (old === latest(item)) throw Error('Dieser Stand ist bereits aktuell.')
   this.read(old.asset)
   next.versions.push(version(old.asset, latest(item).number + 1, 'Wiederhergestellt aus Version ' + old.number))
  } else if (p.op === 'prune') {
   const ids = selected(p.versions, item.versions)
   if (ids.includes(latest(item))) throw Error('Die aktuelle Version bleibt erhalten.')
   next.versions = next.versions.filter(v => !ids.includes(v))
  } else if (p.op === 'trash') next.trashed = stamp()
  else if (p.op === 'recover') next.trashed = 0
  else Object.assign(next, metadata({ ...item, ...p.changes }))
  return this.saveItem(db, next)
 }
 verify() {
  const db = this.load(), broken = new Set(), previews = new Set()
  this.unchanged()
  for (const hash of Object.keys(db.assets)) {
   try { this.read(hash) } catch { broken.add(hash) }
   try { this.read(hash, true) } catch { previews.add(hash) }
  }
  const issues = []
  for (const item of db.items) for (const v of item.versions) {
   if (broken.has(v.asset) || previews.has(v.asset)) issues.push({
    id: item.id, title: item.title, number: v.number, model: broken.has(v.asset), image: previews.has(v.asset),
   })
  }
  return { checked: Object.values(db.assets).reduce((n, v)=>n + 1 + Number(!!v.thumbnail),0), issues }
 }
 request(p, file = null) {
  const db = this.load()
  const stats = () => usage(db, fs.existsSync(this.index) ? fs.statSync(this.index).size : 0)
  switch (p.op) {
   case 'list': return { generation: db.generation, items: db.items.map(item => view(db, item)), usage: stats() }
   case 'usage': return stats()
   case 'verify': return this.verify()
   case 'entry': return view(db, locate(db, p, true), true)
   case 'capture': return this.capture(p)
   case 'edit': case 'restore': case 'prune': case 'trash': case 'recover': return this.edit(p)
   case 'purge': {
    if (p.generation != null && p.generation !== db.generation) stale()
    const rows = selected(p.ids, db.items.filter(i => i.trashed))
    this.commit(db.items.filter(i => !rows.includes(i)))
    return { removed: rows.length, pending: this.db.pending.length }
   }
   case 'read': case 'preview': {
    const item = locate(db, p, p.op === 'preview'), v = revision(item, p.version)
    if (p.op === 'read') return this.read(v.asset)
    const s = db.assets[v.asset].summary
    const index = p.plate ?? s.cover, direction = p.direction ?? 0
    if (!Number.isInteger(index) || !s.plates[index] || ![0,1,2,3].includes(direction)) missing()
    if (index === s.cover && !direction) return this.read(v.asset, true)
    return renderCover(unpackProject(this.read(v.asset)), index, direction)
   }
   case 'export': {
    if (!file) throw Error('Kein Ziel für die Sammlung ausgewählt.')
    const list = selected(p.ids, db.items.filter(i => !i.trashed))
    const result = archive(list, hash => ({ bytes: this.read(hash), source: db.assets[hash].summary.source }), {
     includeNotes: p.includeNotes === true, history: p.history !== false,
    })
    replace(file, result)
    return { bytes: result.length, count: list.length }
   }
   case 'inspect': return this.inspect(file)
   case 'cancelImport': this.tickets.delete(p.ticket); return true
   case 'import': return this.import(p)
   default: throw Error('Unbekannte Bibliotheksaktion.')
  }
 }
 inspect(file) {
  if (!file) throw Error('Keine Sammlung ausgewählt.')
  const bytes = regular(file, MAX_FILE), hash = digest(bytes)
  const { records, blobs } = readCollection(bytes)
  const token = randomUUID()
  this.tickets.clear()
  this.tickets.set(token, { file, hash, expires: stamp() + 15 * 60 * 1000 })
  const existing = new Set()
  for (const item of this.db.items) if (!item.trashed) {
   const prefix=item.kind + ':' + fold(item.title) + ':', key=latest(item).asset
   existing.add(prefix + key)
   if (this.db.assets[key].publicHash) existing.add(prefix + this.db.assets[key].publicHash)
  }
  return {
   ticket: token, bytes: bytes.length,
   items: records.map((item, index) => {
    const key = latest(item).asset
    return {
     index, kind: item.kind, title: item.title, tags: item.tags, count: item.versions.length,
     duplicate: existing.has(item.kind + ':' + fold(item.title) + ':' + key),
     printer: blobs.get(key).summary.printer,
    }
   }),
  }
 }
 import(p) {
  const ticket = this.tickets.get(p.ticket)
  if (!ticket || ticket.expires < stamp()) throw Error('Die Vorschau ist abgelaufen. Sammlung erneut auswählen.')
  const bytes = regular(ticket.file, MAX_FILE)
  if (digest(bytes) !== ticket.hash) throw Error('Die ausgewählte Datei hat sich geändert. Bitte erneut prüfen.')
  const { records, blobs } = readCollection(bytes)
  if (!Array.isArray(p.indices) || !p.indices.length || p.indices.some(i => !Number.isInteger(i) || i < 0 || !records[i])) missing()
  const chosen = unique(p.indices).map(i => records[i])
  const entries = chosen.map(item => createEntry(item, item.versions.map(v => version(v.asset, v.number, v.label, v.when || stamp()))))
  this.commit([...this.db.items, ...entries], blobs)
  this.tickets.delete(p.ticket)
  return { count: entries.length, ids: entries.map(entry => entry.id) }
 }
}
module.exports = { LibraryStore }

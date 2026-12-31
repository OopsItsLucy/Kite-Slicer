// Public build step, no access to the user's individual presets.
'use strict'
const fs = require('node:fs'),
  path = require('node:path'),
  zlib = require('node:zlib')
const types = new Set(['filament', 'process', 'machine', 'machine_model'])
function bundle(root) {
  const vendors = {}
  const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''))
  for (const dir of fs.readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory())) {
    let name = dir.name,
      db = (vendors[name] = { machine: {}, filament: {}, process: {}, machine_model: {} })
    const index = path.join(root, name + '.json'),
      map = new Map()
    if (fs.existsSync(index)) {
      let manifest = read(index)
      for (let t of types)
        for (let f of manifest[t + '_list'] || [])
          map.set(f.sub_path?.replace(/\\/g, '/'), { t, name: f.name })
    }
    function visit(base, sub = '') {
      for (let file of fs.readdirSync(base, { withFileTypes: true })) {
        let full = path.join(base, file.name),
          rel = sub + file.name
        if (file.isDirectory()) visit(full, rel + '/')
        else if (/\.json$/i.test(file.name)) {
          let row
          try {
            row = read(full)
          } catch (err) {
            console.warn('Invalid profile', name, rel)
            continue
          }
          let indexed = map.get(rel),
            type = row.type || indexed?.t || rel.split('/')[0]
          const id = row.name || indexed?.name
          if (!id || !types.has(type) || ['__proto__', 'constructor', 'prototype'].includes(id)) continue
          if (row.printer_select_mac) {
            console.warn('Skipped private hardware', name, rel)
            continue
          }
          if (row.from === 'User') {
            if (indexed) row.from = 'system'
            else continue
          }
          row.name = id
          row.type = type
          if (type === 'machine_model') {
            const { default_bed_type, default_materials, model_id, machine_tech } = row
            row = { name: id, default_bed_type, default_materials, model_id, machine_tech }
          }
          if (!db[type][id] || indexed) db[type][id] = row
        }
      }
    }
    visit(path.join(root, name))
    if (!Object.keys(db.machine).length && name !== 'OrcaFilamentLibrary') delete vendors[name]
  }
  return vendors
}
function pack(orca, cp, out) {
  let result = { version: 2, orca: bundle(orca), cp: cp ? bundle(cp) : {} }
  for (let k of ['orca', 'cp']) {
    let vs = Object.values(result[k])
    console.log(
      k,
      'vendors',
      vs.length,
      ...Array.from(types).map((t) => t + ' ' + vs.reduce((n, x) => n + Object.keys(x[t]).length, 0))
    )
  }
  fs.writeFileSync(out, zlib.gzipSync(JSON.stringify(result), { level: 9 }))
}
if (require.main === module) {
  let [orca, out, cp] = process.argv.slice(2)
  if (!orca || !out) throw Error('node tools/pack.cjs <orca-profiles> <profiles.gz> [cp-profiles]')
  pack(orca, cp, out)
}
module.exports = { pack, bundle }

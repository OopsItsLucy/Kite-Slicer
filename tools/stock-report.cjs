'use strict'
// A public snapshot is a projection of complete offline runs against the stock
// catalogue. Never carry input paths, diagnostics, device names or arbitrary
// input strings into published files.
const { strict: check } = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { csv } = require('../core/table.mjs')
const { init } = require('../core/catalog.cjs')
const { foldPrinter, printerQuery } = require('../core/printer-finder.mjs')
const { mountTests } = require('../ui/profile-report.mjs')
const ui = path.join(__dirname, '..', 'ui')
const published = path.join(ui, 'verified-profiles.mjs')
const reasons = new Map([
  ['Förderbandkinematik', 'belt'],
  ['Düsenversatz ist kein Koordinatenpaar.', 'offset'],
  ['Spezialextrusion', 'pellet'],
  ['Unterschiedliche Düsen', 'mixed'],
])
const pauses = new Set(['M0', 'M2000', 'M226', 'M25', 'M400 U1', 'M600', 'M601', 'PAUSE'])
const sources = ['badge', 'colour', 'shelf', 'flange', 'pauses']
function finite(value, id, min = 0, max = 1e7) {
  check(Number.isFinite(value) && value >= min && value <= max, 'Invalid measurement for ' + id)
  return value
}
function count(value, id, min = 0) {
  check(Number.isInteger(value), 'Not a count for ' + id)
  return finite(value, id, min)
}
function project(catalog, runs) {
  const data = {}
  for (const name of sources) {
    const indexed = (data[name] = new Map())
    for (const row of runs[name]) {
      check(!indexed.has(row.id), 'Duplicate profile for ' + name)
      check(!row.error, 'Failed ' + name + ' run')
      indexed.set(row.id, row)
    }
  }
  const rows = []
  for (const item of catalog.catalog) {
    const { id, v, model, system, nozzles, cap, circle, rectangle, W, D, H, block, pellet, passed } = item
    check(
      !item.personal && !!passed === !block,
      'Only stock records, with a matching status, can be published'
    )
    const out = {
      id,
      brand: v,
      model,
      system: system || '',
      cap,
      bed: [W, D, H],
      nozzles: [...new Set(nozzles)],
      shape: circle ? 'round' : rectangle ? 'box' : 'bounds',
    }
    if (pellet) out.pellet = true
    rows.push(out)
    if (block) {
      check(reasons.has(block), 'Unknown disabled profile reason')
      out.reason = reasons.get(block)
      continue
    }
    const meta = catalog.meta(id)
    const take = (name) => {
      const r = data[name].get(id)
      check(r && r.process === meta.proc, 'Missing or stale ' + name + ' profile for ' + id)
      data[name].delete(id)
      return r
    }
    out.process = meta.proc
    out.material = meta.fil
    for (const name of cap >= 4 ? ['badge', 'colour'] : ['badge']) {
      const r = take(name)
      check(
        r.source === name && r.options?.material === '@stock' && r.material === meta.fil && !r.limit,
        'Wrong setup for ' + id
      )
      check(r.tools === (name === 'badge' ? 1 : 4), 'Wrong tool count for ' + id)
      finite(r.drift, id, 0, 0.0001)
      finite(r.shift, id, 0, 0.05)
      finite(r.massDifference, id, 0, Math.max(0.03, r.grams * 0.01))
      finite(r.timeDifference, id)
      const h = finite(r.layer, id, 0.001, 8),
        first = finite(r.first, id, 0.001, 8)
      if (name === 'badge') {
        out.layer = h
        out.first = first
      } else check(out.layer === h && out.first === first, 'Different layer setup for ' + id)
      const result = {
        sec: count(r.seconds, id, 1),
        g: finite(r.grams, id, 0.0001),
        n: count(r.layers, id, 1),
      }
      if (name === 'colour') {
        result.swap = count(r.changes, id, 3)
        if (r.towerGrams != null) result.tower = finite(r.towerGrams, id, 0, r.grams)
      }
      out[name] = result
    }
    if (item.nozzle !== 0.4) continue
    const pause = take('pauses')
    if (pause.limit) {
      check(!pause.verified, 'Conflicting evidence for ' + id)
      out.pause = '-'
    } else {
      check(
        pause.verified?.length === 1 && pauses.has(pause.verified[0]),
        'Undocumented pause type for ' + id
      )
      check(Array.isArray(pause.planned) && pause.planned.length === 2, 'Missing changes for ' + id)
      const [a, b] = pause.planned
      check(count(a, id, 2) < count(b, id, 3) && b <= count(pause.layers, id, 3), 'Invalid changes for ' + id)
      out.pause = pause.verified[0]
    }
    for (const name of ['shelf', 'flange']) {
      const r = take(name)
      check(r.example === name && finite(r.settings?.angle, id, 1, 42), 'Wrong overhang test for ' + id)
      const measured = { h: finite(r.settings.layer, id, 0.001, 8), angle: r.settings.angle }
      for (const type of name === 'shelf'
        ? ['base', 'supports', 'full', 'ribs']
        : ['base', 'supports', 'full']) {
        const row = r.rows[type]
        measured[type] = {
          g: finite(row.total, id, 0.001),
          loose: finite(row.impact.all.longestLoose, id),
          local: finite(row.impact.inside.longestLoose, id),
          span: finite(row.impact.inside.longest, id),
        }
      }
      out[name] = measured
    }
  }
  for (const name of sources) check(!data[name].size, 'Non-stock or unexpected ' + name + ' entries')
  return { version: require('../package.json').version, rows }
}
const encode = (x) =>
  JSON.stringify(x).replaceAll('<', '\\u003c').replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029')
function moduleFile(data) {
  return (
    '// Generated from offline stock runs by tools/stock-report.cjs.\nexport default {\n  version: ' +
    encode(data.version) +
    ',\n  rows: [\n' +
    data.rows.map((x) => '    ' + encode(x) + ',').join('\n') +
    '\n  ]\n}\n'
  )
}
function standalone(data) {
  const style = fs.readFileSync(path.join(ui, 'profile-report.css'), 'utf8')
  const script = (
    "'use strict'\n" +
    'const foldPrinter = ' +
    foldPrinter.toString() +
    '\n' +
    printerQuery.toString() +
    '\n' +
    csv.toString() +
    '\n' +
    mountTests.toString() +
    '\nmountTests(document.querySelector("main"),' +
    encode(data) +
    ',{csv,printerQuery})\n'
  ).replace(/\r\n?/g, '\n')
  const hash = createHash('sha256').update(script).digest('base64')
  return (
    '<!doctype html>\n<html lang="de"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'sha256-' +
    hash +
    "'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'\"><title>Kite Slicer · Profiltests / Profile tests</title><style>body{margin:0;background:#101519;color:#f1f6f7;}" +
    style +
    '</style></head><body><main></main><noscript>Für die lokalen Profiltests bitte JavaScript aktivieren. Enable JavaScript for the offline profile viewer.</noscript><script>' +
    script +
    '</script></body></html>\n'
  )
}
function main() {
  const args = process.argv.slice(2)
  const flag = (name) => args.find((a) => a.startsWith('--' + name + '='))?.slice(name.length + 3)
  const out = flag('out')
  const rebuild = sources.some((n) => flag(n))
  let data
  if (rebuild) {
    const runs = {}
    for (const name of sources) {
      check(flag(name), 'Provide all five source reports')
      const text = fs.readFileSync(flag(name), 'utf8').trim()
      runs[name] = text.split(/\r?\n/).map((s) => JSON.parse(s))
    }
    data = project(init({ base: path.join(__dirname, '..', 'test', 'stock-only') }), runs)
    if (args.includes('--write')) fs.writeFileSync(published, moduleFile(data))
  } else {
    data = require(published).default
    check(
      moduleFile(data) === fs.readFileSync(published, 'utf8').replace(/\r\n/g, '\n'),
      'Stale report format'
    )
  }
  if (out) fs.writeFileSync(out, standalone(data), { flag: 'wx' })
  console.log({
    version: data.version,
    profiles: data.rows.length,
    accepted: data.rows.filter((r) => r.badge).length,
    colour: data.rows.filter((r) => r.colour).length,
    pauses: data.rows.filter((r) => r.pause && r.pause !== '-').length,
    ledges: data.rows.filter((r) => r.flange).length,
  })
}
module.exports = { project, moduleFile, standalone }
if (require.main === module) main()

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
const { preferredBridge } = require('../core/bridge-axis.mjs')
const sources = ['badge', 'colour', 'shelf', 'flange', 'pauses', 'bridges', 'probes']
function finite(value, id, min = 0, max = 1e7) {
  check(Number.isFinite(value) && value >= min && value <= max, 'Invalid measurement for ' + id)
  return value
}
function count(value, id, min = 0) {
  check(Number.isInteger(value), 'Not a count for ' + id)
  return finite(value, id, min)
}
// This fixed specimen has four initial trials. The second pass extends
// exactly the same sequence. Publish measurements only, never raw notes,
// host paths, error strings or free-form metadata from an input report.
function bridgeRecord(row) {
  const { id, pattern, base, profiles, choice } = row
  check(!row.limit && !row.error && pattern === 'corner' && base?.angle === 0, 'Wrong bridge setup for ' + id)
  check(
    Array.isArray(profiles) && profiles.length >= 5 && profiles.length <= 10,
    'Expected a fine bridge search for ' + id
  )
  const seen = new Set()
  const select = (v) => {
    check(count(v.angle, id) <= 180 && !seen.has(v.angle), 'Duplicate or invalid bridge angle for ' + id)
    seen.add(v.angle)
    const peak = finite(v.peak, id, 1, 75),
      partial = finite(v.partial, id, 0, peak)
    const result = { angle: v.angle, peak, partial, loss: finite(v.loss, id, partial, 100000) }
    finite(v.free, id, 0, partial)
    finite(v.mean, id, 0.01, peak + 0.001)
    count(v.count, id, 1)
    finite(v.area, id, 1, 2600)
    finite(v.mass, id, 0.001)
    count(v.seconds, id, 1)
    check(
      count(v.layerCount, id, 2) === base.layerCount && count(v.planes, id, 1) === base.planes,
      'Inconsistent bridge layers for ' + id
    )
    finite(v.wholeSpan, id)
    finite(v.wholeLoose, id)
    if (v.angle) {
      const test = v.check
      check(
        !!test && (test.issue || test.warning || typeof test.better === 'boolean'),
        'Missing bridge verdict for ' + id
      )
      if (test.better) {
        check(!test.issue && !test.warning, 'Conflicting bridge verdict for ' + id)
        finite(v.confirmed, id, 0.8, 1)
        check(
          Math.abs(test.delta - (base.peak - peak)) < 0.0011 &&
            Math.abs(test.lossDelta - (base.loss - v.loss)) < 0.0011,
          'Invalid bridge change for ' + id
        )
        check(
          test.delta >= Math.max(0.45, base.peak * 0.025) ||
            base.partial - partial >= Math.max(0.6, base.partial * 0.1) ||
            test.lossDelta >= Math.max(1, base.loss * 0.15),
          'No material bridge improvement for ' + id
        )
      }
    }
    return result
  }
  const start = select(base),
    values = profiles.map(select)
  const best = (list) => {
    const high = preferredBridge(list.filter((p) => p.check.better).map((proof) => ({ proof })))?.proof
    return high ? values[profiles.indexOf(high)] : start
  }
  const fast = best(profiles.slice(0, 4)),
    fine = best(profiles)
  check(choice === fine.angle, 'Bridge choice does not match the evidence for ' + id)
  return { start, fast, fine, tests: profiles.length }
}
function probeRecord(row, material) {
  const { id, angle, readings, deviation, mass, seconds, layers } = row
  check(
    row.material === material && !row.error && !row.limit && angle === 46,
    'Unexpected five-span setup for ' + id
  )
  check(Array.isArray(readings) && readings.length === 5, 'Five measured openings required for ' + id)
  const gaps = readings.map((v, i) => {
    const span = 14 + i * 3
    check(v.span === span, 'Wrong opening width for ' + id)
    const z = finite(v.z, id, 4, 5)
    check(Math.abs(z - readings[0].z) < 0.011, 'Different bridge layers for ' + id)
    return { span, peak: finite(v.peak, id, span - 0.65, span + 0.65), paths: count(v.paths, id, 1), z }
  })
  return {
    angle,
    gaps,
    deviation: finite(deviation, id, 0, 0.05),
    g: finite(mass, id, 0.0001),
    sec: count(seconds, id, 1),
    n: count(layers, id, 1),
  }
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
    out.bridge = bridgeRecord(take('bridges'))
    out.probe = probeRecord(take('probes'), meta.fil)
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
      check(flag(name), 'Provide all seven source reports')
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
    bridges: data.rows.filter((r) => r.bridge).length,
    probes: data.rows.filter((r) => r.probe).length,
    changed: data.rows.filter((r) => r.bridge?.fine.angle > 0).length,
  })
}
module.exports = { project, moduleFile, standalone, bridgeRecord, probeRecord }
if (require.main === module) main()

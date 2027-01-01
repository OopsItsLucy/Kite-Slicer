'use strict'
// A matched pair of local slices per printer. No network, printer controls or
// production G-code files. Keep the unrounded measurements in the NDJSON.
const fs = require('node:fs'),
  path = require('node:path')
const { init } = require('../core/catalog.cjs')
const { ledgeBands, ledgeImpact } = require('../core/ledge-impact.mjs')
const { studyHeight } = require('../core/study-height.mjs')
const { effective } = require('../core/options.mjs')
const { slice } = require('../core/native.cjs')
const { parseMotion } = require('../core/motion.mjs')
const { supportMap } = require('../core/support.mjs')
const { lineWidth, strategySummary } = require('../core/overhang.mjs')
const { findLedges } = require('../core/ledge-detection.mjs')
const { suggestedRamp, ledgeExample, makeLedges } = require('../core/ledges.mjs')
const { extent } = require('../core/inspect.mjs')
const check = (ok, message) => {
  if (!ok) throw Error(message)
}
async function trial(catalog, e, params, points, mode) {
  const b = extent(points)
  const { process, layer, first } = params
  const settings = {
    layer_height: String(layer),
    initial_layer_print_height: String(first),
    raft_layers: '0',
    print_sequence: 'by layer',
    make_overhang_printable: '0',
    spiral_mode: '0',
    enable_support: mode === 'supports' ? '1' : '0',
  }
  const models = [
    { slot: 1, name: 'Probe', points: points.map((v, i) => v + [e.cx - b.x, e.cy - b.y, -b.minZ][i % 3]) },
  ]
  const data = {
    id: e.id,
    process,
    models,
    settings,
    bed: e.bed,
    tools: [{ material: e.fil, color: '#58E5C4', overrides: {} }],
  }
  const result = await slice(catalog, data, { geometry: true, background: true, timeout: 99000 })
  const parsed = result.parsed || parseMotion(result.code)
  const { stats, layers } = parsed
  const supports = stats.roleLengths[10] + stats.roleLengths[11]
  if (mode !== 'supports') check(supports < 0.01, 'Unexpected support paths')
  check(stats.total > 0 && layers.length > 0 && stats.seconds > 0, 'Missing slice metrics')
  const opts = {
    maxSpan: 20,
    supportGap: parseFloat(result.code.match(/^;\s*support_top_z_distance\s*=\s*([0-9.]+)\s*$/im)?.[1]) || 0,
    alignedSupport: /^;\s*independent_support_layer_height\s*=\s*0\s*$/im.test(result.code),
  }
  const report = supportMap({ ...parsed, opts }).report
  const s = strategySummary(report)
  check(
    s.scanned > 0 && Number.isFinite(s.longest) && Number.isFinite(s.longestLoose),
    'Missing path measurements'
  )
  return {
    layers: layers.length,
    total: stats.total,
    seconds: stats.seconds,
    supports,
    loose: s.longestLoose,
    bridge: s.longest,
    looseArea: s.area,
    impact: ledgeImpact(report, params.bands),
  }
}
async function assess(catalog, id, process, example = 'shelf', detailed = false) {
  const e = catalog.meta(id),
    profile = effective(e, process)
  const line = lineWidth(profile, e.nozzle)
  const { layer, first, adjusted, before } = studyHeight(e, profile)
  const source = await ledgeExample(example),
    detected = findLedges(source),
    chosen = detected.items.map((i) => i.id)
  const settings = {
    process,
    line,
    layer,
    first,
    adjusted,
    before,
    angle: suggestedRamp(detected.items, layer, line, detected.box.minZ),
    thickness: Math.max(1.6, Math.ceil(line * 20) / 10),
    gap: 7,
  }
  const variants = [
    'base',
    ...(detailed ? ['supports'] : []),
    'full',
    ...(detailed && example !== 'flange' ? ['ribs'] : []),
  ]
  const rows = {}
  const full = await makeLedges(source, { ...settings, mode: 'full' }, chosen, detected)
  const bands = ledgeBands(full.plans, layer)
  for (const mode of variants) {
    const points =
      mode === 'full'
        ? full.points
        : mode === 'ribs'
          ? (await makeLedges(source, { ...settings, mode }, chosen, detected)).points
          : source
    rows[mode] = await trial(catalog, e, { ...settings, bands }, points, mode)
    check(rows[mode].impact, 'Missing height measurements')
  }
  check(rows.base.layers === rows.full.layers, 'Layer count changed')
  const localImprovement = rows.full.impact.inside.longestLoose < rows.base.impact.inside.longestLoose - 0.01
  return { settings, example, rows, localImprovement, improved: rows.full.loose < rows.base.loose - 0.01 }
}
async function main() {
  const catalog = init({ base: path.join(__dirname, 'stock-only') })
  const flag = (key) =>
    process.argv
      .find((s) => s.startsWith('--' + key + '='))
      ?.split('=')
      .slice(1)
      .join('=')
  const match = (flag('match') || '').toLowerCase(),
    report = flag('report')
  const example = flag('example') || 'shelf',
    detailed = process.argv.includes('--detailed')
  check(['shelf', 'flange', 'double'].includes(example), 'Unknown example')
  const jobs = []
  for (const item of catalog.catalog) {
    if (
      item.personal ||
      !item.passed ||
      item.block ||
      item.nozzle !== 0.4 ||
      !item.id.toLowerCase().includes(match)
    )
      continue
    const e = catalog.meta(item.id)
    for (const name of process.argv.includes('--presets') ? e.processes.map((p) => p.name) : [e.proc])
      jobs.push([e.id, name])
  }
  check(jobs.length > 0, 'No matches')
  if (report) fs.writeFileSync(report, '', { flag: 'wx' })
  const start = Date.now()
  let count = 0,
    passed = 0,
    improved = 0,
    localImproved = 0,
    total = 0
  for (const [id, processName] of jobs) {
    const item = { id, process: processName }
    try {
      Object.assign(item, await assess(catalog, id, processName, example, detailed))
      passed++
      total += Object.keys(item.rows).length
      if (item.improved) improved++
      if (item.localImprovement) localImproved++
    } catch (error) {
      item.error = error.message.slice(0, 240)
    }
    count++
    if (report) fs.appendFileSync(report, JSON.stringify(item) + '\n')
    if (item.error || !item.improved || !item.localImprovement || count % 10 === 0 || count === jobs.length)
      console.log(
        count,
        jobs.length,
        Math.round((Date.now() - start) / 1000) + 's',
        passed,
        improved,
        item.error || id
      )
  }
  console.log(JSON.stringify({ jobs: jobs.length, passed, improved, localImproved, total }))
  if (passed < jobs.length) process.exitCode = 1
}
if (require.main === module)
  main().catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
module.exports = { trial, assess }

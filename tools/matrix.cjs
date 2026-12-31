'use strict'
// End-to-end smoke tests operate on generated meshes in temporary folders. No device connection.
const fs = require('node:fs'),
  path = require('node:path'),
  { init } = require('../core/catalog.cjs'),
  { slice } = require('../core/native.cjs')
const { parseMotion } = require('../core/motion.mjs')
const { reviewQueued } = require('../core/output-review.cjs')
function cube(e, opts = {}) {
  const v = [
    [0, 0, 0],
    [1, 0, 0],
    [1, 1, 0],
    [0, 1, 0],
    [0, 0, 1],
    [1, 0, 1],
    [1, 1, 1],
    [0, 1, 1],
  ]
  const faces = [
    0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4,
    7,
  ]
  let w = opts.w || 8,
    d = opts.d || w,
    h = opts.h || w
  return {
    name: 'Cube',
    slot: opts.slot || 1,
    points: faces.flatMap((i) =>
      v[i].map(
        (x, j) => x * [w, d, h][j] + [(opts.x ?? e.cx) - w / 2, (opts.y ?? e.cy) - d / 2, opts.z || 0][j]
      )
    ),
  }
}
async function main() {
  const catalog = init({base:path.join(__dirname,'..','test','stock-only')}),
    old = require('../compatibility.json')
  const opt = process.argv.slice(2),
    test = opt.find((x) => !x.startsWith('--')),
    dir = path.resolve(process.env.SLICER_REPORT || 'report')
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, 'matrix.json'),
    log = path.join(dir, 'issues.log')
  let results = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}
  let items = catalog.catalog.filter((x) => !x.personal && (!test || new RegExp(test, 'i').test(x.id)))
  function score(x) {
    return (old[x.id] === false ? 0 : x.nozzle === 0.4 ? 1 : 2) + (x.block ? 4 : 0)
  }
  items.sort((x, y) => score(x) - score(y))
  const start = Date.now(),
    total = items.length
  let queue = items.filter(
    (x) => opt.includes('--all') || !results[x.id] || (opt.includes('--failures') && !results[x.id].pass)
  )
  let done = 0
  async function run() {
    while (queue.length) {
      const item = queue.shift(),
        { e } = catalog.get(item.id)
      const result = { pass: false, engine: e.engine }
      try {
        const x = e.cx - Math.min(11, e.W / 12),
          y = e.cy + Math.min(5, e.D / 16)
        let ret = await slice(
          catalog,
          { id: e.id, models: [cube(e, { x, y })] },
          { background: true, timeout: 40000 }
        )
        const { layers, stats } = parseMotion(ret.code, { geometry: false })
        const check = reviewQueued(ret.code, item)
        if (check.issue) throw Error('Warteschlange · ' + check.issue)
        const b = stats.wallBounds
        if (!b || !layers.length) throw Error('Keine Wände oder Schichten')
        // Machine coordinates are shifted by the physical nozzle offset. Independently
        // compare wall positions in bed coordinates, using the configured tool origin.
        const slot = ret.ctx.a.extruder_offset?.[0]
        const [ox, oy] = String(slot || '0x0')
          .split(/x/i)
          .map(Number)
        if (!Number.isFinite(ox + oy)) throw Error('Düsenversatz ist kein Koordinatenpaar.')
        if (Math.abs(x - ox - (b[0] + b[3]) / 2) > 0.35 || Math.abs(y - oy - (b[1] + b[4]) / 2) > 0.35)
          throw Error('Platzierung abweichend: ' + [x, y, b[0], b[1], b[3], b[4]].join(','))
        if (stats.total <= 0) throw Error('Keine Materialangabe')
        result.pass = true
        result.layers = layers.length
        result.g = stats.total
      } catch (error) {
        let issue = error.message
          .replace(/\r/g, '')
          .replace(/([a-z]:\\|\/Users\/|\/home\/)\S+/gi, '[path]')
          .slice(-430)
        result.reason = issue
        fs.appendFileSync(log, item.id + ' | ' + issue.replace(/\n/g, ' ') + '\n')
      }
      results[item.id] = result
      done++
      fs.writeFileSync(file + '.new', JSON.stringify(results, null, 2))
      for (let retry = 0; retry < 15; retry++) {
        try {
          fs.renameSync(file + '.new', file)
          break
        } catch (error) {
          if (retry === 14) throw error
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50)
        }
      }
      if (done % 10 === 0 || total < 20)
        console.log(
          done,
          queue.length,
          'remaining',
          Math.round((Date.now() - start) / 1000) + 's',
          item.id,
          result.pass
        )
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, Number(process.env.SLICER_JOBS) || 2) }, run))
  console.log(items.filter((x) => results[x.id]?.pass).length, '/', total)
}
if (require.main === module)
  main().catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
module.exports = { cube }

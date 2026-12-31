'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os')
const { randomUUID } = require('node:crypto')
const { ReelStore, LIMITS, jpegSize } = require('../core/reels.cjs')
const { unzipSync } = require('../lib/fflate.js')
const { webm } = require('../core/webm.mjs')
const device = randomUUID()
const options = { title: 'Test', device, name: 'Printer', mode: 'interval', interval: 30 }
// JPEG marker fixture. Decoding and WebM seeking are checked in the UI suite.
const image = (i) =>
  Buffer.from([
    255,
    216,
    255,
    224,
    0,
    4,
    i,
    0,
    255,
    192,
    0,
    11,
    8,
    0,
    8,
    0,
    12,
    1,
    1,
    17,
    0,
    255,
    218,
    0,
    8,
    1,
    1,
    0,
    0,
    63,
    0,
    41,
    255,
    217,
  ])
function store(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slicer-film-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return { s: new ReelStore(dir), dir }
}
test('Recording starts only with a bounded JPEG and has one active writer', (t) => {
  const { s } = store(t)
  assert.deepEqual(s.list().reels, [])
  assert.throws(() => s.start(options, new Uint8Array([0, 2])))
  assert.throws(() => s.start({ ...options, device: '..' }, image(1)))
  assert.throws(() => s.start({ ...options, interval: 0 }, image(1)))
  assert.throws(() => jpegSize(new Uint8Array(LIMITS.frame + 1)))
  const r = s.start(options, image(1))
  assert.deepEqual([r.width, r.height, r.count], [12, 8, 1])
  assert.throws(() => s.start(options, image(1)))
  assert.throws(() => s.remove(r.id))
  assert.throws(() => s.add('unknown', image(2)))
  const changed = image(3)
  changed[16] = 19
  assert.throws(() => s.add(r.id, changed))
  assert.equal(s.add(r.id, image(2), { layer: 5, percent: 13 }).count, 2)
  assert.equal(s.stop(r.id, 'finished').reason, 'finished')
  assert.equal(s.stop(r.id), false)
  assert.throws(() => s.add(r.id, image(3)))
  assert.equal(s.frame(r.id, 1).percent, 13)
  assert.deepEqual(s.frame(r.id, 1).data, image(2))
  assert.throws(() => s.frame(r.id, 2))
  assert.throws(() => s.frame('../index', 0))
  assert.throws(() => s.remove('../../../other'))
})
test('Recovery retains only complete frames, cannot append, and deletes both local files', (t) => {
  const { s, dir } = store(t)
  const r = s.start(options, image(0))
  s.add(r.id, image(1))
  fs.truncateSync(s.path(r.id, 'frames'), image(1).length + 2)
  const next = new ReelStore(dir)
  const recovered = next.list().reels[0]
  assert.equal(recovered.reason, 'interrupted')
  assert.equal(recovered.count, 1)
  assert.throws(() => next.add(r.id, image(3)))
  next.remove(r.id)
  assert.equal(next.list().used, 0)
  assert.deepEqual(fs.readdirSync(s.dir), [])
})
test('Trimmed JPEG archive contains only selected frames and relative timing', async (t) => {
  const { s, dir } = store(t)
  const r = s.start(options, image(1)),
    target = path.join(dir, 'saved.zip')
  for (let i = 2; i <= 5; i++) s.add(r.id, image(i), { layer: i })
  s.stop(r.id)
  await assert.rejects(s.archive(r.id, 3, 7, target))
  await s.archive(r.id, 1, 2, target)
  const data = unzipSync(fs.readFileSync(target))
  assert.deepEqual(Object.keys(data), ['0001.jpg', '0002.jpg', 'Bildfolge.csv'])
  assert.deepEqual(Buffer.from(data['0001.jpg']), image(2))
  const lines = Buffer.from(data['Bildfolge.csv']).toString('utf8').trim().split('\r\n')
  assert.equal(lines[1], '0001.jpg;0;2;')
  assert.ok(!lines.join().includes(device))
})
test('WebM cue points address every keyframe cluster, with bounded timing', () => {
  const frames = Array.from({ length: 200 }, (_, i) => ({
    key: i % 22 === 0,
    data: new Uint8Array(100 + i * 2),
  }))
  const v = Buffer.from(webm(frames, 182, 132, 12))
  assert.equal(v.readUInt32BE(), 0x1a45dfa3)
  assert.ok(v.includes('V_VP8'))
  const seg = v.indexOf(Buffer.from('18538067', 'hex')) + 4
  const start = seg + (Math.clz32(v[seg]) - 24) + 1
  let i = 0,
    keys = 0
  while ((i = v.indexOf(Buffer.from('f184', 'hex'), i + 1)) >= 0) {
    const pos = start + v.readUInt32BE(i + 2)
    assert.equal(v.readUInt32BE(pos), 0x1f43b675)
    keys++
  }
  assert.equal(keys, Math.ceil(frames.length / 22))
  assert.throws(() => webm(frames, 1, 0, 100))
  assert.throws(() => webm(frames.slice(1), 20, 20, 10))
})

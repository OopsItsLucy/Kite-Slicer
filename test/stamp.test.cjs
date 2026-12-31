'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { backend, asPoints } = require('../core/solid.mjs')
const {
  area,
  readFont,
  textArtwork,
  qrArtwork,
  sizedArtwork,
  cleanLoop,
  planarBounds,
  serialLabels,
  withCaption,
} = require('../core/artwork.mjs')
const { basis, localFrame, aroundZ, heightField } = require('../core/surface.mjs')
const { markSolid, designArt } = require('../core/stamp.mjs')
const { topology, facets, extent } = require('../core/inspect.mjs')
const bytes = (n) => fs.readFileSync(path.join(__dirname, '../assets/fonts', n))
const body = { w: 72, h: 28, dia: 4, t: 3, r: 5, holes: 'left' }
const jsonFont = JSON.parse(bytes('helvetiker_bold.typeface.json'))
function closed(parts) {
  for (const p of parts) {
    assert.ok(p instanceof Float32Array && p.length % 9 === 0)
    assert.ok(facets(p).volume > 0)
    const { open, nonmanifold, reverse } = topology(p)
    assert.deepEqual([open, nonmanifold, reverse], [0, 0, 0])
  }
}
const near = (x, y, t = 0.001) => assert.ok(Math.abs(x - y) < t, x + ' ≈ ' + y)
async function shape(method, ...args) {
  const m = await backend()
  const s = m.Manifold[method](...args)
  try {
    return asPoints(s)
  } finally {
    s.delete()
  }
}
test('Public fonts draw German labels and canonical equivalents with separate dots and counters', async () => {
  for (const id of ['regular', 'semibold', 'italic', 'extrabold']) {
    const font = await readFont(bytes('inter_' + id + '.ttf'))
    assert.ok(font.numGlyphs > 2000)
    const art = textArtwork(font, 'DÜSEN\nÖl ä ß Δ Кириллица')
    assert.deepEqual(art, textArtwork(font, 'DU\u0308SEN\r\nÖl ä ß Δ Кириллица'))
    assert.ok(art.box.h > 1.5)
    assert.ok(textArtwork(font, 'ÄÖÜ', { track: 0.2 }).box.w > textArtwork(font, 'ÄÖÜ').box.w + 0.35)
    assert.ok(textArtwork(font, 'B').loops.filter((p) => area(p) < 0).length === 2)
  }
  assert.equal(textArtwork(jsonFont, 'Ü').loops.length, textArtwork(jsonFont, 'U').loops.length + 2)
  assert.throws(() => textArtwork(jsonFont, '🌈'))
  assert.throws(() => textArtwork(jsonFont, '\n'.repeat(7) + 'X'))
  await assert.rejects(readFont(new Uint8Array(38)))
})
test('SVG outlines and mirrored artwork retain holes, scale and orientation', async () => {
  const outer = cleanLoop([
    [-2, -1],
    [-2, 1],
    [2, 1],
    [2, -1],
    [-2, -1],
  ])
  const hole = cleanLoop(
    [
      [-1, -0.5],
      [-1, 0.5],
      [1, 0.5],
      [1, -0.5],
    ],
    false
  )
  const design = await designArt({ kind: 'svg', loops: [outer, hole] })
  assert.equal(area(outer), 8)
  assert.equal(area(hole), -2)
  for (const mirror of [false, true]) {
    const art = sizedArtwork(design, 8, 2, mirror)
    near(art.height, 8)
    near(
      art.loops.map(area).reduce((a, b) => a + b),
      48
    )
    const res = await markSolid({
      base: body,
      art: design,
      opts: { mode: 'inlay', width: 8, stretch: 2, mirror },
    })
    closed(res.parts)
    near(res.detail.area, 48)
  }
  assert.throws(() =>
    planarBounds([
      [
        [-1, -1],
        [Infinity, 99],
      ],
    ])
  )
})
test('QR plaque has a four-module quiet zone and printable diagonal corners', async () => {
  const art = qrArtwork('Düsen Ø 0,40 mm', 'Q')
  assert.equal(art.box.w, art.count + 8)
  const width = art.count + 8
  const b = { ...body, w: width + 4, h: width + 4, holes: 'none', r: 1 }
  const res = await markSolid({ art, opts: { width, depth: 0.8, mode: 'inlay' }, base: b })
  closed(res.parts)
  assert.equal(res.parts.length, 2)
  near(res.detail.pitch, 1)
  near(res.detail.bodyVolume, res.detail.volume)
  await assert.rejects(markSolid({ base: b, art, opts: { width, dx: 3 } }), /Rand/)
  assert.throws(() => qrArtwork('abc', 'T'))
  assert.throws(() => qrArtwork('ö'.repeat(300)))
})
test('Series numbering and human-readable captions preserve the quiet zone of a spool code', async () => {
  assert.deepEqual(serialLabels('Düse {Nr}', 8, 3, 2), ['Düse 08', 'Düse 09', 'Düse 10'])
  assert.deepEqual(serialLabels('Bin', 0, 2, 3), ['Bin 000', 'Bin 001'])
  assert.throws(() => serialLabels('x\ny', 0, 2, 1))
  assert.throws(() => serialLabels('x', 1, 49, 1))
  const font = await readFont(bytes('inter_extrabold.ttf'))
  const qr = qrArtwork('slicer-spool:00b80c84-834d-48ef-b50a-9b26d68c8814')
  const art = withCaption(qr, font, 'PLA · 00B80C')
  assert.ok(art.box.h > art.box.w)
  const letters = art.loops.slice(qr.loops.length)
  assert.ok(planarBounds(letters).y1 < qr.box.y - qr.box.h / 2)
  const fitted = sizedArtwork(art, 43)
  near(fitted.quiet.size, 43)
  const res = await markSolid({
    base: { ...body, w: 55, h: 55, t: 2, dia: 4, r: 4 },
    art,
    opts: { mode: 'inlay', depth: 0.72, width: 43 },
  })
  closed(res.parts)
  near(res.detail.pitch, 43 / (qr.count + 8))
})
test('A planar inscription can be cut, merged or printed as a separate colour without double volumes', async () => {
  const source = await shape('cube', [80, 34, 4], true)
  const art = textArtwork(jsonFont, 'Slicer')
  const original = facets(source).volume
  for (const [mode, separate, count, delta] of [
    ['raise', false, 1, 1],
    ['raise', true, 2, 1],
    ['engrave', false, 1, -1],
    ['inlay', false, 2, 0],
  ]) {
    const res = await markSolid({
      source,
      art,
      place: { face: 'top' },
      opts: { depth: 0.7, width: 40, mode, separate },
    })
    closed(res.parts)
    assert.equal(res.parts.length, count)
    near(res.detail.ratio, 1)
    near(
      res.parts.reduce((n, p) => n + facets(p).volume, 0),
      original + delta * res.detail.area * 0.7,
      0.01
    )
  }
  for (const face of ['top', 'bottom', 'left', 'right', 'back', 'front']) {
    const { origin, n } = localFrame(source, face)
    const i = n.findIndex((x) => Math.abs(x) > 0.9)
    near(origin[i] * n[i], [40, 17, 2][i])
  }
  assert.throws(() => basis([1, 0, 0], [0, 0, 0]))
  await assert.rejects(markSolid({ source, art, place: { face: 'top' }, opts: { dx: 200 } }), /Kontakt/)
  await assert.rejects(
    markSolid({ source, art, place: { face: 'top' }, opts: { depth: 7, mode: 'engrave' } }),
    /Auflage|durchdringt/
  )
})
test('Round lettering follows a faceted 54 mm cylinder beyond 150 degrees', async () => {
  const source = await shape('cylinder', 42, 27, 27, 96, true)
  const art = textArtwork(jsonFont, 'Slicer')
  const f = aroundZ(source, localFrame(source, 'front'))
  near(f.radius, 27)
  const height = heightField(source, f, { x0: -42, y0: -10, x1: 42, y1: 10 })
  for (const x of [-40, -29, -14, 0, 10, 35, 40]) near(height(x, 0), 0, 0.017)
  const result = await markSolid({
    source,
    art,
    place: { face: 'front' },
    opts: { width: 82, shape: 'cylinder', mode: 'inlay', depth: 0.8 },
  })
  closed(result.parts)
  assert.ok(result.detail.relief < 0.02)
  near(result.detail.ratio, 1, 0.02)
  assert.throws(() => aroundZ(source, localFrame(source, 'top')))
  await assert.rejects(
    markSolid({ source, art, place: { face: 'front' }, opts: { width: 180, shape: 'cylinder' } }),
    /Rückseite/
  )
})
test('Surface mapping respects a curved model and aborts when individual letters miss the surface', async () => {
  const source = await shape('sphere', 34, 84)
  const art = textArtwork(jsonFont, 'Slicer')
  const mapped = await markSolid({
    source,
    art,
    place: { face: 'front' },
    opts: { width: 34, depth: 0.8, mode: 'inlay', shape: 'skin' },
  })
  closed(mapped.parts)
  assert.ok(mapped.detail.relief > 3.5)
  assert.ok(extent(mapped.parts[1]).d > 3.4)
  await assert.rejects(
    markSolid({ source, art, place: { face: 'front' }, opts: { width: 90, shape: 'skin' } }),
    /hinaus/
  )
})

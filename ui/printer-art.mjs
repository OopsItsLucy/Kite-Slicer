import {lx} from './language.mjs'
// Original silhouettes for catalogue entries without an installed photo.
// The renderer never infers printer capability from the picture.
const openFrames = {
  'Anycubic Kobra Go': { post: 8, beam: 7, cap: 5, spool: true, blue: true },
  'Anycubic Kobra 4': { post: 13, beam: 13, cap: 11, spool: false, blue: false },
  'Anycubic i3 Mega': { post: 12, beam: 15, cap: 10, blue: true, integrated: true },
  'Anycubic Mega X': { post: 10, beam: 10, cap: 9, blue: true, integrated: true },
  'Anycubic Mega Pro': { post: 12, beam: 14, cap: 10, blue: true, integrated: true, red: true },
  'Anycubic Mega SE': { post: 8, beam: 9, cap: 5, blue: true, spool: true },
  'Anycubic Mega Zero': { post: 7, beam: 8, cap: 4, blue: true, spool: true },
  'Anycubic Mega Zero 2.0': { post: 8, beam: 8, cap: 5, blue: true, spool: true },
}
const wrap = (body, viewBox = '0 0 174 180') =>
  '<svg class="printer-art" width="100%" height="100%" viewBox="' +
  viewBox +
  ('" role="img" aria-label="'+lx('Schematische Druckeransicht')+'"><title>'+lx('Schematische Darstellung')+'</title>') +
  body +
  '</svg>'

function delta(plus) {
  let body = '<ellipse cx="88" cy="158" rx="66" ry="12" fill="#0002"/>'
  const polygon = (points, fill) => '<polygon points="' + points + '" fill="' + fill + '"/>'
  const beam = (x1, y1, x2, y2, stroke, w) =>
    '<path d="M' +
    x1 +
    ' ' +
    y1 +
    'L' +
    x2 +
    ' ' +
    y2 +
    '" stroke="' +
    stroke +
    '" stroke-width="' +
    w +
    '" fill="none" stroke-linecap="round"/>'
  const blue = plus ? '#239bc2' : '#697c91'
  const tower = (x, top, end) =>
    beam(x, top, x, end, '#202935', 10) +
    beam(x - 2, top, x - 2, end, '#687686', 3) +
    beam(x + 1, top, x + 1, end, '#0e151d', 1.8)
  const rod = (x, y, j, k) => beam(x, y, j, k, '#273749', 3.3) + beam(x, y, j, k, '#98aabb', 1.1)
  body += tower(96, 13, 121)
  body +=
    polygon('18,141 95,104 157,142 154,157 23,158', '#212c39') +
    polygon('20,141 95,104 156,142 132,154 50,154', '#495663')
  body +=
    '<ellipse cx="88" cy="137" rx="50" ry="17" fill="#111e2a"/><ellipse cx="88" cy="133" rx="50" ry="16.5" fill="#9ea8b1" stroke="#313e4c" stroke-width="2"/><ellipse cx="88" cy="133" rx="45" ry="14" fill="#6a7988" stroke="#d1dce3" stroke-width=".7"/>'
  body += rod(92, 54, 83, 98) + rod(100, 54, 96, 98)
  for (const x of [25, 149]) {
    body += tower(x, 29, 149)
    body +=
      '<rect x="' +
      (x - 8) +
      '" y="46" width="16" height="24" rx="3" fill="' +
      blue +
      '"/><rect x="' +
      (x - 8) +
      '" y="138" width="16" height="20" rx="3" fill="#2c3742"/>'
    for (const d of [-3, 4]) body += rod(x + d, 63, (x < 80 ? 77 : 99) + d, 99)
  }
  body += polygon('73,97 88,92 104,98 101,106 77,106', '#262e38') + polygon('83,105 94,105 89,113', '#d29e4a')
  body +=
    '<rect x="79" y="85" width="19" height="18" rx="3" fill="' +
    blue +
    '"/><circle cx="89" cy="94" r="6" fill="#111d2a"/><path d="M89 85Q111 33 83 21" stroke="#92afbd" stroke-width="3" fill="none"/>'
  body +=
    polygon('18,25 95,5 157,25 157,34 18,34', '#263443') +
    polygon('18,25 95,5 157,25 145,29 32,29', '#697884') +
    polygon('46,23 95,10 133,23', '#192333')
  body +=
    '<rect x="67" y="151" width="42" height="14" rx="3" fill="#23303e"/><rect x="70" y="154" width="27" height="8" fill="#6faed9"/><circle cx="103" cy="158" r="3" fill="#8397a8"/>'
  return wrap(body)
}
function chamber(tall) {
  const accent = tall ? '#6ac0d3' : '#4c94c9'
  const body =
    '<ellipse cx="87" cy="160" rx="73" ry="13" fill="#0002"/>' +
    '<path d="M15 27L62 8L159 17L122 39Z" fill="#747f8d"/><path d="M26 26L64 13L145 20L116 34Z" fill="#212b36"/>' +
    '<path d="M15 27L122 39L122 168L15 152Z" fill="#364350"/><path d="M122 39L159 17V146L122 168Z" fill="#212c39"/>' +
    '<path d="M128 46L152 31V136L128 151Z" fill="#495969"/><path d="M132 50L148 40V131L132 141Z" fill="#273340"/>' +
    '<g transform="matrix(1 .13 0 1 22 36)"><rect width="93" height="102" rx="3" fill="#111c29"/>' +
    '<rect x="8" y="6" width="77" height="88" rx="4" fill="#263544"/><path d="M15 11V90M78 11V90" stroke="#778495" stroke-width="3"/>' +
    '<path d="M5 24H88" stroke="#70808e" stroke-width="6"/><path d="M6 22H88" stroke="#a8b7c2" stroke-width="1"/>' +
    '<rect x="36" y="15" width="22" height="23" rx="2" fill="#101c27"/><rect x="38" y="22" width="18" height="6" fill="' +
    accent +
    '"/>' +
    '<path d="M44 38H51L47 44Z" fill="#cfaa6b"/><path d="M8 80L20 67H83L75 80Z" fill="#84909b"/><path d="M8 80H75V84H8Z" fill="#4a5864"/>' +
    '<path d="M0 5H90V94L50 97Z" fill="#afdef01a"/><path d="M4 13L39 98H29L4 36Z" fill="#bfebff16"/>' +
    '<rect x="82" y="41" width="6" height="20" rx="2" fill="#121924" stroke="#64758a"/>' +
    '<rect x="53" y="105" width="36" height="9" rx="1" fill="#172333"/><rect x="56" y="107" width="24" height="5" fill="' +
    accent +
    '"/><circle cx="84" cy="109.5" r="2" fill="#8294a8"/>' +
    (tall
      ? '<path d="M46 1V101" stroke="#566579" stroke-width="2"/><path d="M2 106H42M2 111H42" stroke="#87a2b3" stroke-width="1.5"/>'
      : '') +
    '</g>'
  return wrap(body)
}
export function printerArt(e) {
  const model = e?.model || ''
  if (model === 'Anycubic 4Max' || model === 'Goofoo Velo+ Tool')
    return chamber(model === 'Goofoo Velo+ Tool')
  if (model === 'Anycubic Kossel Linear Plus' || model === 'Anycubic Kossel Pulley (Linear)')
    return delta(model.endsWith('Plus'))
  const d9 = /^Wanhao D9-(?:300|400|500) MK[123](?: BLTouch kit)?$/.test(model)
  const p = d9
    ? { post: 8, beam: 9, cap: 10, integrated: true, blue: true, d9: true }
    : Object.hasOwn(openFrames, model) && openFrames[model]
  if (!p) return ''
  const point = ([x, y, z]) =>
    (33 + x * 0.94 - y * 0.49).toFixed(1) + ',' + (119 + x * 0.16 + y * 0.27 - z * 0.92).toFixed(1)
  const face = (pts, c) => '<polygon points="' + pts.map(point).join(' ') + '" fill="' + c + '"/>'
  const line = (pts, c, w = 1) =>
    '<polyline points="' +
    pts.map(point).join(' ') +
    '" fill="none" stroke="' +
    c +
    '" stroke-width="' +
    w +
    '" stroke-linecap="round"/>'
  const dark = ['#313b47', '#202830', '#535f6a'],
    mid = ['#54616e', '#34404e', '#818d95'],
    light = ['#e0e3e7', '#adb6bf', '#fcfcff'],
    blue = ['#3998d3', '#2667a1', '#84cced']
  const rail = p.blue ? dark : light,
    head = p.red ? ['#bd4847', '#842320', '#e06959'] : p.d9 ? mid : p.blue ? blue : dark
  function box(x, y, z, w, d, t, c = dark) {
    let a = [x, y + d, z],
      b = [x + w, y + d, z],
      k = [x + w, y, z],
      i = [x, y, z + t],
      j = [x + w, y, z + t],
      l = [x, y + d, z + t],
      m = [x + w, y + d, z + t]
    return face([a, b, m, l], c[0]) + face([b, k, j, m], c[1]) + face([i, j, m, l], c[2])
  }
  let body = ''
  for (let x of [6, 91]) for (let y of [2, 76]) body += box(x, y, 0, 9, 10, 5)
  body += box(3, 0, 5, 101, 88, p.cap + 3, rail)
  if (!p.spool) body += box(5, 87, 10, 98, 2, 4, mid)
  else body += box(15, 86, 6, 54, 4, 10) + box(6, 0, 12, 95, 84, 6)
  body += box(37, 0, 16, 31, 93, 4) + box(18, 10, 20, 73, 78, 3, mid)
  body += box(14, 7, 23, 82, 84, 2, ['#6d7476', '#495059', p.blue ? '#767b81' : '#a59780'])
  for (let i = 1; i < 8; i++) {
    body += line(
      [
        [14 + i * 10, 8, 25],
        [14 + i * 10, 90, 25],
      ],
      '#ffffff4a',
      0.4
    )
    body += line(
      [
        [15, 8 + i * 10, 25],
        [95, 8 + i * 10, 25],
      ],
      '#ffffff4a',
      0.4
    )
  }
  const top = p.spool ? 105 : p.d9 ? 125 : 118
  for (let x of [0, 108 - p.post]) {
    body += box(x, 31, 12, p.post, 13, top - 12, rail) + box(x + 2, 44, 21, p.post - 4, 1, top - 24, mid)
    if (p.spool) body += box(x + 2, 44, 21, 2, 1.3, top - 24)
  }
  body += box(0, 31, top, p.spool ? 108 : 110, 13, p.beam, rail)
  if (p.spool) {
    body += box(32, 34, top + p.beam, 5, 6, 21)
    body += box(34, 34, top + 22, 29, 6, 6, mid)
    body += box(44, 23, top + 14, 19, 27, 22, blue)
    for (let x of [41, 61]) body += box(x, 20, top + 10, 3, 33, 30, dark)
  }
  body +=
    '<path d="' +
    (p.spool ? 'M64,7 Q132,25 77,68' : 'M118,80 C140,6 51,9 71,61') +
    '" stroke="#8e99a5" stroke-width="2.6" fill="none"/>'
  body += box(-3, 44, 72, 115, 8, p.beam, rail) + box(-2, 52, 75, 113, 2, 3, mid)
  body += box(48, 49, 61, 24, 16, 24, head) + box(50, 65, 63, 20, 1, 19)
  body += box(56, 54, 56, 8, 7, 5, mid)
  const centre = point([60, 67, 73])
  body +=
    '<g transform="translate(' +
    centre +
    ')"><circle r="7" fill="#121a27"/><circle r="5.6" fill="none" stroke="#718094" stroke-width=".8"/><circle r="2" fill="#6a7584"/></g>'
  if (p.integrated) {
    body += box(3, 87, 5, 101, 5, 17) + box(34, 91, 9, 38, 2, 11, mid) + box(37, 93, 10, 31, 1, 7, blue)
    if (p.d9)
      for (let x of [4, 103])
        body += line(
          [
            [x, 33, top - 5],
            [x, 85, 19],
          ],
          '#6d7f8e',
          2.45
        )
  } else {
    body += box(104, 65, 8, 27, 19, 8, mid) + box(104, 66, 15, 27, 18, 3) + box(107, 68, 18, 21, 14, 1, blue)
    body +=
      line(
        [
          [110, 71, 19],
          [121, 71, 19],
        ],
        '#fff',
        1.1
      ) +
      line(
        [
          [110, 75, 19],
          [117, 75, 19],
        ],
        '#fff',
        1.1
      )
  }
  return wrap('<ellipse cx="70" cy="141" rx="66" ry="15" fill="#0002"/>' + body, '-14 -12 173 181')
}

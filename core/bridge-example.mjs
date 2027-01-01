// Three closed solids with intentionally different ceilings. The underside
// opening, roof and supports have identical dimensions for every angle.
import { backend, asPoints } from './solid.mjs'
export const bridgeExamples = {
  corner: 'Winkelkanal',
  cross: 'Kreuzkanal',
  windows: 'Drei Fenster',
}
const patterns = {
  corner: [
    [-17, 0, 13, 35],
    [0, -10, 48, 13],
  ],
  cross: [
    [0, 0, 48, 11],
    [0, 0, 13, 35],
  ],
  windows: [
    [-18, 0, 9, 36],
    [7, 10, 31, 9],
    [7, -9, 31, 10],
  ],
}
export const sampleSettings = () => ({
  bridge_angle: '0',
  enable_support: '0',
  make_overhang_printable: '0',
  spiral_mode: '0',
  raft_layers: '0',
  print_sequence: 'by layer',
})
export async function bridgeExample(kind) {
  if (!Object.hasOwn(patterns, kind)) throw Error('Unbekannte Brückenprobe.')
  const { Manifold: M } = await backend()
  const list = [],
    use = (o) => (list.push(o), o)
  const box = (x, y, w, d, b = -1, t = 4) =>
    use(use(M.cube([w, d, t - b])).translate([x - w / 2, y - d / 2, b]))
  try {
    const cavities = use(M.union(patterns[kind].map((r) => box(...r))))
    const cut = use(box(0, 0, 55, 42, 0, 5.4).subtract(cavities))
    return asPoints(cut)
  } finally {
    for (const t of list.reverse()) t.delete()
  }
}
export const pairName = 'Zwei Winkelkanäle'
export async function bridgePair(cx, cy) {
  const source = await bridgeExample('corner')
  return [false, true].map((rotated) => ({
    name: rotated ? 'Kanal B · 90°' : 'Kanal A · 0°',
    slot: 1,
    points: source.map((v, i, p) =>
      i % 3 === 2 ? v : i % 3 === 0 ? cx + (rotated ? 40 - p[i + 1] : v - 40) : cy + (rotated ? p[i - 1] : v)
    ),
  }))
}

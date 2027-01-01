// A catalogue match is a rough size check. The slicing comparison still
// has to check the real bed outline, model geometry and travel exclusions.
export const foldPrinter = (value) =>
  String(value ?? '')
    .toLowerCase()
    .replaceAll('ß', 'ss')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^a-z0-9\p{L}\p{N}]+/gu, '')
export const kobraTwo = (entry) => entry?.v === 'Anycubic' && /^Anycubic Kobra 2 (Pro|Plus|Max)$/.test(entry.model)
export function printerQuery(input) {
  const simple = (s) => s.replace(/([aou])e/g, '$1')
  const text = String(input ?? '')
    .slice(0, 160)
    .replace(/\bcobra(?=[\s-]*(?:\d|pro[\s-]*\d|s1|x))/ig, 'Kobra')
    .trim()
  const full = foldPrinter(text),
    tokens = text
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .split(/[^\p{L}\p{N}]+/gu)
      .filter(Boolean)
      .map(foldPrinter)
  return (values, system) => {
    if (!full) return true
    const model = values.filter((x) => x != null).join(' ')
    const equipment = foldPrinter(system)
    const significant =
      equipment && tokens.some((t) => t.length >= 2 && equipment.startsWith(t) && !/^\d+$/.test(t))
    const raw = significant ? model + ' ' + system : model
    if (foldPrinter(raw).includes(full) || equipment.includes(full)) return true
    const body = /\b\d+[.,]\d+/.test(text) ? raw : raw.replace(/\b\d+\.\d+\s*(mm\s*)?nozzle/gi, '')
    const match = foldPrinter(body)
    const alt = simple(match)
    if (full.length > 2 && alt.includes(simple(full))) return true
    if (tokens.length < 2) return false
    let digits
    return tokens.every((token) => {
      if (/^\d+$/.test(token)) {
        digits ??= body.match(/\d+/g) || []
        return digits.includes(token)
      }
      return match.includes(token) || (token.length > 2 && alt.includes(simple(token)))
    })
  }
}
export function envelope(entry) {
  const custom = entry.custom?.setup?.machine?.size
  const width = +(custom?.width ?? entry.W),
    depth = +(custom?.depth ?? entry.D),
    height = +(custom?.height ?? entry.H)
  const circle = custom ? custom.kind === 'circle' : entry.circle === true
  return { width, depth, height, circle }
}
export function finderSize(entry, box, rotate = true) {
  const { width: w, depth: d, height: h, circle } = envelope(entry)
  const { width: x = 0, depth: y = 0, height: z = 0 } = box || {}
  if (
    ![x, y, z].every((t) => Number.isFinite(t) && t >= 0) ||
    ![w, d, h].every((t) => Number.isFinite(t) && t > 0)
  )
    return false
  if (z > h + 0.001) return false
  if (circle) return Math.hypot(x, y) <= Math.min(w, d) + 0.001
  return (x <= w + 0.001 && y <= d + 0.001) || (rotate && y <= w + 0.001 && x <= d + 0.001)
}
export function matchPrinter(e, params) {
  const { diameter, vendor, slots, shape, onlyPassed, system, box, rotate } = params
  if ((vendor && e.v !== vendor) || (diameter && !(e.nozzles || [e.nozzle]).includes(diameter))) return false
  if ((slots && e.cap < slots) || (system && e.system !== system)) return false
  if (onlyPassed && (!e.passed || e.block || e.personal || e.custom)) return false
  const { circle } = envelope(e)
  if ((shape === 'round' && !circle) || (shape === 'flat' && circle)) return false
  return !box || finderSize(e, box, rotate)
}
export function printerVolume(e) {
  const { width, depth, height, circle } = envelope(e)
  return circle ? (Math.PI / 4) * Math.min(width, depth) ** 2 * height : width * depth * height
}
export function orderPrinterRows(groups, mode) {
  if (!mode) return groups
  const rows = [...groups]
  if (mode === 'name') {
    const collator = new Intl.Collator('de', { numeric: true, sensitivity: 'base' })
    rows.sort(([a], [b]) => collator.compare(a.custom?.name || a.series, b.custom?.name || b.series))
  } else if (mode === 'largest' || mode === 'smallest')
    rows.sort(([a], [b]) => (printerVolume(a) - printerVolume(b)) * (mode === 'largest' ? -1 : 1))
  else if (mode === 'slots') rows.sort(([a], [b]) => b.cap - a.cap)
  else return rows
  return rows.sort(([a], [b]) => Number(!!a.block) - Number(!!b.block))
}

import { testCube, checkCube } from './machine.mjs'

// Two fixed public machines exercise the two separate native backends. Do not
// copy the active project, printer, network configuration or user materials.
export const cases = Object.freeze(
  [
    { key: 'cp', name: 'Creality K1', id: 'Creality/Creality K1 0.4 nozzle' },
    { key: 'orca', name: 'Anycubic Kobra 2 Pro', id: 'Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle' },
  ].map(Object.freeze)
)

export const outcomes = Object.freeze({
  waiting: 'Bereit',
  running: 'Testkörper wird berechnet …',
  ok: 'Druckbahnen geprüft',
  cancelled: 'Abgebrochen',
  binary: 'Rechenmodul fehlt. Prüfe, ob der Programmordner vollständig ist.',
  profile: 'Die eingebaute Vorlage lässt sich nicht laden. Prüfe das Profilpaket.',
  start: 'Das Modul ließ sich nicht starten. Prüfe Installation und Systemanforderungen.',
  slice: 'Der Probeschnitt ist fehlgeschlagen. Prüfe das Paket und den freien Speicherplatz.',
  bounds: 'Die erzeugten Druckbahnen entsprechen nicht dem Testkörper.',
  values: 'Der Probeschnitt hat unvollständige Schicht- oder Verbrauchswerte geliefert.',
})

export function resultFor(entry, cube, stats) {
  if (
    !stats ||
    !Number.isInteger(stats.layerCount) ||
    stats.layerCount < 1 ||
    !Number.isFinite(stats.total) ||
    !Number.isFinite(stats.printed) ||
    stats.total <= 0 ||
    stats.printed <= 0
  )
    return { state: 'values' }
  if (
    !Array.isArray(stats.wallBounds) ||
    stats.wallBounds.length !== 6 ||
    !stats.wallBounds.every(Number.isFinite)
  )
    return { state: 'bounds' }
  try {
    const result = checkCube(entry, cube, stats)
    if (!Number.isFinite(result.error)) return { state: 'bounds' }
    return { state: 'ok', layers: result.layers, grams: result.grams, error: result.error }
  } catch {
    return { state: 'bounds' }
  }
}

export async function tryCase(item, { ready, meta, estimate, stopped = () => false }) {
  if (stopped()) return { state: 'cancelled' }
  if (!ready?.[item.key]) return { state: 'binary' }
  let entry, cube, job
  try {
    entry = await meta(item.id)
    if (stopped()) return { state: 'cancelled' }
    if (
      entry.id !== item.id ||
      entry.engine !== item.key ||
      entry.personal ||
      entry.block ||
      !entry.proc ||
      !entry.fil
    )
      throw Error()
    cube = testCube(entry)
    job = {
      id: entry.id,
      bed: entry.bed,
      process: entry.proc,
      tools: [{ color: '#51CDA9', material: entry.fil, overrides: {} }],
      models: [cube.model],
      settings: {},
      machine: {},
    }
  } catch {
    return { state: stopped() ? 'cancelled' : 'profile' }
  }
  try {
    const { stats } = await estimate(job)
    return stopped() ? { state: 'cancelled' } : resultFor(entry, cube, stats)
  } catch (e) {
    if (stopped() || /Abgebrochen/.test(e?.message)) return { state: 'cancelled' }
    return {
      state: /ENOENT|EPERM|EACCES|EFTYPE|ENOEXEC|spawn|not found|bad CPU type/i.test(e?.message)
        ? 'start'
        : 'slice',
    }
  }
}

export function systemLabel(host) {
  const os = { win32: 'Windows', darwin: 'macOS', linux: 'Linux' }[host?.os]
  return (
    (typeof os === 'string' ? os : 'Desktop') + (['arm64', 'x64'].includes(host?.arch) ? ' ' + host.arch : '')
  )
}

// Restrict every field in the copyable report to public identifiers,
// controlled status codes and numeric measurements. No native error text.
export function checkReport({ version, host }, results) {
  const v = /^\d+\.\d+\.\d+(?:-preview\.\d+)?$/.test(version) ? version : '?'
  const lines = ['Kite Slicer ' + v + ' / ' + systemLabel(host)]
  for (const item of cases) {
    const row = results[item.key] || {}
    const state = Object.hasOwn(outcomes, row.state) && typeof row.state === 'string' ? row.state : 'unknown'
    const extra =
      state === 'ok' && [row.layers, row.grams, row.error].every(Number.isFinite)
        ? ' / ' + row.layers + ' layers / ' + row.grams.toFixed(3) + ' g / ' + row.error.toFixed(3) + ' mm XY'
        : ''
    lines.push(item.name + ' 0.4 mm / ' + state + extra)
  }
  return lines.join('\n')
}

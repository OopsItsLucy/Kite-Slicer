import { findLedges } from '../core/ledge-detection.mjs'
import { makeLedges, ledgeExample, suggestedRamp } from '../core/ledges.mjs'

// Keep the selected mesh in one worker. Coalesce successive slider changes.
let original,
  detected,
  busy = false,
  next
async function evaluate({ id, sample, points, selection, settings }) {
  const initial = !!(sample || points)
  if (initial) {
    original = sample ? await ledgeExample(sample) : points
    detected = findLedges(original)
    if (detected.items.length > 180)
      throw Error('Zu viele Unterseiten. Bitte einen Teil des Modells auswählen.')
    const items = detected.items.map(({ outer, support, ...rest }) => rest)
    const chosen = items.slice(0, 12)
    settings.angle = suggestedRamp(chosen, settings.layer, settings.line, detected.box.minZ)
    postMessage({ id, items, skipped: detected.skipped, source: original, angle: settings.angle })
    selection = chosen.map((i) => i.id)
  }
  if (!detected || !original) throw Error('Modell neu auswählen.')
  const modes = ['full']
  if (selection.length && selection.every((n) => detected.items.find((t) => t.id === n)?.ribs))
    modes.push('ribs')
  const results = {},
    transfers = []
  for (const mode of modes) {
    if (next) return
    try {
      const r = await makeLedges(original, { ...settings, mode }, selection, detected)
      results[mode] = r
      transfers.push(r.points.buffer, r.addition.buffer)
    } catch (e) {
      results[mode] = { error: e.message }
    }
  }
  postMessage({ id, results }, transfers)
}
async function run() {
  if (busy) return
  busy = true
  while (next) {
    const task = next
    next = null
    try {
      await evaluate(task)
    } catch (e) {
      postMessage({ id: task.id, error: e.message })
    }
  }
  busy = false
}
self.onmessage = ({ data }) => {
  next = data
  run()
}

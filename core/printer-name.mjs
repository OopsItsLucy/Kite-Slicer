// An application label is independent of the public profile identifier,
// printer firmware, tool calibration, network address and saved projects.
export function printerName(value) {
  if (typeof value !== 'string') throw Error('Bitte einen Druckernamen eingeben.')
  if (/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(value))
    throw Error('Unzulässiges Steuerzeichen im Druckernamen.')
  const name = value.normalize('NFC').trim().replace(/\s+/g, ' ')
  if (!name) throw Error('Bitte einen Druckernamen eingeben.')
  if (name.length > 60) throw Error('Bitte höchstens 60 Zeichen verwenden.')
  return name
}
export function labelKey(id, variant) {
  return variant ? 'variant/' + variant : 'machine/' + id
}
export function localLabel(names, id, variant) {
  const key = labelKey(id, variant)
  if (!names || !Object.hasOwn(names, key)) return ''
  try {
    return printerName(names[key])
  } catch {
    return ''
  }
}
export function setLocalLabel(names, id, variant, value) {
  const key = labelKey(id, variant)
  const pairs =
    Array.isArray(names) || !names || typeof names !== 'object'
      ? []
      : Object.entries(names).filter(
          ([k, v]) => k !== key && /^(variant|machine)\//.test(k) && typeof v === 'string' && v.length <= 60
        )
  if (value !== null) pairs.push([key, printerName(value)])
  return Object.fromEntries(pairs)
}
export function modelLabel(e) {
  return String(e?.model || e?.series || 'Drucker').replace('Bambu Lab Bambu Lab ', 'Bambu Lab ')
}
export function deviceForLabel(devices, id, variant, selected) {
  const matches = devices.filter((d) => d.profile === id && (d.variant || '') === (variant || ''))
  return (
    matches.find((d) => selected && d.id === selected) || matches.find((d) => d.status?.online) || matches[0]
  )
}

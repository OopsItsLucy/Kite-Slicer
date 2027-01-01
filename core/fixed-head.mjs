// A single material can drive the right physical hotend. Filament arrays are
// indexed by the loaded spools. The tool selector in G-code stays physical.
export function fixedHead(machine) {
  const v = /^Raise3D Pro3(?: Plus)? 0\.4 nozzle \((Right|Left)\)$/.exec(machine)
  return v ? Number(v[1] === 'Right') : null
}

export function onlyHead(code, side) {
  let selected = false
  for (const [, tool] of code.matchAll(/^[ \t]*(?:N\d+[ \t]*)?T[ \t]*([+-]?\d+)\b/gim)) {
    if (Number(tool) !== side) return false
    selected = true
  }
  return selected
}

export function fixedIssue(code, machine, slots = 1) {
  const side = fixedHead(machine)
  if (side == null) return ''
  const mismatch =
    'Einzelkopfprofil T' +
    side +
    ' und Druckdatei passen nicht zusammen. Bitte mit einem Filament neu slicen.'
  if (slots !== 1) return mismatch
  const expected = new Map([
    ['printer_settings_id', machine],
    ['filament_map_mode', 'Manual'],
    ['filament_map', String(side + 1)],
    ['filament_self_index', '1'],
  ])
  for (const [, k, v] of code.matchAll(
    /^;[ \t]*(printer_settings_id|filament_map_mode|filament_map|filament_self_index)[ \t]*=[ \t]*([^\r\n]*)/gim
  )) {
    if (expected.get(k.toLowerCase()) !== v.trim()) return mismatch
    expected.delete(k.toLowerCase())
  }
  if (expected.size || !onlyHead(code, side)) return mismatch
  for (const [, args] of code.matchAll(/^[ \t]*(?:N\d+[ \t]*)?M10[49](?!\d)([^;\r\n]*)/gim)) {
    for (const [, tool] of args.matchAll(/T[ \t]*([+-]?\d+)/gi)) {
      if (+tool === side) continue
      const setpoints = [...args.matchAll(/[SR][ \t]*([-+]?(?:\d*\.?\d+))/gi)]
      if (!setpoints.length || setpoints.some(([, v]) => Number(v) !== 0)) return mismatch
    }
  }
  return ''
}

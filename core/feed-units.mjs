// Only explicit stock profiles with checked feed units. Generic machines
// keep their user-selected diameters.
export function isPellet(machine) {
  return machine === 'Ginger G1 1.2 nozzle'
}
export function pelletProfile(profile) {
  return isPellet(profile) || profile === 'Ginger Additive/Ginger G1 1.2 nozzle'
}
export function feedDiameter(machine) {
  if (isPellet(machine)) return 1.12838
  if (/^iQ TiQ[28] (?:0\.25|0\.4|0\.6|0\.8) Nozzle$/.test(machine)) return 1.75
  return null
}
export function checkFeedUnits(code, machine, n) {
  const expected = feedDiameter(machine)
  if (expected == null) return ''
  const rows = [...code.matchAll(/^;[ \t]*filament_diameter[ \t]*=[ \t]*([^\r\n]*)/gim)]
  const sizes = rows[0]?.[1].split(/[;,]/).map(Number) || []
  if (
    rows.length === 1 &&
    sizes.length === n &&
    sizes.every((v) => Number.isFinite(v) && Math.abs(v - expected) < 1e-6)
  )
    return ''
  return isPellet(machine)
    ? 'Das Granulatprofil braucht eine volumetrische Extrusion. Bitte neu slicen.'
    : 'Dieses TiQ-Profil benötigt 1,75 mm Filament. Bitte die Datei neu slicen.'
}

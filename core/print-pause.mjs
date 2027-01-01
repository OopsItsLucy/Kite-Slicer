// Recognise a stock profile's pause request without executing macros or
// inferring a firmware dialect from a filename or an external G-code file.
const standard = /^(?:PAUSE|M0|M1|M25|M600|M601)$/
export function pausePolicy(e, machine) {
  const rows = String(machine?.machine_pause_gcode || '')
    .split(/\r\n?|\n/)
    .map((s) =>
      s
        .split(';')[0]
        .trim()
        .toUpperCase()
        .replace(/[ \t]+/g, ' ')
    )
    .filter(Boolean)
  if (!rows.length)
    return { issue: 'Das Profil enthält keinen Pausenbefehl. Der Wechselplan ist nur eine Schätzung.' }
  const [command, ...extra] = rows
  const unknown = {
    issue:
      'Die vorgesehene Pause lässt sich mit diesem Profil nicht eindeutig nachweisen. Nur der Plan ist verfügbar.',
  }
  if (extra.length && !(command === 'M25' && extra.every((s) => s === 'G4 P10'))) return unknown
  if (command === 'M600' && e.feeder)
    return {
      issue:
        'Die Prüfung für ' +
        (e.system || 'den Farbwechsler') +
        ' schließt manuelle M600-Wechsel aus. Die Rollen lassen sich nur einplanen.',
    }
  if (command === 'M226') {
    if (e.firmware !== 'reprapfirmware') return unknown
  } else if (command === 'M2000') {
    if (e.v !== 'Raise3D') return unknown
  } else if (command === 'M400 U1') {
    if (e.v !== 'BBL')
      return {
        issue: 'M400 U1 ist hier keine eindeutig belegte Druckpause. Bitte nur mit dem Plan arbeiten.',
      }
  } else if (!standard.test(command)) return unknown
  return { command }
}
export function acceptsPause(policy, command) {
  if (policy)
    return (
      !policy.issue &&
      policy.command === command &&
      (standard.test(command) || ['M400 U1', 'M226', 'M2000'].includes(command))
    )
  return standard.test(command) || command === 'M400 U1'
}
// M226 can also mean waiting for a pin on Marlin. A RaiseTouch pause
// must never be assumed outside its profile either.
export function readPause(line, policy) {
  if ((line[0] === 'M' || line[0] === 'm') && policy?.command) {
    if (policy.command === 'M226' && /^M226$/i.test(line)) return 'M226'
    if (policy.command === 'M2000' && /^M2000$/i.test(line)) return 'M2000'
  }
  const m = line.match(/^(?:PAUSE\b|M0\b|M1\b|M25\b|M600\b|M601\b|M400\s+U1(?:\s|$))/i)
  if (!m) return ''
  const command = m[0].trim().toUpperCase().replace(/\s+/g, ' ')
  if (command === 'M400 U1' && policy && policy.command !== command) return ''
  return command
}

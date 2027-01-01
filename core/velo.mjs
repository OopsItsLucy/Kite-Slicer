// The supplied dual profile primes both nozzles, even if a single slot
// was requested. Handle that exact template before the native export.
const profile = 'Goofoo Velo+ Tool 0.4'
const trim = (line) =>
  line
    .split(';', 1)[0]
    .trim()
    .replace(/[ \t]+/g, ' ')
const fail = 'Die Startsequenz für den Velo+ Tool lässt sich nicht eindeutig zuordnen.'
export function prepareVelo(machine, a, n) {
  if (machine !== profile) return
  const lines = String(a.machine_start_gcode || '')
    .trim()
    .split(/\r?\n/)
  const ops = lines.map(trim)
  const pivot = ops.indexOf('G1 Z20 F240')
  const select = ops.indexOf('G1 X2 Y10 F3000')
  const ending = String(a.machine_end_gcode || '')
  const change = String(a.change_filament_gcode || '')
    .split(/\r?\n/)
    .map((x) => trim(x.replace(/^；/, ';')))
    .filter(Boolean)
  if (
    ![1, 2].includes(n) ||
    select <= 0 ||
    ops[select - 1] !== 'G1 Z50 F240' ||
    pivot < select + 1 ||
    ops[pivot + 2] !== 'T1' ||
    ops.filter((l) => /^T\d/.test(l)).join(',') !== 'T1' ||
    change.join(',') !== 'T[next_extruder]' ||
    !/^M104 S0[ \t]*;/m.test(ending) ||
    ops.filter((l) => /^M109 /.test(l)).length !== 2
  )
    throw Error(fail)

  const start = n === 2 ? lines : lines.filter((_, index) => index < pivot && !/\bT1\b/.test(ops[index]))
  const index = start.findIndex((l) => trim(l) === ops[select])
  if (index < 0) throw Error(fail)
  start.splice(index, 0, 'T0')
  // Resolve the initial temperature for the nozzle being primed, even
  // when the first printable object uses the other nozzle.
  a.machine_start_gcode = start
    .map((line) => {
      if (!trim(line).includes('[nozzle_temperature_initial_layer]')) return line
      const head = trim(line).match(/\bT([01])$/)?.[1]
      if (head == null || Number(head) >= n) throw Error(fail)
      return line.replace(
        '[nozzle_temperature_initial_layer]',
        '{nozzle_temperature_initial_layer[' + head + ']}'
      )
    })
    .join('\n')
  a.change_filament_gcode = change[0]
  a.machine_end_gcode = ending.replace(/^M104 S0(?=[ \t]*;)/m, 'M104 S0 T0\nM104 S0 T1')
}

export function veloIssue(code, machine, n, targets) {
  if (machine !== profile) return ''
  const issue = 'Die Düsenwahl oder die Temperaturfolge für den Velo+ Tool ist unklar. Bitte neu slicen.'
  if (![1, 2].includes(n) || /^[ \t]*；/m.test(code)) return issue
  const layer = code.search(/^;LAYER_CHANGE\b/m)
  if (layer < 0) return issue
  const temps = (code.match(/^; nozzle_temperature_initial_layer = ([^\r\n]+)/m)?.[1] || '')
    .split(',')
    .map(Number)
  if (
    temps.length !== n ||
    temps.some((t, i) => !(t > 0 && Number.isFinite(t)) || (targets && t !== Number(targets[i])))
  )
    return issue
  const map = code.match(/^; filament_map = ([^\r\n]+)/m)?.[1].trim()
  if (map !== (n === 1 ? '1' : '1,2') || !/^; filament_map_mode = Manual\r?$/m.test(code)) return issue
  let current = -1,
    mask = 0,
    lastCold = 0
  const primed = new Set()
  let bedOff = false,
    stopped = false,
    seen = false
  for (const entry of code.matchAll(/^[ \t]*(?:N\d+[ \t]*)?(T\d+|M10[49]|M140|M84|G1)(?!\d)([^;\r\n]*)/gim)) {
    const [, cmd, params] = entry
    const op = cmd.toUpperCase()
    if (stopped) return issue
    if (op[0] === 'T') {
      current = Number(op.slice(1))
      if (current >= n) return issue
      continue
    }
    if (op === 'G1') {
      if (!(Number(params.match(/\bE[ \t]*([-+.\d]+)/i)?.[1]) > 0)) continue
      if (current < 0 || !(mask & (1 << current))) return issue
      if (entry.index < layer) primed.add(current)
      else seen = true
      continue
    }
    if (op === 'M84') {
      stopped = seen && lastCold === 3 && bedOff
      continue
    }
    const temp = Number(params.match(/S[ \t]*([-+.\d]+)/i)?.[1])
    if (op === 'M140') {
      bedOff = seen && temp === 0
      continue
    }
    const tool = Number(params.match(/T[ \t]*([-+]?\d+)/i)?.[1] ?? current)
    if (tool < 0 || tool > 1 || !Number.isFinite(temp) || temp < 0) return issue
    const bit = 1 << tool
    if (temp === 0) {
      mask &= ~bit
      if (seen) lastCold |= bit
      continue
    }
    if (tool >= n) return issue
    lastCold &= ~bit
    if (entry.index < layer && op === 'M109') {
      if (temp !== temps[tool]) return issue
      mask |= bit
    }
  }
  return primed.size === n && seen && stopped && bedOff && lastCold === 3 ? '' : issue
}

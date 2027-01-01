'use strict'
const test = require('node:test')
const A = require('node:assert/strict')
const { pausePolicy, readPause, acceptsPause } = require('../core/print-pause.mjs')
const { parseMotion } = require('../core/motion.mjs')
const { relayLimit } = require('../core/spool-relay.mjs')
const get = (setting, e = {}) => pausePolicy(e, { machine_pause_gcode: setting })
const parse = (command, policy) => {
  const code = [
    'G90',
    'M83',
    ';LAYER_CHANGE',
    ';Z:0.20',
    'G1 X12 Y12 Z0.2 F1800',
    'G1 X18 Y12 E0.2',
    ';LAYER_CHANGE',
    ';Z:0.4',
    'G1 Z0.4',
    command + ' ; position in file',
    'G1 X23 E0.3',
  ].join('\n')
  return parseMotion(code, { geometry: false, verifyRelay: true, pause: policy }).stats.events.filter(
    (r) => r.type === 'pause'
  )
}
test('a pause code gains its meaning from the actual printer profile', () => {
  for (const [command, e] of [
    ['M226', { firmware: 'reprapfirmware' }],
    ['M2000', { v: 'Raise3D' }],
    ['M400 U1', { v: 'BBL' }],
  ]) {
    const policy = get('; pause print\n' + command + ' ; in stock profile', e)
    A.deepEqual(policy, { command })
    A.equal(readPause(command, policy), command)
    A.equal(parse(command, policy).length, 1)
    A.equal(parse(command, policy)[0].command, command)
    A.equal(parse(command, policy)[0].layer, 2)
    A.ok(acceptsPause(policy, command))
    A.ok(!acceptsPause(policy, 'M25'))
    const other = get(command, { firmware: 'marlin', v: 'Other' })
    A.ok(other.issue)
    A.ok(!acceptsPause(other, command))
    A.equal(parse(command, other).length, 0)
  }
  A.equal(parse('M226 P4 S1', get('M226', { firmware: 'reprapfirmware' })).length, 0)
  A.equal(parse('M226').length, 0)
  A.equal(parse('M2000').length, 0)
})
test('unverified macros remain planning only and never get forwarded to the renderer', () => {
  for (const cmd of [
    '',
    null,
    ';pause',
    'M10710 S0',
    'G5',
    'G91\nG1 Z10\nG90',
    'M600\nT1',
    'M25\nG4 P10\nM104 S230',
    'M226 P1',
    'M400',
    'M400 U0',
  ]) {
    const policy = get(cmd)
    A.deepEqual(Object.keys(policy), ['issue'])
    A.equal(relayLimit({ plate: 'p', pause: policy }, { id: 'p' }), policy.issue)
    A.ok(!acceptsPause(policy, 'M600'))
  }
  for (const cmd of ['PAUSE', 'M600', 'M25', 'M0', 'M1', 'M601']) {
    const policy = get(cmd)
    A.equal(policy.command, cmd)
    A.equal(readPause(cmd, policy), cmd)
    A.ok(acceptsPause(policy, cmd))
  }
  A.deepEqual(get('M25\nG4 P10\nG4 P10'), { command: 'M25' })
})
test('a manual M600 is rejected for profiles requiring a verified automatic feed sequence', () => {
  const policy = get('M600', { system: 'CANVAS', feeder: { kind: 'canvas' } })
  A.match(policy.issue, /CANVAS/)
  A.ok(!acceptsPause(policy, 'M600'))
  A.ok(!acceptsPause({ command: 'M2000' }, 'M226'))
})

import {lx} from './language.mjs'
// Neither a spool identifier nor a spool name belongs in a shared 3MF.
// Use the actual plate object and the token of the newly generated file.
// Undo, reimport or a new project cannot silently claim a different plan.
import { relayTemplate, confirmRelay } from '../core/relay-use.mjs'
const drafts = new WeakMap()
const copies = new Map()

export function rememberRelay(plate, p, rolls, plan) {
  try {
    drafts.set(plate, relayTemplate(p, rolls, plan))
    return true
  } catch {
    return false
  }
}
export const needsProof = (plate) => drafts.has(plate)

export function checkPrintedCopy(plate, p) {
  const template = drafts.get(plate)
  if (!template) return
  try {
    const verified = confirmRelay(template, p)
    if (!p.token || p.external) throw Error(lx('Lokaler Dateibezug fehlt.'))
    copies.set(p.token, { id: p.id, plate: p.plate, verified })
    while (copies.size > 96) copies.delete(copies.keys().next().value)
    p.refillCount = verified.steps.length
  } catch (error) {
    if (p.token) copies.delete(p.token)
    p.warnings.push(error.message + (' '+lx('Für diesen Druck die verbrauchten Mengen je Rolle manuell erfassen.')))
    p.refillUnclear = true
  } finally {
    delete p.relay
  }
}
export function localRelay(p) {
  const item = p?.token && !p.external && copies.get(p.token)
  if (!item || item.plate !== p.plate || item.id !== p.id) return null
  return item.verified
}

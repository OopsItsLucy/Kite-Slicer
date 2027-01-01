// Labels are translated at their call sites. Project strings, printer and
// profile identifiers, user names and input values never pass through a
// document-wide text replacement or an online translation service.
import { englishFields } from './fields-en.mjs'
import { english } from './english.mjs'
import { englishSetting } from '../core/command-english.mjs'
let active = 'de'
export const uiLanguage = () => active
export const isEnglish = () => active === 'en'
export const numberLocale = () => (isEnglish() ? 'en-GB' : 'de-DE')
export function setLanguage(code) {
  active = code === 'en' ? 'en' : 'de'
  if (typeof document !== 'undefined') {
    document.documentElement.lang = active
    const cube = document.getElementById('view-cube')
    if (cube) cube.dataset.tip = lx('Seite für die Ansicht wählen. Doppelklick für die Gesamtansicht.')
    const host = document.getElementById('canvas-host')
    if (host) host.setAttribute('aria-label', lx('Interaktive Druckplatte'))
  }
  return active
}
export function lx(label) {
  return active === 'en' && typeof label === 'string' && Object.hasOwn(english, label)
    ? english[label]
    : label
}
// Workers return authored messages in the source language. Translate only
// known message shapes. Preserve user-supplied names and machine responses.
export function message(text) {
  if (!isEnglish() || typeof text !== 'string') return text
  if (Object.hasOwn(english, text)) return english[text]
  const feature = text.match(/^Schritt (\d+) · (.+)$/)
  if (feature) return 'Feature '+feature[1]+' · '+message(feature[2])
  const emptyStep = text.match(/^Schritt ohne sichtbare Änderung · (\d+)$/)
  if (emptyStep) return 'No visible change in feature '+emptyStep[1]
  const dimension = text.match(/^Maß außerhalb des Bereichs · (.+?) · (.+)$/)
  if (dimension) return 'Dimension out of range · '+lx(dimension[1])+' · '+dimension[2]
  const part = text.match(/^(.+) hat offene oder widersprüchliche Kanten\. Zuerst das Netz reparieren\.$/)
  if (part) return part[1]+' '+lx('hat offene oder widersprüchliche Kanten. Zuerst das Netz reparieren.')
  const stem = text.match(/^Stamm (\d+) berührt (.+) oder liegt zu dicht daran\. Fuß, Auflage oder Luftspalt ändern\.$/)
  if (stem) return 'Stem '+stem[1]+' touches '+stem[2]+' or is too close. Adjust the foot, contact or air gap.'
  const pair = text.match(/^(Die Auflagen|Die Stämme) (\d+) und (\d+) (.+)$/)
  if (pair && Object.hasOwn(english,pair[4])) return lx(pair[1])+' '+pair[2]+' and '+pair[3]+' '+lx(pair[4])
  const offset = text.match(/^Punkt (\d+) braucht einen näheren Fuß\. Hier sind höchstens ([\d,.]+) mm Versatz möglich\.$/)
  if (offset) return 'Point '+offset[1]+' needs a closer foot. The maximum offset here is '+offset[2].replaceAll('.','').replace(',','.')+' mm.'
  const limit = text.match(/^Bis zu (\d+) Stützpunkte wählen\.$/)
  if (limit) return 'Choose up to '+limit[1]+' support points.'
  const foot = text.match(/^(.+) · Fuß verschieben oder verkleinern\.$/)
  if (foot) return lx(foot[1])+' '+lx('· Fuß verschieben oder verkleinern.')
  const line = text.match(/^(Punkt|Auflage|Schicht) (\d+) (.+)$/)
  if (line) {
    const prefix = ({Punkt:'Point',Auflage:'Contact',Schicht:'Layer'})[line[1]]+' '+line[2]+' '
    if (Object.hasOwn(english,line[3])) return prefix+lx(line[3])
    const detail = line[3].match(/^· (Stamm|Bahn am Stamm|Ast) (\d+) (.+)$/)
    if (detail && Object.hasOwn(english,detail[3])) {
      const label = ({Stamm:'Stem','Bahn am Stamm':'Path at stem',Ast:'Branch'})[detail[1]]
      return prefix+'· '+label+' '+detail[2]+' '+lx(detail[3])
    }
    if (line[3].startsWith('· ') && Object.hasOwn(english,line[3].slice(2))) return prefix+'· '+lx(line[3].slice(2))
  }
  return text
}
export function labels(record) {
  const view = {}
  for (const [key, name] of Object.entries(record))
    Object.defineProperty(view, key, { enumerable: true, get: () => lx(name) })
  return Object.freeze(view)
}
export function localSetting(o) {
  if (!isEnglish()) return o
  const [label, desc] = englishFields[o.key] ?? [englishSetting(o.key), o.key]
  return { ...o, label, desc, sub: lx(o.sub), choices: o.choices?.map((c) => ({ ...c, label: lx(c.label) })) }
}
export function languageOptions(value = active) {
  return (
    '<option lang="de" value="de"' +
    (value !== 'en' ? ' selected' : '') +
    '>Deutsch</option><option lang="en" value="en"' +
    (value === 'en' ? ' selected' : '') +
    '>English</option>'
  )
}

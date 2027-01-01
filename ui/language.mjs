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

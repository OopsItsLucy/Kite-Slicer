// Deliberately separate from the machine configuration and from print jobs.
import { labelKey } from './printer-name.mjs'
const keyPattern = /^(?:machine|variant|device)\/[^\u0000-\u001f\u007f]{1,480}$/u
const maxTotal = 3 * 1024 * 1024
export const pictureKey = (id, variant, device) => (device ? 'device/' + device : labelKey(id, variant))
export const suggestedMonogram = (name) => {
  const words =
    String(name || '')
      .normalize('NFC')
      .toLocaleUpperCase('de-DE')
      .match(/[\p{L}\p{N}]+/gu) || []
  const code = words.findLast((s) => /\d/.test(s) && [...s].length <= 4)
  return (
    code ||
    (words.length > 1
      ? words
          .slice(0, 2)
          .map((s) => [...s][0])
          .join('')
      : [...(words[0] || '3D')].slice(0, 3).join(''))
  )
}
// Validate only the thumbnail format encoded in this app. Opening external
// image files uses the normal decoder before creating a new 256px thumbnail.
function squareThumbnail(url) {
  const base64 = url.slice('data:image/webp;base64,'.length)
  if (base64.length % 4) return false
  const bytes = atob(base64.slice(0, 40))
  const b = (i) => bytes.charCodeAt(i)
  const word = (i) => b(i) + b(i + 1) * 256
  const triple = (i) => word(i) + b(i + 2) * 65536
  const length = (base64.length / 4) * 3 - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0)
  if (
    bytes.slice(0, 4) !== 'RIFF' ||
    bytes.slice(8, 12) !== 'WEBP' ||
    triple(4) + b(7) * 16777216 + 8 !== length
  )
    return false
  switch (bytes.slice(12, 16)) {
    case 'VP8X':
      return (b(20) & 0x0e) === 0 && triple(24) === 255 && triple(27) === 255
    case 'VP8 ':
      return (word(26) & 16383) === 256 && (word(28) & 16383) === 256
    case 'VP8L':
      return b(20) === 0x2f && (word(21) & 16383) === 255 && ((triple(22) >>> 6) & 16383) === 255
    default:
      return false
  }
}
export function normalizePicture(draft) {
  if (!draft || draft.kind === 'original') return null
  if (draft.kind === 'badge') {
    const text = String(draft.text || '')
      .normalize('NFC')
      .trim()
      .toLocaleUpperCase('de-DE')
    if (!/^[\p{L}\p{N}]{1,4}$/u.test(text))
      throw Error('Für das Kürzel ein bis vier Buchstaben oder Ziffern eingeben.')
    const tint = draft.tint
    if (typeof tint !== 'string' || !/^#[0-9a-f]{6}$/i.test(tint)) throw Error('Bitte eine Farbe wählen.')
    return { kind: 'badge', text, tint: tint.toUpperCase() }
  }
  // Only accept the bounded, re-encoded preview. Paths, URLs, other content
  // types and additional fields are never carried to the renderer or backup.
  if (draft.kind === 'photo') {
    const url = draft.url
    if (
      typeof url !== 'string' ||
      url.length > 65536 ||
      url.length < 64 ||
      !/^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+={0,2}$/.test(url) ||
      !squareThumbnail(url)
    )
      throw Error('Bitte ein anderes Foto wählen.')
    return { kind: 'photo', url }
  }
  throw Error('Unbekanntes Druckerbild.')
}
export function getPicture(store, key) {
  if (!keyPattern.test(key) || !store || !Object.hasOwn(store, key)) return null
  try {
    return normalizePicture(store[key])
  } catch {
    return null
  }
}
export function setPicture(store, key, draft) {
  if (!keyPattern.test(key)) throw Error('Ungültiger Drucker.')
  const next = normalizePicture(draft)
  const out = {}
  if (store && typeof store === 'object' && !Array.isArray(store))
    for (const old of Object.keys(store)) {
      if (old === key) continue
      const p = getPicture(store, old)
      if (p) out[old] = p
    }
  if (next) out[key] = next
  if (JSON.stringify(out).length > maxTotal || Object.keys(out).length > 512)
    throw Error('Zu viele eigene Druckerbilder. Ein älteres Bild auf das Modellbild zurücksetzen.')
  return out
}
export function cropArea(width, height, zoom, x, y) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > 2048 ||
    height > 2048 ||
    ![zoom, x, y].every(Number.isFinite) ||
    zoom < 1 ||
    zoom > 4
  )
    throw Error('Der Bildausschnitt ist ungültig.')
  const edge = Math.max(1, Math.min(width, height) / zoom)
  return {
    x: (width - edge) * Math.min(1, Math.max(0, x)),
    y: (height - edge) * Math.min(1, Math.max(0, y)),
    edge,
  }
}

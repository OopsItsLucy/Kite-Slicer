import { api, fmt, err, h, time, ic } from './base.mjs'
import { ledgeBands } from '../core/ledge-impact.mjs'
import { job } from './document.mjs'
import { borePlate } from './bore-study.mjs'

import {ledgeNames} from '../core/ledge-log.mjs'
export {ledgeNames}
export const availableModes = (r) => ['base', 'supports', ...['full', 'ribs'].filter((k) => r?.[k]?.points)]

export function ledgePlate(name, slot, points, mode, settings) {
  const plate = borePlate(points, name, slot, settings)
  if (mode === 'supports') plate.processProfile.settings.enable_support = '1'
  return plate
}
export function runLedgeStudy({ source, results, slot, name, settings, onUpdate, onFinish }) {
  const modes = availableModes(results)
  const bands = ledgeBands(results.full?.plans || results.ribs?.plans, settings.layer)
  let cancelled = false,
    engine = false
  const rows = {}
  async function compare() {
    try {
      for (const mode of modes) {
        if (cancelled) return
        rows[mode] = { busy: true }
        onUpdate(rows)
        try {
          const p = ledgePlate(name, slot, results[mode]?.points || source, mode, settings)
          const data = { ...job(p), maxSpan: Math.max(20, settings.gap), ledgeBands: bands }
          engine = true
          const { stats, summary, warnings, impact } = await api.study(data)
          if (cancelled) return
          if (!summary.scanned || !Number.isFinite(stats.total) || !stats.total)
            throw Error('Zu wenige Druckbahnen für den Vergleich.')
          const support = [10, 11].reduce((s, k) => s + (stats.roleLengths[k] || 0), 0)
          if (mode !== 'supports' && support > 0.01)
            throw Error('Unerwartetes Stützmaterial. Die Druckeinstellungen prüfen.')
          rows[mode] = { grams: stats.total, seconds: stats.seconds, summary, warnings, support, impact }
        } catch (error) {
          if (!cancelled) rows[mode] = { error: err(error) }
        } finally {
          engine = false
        }
        if (!cancelled) onUpdate(rows)
      }
    } finally {
      if (!cancelled) onFinish(rows)
    }
  }
  queueMicrotask(compare)
  return () => {
    cancelled = true
    if (engine) api.cancel().catch(() => {})
  }
}
const mm = (x) => fmt(x, 2) + ' mm'
export function comparisonTable(results, rows, current) {
  const modes = availableModes(results)
  const header =
    '<div class="lg-comparison lg-header"><span>Aufbau</span><span>Einseitig frei</span><span>Brücke</span><span>Zeit</span><span>Gesamt</span></div>'
  const table = modes
    .map((key) => {
      const row = rows[key],
        has = !!row?.summary
      const active = current === key
      const cls = 'lg-comparison' + (active ? ' selected' : '')
      const label = key === 'supports' && has && row.support <= 0.01 ? 'Automatik · keine' : ledgeNames[key]
      const tag = key === 'supports' ? 'div' : 'button'
      const attrs =
        tag === 'button' ? ' type="button" aria-pressed="' + active + '" data-lg-view="' + key + '"' : ''
      const bar =
        has && key !== 'supports'
          ? Math.min(
              100,
              (100 * row.summary.longestLoose) / Math.max(0.5, rows.base?.summary?.longestLoose || 0.5)
            )
          : 0
      let values = ''
      if (!has)
        values = '<small>' + h(row?.error || (row?.busy ? 'Wird berechnet …' : 'Ausstehend')) + '</small>'
      else
        values =
          (key === 'supports' && row.support > 0.01
            ? '<small>Mit Stützmaterial</small>'
            : '<span>' +
              mm(row.summary.longestLoose) +
              (bar ? '<i style="width:' + bar.toFixed(2) + '%"></i>' : '') +
              '</span><span>' +
              mm(row.summary.longest) +
              '</span>') +
          '<span>' +
          h(time(row.seconds)) +
          '</span><strong>' +
          fmt(row.grams, 2) +
          ' g</strong>'
      return (
        '<' +
        tag +
        attrs +
        ' class="' +
        cls +
        '"><span>' +
        (active ? ic('check', 13) : '') +
        h(label) +
        '</span>' +
        values +
        '</' +
        tag +
        '>'
      )
    })
    .join('')
  return header + table
}
export function describeStudy(row, base, auto) {
  if (!row?.summary) return row?.error || ''
  const left = row.summary.longestLoose
  const text = [
    left > 0.02
      ? 'Einseitig frei bis ' + mm(left) + '.'
      : 'Keine einseitig freie Strecke über 0,02 mm erkannt.',
  ]
  if (row.summary.longest > 0.02) text.push('Brücken bis ' + mm(row.summary.longest) + '.')
  if (auto?.support > 0.01 && row !== base) {
    const delta = auto.grams - row.grams
    if (Math.abs(delta) > 0.005)
      text.push(fmt(Math.abs(delta), 2) + ' g ' + (delta > 0 ? 'weniger' : 'mehr') + ' als mit Stützen.')
  }
  return text.join(' ')
}

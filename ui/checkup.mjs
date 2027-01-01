import {lx} from './language.mjs'
import { $, S, api, h, btn, ic, modal, fmt, grams } from './base.mjs'
import { cases, outcomes, systemLabel, tryCase, checkReport } from '../core/checkup.mjs'

export function systemTest() {
  if (S.working || $('dialog.checkup[open]')) return
  let active = false,
    stop = false,
    nativeActive = false
  const results = Object.fromEntries(cases.map((item) => [item.key, { state: 'waiting' }]))
  const d = modal({
    title: lx('Systemtest'),
    subtitle: 'Kite Slicer ' + h(S.boot.version) + ' · ' + h(systemLabel(S.boot.host)),
    icon: 'scan-line',
    width: 615,
    cls: 'checkup',
    closable: false,
    body:
      ('<p class="copy">'+lx('Prüfe beide eingebauten Rechenmodule mit einem kleinen, versetzten Quader. Dein Projekt bleibt unverändert. Für den Test wird kein Drucker angesprochen.')+'</p>') +
      '<div class="check-list" aria-live="polite"></div>' +
      ('<details hidden><summary>'+lx('Testbericht zum Kopieren')+'</summary><p class="copy">'+lx('Enthält nur Programmversion, Systemtyp, öffentliche Vorlagen und Messwerte.')+'</p>') +
      ('<textarea aria-label="'+lx('Testbericht')+'" readonly rows="4" spellcheck="false"></textarea></details>') +
      ('<p class="copy">'+lx('Dieser Test prüft die Software. Die Maße, den Startablauf und die Materialien deiner Maschine prüfst du separat im Druckerprofil.')+'</p>'),
    foot:
      btn('dismiss', lx('Schließen'), '', 'ghost') +
      '<span class="grow"></span><button class="btn primary" type="button" id="run-check"></button>',
  })
  const test = $('#run-check', d),
    close = $('[data-a="dismiss"]', d),
    report = $('details', d),
    output = $('textarea', d)
  output.addEventListener('focus', () => output.select())
  output.addEventListener('click', () => output.select())
  function render() {
    $('.check-list', d).innerHTML = cases
      .map((item) => {
        const r = results[item.key]
        const [icon, color] =
          r.state === 'ok'
            ? ['circle-check', 'good']
            : r.state === 'waiting'
              ? ['box', '']
              : r.state === 'running'
                ? ['loader-circle', 'live']
                : r.state === 'cancelled'
                  ? ['square', '']
                  : ['triangle-alert', 'warn']
        const detail =
          r.state === 'ok'
            ? r.layers + (' '+lx('Schichten ·')+' ') + grams(r.grams) + ' · ' + fmt(r.error, 3) + (' '+lx('mm Lageabweichung'))
            : outcomes[r.state]
        return (
          '<div class="check-result ' +
          color +
          '">' +
          ic(icon, 22) +
          '<div><b>' +
          h(item.name) +
          (' '+lx('· 0,4 mm')+'</b><p>') +
          h(detail) +
          '</p></div></div>'
        )
      })
      .join('')
    close.disabled = active
    test.disabled = active && stop
    report.hidden = active || cases.every((item) => results[item.key].state === 'waiting')
    test.innerHTML = active
      ? ic('square', 16) + (stop ? lx('Wird abgebrochen …') : lx('Abbrechen'))
      : ic('play', 16) + (report.hidden ? lx('Test starten') : lx('Erneut testen'))
    if (!report.hidden) output.value = checkReport(S.boot, results)
  }
  function cancel() {
    if (!active || stop) return
    stop = true
    if (nativeActive) api.cancel().catch(() => {})
    render()
  }
  test.onclick = async () => {
    if (active) {
      cancel()
      return
    }
    if (S.working) return
    active = true
    stop = false
    report.open = false
    for (const item of cases) results[item.key] = { state: 'waiting' }
    try {
      for (const item of cases) {
        if (stop) {
          results[item.key] = { state: 'cancelled' }
          continue
        }
        results[item.key] = { state: 'running' }
        render()
        results[item.key] = await tryCase(item, {
          ready: S.boot.ready,
          meta: (id) => api.meta(id),
          stopped: () => stop,
          estimate: async (job) => {
            nativeActive = true
            try {
              return await api.estimate(job)
            } finally {
              nativeActive = false
            }
          },
        })
      }
    } finally {
      active = false
      render()
    }
  }
  d.addEventListener('cancel', () => (active ? cancel() : d.close()))
  render()
  test.focus()
}

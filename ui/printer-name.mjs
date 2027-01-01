import { S, api, h, ic, modal, toast, call, saveSoon, field, confirmFoot, $, $$, fmt, err } from './base.mjs'
import { linkedDevice } from './document.mjs'
import { printerName, localLabel, setLocalLabel, modelLabel, deviceForLabel } from '../core/printer-name.mjs'

function selectedVariant(e) {
  if (Object.hasOwn(e, 'custom')) return e.custom || null
  if (e.id !== S.meta?.id || !S.setup?.preset) return null
  return S.profiles.machines?.find((p) => p.id === S.setup.preset) || null
}
function deviceFor(e, variant) {
  if (e.id === S.meta?.id && S.setup && S.meta && (variant?.id || null) === (S.setup.preset || null)) {
    return linkedDevice()
  }
  return deviceForLabel(S.devices || [], e.id, variant?.id, S.config?.device)
}
export function displayPrinter(e = S.meta, variant = selectedVariant(e), forCatalog = false) {
  const device = deviceFor(e, variant)
  const name = device?.name
  // Never put an auto-generated IP label into a project title.
  if (name && name !== device.ip) return name
  return (
    localLabel(S.config?.printerNames, e.id, variant?.id) ||
    variant?.name ||
    (forCatalog && !e.personal ? e.series : null) ||
    modelLabel(e)
  )
}

export function renamePrinter(id) {
  const target = id || (S.view === 'devices' ? S.currentDevice?.id : '')
  const device = target ? S.devices.find((d) => d.id === target) : linkedDevice()
  if (target && !device) throw Error('Dieser Drucker wurde entfernt.')
  const e = target ? S.boot.catalog.find((x) => x.id === device.profile) : S.meta
  const variant = target ? device.variant : S.setup.preset
  const idAtStart = e?.id
  const name = device?.name || displayPrinter(e)
  const standard = device ? modelLabel(e) : selectedVariant(e)?.name || modelLabel(e)
  const hardware = e ? modelLabel(e) + ' · Düse ' + fmt(e.nozzle, 2) + ' mm' : 'Lokaler Drucker'
  const d = modal({
    title: 'Drucker umbenennen',
    subtitle: hardware,
    icon: 'pencil',
    width: 485,
    cls: 'printer-label-form',
    body:
      field(
        'Anzeigename',
        '<input name="name" aria-label="Anzeigename" value="' +
          h(name) +
          '" maxlength="60" required autocomplete="off" autofocus>'
      ) +
      '<div class="row mt"><button type="button" class="btn small ghost" id="printer-original">' +
      ic('rotate-ccw', 14) +
      'Standardname</button></div>' +
      '<p class="copy mt">' +
      (device
        ? 'Dieser Name gilt in Kite für das ausgewählte Gerät. Die Verbindung bleibt bestehen.'
        : 'Dieser Name gilt in Kite für diese Drucker- und Düsenvariante.') +
      ' Das technische Profil, die Kalibrierung und die Zuordnung der Filamente bleiben erhalten.</p><p class="red" role="alert"></p>',
    foot: confirmFoot('Namen speichern', 'check'),
    submit: async (data) => {
      try {
        const next = printerName(data.get('name'))
        if (device) {
          const result = await api.renamePrinter({ id: device.id, name: next })
          const updated = S.devices.find((item) => item.id === result.id)
          if (updated) updated.name = result.name
          for (const el of $$('[data-device-label]'))
            if (el.dataset.deviceLabel === result.id) el.textContent = result.name
        } else {
          S.config.printerNames = setLocalLabel(
            S.config.printerNames,
            idAtStart,
            variant,
            next === standard ? null : next
          )
          await saveSoon(true)
        }
        if (!device || linkedDevice()?.id === device.id) {
          for (const p of S.previews.values()) if (!p.external && p.id === S.meta.id) p.profile = next
          if (S.preview && !S.preview.external && S.preview.id === S.meta.id) S.preview.profile = next
        }
        if (S.view === 'prepare') call('sidebar')
        if (S.view === 'preview' && S.preview && !S.preview.external && S.preview.plate === S.plate.id)
          call('previewSidebar')
        toast('Drucker heißt jetzt „' + next + '“.')
      } catch (error) {
        $('[role=alert]', d).textContent = err(error)
        return false
      }
    },
  })
  const input = $('input[name=name]', d)
  const clearError = () => {
    $('[role=alert]', d).textContent = ''
  }
  input.addEventListener('input', clearError)
  input.select()
  $('#printer-original', d).onclick = () => {
    clearError()
    input.value = standard
    input.select()
  }
}

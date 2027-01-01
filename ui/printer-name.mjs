import {lx,isEnglish} from './language.mjs'
import { S, api, h, ic, modal, toast, call, saveSoon, field, confirmFoot, $, $$, fmt, err } from './base.mjs'
import { editorMarkup, linkEditor, refreshPictures } from './printer-picture.mjs'
import { pictureKey, setPicture } from '../core/printer-picture.mjs'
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

async function saveIdentity({ e, variant, device, standard, key }, next, editor) {
  const value = editor?.value()
  const pictureChanged = editor && JSON.stringify(editor.previous) !== JSON.stringify(value)
  const config = S.config,
    pictures = config.printerPictures,
    names = config.printerNames
  if (device && !S.devices.some((d) => d.id === device.id)) throw Error(lx('Dieser Drucker wurde entfernt.'))
  if (pictureChanged) config.printerPictures = setPicture(pictures, key, value)
  if (!device) config.printerNames = setLocalLabel(names, e.id, variant, next === standard ? null : next)
  let persisted = false
  try {
    if (pictureChanged || !device) {
      await saveSoon(true)
      persisted = true
    }
    if (device && device.name !== next) {
      const result = await api.renamePrinter({ id: device.id, name: next })
      const updated = S.devices.find((item) => item.id === result.id)
      if (updated) updated.name = result.name
      for (const el of $$('[data-device-label]'))
        if (el.dataset.deviceLabel === result.id) el.textContent = result.name
    }
  } catch (error) {
    if (pictureChanged) config.printerPictures = pictures
    if (!device) config.printerNames = names
    if (persisted) await saveSoon(true)
    throw error
  }
  if (pictureChanged) refreshPictures(key, e)
  if (
    (!device && e.id === S.meta.id && (variant || null) === (S.setup.preset || null)) ||
    (device && linkedDevice()?.id === device.id)
  ) {
    for (const p of S.previews.values()) if (!p.external && p.id === S.meta.id) p.profile = next
    if (S.preview && !S.preview.external && S.preview.id === S.meta.id) S.preview.profile = next
  }
  if (S.view === 'prepare') call('sidebar')
  if (S.view === 'home') call('home')
  if (S.view === 'preview' && S.preview && !S.preview.external && S.preview.plate === S.plate.id)
    call('previewSidebar')
}

export async function welcomeName(value, expected) {
  const e = S.meta,
    variant = S.setup.preset,
    device = linkedDevice()
  if (expected !== (device?.id || ''))
    throw Error(
      lx('Die Gerätezuordnung hat sich geändert. Den Namen bitte über den Stift neben „Drucker“ bearbeiten.')
    )
  const standard = device ? modelLabel(e) : selectedVariant(e)?.name || modelLabel(e)
  await saveIdentity({ e, variant, device, standard }, printerName(value))
}
export function displayedDevice(e, variant) {
  return deviceFor(e, variant) || null
}

export function renamePrinter(id) {
  const target = id || (S.view === 'devices' ? S.currentDevice?.id : '')
  const device = target ? S.devices.find((d) => d.id === target) : linkedDevice()
  if (target && !device) throw Error(lx('Dieser Drucker wurde entfernt.'))
  const e = target ? S.boot.catalog.find((x) => x.id === device.profile) : S.meta
  const variant = target ? device.variant : S.setup.preset
  const key = pictureKey(e?.id, variant, device?.id)
  const name = device?.name || displayPrinter(e)
  const standard = device ? modelLabel(e) : selectedVariant(e)?.name || modelLabel(e)
  const hardware = e ? modelLabel(e) + (' '+lx('· Düse')+' ') + fmt(e.nozzle, 2) + ' mm' : lx('Lokaler Drucker')
  const d = modal({
    title: lx('Drucker umbenennen'),
    subtitle: hardware,
    icon: 'pencil',
    width: 511,
    cls: 'printer-label-form',
    body:
      field(
        lx('Anzeigename'),
        ('<input name="name" aria-label="'+lx('Anzeigename')+'" value="') +
          h(name) +
          '" maxlength="60" required autocomplete="off" autofocus>'
      ) +
      '<div class="row mt"><button type="button" class="btn small ghost" id="printer-original">' +
      ic('rotate-ccw', 14) +
      (lx('Standardname')+'</button></div>') +
      editorMarkup() +
      '<p class="copy mt">' +
      (device
        ? lx('Dieser Name gilt in Kite für das ausgewählte Gerät. Die Verbindung bleibt bestehen.')
        : lx('Dieser Name gilt in Kite für diese Drucker- und Düsenvariante.')) +
      (' '+lx('Das technische Profil, die Kalibrierung und die Zuordnung der Filamente bleiben erhalten.')+'</p><p class="red" role="alert"></p>'),
    foot: confirmFoot(lx('Namen speichern'), 'check'),
    submit: async (data) => {
      try {
        const next = printerName(data.get('name'))
        await saveIdentity({ e, variant, device, standard, key }, next, editor)
        toast(lx('Drucker heißt jetzt „') + next + (isEnglish()?'”.':'“.'))
      } catch (error) {
        $('[role=alert]', d).textContent = lx(err(error))
        return false
      }
    },
  })
  const input = $('input[name=name]', d)
  const clearError = () => {
    $('[role=alert]', d).textContent = ''
  }
  const editor = linkEditor(d, e, key, input, (message) => {
    $('[role=alert]', d).textContent = message
  })
  input.addEventListener('input', clearError)
  input.select()
  $('#printer-original', d).onclick = () => {
    clearError()
    input.value = standard
    input.dispatchEvent(new Event('input'))
    input.select()
  }
}

import {lx, uiLanguage} from './language.mjs'
import {
  S,
  $,
  $$,
  api,
  btn,
  confirmFoot,
  field,
  fmt,
  h,
  ic,
  modal,
  numberInput,
  opt,
  toggle,
  toast,
  err,
} from './base.mjs'
import { combined } from './document.mjs'
import { displayPrinter, displayedDevice } from './printer-name.mjs'
import { showBench } from './printer-bench.mjs'
import { printerQuery } from '../core/printer-finder.mjs'
import { csv } from '../core/table.mjs'

async function openTests(parent) {
  const [{ mountTests }, { default: data }] = await Promise.all([
    import('./profile-report.mjs'),
    import('./verified-profiles.mjs'),
  ])
  if (!parent.open) return
  const d = modal({
    title: lx('Profiltests'),
    width: 1110,
    cls: 'pc-test-dialog',
    icon: 'chart-column',
    body: '<div data-pc-results></div>',
    foot: btn('dismiss', lx('Schließen')),
  })
  mountTests($('[data-pc-results]', d), data, {
    csv,
    printerQuery,
    language:uiLanguage(),
    query: $('#printer-query', parent).value.trim(),
    async save(file) {
      try {
        const saved = await api.saveFile({ name: 'Kite-Profiltests', format: 'csv', data: file })
        if (saved) toast(lx('Profiltests gespeichert.'))
      } catch (error) {
        toast(err(error), 'error')
      }
    },
    async probe(row,english){
      const label=english?'Bridge test':'Brückenprobe'
      try{
        const entry=S.boot.catalog.find(e=>e.id===row.id&&!e.block&&!e.personal&&!e.custom&&e.nozzle===.4)
        if(!entry||!row.probe)throw Error(lx('Eine Vorlage ist auf diesem Gerät nicht verfügbar.'))
        const [{probeJob,benchmarkProbe},{projectFor},meta]=await Promise.all([
          import('../core/bridge-sample.mjs'),import('../core/printer-bench.mjs'),api.meta(entry.id)
        ])
        if(meta.proc!==row.process||meta.fil!==row.material||row.probe.angle!==benchmarkProbe.angle)
          throw Error(lx('Eine Vorlage ist auf diesem Gerät nicht verfügbar.'))
        const job=await probeJob(meta)
        if(!d.open)return
        const title=label+' · '+benchmarkProbe.angle+'° · '+benchmarkProbe.target+' mm'
        const out=await api.export3MF({name:label+' - '+entry.model,job:projectFor({job},title)})
        if(out)toast(lx('3MF gespeichert ·')+' '+out.name)
      }catch(e){if(d.open)toast(err(e),'error')}
    },
    async compare(ids) {
      try {
        const entries = ids.map((id) => {
          const entry = S.boot.catalog.find((e) => e.id === id && !e.block && !e.personal)
          if (!entry) throw Error(lx('Eine Vorlage ist auf diesem Gerät nicht verfügbar.'))
          return { entry, name: entry.model, device: null }
        })
        await showBench(entries)
      } catch (error) {
        toast(err(error), 'error')
      }
    },
  })
}

const defaults = () => ({
  slots: 0,
  onlyPassed: false,
  shape: '',
  system: '',
  box: null,
  rotate: true,
  order: '',
})
const select = (key, label, values, current) =>
  field(
    label,
    '<select name="' + key + '">' + values.map(([k, t]) => opt(k, t, current)).join('') + '</select>'
  )
const summary = (q) =>
  [
    q.slots ? 'ab ' + q.slots + (' '+lx('Plätzen')) : '',
    q.shape === 'round' ? lx('Rund') : q.shape === 'flat' ? lx('Eckig') : '',
    q.system,
    q.onlyPassed ? lx('geprüft') : '',
    q.box
      ? ['width', 'depth', 'height'].map((k) => (q.box[k] ? fmt(q.box[k], 2) : '–')).join(' × ') + ' mm'
      : '',
    q.order ? 'sortiert' : '',
  ].filter(Boolean)
function filterDialog(params, done, allowPlate) {
  const systems = [...new Set(S.boot.catalog.map((x) => x.system).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b)
  )
  const max = Math.max(...S.boot.catalog.map((x) => x.cap))
  const current = allowPlate && S.models?.filter((m) => m.printable && m.role === 'part')
  const dim = (name, label) =>
    field(label, numberInput(name, params.box?.[name] || '', 0, 10000, 'any', 'mm'))
  const d = modal({
    title: lx('Drucker eingrenzen'),
    icon: 'sliders-horizontal',
    width: 622,
    cls: 'pc-filter',
    body:
      '<div class="pc-f-fields">' +
      select(
        'system',
        lx('Materialsystem'),
        [['', lx('Alle Systeme')], ...systems.map((x) => [x, x])],
        params.system
      ) +
      field(lx('Filamentplätze ab'), numberInput('slots', params.slots || '', 1, max, '1')) +
      select(
        'shape',
        lx('Bettform'),
        [
          ['', lx('Alle Formen')],
          ['round', lx('Rund')],
          ['flat', lx('Eckig')],
        ],
        params.shape
      ) +
      select(
        'order',
        lx('Sortieren'),
        [
          ['', lx('Empfohlen')],
          ['name', lx('Modellname')],
          ['smallest', lx('Kleiner Bauraum zuerst')],
          ['largest', lx('Großer Bauraum zuerst')],
          ['slots', lx('Meiste Filamentplätze')],
        ],
        params.order
      ) +
      ('</div><div class="line"><h3>'+lx('Benötigter Platz')+'</h3>') +
      (current?.length
        ? '<button type="button" class="btn small soft" data-pc-current>' +
          ic('box', 15) +
          (lx('Von der Platte')+'</button>')
        : '') +
      '</div>' +
      '<div class="pc-three">' +
      dim('width', lx('Breite')) +
      dim('depth', lx('Tiefe')) +
      dim('height', lx('Höhe')) +
      '</div>' +
      ('<p class="muted small">'+lx('Eine erste Auswahl nach Außenmaßen. Bei runden Betten zählt die Diagonale. Ränder, Sperrflächen und Spülturm werden erst beim Slicen geprüft.')+'</p>') +
      toggle('rotate', params.rotate, lx('Um 90° gedreht ebenfalls berücksichtigen')) +
      toggle('onlyPassed', params.onlyPassed, lx('Nur digital geprüfte Serienprofile')) +
      ('<small class="muted">'+lx('Der Probeschnitt prüft die Software. Die Ergebnisse enthalten keine Testdrucke am Gerät.')+'</small>'),
    foot:
      ('<button type="button" class="btn ghost" data-pc-clear>'+lx('Filter löschen')+'</button><span class="grow"></span>') +
      confirmFoot(lx('Anwenden')),
    submit: (data) => {
      const box = Object.fromEntries(['width', 'depth', 'height'].map((k) => [k, Number(data.get(k)) || 0]))
      done({
        box: Object.values(box).some(Boolean) ? box : null,
        slots: Number(data.get('slots')) || 0,
        shape: data.get('shape'),
        system: data.get('system'),
        order: data.get('order'),
        rotate: data.has('rotate'),
        onlyPassed: data.has('onlyPassed'),
      })
    },
  })
  $('[data-pc-clear]', d).onclick = () => {
    done(defaults())
    d.close()
  }
  const auto = $('[data-pc-current]', d)
  if (auto)
    auto.onclick = () => {
      const b = combined(current)
      for (const [key, value] of [
        ['width', b.w],
        ['depth', b.d],
        ['height', b.h],
      ]) {
        const el = $('[name=' + key + ']', d)
        el.value = String(Math.ceil((value - 1e-5) * 100) / 100)
      }
      $('input[name=width]', d).focus()
    }
}

const keyOf = (e, device) =>
  (e.custom?.id ? 'v/' + e.custom.id : 'p/' + e.id) + (device ? '/d/' + device.id : '')
export function setupFinder(d, allowBench, startComparing, refresh) {
  let params = defaults()
  const entries = new Map()
  const button = $('[data-pc-filters]', d),
    toggleCompare = $('[data-pc-mode]', d),
    tray = $('.pc-tray', d)
  const activeFilters = $('.pc-recap', d)
  let open = false
  function apply(value) {
    params = value
    const lines = summary(value)
    activeFilters.hidden = !lines.length
    activeFilters.innerHTML = lines.length
      ? '<span class="clip">' +
        h(lines.join(' · ')) +
        ('</span><button type="button" class="ib tiny" title="'+lx('Zusatzfilter löschen')+'">') +
        ic('x', 14) +
        '</button>'
      : ''
    if (lines.length) $('button', activeFilters).onclick = () => apply(defaults())
    button.classList.toggle('active', !!lines.length)
    refresh()
  }
  button.onclick = () => filterDialog(params, apply, allowBench)
  function show() {
    if (!allowBench) return
    d.classList.toggle('pc-comparing', open)
    toggleCompare.classList.toggle('active', open)
    toggleCompare.setAttribute('aria-pressed', String(open))
    tray.hidden = !open
    if (!open) return
    for (const b of $$('[data-bench-add]', d)) updateChoice(b)
    buildTray()
  }
  function updateChoice(b) {
    const active = entries.has(b.dataset.benchAdd)
    b.setAttribute('aria-pressed', String(active))
    b.innerHTML =
      ic(active ? 'check' : 'plus', 14) + '<span>' + (active ? lx('Im Vergleich') : lx('Vergleichen')) + '</span>'
    b.classList.toggle('pc-added', active)
    b.disabled = !active && entries.size >= 4
  }
  function buildTray() {
    const pills = [...entries]
      .map(
        ([key, v]) =>
          '<button type="button" data-pc-remove="' +
          h(key) +
          '" title="' +
          h(v.name + (' '+lx('· entfernen'))) +
          '"><span class="clip">' +
          h(v.name + ' · ' + fmt(v.entry.nozzle, 2)) +
          '</span>' +
          ic('x', 13) +
          '</button>'
      )
      .join('')
    tray.innerHTML =
      '<div class="pc-pills">' +
      (pills || ('<span class="small muted">'+lx('Wähle zwei bis vier Drucker aus.')+'</span>')) +
      '</div>' +
      '<button type="button" class="btn small primary" data-pc-show ' +
      (entries.size < 2 ? 'disabled' : '') +
      '>' +
      ic('columns-2', 15) +
      (lx('Vergleichen ·')+' ') +
      entries.size +
      '/4</button>'
    for (const b of $$('[data-pc-remove]', tray))
      b.onclick = () => {
        entries.delete(b.dataset.pcRemove)
        show()
      }
    $('[data-pc-show]', tray).onclick = () =>
      showBench([...entries.values()]).catch((e) => toast(err(e), 'error'))
  }
  function add(entry, device, name) {
    const key = keyOf(entry, device)
    if (entries.has(key)) entries.delete(key)
    else if (entries.size < 4) entries.set(key, { entry, device, name })
    show()
  }
  if (allowBench) {
    const base = S.boot.catalog.find((e) => e.id === S.meta.id)
    const custom = S.profiles.machines?.find((p) => p.id === S.setup.preset)
    if (base && !base.block) {
      const entry = { ...base, custom }
      add(entry, displayedDevice(entry, custom || null), displayPrinter(entry, custom || null))
    }
    $('[data-pc-proof]', d).onclick = () => openTests(d).catch((e) => toast(err(e), 'error'))
    toggleCompare.onclick = () => {
      open = !open
      show()
      refresh()
    }
    open = !!startComparing
    show()
  }
  return {
    get params() {
      return params
    },
    get expanded() {
      return open
    },
    bind(cell, e, device, title) {
      if (!open || e.block) return
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'pc-add'
      b.dataset.benchAdd = keyOf(e, device)
      b.setAttribute('aria-label', title + (' '+lx('· Vergleich ändern')))
      b.onclick = () => add(e, device, title)
      updateChoice(b)
      cell.append(b)
    },
    show,
  }
}

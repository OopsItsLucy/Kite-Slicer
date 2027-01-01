import { $, $$, S, act, api, btn, use, fmt, h, ib, ic, saveSoon, toast, shortMat, on } from './base.mjs'
import { lx, numberLocale } from './language.mjs'
import { bed, linkedDevice, world } from './document.mjs'
import { printerImage } from './printer-picture.mjs'
import { displayPrinter } from './printer-name.mjs'
import { modeLabels, deviceStatus } from './shell.mjs'
import { fitsDevice } from '../core/machine.mjs'
import {canShare} from './anycubic.mjs'
import { canRequestPrint } from '../core/print-capability.mjs'
import { miniature } from './miniature.mjs'

// A thumbnail is made from the already open plate. Never re-open paths on startup.
async function recentPreview(item) {
  if (!item || !/\.(slicer|3mf|stl|obj|step|stp|glb|svg)$/i.test(item.name)) return
  const serial = S.serial
  try {
    await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)))
    if (serial !== S.serial) return
    const models = S.models.filter(m => m.role === 'part' && m.printable)
    if (!models.length || models.length > 128 || models.reduce((n,m) => n + m.points.length, 0) > 3600000) return
    const png = miniature(models.map(m => ({points: world(m), color: S.tools[m.slot - 1]?.color})),
      {width:112, height:96, margin:1.12, layer:0, shadow:false})
    if (png.length > 48000 || !await api.recentPreview({id:item.id, png})) return
    const current = S.boot.recent.find(x => x.id === item.id)
    if (current) current.thumb = png
    const thumb = $$('.home-file-picture').find(x => x.dataset.recent === item.id)
    if (thumb) thumb.innerHTML = '<img alt="" src="' + h(png) + '">'
  } catch {
    // GPU memory pressure or a locked recent-file store must not interrupt a project.
  }
}

function when(value) {
  const d = new Date(value)
  if (!Number.isFinite(d.getTime())) return ''
  return new Intl.DateTimeFormat(numberLocale(), {
    day:'2-digit', month:'short', ...(d.getFullYear() === new Date().getFullYear() ? {} : {year:'numeric'}),
    hour:'2-digit', minute:'2-digit'
  }).format(d)
}
function fileRow(item) {
  const ext = item.name.split('.').pop().toLowerCase()
  const icon = ext === 'slicer' ? 'layers-3' : ext === 'gcode' ? 'file-code-2' : 'box'
  const pic = item.thumb ? '<img alt="" src="' + h(item.thumb) + '">' : ic(icon,23)
  return '<li class="home-file"><button type="button" class="home-file-open"' + act('recent',item.id) +
    '><span class="home-file-picture" data-recent="' + h(item.id) + '">' + pic +
    '</span><strong class="clip" data-tip="' + h(item.name) + '">' + h(item.name) +
    '</strong><time>' + h(when(item.when)) + '</time></button>' +
    ib('homeForget','x',lx('Aus der Liste entfernen') + ' · ' + item.name,item.id,'tiny home-forget') + '</li>'
}
function heading(title,action='') {
  return '<div class="home-heading"><h2>' + h(title) + '</h2>' + action + '</div>'
}
function homeFiles() {
  const items = S.boot.recent || []
  const title = heading(lx('Zuletzt geöffnet'),btn('library',lx('Bibliothek'),'library-big','ghost small'))
  if (!items.length) return title + '<div class="home-empty"><span>' + ic('folder-clock',29) + '</span><h3>' +
    lx('Noch keine Dateien') + '</h3><p>' + lx('Hier findest du deine letzten Modelle und Projekte, sobald du sie öffnest oder speicherst.') +
    '</p>' + btn('examples',lx('Beispiele ansehen'),'shapes','small') + '</div>'
  return title + '<ul class="home-files">' + items.map(fileRow).join('') + '</ul>'
}
function currentWork() {
  const count = S.plates.reduce((n,p) => n + p.models.length, 0)
  const open = S.dirty || count || S.plates.length > 1 || S.name !== lx('Unbenannt')
  const prompt = (action,icon,label,detail) =>
    '<button type="button" class="home-resume"' + act(action,action==='navigate'?'prepare':'') + '>' +
    ic(icon,22) + '<span><strong>' + h(label) + '</strong><small class="clip">' + h(detail) + '</small></span>' + ic('arrow-right',19) + '</button>'
  let markup = ''
  if (S.deferredRecovery && S.boot.recovery) markup += prompt('recover','history',lx('Arbeitskopie wiederherstellen'),when(S.boot.recovery.when))
  if (open) markup += prompt('navigate','layers-3',lx('Projekt fortsetzen'),S.name + (S.dirty ? ' · ' + lx('Ungespeicherte Änderungen') : ''))
  const cached=S.previews.get(S.plate.id)
  if(open&&cached?.token&&S.devices.some(d=>fitsDevice(d,cached.id,cached.hardware)&&canRequestPrint(d,S.meta.model,cached.tools?.length))) {
    markup+='<div class="home-print">'+btn('preview',lx('Vorschau'),'layers-3')+btn('printNow',lx('Druck starten'),'printer','primary')+'</div>'
  }else if(open&&canShare(cached)){
    markup+='<div class="home-print">'+btn('preview',lx('Vorschau'),'layers-3')+btn('shareCloud','Anycubic Cloud','cloud-upload','primary')+'</div>'
  }
  return markup
}
function deviceLine() {
  const device = linkedDevice()
  if (!device) return ''
  const printing = device.status?.online && device.status?.active && Number.isFinite(device.status?.percent)
  return '<span class="home-status"><i class="led ' + (device.status?.online?'on':'') + '"></i>' +
    h(deviceStatus(device)) + (printing?' · ' + fmt(device.status.percent,0) + ' %':'') + '</span>'
}
function machine() {
  const e = bed()
  const preset = S.profiles.machines?.find(x => x.id === S.setup.preset)
  const label = displayPrinter(e,preset)
  const mat = S.tools[S.slot-1] || S.tools[0]
  const detail = fmt(e.nozzle,2) + ' ' + lx('mm Düse ·') + ' ' + [e.W,e.D,e.H].map(x => fmt(x)).join(' × ') + ' mm'
  return heading(lx('Druckerprofil'),ib('renamePrinter','pencil',lx('Drucker umbenennen'),'','tiny')) +
    '<div class="home-machine"><button type="button" class="home-choose"' + act('printers','',lx('Drucker oder Düse wechseln')) + '>' +
    printerImage(e,'',true,linkedDevice() || null,preset?.id) +
    '<span class="home-machine-label"><strong class="clip" data-tip="' + h(label) + '">' + h(label) + '</strong><small>' + h(detail) +
    '</small><span id="home-print-state">' + deviceLine() + '</span></span>' + ic('chevrons-up-down',16) + '</button>' +
    '<div class="home-settings"><button type="button"' + act('preferences') + '>' + ic('sliders-horizontal',15) + h(modeLabels[S.mode]) +
    '</button><button type="button"' + act('navigate','filaments') + '>' + ic('spool',16) +
    '<span class="clip">' + h(mat?.material ? shortMat(mat.material) : lx('Filament')) + '</span></button></div></div>'
}
function shortcuts() {
  const links = [
    ['tours','compass',lx('Rundgänge')],
    ['examples','shapes',lx('Beispiele')],
    ['handbook','book-open',lx('Handbuch')],
    ['welcome','settings-2',lx('Einrichtung')]
  ]
  return '<div class="home-shortcuts">' + links.map(([action,icon,title]) =>
    '<button type="button"' + act(action) + '>' + ic(icon,18) + '<span>' + h(title) + '</span>' + ic('chevron-right',14) + '</button>').join('') + '</div>'
}
function home() {
  if (S.view !== 'home') return
  const page = $('#page')
  const previous = $('.home-main',page)
  const scroll = previous ? page.scrollTop : 0
  const focus = previous?.contains(document.activeElement) && document.activeElement.dataset
  const hero = '<section class="home-hero"><div class="home-art" aria-hidden="true"></div>' +
    '<div class="home-intro"><div class="home-wordmark"><h1>Kite Slicer</h1><button type="button" class="home-version' + (S.updateVersion?' has-update':'') + '"' + act('updates','',lx('Nach Updates suchen')) + '><span>' + h(S.updateVersion?'Update '+S.updateVersion:'v'+S.boot.version) + '</span></button></div>' +
    '<p>' + lx('Starte ein neues Projekt oder ziehe eine Datei hierher.') + '</p>' +
    '<div class="home-actions">' + btn('new',lx('Neues Projekt'),'plus','primary') + btn('open',lx('Datei öffnen'),'folder-open') + btn('cad',lx('Kite CAD'),'drafting-compass') + '</div></div></section>'
  page.innerHTML = '<main class="home-main" aria-label="' + lx('Startseite') + '">' + hero +
    '<div class="home-columns"><section class="home-projects">' + currentWork() + homeFiles() +
    '</section><aside class="home-side"><section>' + machine() + '</section>' + shortcuts() +
    '<label class="home-start"><input type="checkbox" id="start-on-home"' + (S.config.startHome===false?'':' checked') +
    '>' + lx('Beim Öffnen die Startseite zeigen') + '</label></aside></div></main>'
  $('#start-on-home').onchange = e => {
    S.config.startHome = e.currentTarget.checked
    saveSoon()
    if (!S.config.startHome) toast(lx('Kite startet beim nächsten Mal mit leerer Druckplatte.'))
  }
  page.scrollTop = scroll
  if (focus?.a) $$('button',page).find(x => x.dataset.a === focus.a && x.dataset.v === focus.v)?.focus({preventScroll:true})
}
export function registerHome() {
  on('printer', () => {
    const node = $('#home-print-state')
    if (!node) return
    const next = deviceLine()
    if (next !== node.innerHTML) node.innerHTML = next
  })
  use({home, recentPreview, homeForget: async id => {
    const index = S.boot.recent.findIndex(x => x.id === id)
    if (index < 0) return
    S.boot.recent = await api.forgetRecent(id)
    if (S.view !== 'home') return
    home()
    const files = $$('.home-file-open')
    ;(files[Math.min(files.length-1,index)] || $('.home-empty button'))?.focus({preventScroll:true})
    toast(lx('Eintrag entfernt. Die Datei bleibt gespeichert.'))
  }})
}

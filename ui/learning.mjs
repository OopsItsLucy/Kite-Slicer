import {lx} from './language.mjs'
import {
  S,
  $,
  use,
  run,
  call,
  on,
  modal,
  toast,
  h,
  ic,
  btn,
  fmt,
  grams,
  time,
  shortMat,
  saveSoon,
  err,
} from './base.mjs'
import { tours, tourBy, normalizeLearning, startIndex, fitTip } from '../core/learning.mjs'
import { bed, process } from './document.mjs'
import { displayPrinter } from './sidebar.mjs'
import { modeLabels } from './shell.mjs'

let live = null
const book = () => normalizeLearning(S.config.learning)
const button = (id, label, icon = '', cls = '', value = '') =>
  '<button type="button" class="btn small ' +
  cls +
  '" data-lesson="' +
  id +
  '" data-value="' +
  h(value) +
  '">' +
  ic(icon, 15) +
  h(label) +
  '</button>'
const small = (id, label, icon) =>
  '<button type="button" class="ib tiny" data-lesson="' +
  id +
  '" aria-label="' +
  h(label) +
  '" data-tip="' +
  h(label) +
  '">' +
  ic(icon, 15) +
  '</button>'
const demo = {
  boreDemo: ['bores', 'roof'],
  latticeDemo: ['lattice', 'sample'],
  braceDemo: ['braces', 'sample'],
  earDemo: ['ears', 'sample'],
}
const prepared = () => S.models.some((m) => m.role === 'part' && m.printable && !m.hidden)
function toursDialog() {
  if (S.working || $('dialog[open].lesson-list')) return
  pause()
  const saved = book()
  const card = (t) => {
    const n = startIndex(t, saved),
      done = saved[t.id]?.done
    const label = done ? lx('Wiederholen') : n ? lx('Fortsetzen') : lx('Starten')
    return (
      '<article style="--course:var(--' +
      t.color +
      ')"><div class="line"><span class="lesson-icon">' +
      ic(t.icon, 22) +
      '</span><small>' +
      h(
        done
          ? lx('Abgeschlossen')
          : n
            ? (lx('Schritt')+' ') + (n + 1) + ' von ' + t.steps.length
            : t.steps.length + (' '+lx('Schritte'))
      ) +
      '</small></div><h3>' +
      h(lx(t.title)) +
      '</h3><p>' +
      h(lx(t.detail)) +
      '</p><div class="lesson-meter">' +
      t.steps.map((_, i) => '<i class="' + (done || i < n ? 'complete' : '') + '"></i>').join('') +
      '</div><div class="line">' +
      button('start', label, done ? 'rotate-ccw' : 'play', '', t.id) +
      (n ? button('restart', lx('Von vorn'), '', 'ghost', t.id) : '') +
      '</div></article>'
    )
  }
  const d = modal({
    title: lx('Kite kennenlernen'),
    subtitle: lx('Du probierst die Schritte direkt an deiner Druckplatte aus.'),
    icon: 'compass',
    width: 838,
    cls: 'lesson-list',
    body: '<div class="lesson-choices">' + tours.map(card).join('') + '</div>',
    foot:
      ('<small class="grow">'+lx('Du entscheidest über alle Änderungen. Kein Rundgang startet einen Druck.')+'</small>') +
      btn('dismiss', lx('Schließen'), '', 'ghost'),
  })
  d.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lesson]')
    if (!b) return
    d.close()
    run('startTour', b.dataset.value, b.dataset.lesson === 'restart')
  })
}
function remember(done = false) {
  if (!live) return
  const { topic, index } = live
  S.config.learning = { ...book(), [topic.id]: { step: topic.steps[index].id, done } }
  saveSoon()
}
function pause() {
  if (!live) return
  const { observer, resize, tip, ring, frame } = live
  live = null
  observer.disconnect()
  resize.disconnect()
  cancelAnimationFrame(frame)
  tip.remove()
  ring.remove()
}
function sync(force = false) {
  if (!live) return
  if (force === true) live.scroll = true
  if (live.frame) return
  const seen = live
  live.frame = requestAnimationFrame(() => {
    if (!live || seen !== live) return
    live.frame = 0
    draw()
  })
}
function info(step) {
  const { id } = step
  let { copy, label, action, target } = step,
    detail = '',
    other = '',
    next = lx('Weiter'),
    stop = false
  copy=lx(copy)
  label=lx(label)
  const full = S.meta.cap > 1
  if (id === 'printer') {
    const b = bed()
    detail =
      displayPrinter() +
      ' · ' +
      fmt(b.nozzle, 2) +
      ' mm · ' +
      [b.W, b.D, b.H].map((x) => fmt(x)).join(' × ') +
      ' mm'
  }
  if (id === 'model') {
    stop = !prepared()
    detail = stop
      ? lx('Lege ein druckbares Modell auf die Platte.')
      : S.showcase
        ? lx('Der Spiralbecher ist ein Beispiel.')
        : S.models.length === 1
          ? S.models[0].name
          : S.models.length + (' '+lx('Objekte auf dieser Platte'))
    other = button('gear', lx('Zahnrad'), 'cog', 'ghost')
  }
  if (id === 'filament') {
    const slot = S.slot || 1,
      tool = S.tools[slot - 1]
    detail = tool ? (lx('Platz')+' ') + slot + ' · ' + shortMat(tool.material) : lx('Material wählen')
  }
  if (id === 'quality') {
    const p = process()
    detail =
      modeLabels[S.mode] +
      ' · ' +
      fmt(parseFloat(p.layer_height), 3) +
      ' mm · ' +
      p.wall_loops +
      (' '+lx('Wandlinien'))
    if (S.mode !== 'easy') {
      target = '#rail [data-a=mode][data-v=easy]'
      copy =
        lx('Du kannst deine aktuellen Einstellungen behalten. Im einfachen Modus wählst du ein Ziel und siehst direkt, welche Schichthöhe und Füllung verwendet werden.')
      action = 'easy'
      label = lx('Einfach anzeigen')
    }
  }
  if (id === 'slice') {
    const has = S.previews.has(S.plate.id)
    stop = !prepared() || !!S.meta.block
    detail = stop
      ? lx('Druckbares Modell und Maschinenprofil prüfen.')
      : has
        ? lx('Für diese Platte gibt es eine Vorschau.')
        : S.plate.name
    next = has ? lx('Vorschau öffnen') : lx('Platte slicen')
    if (stop) {
      label = lx('Modell öffnen')
      action = 'open'
    }
  }
  if (id === 'firstLayer' || id === 'layers' || id === 'save') {
    const p = S.preview
    if (p?.stats)
      detail =
        p.stats.layerCount + (' '+lx('Schichten ·')+' ') + grams(p.stats.total) + ' · ' + time(p.stats.seconds, true)
    if (id === 'save' && S.meta.v === 'Anycubic') {
      copy =
        lx('Vergleiche das genaue Modell und die Düse noch einmal mit dem Gerät. Du kannst G-Code lokal speichern oder eine geprüfte Kopie auf USB bzw. Speicherkarte ablegen. Starte am Drucker.')
      other = button('media', lx('Datenträger'), 'usb', 'ghost')
    }
  }
  if (id === 'analysis') {
    if (S.analysis) label = lx('Einfärbung aus')
    detail = (lx('Markierung ab')+' ') + fmt(S.config.overhangAngle, 1) + lx('° zur Senkrechten')
  }
  if (['analysis', 'orient', 'inspect', 'waste', 'brush'].includes(id) && !prepared()) {
    action = 'open'
    label = lx('Modell öffnen')
    target = '.import-group'
    detail = lx('Für diesen Schritt brauchst du ein Modell.')
  }
  if (['head', 'slots', 'brush', 'flush', 'waste'].includes(id)) {
    detail = displayPrinter() + ' · ' + S.tools.length + ' von ' + S.meta.cap + (' '+lx('Plätzen'))
    if (!full) {
      if (id === 'head') {
        copy =
          lx('Dein Profil ist für eine einzelne Zuführung eingerichtet. Für automatischen Mehrfarbdruck brauchst du eine passende Maschine, Ausrüstung und das dazugehörige Profil.')
        action = 'printers'
        label = lx('Profil wählen')
      } else if (id === 'slots') {
        copy =
          lx('Bei diesem Profil stellt der erste Platz das eingelegte Material dar. Verknüpfe für die Bestandsführung die tatsächliche Rolle in der Filamentansicht.')
        action = 'material'
        label = lx('Material ansehen')
      } else if (id === 'brush') {
        copy =
          lx('Das Bemalen mit verschiedenen Druckfarben erfordert weitere Plätze. Bei einer einzelnen Zuführung kannst du weiterhin z. B. Stützbereiche anmalen.')
      } else if (id === 'flush') {
        copy =
          lx('Bei einer einzelnen Zuführung gibt es hier keine Spülmatrix. Schichtweise Änderungen erfordern eine passende Wechsel- oder Pausenfunktion der Firmware. Prüfe das vor dem Einsatz.')
        action = 'hardware'
        label = lx('Profil prüfen')
      } else {
        copy =
          lx('Auch einfarbig lohnt der Vergleich von Zeit und Menge. Nutze das Ergebnis aus der Vorschau, um deine Restmenge zu prüfen.')
      }
    } else if ((id === 'brush' || id === 'flush') && S.tools.length < 2) {
      action = 'channels'
      label = lx('Plätze einrichten')
      copy =
        lx('Für diese Funktion brauchst du mindestens zwei belegte Plätze im Projekt. Wähle die tatsächlich vorhandenen Materialien und prüfe ihre Reihenfolge.')
    }
  }
  if (id === 'roll') detail = (S.inventory.spools || []).filter((s) => !s.archived).length + (' '+lx('aktive Spulen'))
  if (id === 'slot') {
    const d = S.currentDevice
    if (d) {
      detail = d.name
      action = ''
      label = ''
    }
  }
  return { target, copy, label, action, detail, next, stop, other }
}
function draw() {
  const t = live,
    { topic, tip, ring, index } = t,
    step = topic.steps[index]
  if (S.working || t.waiting || $('dialog[open],.pop-menu')) {
    tip.hidden = ring.hidden = true
    return
  }
  const wrong = step.view !== S.view || (step.view === 'preview' && (S.preview?.external || !S.preview))
  const final = index === topic.steps.length - 1
  const detail = info(step)
  let el = !wrong ? $(detail.target) : null
  if (!el?.getClientRects().length) el = wrong ? null : $('.nav-tab.current')
  if (t.scroll && el) {
    el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
    t.scroll = false
  }
  const b = el?.getBoundingClientRect()
  const stamp = topic.steps
    .map((x, i) => '<i class="' + (i < index ? 'complete' : i === index ? 'here' : '') + '"></i>')
    .join('')
  const top =
    '<div class="lesson-head">' +
    small('all', lx('Alle Rundgänge'), 'compass') +
    '<b class="clip">' +
    h(lx(topic.title)) +
    '</b><small>' +
    (index + 1) +
    ' / ' +
    topic.steps.length +
    '</small>' +
    small('fold', t.folded ? lx('Einblenden') : lx('Einklappen'), t.folded ? 'chevron-down' : 'chevron-up') +
    small('pause', lx('Rundgang pausieren'), 'x') +
    '</div>'
  const bottom =
    '<div class="line lesson-bottom">' +
    (index ? button('back', lx('Zurück'), 'arrow-left', 'ghost') : button('pause', lx('Später'), '', 'ghost')) +
    (wrong
      ? button('return', lx('Zum Schritt'), 'arrow-right', 'primary')
      : detail.stop
        ? ('<small>'+lx('Warte auf Modell')+'</small>')
        : button(
            'next',
            final ? lx('Abschließen') : detail.next,
            final ? 'check' : 'arrow-right',
            'primary icon-r'
          )) +
    '</div>'
  const body =
    top +
    (t.folded
      ? ''
      : '<div class="lesson-meter">' +
        stamp +
        '</div><div class="lesson-copy"><h3>' +
        h(lx(step.title)) +
        '</h3><p>' +
        h(
          wrong
            ? lx('Du hast die Ansicht gewechselt. Kehre zum Schritt zurück oder pausiere den Rundgang.')
            : detail.copy
        ) +
        '</p>' +
        (!wrong && detail.detail ? '<strong>' + h(detail.detail) + '</strong>' : '') +
        (!wrong && detail.action
          ? '<div class="row wrap">' +
            button('action', detail.label, 'arrow-up-right') +
            detail.other +
            '</div>'
          : '') +
        '</div>' +
        bottom)
  if (t.last !== body) {
    t.last = body
    tip.innerHTML = body
  }
  tip.hidden = false
  const visible =
    b && !t.folded && b.left >= 0 && b.top >= 0 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1
  ring.hidden = !visible
  if (visible)
    Object.assign(ring.style, {
      width: b.width + 8 + 'px',
      height: b.height + 8 + 'px',
      left: b.left - 4 + 'px',
      top: b.top - 4 + 'px',
    })
  const p = fitTip(visible ? b : null, tip.offsetWidth, tip.offsetHeight, innerWidth, innerHeight)
  if (!visible) {
    p.left = Math.max(8, innerWidth - tip.offsetWidth - 18)
    p.top = 78
  }
  tip.style.left = p.left + 'px'
  tip.style.top = p.top + 'px'
}
async function display(t, index) {
  if (t !== live) return
  const step = t.topic.steps[index]
  if (!step) return
  if (S.view === 'preview' && S.preview?.external) {
    pause()
    toast(lx('Schließe zuerst die externe Druckvorschau.'), 'info')
    return
  }
  if (step.view === 'preview') {
    if (!S.previews.has(S.plate.id) && S.view !== 'preview') {
      const i = t.topic.steps.findIndex((s) => s.id === 'slice')
      if (i >= 0) return display(t, i)
      return
    }
    if (S.view !== 'preview') await call('preview')
    if (S.view !== 'preview') return
  } else if (step.view === 'filaments') await call('stockTab', step.id === 'plan' ? 'supply' : 'rolls')
  else if (step.view === 'history') await call('historyTab', step.id === 'stats' ? 'compare' : 'journal')
  else if (S.view !== step.view) await call('navigate', step.view)
  if (live !== t) return
  t.index = index
  t.folded = false
  remember()
  sync(true)
}
async function advance(t) {
  const step = t.topic.steps[t.index]
  if (info(step).stop) return
  if (t.index === t.topic.steps.length - 1) {
    remember(true)
    pause()
    const d = modal({
      title: lx('Rundgang abgeschlossen'),
      subtitle: lx(t.topic.title),
      icon: 'circle-check',
      width: 460,
      body: ('<p class="copy">'+lx('Du kannst jeden Rundgang mit F1 wiederholen. Dein Projekt bleibt geöffnet.')+'</p>'),
      foot:
        ('<button type="button" class="btn" data-again>'+lx('Weitere Rundgänge')+'</button>') +
        btn('dismiss', lx('Fertig'), 'check', 'primary'),
    })
    $('[data-again]', d).onclick = () => {
      d.close()
      run('tours')
    }
    return
  }
  if (step.id === 'slice') {
    await call('preview')
    if (S.view !== 'preview' || !S.preview || S.preview.external) return
  }
  await display(t, t.index + 1)
}
async function perform(step) {
  const { action } = info(step)
  if (!action) return
  if (Object.hasOwn(demo, action)) return call(...demo[action])
  if (action === 'plan') return call('stockTab', 'supply')
  if (action === 'journal') return call('historyTab', 'journal')
  if (action === 'material') return call('material', S.slot || 1)
  if (action === 'easy') return call('mode', 'easy')
  if (action === 'paint') return call('tool', 'paint')
  return call(action)
}
async function act(t, key) {
  if (live !== t || t.waiting || S.working) return
  if (key === 'pause') {
    pause()
    toast(lx('Pausiert. Mit F1 unter „Rundgänge“ fortsetzen.'), 'info')
    return
  }
  if (key === 'fold') {
    t.folded = !t.folded
    sync(true)
    return
  }
  if (key === 'all') {
    toursDialog()
    return
  }
  t.waiting = true
  try {
    if (key === 'next') await advance(t)
    else if (key === 'back') await display(t, t.index - 1)
    else if (key === 'return') await display(t, t.index)
    else if (key === 'action') await perform(t.topic.steps[t.index])
    else if (key === 'gear') await call('shape', 'gear')
    else if (key === 'media') await call('printMedia')
  } catch (e) {
    if (!/Abgebrochen|Cancelled/.test(err(e))) toast(err(e), 'error')
  } finally {
    t.waiting = false
    sync(true)
  }
}
async function startTour(id = 'first', restart = false) {
  const topic = tourBy(id)
  if (!topic || S.working) return
  if (S.view === 'preview' && S.preview?.external) {
    toast(lx('Bitte zuerst die externe Vorschau schließen.'), 'info')
    return
  }
  pause()
  const tip = document.createElement('aside'),
    ring = document.createElement('div')
  tip.className = 'lesson-tip'
  tip.setAttribute('aria-label', lx('Rundgang'))
  tip.setAttribute('aria-live', 'polite')
  ring.className = 'lesson-ring'
  ring.setAttribute('aria-hidden', 'true')
  ring.hidden = tip.hidden = true
  for (const el of [tip, ring]) el.style.setProperty('--course', 'var(--' + topic.color + ')')
  document.body.append(ring, tip)
  const observer = new MutationObserver(() => sync())
  observer.observe(document.body, { childList: true })
  const resize = new ResizeObserver(() => sync())
  resize.observe($('#frame'))
  resize.observe($('#rail'))
  resize.observe(tip)
  const index = restart === true ? 0 : startIndex(topic, S.config.learning)
  const t = (live = { tip, ring, topic, index, observer, resize, scroll: true, waiting: true })
  tip.onclick = (e) => {
    const b = e.target.closest('[data-lesson]')
    if (b) act(t, b.dataset.lesson)
  }
  try {
    await display(t, index)
  } catch (e) {
    pause()
    throw e
  } finally {
    t.waiting = false
    sync(true)
  }
}
export function registerLearning() {
  use({ tours: toursDialog, startTour, pauseTour: pause, tourRefresh: sync })
  on('change', () => sync(true))
  on('selection', () => sync())
  on('route', ({ key }) => {
    const t = live
    if (!t || t.waiting) return
    if (key === 'preview' && S.preview?.external) {
      pause()
      return
    }
    if (key === 'preview' && t.topic.steps[t.index]?.id === 'slice') {
      t.index++
      remember()
    }
    sync(true)
  })
  on('backup-restored', pause)
  document.addEventListener('click', () => sync(), true)
  document.addEventListener('scroll', () => sync(), true)
  document.addEventListener(
    'keydown',
    (e) => {
      if (
        !live ||
        e.key !== 'Escape' ||
        $('dialog[open],.pop-menu') ||
        S.working ||
        e.target.closest?.('input,textarea,select,[contenteditable=true]')
      )
        return
      e.preventDefault()
      e.stopPropagation()
      act(live, 'pause')
    },
    true
  )
}

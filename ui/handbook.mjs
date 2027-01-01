import {lx,isEnglish} from './language.mjs'
import { S, $, $$, ic, btn, modal, call, run, saveSoon, toast, h } from './base.mjs'
import { commandText } from '../core/command-english.mjs'
import { chapters, makeBook, bookState, searchBook } from '../core/handbook.mjs'

let cache
async function loadBook() {
  if (!cache) {
    cache = Promise.all(
      chapters.map(async (c) => {
        const page = await fetch('/docs/' + c.id + '.md')
        if (!page.ok) throw Error((lx('Handbuch unvollständig ·')+' ') + c.title)
        return [c.id, await page.text()]
      })
    )
      .then((pages) => makeBook(Object.fromEntries(pages)))
      .catch((e) => {
        cache = null
        throw e
      })
  }
  return cache
}
const keyOf = (r) => r.id + (r.value == null ? '' : '/' + r.value)
const launchNames = {
  renamePrinter: 'Drucker umbenennen',
  'ledges/shelf': 'Ausleger testen',
  'ledges/flange': 'Flansch testen',
  colorSteps: 'Farbwechsel sparen',
  'bores/roof': 'Querbohrung testen',
  'bores/step': 'Senkung testen',
  workspaces: 'Arbeitsplätze',
  printers: 'Drucker wählen',
  toolbox: 'Werkzeugkasten',
  systemTest: 'Systemtest',
}
function tool(verb, icon, label, disabled = false) {
  return (
    '<button class="ib" type="button" aria-label="' +
    h(label) +
    '" data-tip="' +
    h(label) +
    '" data-hb="' +
    verb +
    '"' +
    (disabled ? ' disabled' : '') +
    '>' +
    ic(icon, 17) +
    '</button>'
  )
}
function navEntry(id, title, info = '') {
  return (
    '<button type="button" class="hb-nav-item" data-read="' +
    h(id) +
    '"><span>' +
    h(title) +
    '</span>' +
    (info ? '<small>' + h(info) + '</small>' : '') +
    '</button>'
  )
}
function bookShell() {
  return (
    '<div class="hb-wrap"><aside class="hb-side">' +
    '<label class="hb-find">' +
    ic('search', 16) +
    ('<input type="search" spellcheck="false" maxlength="130" autocomplete="off" placeholder="'+lx('Im Handbuch suchen')+'" aria-label="'+lx('Im Handbuch suchen')+'" autofocus></label>') +
    ('<div class="hb-tabs"><button type="button" data-hb="index">'+lx('Inhalt')+'</button><button type="button" data-hb="starred">') +
    ic('bookmark', 14) +
    (lx('Lesezeichen')+'</button></div>') +
    '<small class="hb-count" role="status"></small><nav class="hb-nav"></nav></aside>' +
    '<section class="hb-main"><div class="hb-toolbar">' +
    tool('back', 'arrow-left', lx('Zurück'), true) +
    tool('forth', 'arrow-right', lx('Vorwärts'), true) +
    '<div class="hb-place"></div>' +
    tool('shrink', 'minus', lx('Kleinere Schrift')) +
    tool('grow', 'plus', lx('Größere Schrift')) +
    tool('home', 'arrow-up', lx('Zum Kapitelanfang')) +
    '</div>' +
    ('<article class="hb-page" tabindex="0" aria-label="'+lx('Anleitung')+'"></article></section></div>')
  )
}
export async function handbook(start) {
  if ($('dialog.handbook[open]')) return
  const book = await loadBook()
  if ($('dialog.handbook[open]')) return
  const welcome = !!$('dialog.welcome[open]')
  const state = bookState(book, S.config.handbook),
    initial = state.last
  let current = null,
    mode = 'index',
    nextTimer,
    history = [],
    index = -1
  const commands = new Map((call('toolCommands') || []).map((r) => [keyOf(r), r]))
  const d = modal({
    title: welcome ? 'Kite Slicer · Handbook' : lx('Handbuch'),
    subtitle: welcome
      ? 'Close this guide to finish setup.'
      : book.pages.length + (' '+lx('Kapitel · auch ohne Internet verfügbar')),
    icon: 'book-open',
    width: 1120,
    cls: 'handbook',
    body: bookShell(),
    foot:
      '<span class="hb-location grow"></span>' +
      (welcome
        ? ''
        : btn('guideJump', lx('Rundgänge'), 'compass', 'ghost', 'tours') +
          btn('guideJump', lx('Kurzanleitung'), 'circle-help', 'ghost', 'help')) +
      btn('dismiss', welcome ? 'Back to setup' : lx('Fertig'), '', 'primary'),
    onClose: () => clearTimeout(nextTimer),
  })
  const el = (q) => $(q, d),
    input = el('.hb-find input'),
    nav = el('.hb-nav'),
    page = el('.hb-page'),
    count = el('.hb-count')
  const button = (name) => el('[data-hb="' + name + '"]')
  const store = () => {
    S.config.handbook = { ...state, marked: state.marked.slice() }
    saveSoon()
  }
  function mark() {
    for (const b of $$('[data-star]', d)) {
      const active = state.marked.includes(b.dataset.star)
      b.setAttribute('aria-pressed', String(active))
      const name = active ? lx('Lesezeichen entfernen') : lx('Lesezeichen setzen')
      b.setAttribute('aria-label', name)
      b.dataset.tip = name
    }
    for (const b of $$('.hb-nav-item', d)) {
      const target = book.entries.get(b.dataset.read)
      const active =
        current?.id === target.id ||
        (mode === 'index' && target.id === current?.doc && target.id === target.doc)
      if (active) b.setAttribute('aria-current', 'location')
      else b.removeAttribute('aria-current')
    }
  }
  function renderIndex(reveal = false) {
    const q = input.value.trim()
    const offset = nav.scrollTop
    count.hidden = !q
    for (const b of $$('.hb-tabs button', d))
      b.setAttribute('aria-pressed', String(!q && b.dataset.hb === mode))
    if (q) {
      const hits = searchBook(book, q)
      count.textContent = hits.length
        ? hits.length === 45
          ? lx('Erste 45 Treffer')
          : hits.length + (' '+lx('Treffer'))
        : lx('Keine Treffer')
      nav.innerHTML =
        hits.map((r) => navEntry(r.key, r.title, r.snippet)).join('') ||
        ('<p class="hb-empty">'+lx('Versuche ein einzelnes Wort wie „Spule“, „Kamera“ oder „Überhang“.')+'</p>')
    } else if (mode === 'starred') {
      const pins = state.marked.map((k) => book.entries.get(k))
      nav.innerHTML =
        pins.map((s) => navEntry(s.id, s.label, s.depth === 1 ? '' : s.parent)).join('') ||
        ('<p class="hb-empty">'+lx('Setze neben einer Überschrift ein Lesezeichen. So findest du wichtige Schritte hier schnell wieder.')+'</p>')
    } else {
      let last = '',
        menu = ''
      if (initial) {
        const sec = book.entries.get(initial)
        menu = ('<h3>'+lx('Zuletzt gelesen')+'</h3>') + navEntry(sec.id, sec.label)
      }
      for (const p of book.pages) {
        if (p.group !== last) {
          menu += '<h3>' + h(lx(p.group)) + '</h3>'
          last = p.group
        }
        menu += navEntry(p.id, p.title)
      }
      nav.innerHTML = menu
    }
    mark()
    nav.scrollTop = q ? 0 : offset
    if (reveal && mode === 'index' && !q) {
      const active = $$('.hb-nav [aria-current]', d).at(-1)
      if (
        active &&
        (active.offsetTop < nav.scrollTop ||
          active.offsetTop + active.offsetHeight > nav.scrollTop + nav.clientHeight)
      )
        nav.scrollTop = Math.max(0, active.offsetTop - 72)
    }
  }
  function shortcuts(section) {
    if (welcome) return ''
    const links = section.actions
      .map((key) => {
        const cmd = commands.get(key)
        if (!cmd) return ''
        const ok = call('canCommand', cmd) !== false
        const label = ((section.doc === 'ENGLISH'||isEnglish()) && commandText(cmd).title) || lx(launchNames[key]) || cmd.title
        return (
          '<button type="button" class="btn small" data-hb-tool="' +
          key +
          '"' +
          (!ok
            ? ' disabled data-tip="Zuerst ein passendes Modell, eine Vorschau oder ein Gerät auswählen."'
            : '') +
          '>' +
          ic(cmd.icon, 15) +
          h(label) +
          ic('arrow-up-right', 13) +
          '</button>'
        )
      })
      .join('')
    return links ? '<div class="hb-shortcuts">' + links + '</div>' : ''
  }
  function article(doc) {
    const list = doc.sections.filter((s) => s.depth === 2)
    const toc =
      list.length > 1
        ? '<div class="hb-toc">' +
          list
            .map((s) => '<button type="button" data-read="' + s.id + '">' + h(s.label) + '</button>')
            .join('') +
          '</div>'
        : ''
    let out = ''
    for (const s of doc.sections) {
      const title = '<h' + s.depth + '>' + h(s.label) + '</h' + s.depth + '>'
      const pin =
        '<button type="button" class="ib hb-star" data-star="' +
        s.id +
        '">' +
        ic('bookmark', 17) +
        '</button>'
      out +=
        '<section data-section="' +
        s.id +
        '"><div class="hb-heading">' +
        title +
        pin +
        '</div>' +
        (s.depth === 1 ? shortcuts(s) + toc : s.actions !== doc.actions ? shortcuts(s) : '') +
        s.html +
        '</section>'
    }
    const position = book.pages.indexOf(doc),
      prev = book.pages[position - 1],
      next = book.pages[position + 1]
    out +=
      '<div class="hb-bottom">' +
      (prev
        ? '<button type="button" data-read="' +
          prev.id +
          '">' +
          ic('arrow-left', 14) +
          h(prev.title) +
          '</button>'
        : '') +
      (next
        ? '<button type="button" data-read="' +
          next.id +
          '">' +
          h(next.title) +
          ic('arrow-right', 14) +
          '</button>'
        : '') +
      '</div>'
    page.lang = doc.id === 'ENGLISH' ? 'en' : 'de'
    page.innerHTML = out
    el('.hb-place').textContent = lx(doc.group) + '   /   ' + doc.title
  }
  function scale() {
    page.dataset.size = String(state.size)
    button('shrink').disabled = state.size === 0
    button('grow').disabled = state.size === 2
  }
  function navigate(key, remember = true) {
    const section = book.entries.get(key)
    if (!section) return
    if (remember && current?.id !== key) {
      history = history.slice(0, index + 1)
      history.push(key)
      if (history.length > 90) history.shift()
      index = history.length - 1
    }
    const doc = book.docs.get(section.doc)
    if (section.doc !== current?.doc) article(doc)
    current = section
    button('back').disabled = index <= 0
    button('forth').disabled = index >= history.length - 1
    el('.hb-location').textContent =
      (lx('Kapitel')+' ') + (book.pages.indexOf(doc) + 1) + ' '+lx('von')+' ' + book.pages.length + ' · ' + doc.title
    for (const row of $$('[data-section]', d))
      row.classList.toggle('hb-focus', row.dataset.section === key && section.depth !== 1)
    mark()
    const target = el('[data-section="' + key + '"]')
    page.scrollTop = section.depth === 1 ? 0 : Math.max(0, target.offsetTop - 8)
    const selected = $$('.hb-nav [aria-current]', d).at(-1)
    if (
      selected &&
      (selected.offsetTop < nav.scrollTop ||
        selected.offsetTop + selected.offsetHeight > nav.scrollTop + nav.clientHeight)
    )
      nav.scrollTop = Math.max(0, selected.offsetTop - 72)
    if (remember || index > -1) {
      state.last = key
      store()
    }
  }
  function move(step) {
    if (history[index + step]) {
      index += step
      navigate(history[index], false)
    }
  }
  function show(tab) {
    mode = tab
    input.value = ''
    clearTimeout(nextTimer)
    renderIndex(true)
  }
  function changePin(id) {
    if (!book.entries.has(id)) return
    const on = state.marked.includes(id)
    if (!on && state.marked.length >= 60) {
      toast(lx('Du kannst bis zu 60 Lesezeichen setzen.'), 'info')
      return
    }
    state.marked = on ? state.marked.filter((k) => k !== id) : [id, ...state.marked]
    store()
    mark()
    if (mode === 'starred' && !input.value.trim()) renderIndex()
  }
  d.addEventListener('click', (event) => {
    const b = event.target.closest('button')
    if (!b || b.disabled) return
    const { hb, read, star, hbTool } = b.dataset
    if (read) {
      navigate(read)
      return
    }
    if (star) {
      changePin(star)
      return
    }
    if (hbTool) {
      const command = commands.get(hbTool)
      if (!command || call('canCommand', command) === false) return
      d.close()
      run('performCommand', command)
      return
    }
    if (hb === 'index' || hb === 'starred') show(hb)
    if (hb === 'home') navigate(current.doc)
    if (hb === 'back' || hb === 'forth') move(hb === 'back' ? -1 : 1)
    if (hb === 'grow' || hb === 'shrink') {
      state.size = Math.max(0, Math.min(2, state.size + (hb === 'grow' ? 1 : -1)))
      scale()
      store()
    }
  })
  input.oninput = () => {
    clearTimeout(nextTimer)
    nextTimer = setTimeout(() => renderIndex(), 75)
  }
  d.addEventListener('keydown', (e) => {
    if (e.isComposing) return
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault()
      e.stopPropagation()
      input.focus()
      input.select()
    }
    if (e.key === 'Escape' && input.value) {
      e.preventDefault()
      e.stopPropagation()
      show('index')
      input.focus()
      return
    }
    if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault()
      move(e.key === 'ArrowLeft' ? -1 : 1)
      return
    }
    if (e.target === input && (e.key === 'Enter' || e.key === 'ArrowDown')) {
      e.preventDefault()
      clearTimeout(nextTimer)
      renderIndex()
      const first = nav.querySelector('button')
      if (!first) return
      if (e.key === 'ArrowDown') first.focus()
      else navigate(first.dataset.read)
    } else if (nav.contains(e.target) && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault()
      const hits = $$('.hb-nav-item', nav),
        i = hits.indexOf(e.target)
      if (e.key === 'ArrowUp' && !i) input.focus()
      else hits[i + (e.key === 'ArrowDown' ? 1 : -1)]?.focus()
    }
  })
  scale()
  renderIndex()
  const initialDoc = book.entries.has(start) ? start : isEnglish()?'ENGLISH':initial||'EINSTIEG'
  navigate(initialDoc)
  return d
}

'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { chapters, makeBook, bookInline, bookState, searchBook, topicDocs } = require('../core/handbook.mjs')
const { load } = require('../tools/handbook.cjs')
const pages = load(),
  book = makeBook(pages)
test('all help topics and internal buttons resolve to packaged chapters', () => {
  assert.ok(book.sections.length >= 180)
  assert.equal(chapters.length, book.pages.length)
  assert.equal(Object.keys(pages).length, chapters.length)
  assert.equal(book.entries.size, book.sections.length)
  for (const key of Object.values(topicDocs)) assert.ok(book.entries.has(key))
  for (const s of book.sections) {
    assert.match(s.id, /^[A-Z-]+(?:\/[a-z0-9-]+)?$/)
    assert.ok(book.docs.has(s.doc))
    assert.ok(s.label)
    for (const m of s.html.matchAll(/data-read="([^"]+)"/g)) assert.ok(book.docs.has(m[1]))
    assert.doesNotMatch(s.html, /<(?:a |img|script|iframe)|(?:href|src|data-a)=/i)
  }
})
test('English quick start chapters invoke the same local tools', () => {
  for (const [section, tool] of [
    ['rename-a-printer', 'renamePrinter'],
    ['find-a-command-in-english', 'search'],
    ['try-a-self-supporting-ramp', 'ledges/shelf'],
    ['use-partial-spools', 'restRolls'],
  ]) {
    const page = book.sections.find((s) => s.id === 'ENGLISH/' + section)
    assert.ok(page.actions.includes(tool))
  }
})
test('keyboard search can open the printer editor or a topic without a cloud connection', () => {
  for (const [text, expected] of [
    ['Druckernamen ändern', 'EINSTIEG/drucker-umbenennen'],
    ['Beide Rechenmodule', 'EINSTIEG/beide-rechenmodule-prufen'],
    ['Kobra 2 Pro', 'ANYCUBIC'],
    ['Kobra2Pro', 'ANYCUBIC'],
    ['English quick start', 'ENGLISH'],
    ['rename a printer', 'ENGLISH/rename-a-printer'],
    ['partial spools', 'ENGLISH/use-partial-spools'],
    ['Schraegen', 'SCHRAEGEN'],
    ['Farbwechsel sparen', 'FARBSTUFEN'],
    ['Spule leer', 'REICHWEITE'],
    ['Restmenge', 'REICHWEITE'],
    ['live kamera', 'EINSTIEG/8-kamera-und-zeitraffer'],
  ]) {
    const first = searchBook(book, text)[0]
    assert.ok(first?.key === expected || first?.key.startsWith(expected + '/'), text + ' → ' + first?.key)
  }
  assert.deepEqual(book.entries.get('EINSTIEG/drucker-umbenennen').actions, ['renamePrinter'])
  assert.equal(searchBook(book, '      ').length, 0)
  assert.ok(searchBook(book, 'druck', 4).length <= 4)
})
test('only an allowlisted chapter becomes a reader link, all markup stays inert', () => {
  const html = bookInline(
    '<a onclick="print()">[Open](../config) [Local](LAGER.md) [External](https://example.com) **<script>**'
  )
  assert.match(html, /data-read="LAGER"/)
  assert.doesNotMatch(html, /<script|<a|data-a=|href=|https:/)
  assert.equal((html.match(/<button/g) || []).length, 1)
  const b = makeBook({
    ...pages,
    LAGER: '# Title\n## <button data-a="image">\n~~~\n</code><svg/onload=bad>\n~~~\n',
  })
  assert.doesNotMatch(b.pages.find((p) => p.id === 'LAGER').sections[1].html, /<svg|<button|<script/)
  assert.throws(() => makeBook({ ...pages, LAGER: '# Title\n~~~\n' }), /Unvollständig/)
})
test('old reader preferences cannot point outside the current handbook', () => {
  const state = bookState(book, {
    marked: ['SCHRAEGEN', 'SCHRAEGEN', 'EINSTIEG', 'fake', '../../x', null],
    last: 'bad',
    size: 10,
  })
  assert.deepEqual(state, { marked: ['SCHRAEGEN', 'EINSTIEG'], last: null, size: 1 })
  assert.equal(bookState(book, { marked: book.sections.map((s) => s.id) }).marked.length, 60)
  assert.deepEqual(bookState(book, { marked: null, last: 'LAGER', size: 0 }), {
    marked: [],
    last: 'LAGER',
    size: 0,
  })
})

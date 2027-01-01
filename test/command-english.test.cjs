'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { commandEnglish, commandText, englishSetting } = require('../core/command-english.mjs')
const { nativeTypes } = require('../core/types.mjs')
const { options } = require('../core/options.mjs')
const { makeCatalog, filterCatalog } = require('../core/toolkit.mjs')
test('command translations are keyed by both operation and argument', () => {
  const commands = Object.entries(commandEnglish).map(([key, title]) => {
    const [id, value] = key.split('/')
    const item = { id, value, title: 'Titel', keywords: '' }
    assert.equal(commandText(item).title, title)
    assert.ok(title.trim().length)
    assert.doesNotMatch(title, /[<>]/)
    return item
  })
  assert.ok(commands.length >= 191)
  const catalog = makeCatalog(commands)
  for (const [text, command] of [
    ['rename printer', 'renamePrinter'],
    ['leftover spools', 'restRolls'],
    ['english quick start', 'handbook/ENGLISH'],
  ]) {
    assert.ok(
      filterCatalog(catalog, text).some((r) => r.id === command),
      text
    )
  }
  assert.equal(commandText({ id: 'ledges', value: 'flange' }).title, 'Try a hollow flange')
  assert.equal(commandText({ id: 'ledges' }).title, 'Self-supporting ramps')
})
test('preserve arbitrary user names, ids and unavailable keys', () => {
  const item = { id: 'chooseObject', value: 'renamePrinter', title: 'Drucker & Buch <Test>' }
  assert.equal(commandText(item).title, '')
  assert.equal(item.title, 'Drucker & Buch <Test>')
  for (const id of ['constructor', '__proto__', 'toString', 'jumpPlate', 'journalReview', 'unknown'])
    assert.equal(commandText({ id }).title, '')
  assert.equal(commandText({ id: 'handbook', value: 0 }).title, '')
})
test('the entire settings catalogue remains searchable by its English name', () => {
  const seen = new Set()
  for (const engine of Object.keys(nativeTypes))
    for (const opt of options(engine).all) {
      const key = opt.key
      const txt = commandText({ id: 'revealSetting', value: key })
      assert.equal(txt.title, englishSetting(key))
      assert.ok(txt.title.trim().length)
      assert.doesNotMatch(txt.title, /_/)
      assert.ok(txt.terms.includes(txt.title))
      seen.add(key)
    }
  assert.ok(seen.size >= 281)
  assert.equal(englishSetting('elefant_foot_compensation'), "Elephant's foot compensation")
  assert.equal(englishSetting('initial_layer_print_height'), 'First layer height')
  assert.equal(englishSetting('xy_hole_compensation'), 'XY hole compensation')
})

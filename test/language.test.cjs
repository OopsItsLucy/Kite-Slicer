'use strict'
const test = require('node:test')
const A = require('node:assert/strict')
const {
  setLanguage,
  uiLanguage,
  isEnglish,
  numberLocale,
  lx,
  labels,
  localSetting,
  languageOptions,
} = require('../ui/language.mjs')
const { english } = require('../ui/english.mjs')
const { englishFields } = require('../ui/fields-en.mjs')
const { options, groups, specs } = require('../core/options.mjs')
const { roles } = require('../core/motion.mjs')

test('a language switch changes labels without altering the underlying display codes', () => {
  const dynamic = labels({ prepare: 'Vorbereiten', expert: 'Experte' })
  A.equal(uiLanguage(), 'de')
  A.equal(dynamic.prepare, 'Vorbereiten')
  A.equal(numberLocale(), 'de-DE')
  setLanguage('en')
  A.equal(dynamic.prepare, 'Prepare')
  A.equal(dynamic.expert, 'Expert')
  A.equal(isEnglish(), true)
  A.match(languageOptions(), /value="en" selected/)
  A.equal(lx('Drucker umbenennen'), 'Rename printer')
  A.equal(lx('K1 · custom printer'), 'K1 · custom printer')
  A.equal(lx('constructor'), 'constructor')
  A.equal(lx('__proto__'), '__proto__')
  A.equal(lx(null), null)
  A.equal(setLanguage('invalid'), 'de')
  A.equal(dynamic.expert, 'Experte')
  A.equal(lx('Namen speichern'), 'Namen speichern')
  A.match(languageOptions(), /value="de" selected/)
})
test('every process setting on both backends has an English title and contextual help', () => {
  const keys = new Set(specs.map((o) => o.key))
  keys.add('flush_into_objects')
  A.deepEqual(new Set(Object.keys(englishFields)), keys)
  for (const [, pair] of Object.entries(englishFields)) {
    A.equal(pair.length, 2)
    A.ok(pair[0].trim() && pair[1].trim().length > 10)
  }
  setLanguage('en')
  try {
    for (const name of ['cp', 'orca']) {
      const { all, objectOnly } = options(name)
      for (const o of all.concat(objectOnly)) {
        const before = structuredClone(o),
          en = localSetting(o)
        A.deepEqual(o, before)
        A.equal(en.key, o.key)
        A.equal(en.label, englishFields[o.key][0])
        A.equal(en.desc, englishFields[o.key][1])
        A.equal(en.kind, o.kind)
        A.equal(en.base, o.base)
        A.deepEqual(
          en.choices?.map((c) => c.value),
          o.choices?.map((c) => c.value)
        )
        A.doesNotMatch(
          [en.label, en.desc, en.sub, ...(en.choices || []).map((c) => c.label)].join(' '),
          /[äöüß]/iu
        )
      }
    }
    for (const g of groups) A.notEqual(lx(g.label), g.label)
    for (const [role] of roles) A.notEqual(lx(role), role)
  } finally {
    setLanguage('de')
  }
  A.equal(localSetting(specs[0]), specs[0])
})
test('static interface labels contain plain text, never markup', () => {
  A.ok(Object.keys(english).length > 850)
  A.equal(Object.isFrozen(english), true)
  for (const [de, en] of Object.entries(english)) {
    A.ok(en.length, de)
    A.doesNotMatch(en, /[<>\x00-\x08\x0e-\x1f]/, de)
  }
})

test('all quick-start cards keep their action IDs and translated text in both languages', () => {
  const { quickTopics, englishTopics } = require('../core/quick-guide.mjs')
  A.equal(quickTopics.length, englishTopics.length)
  A.ok(quickTopics.length >= 12)
  for (const [i, t] of quickTopics.entries()) {
    const page = englishTopics[i]
    A.equal(page.id, t.id)
    A.equal(page.icon, t.icon)
    A.equal(page.items.length, t.items.length)
    A.ok(page.title && page.lead)
    for (const [n, item] of t.items.entries()) {
      const translated = page.items[n]
      A.ok(translated[0] && translated[1].length > 12)
      A.equal(!!translated[2], !!item[2])
      A.deepEqual(translated.slice(3), item.slice(3))
    }
  }
  const { tours } = require('../core/learning.mjs')
  setLanguage('en')
  try {
    for (const t of tours)
      for (const key of [t.title, t.detail, ...t.steps.flatMap((s) => [s.title, s.copy, s.label])]) {
        if (key) A.notEqual(lx(key), key)
      }
  } finally {
    setLanguage('de')
  }
})

test('journal labels follow the interface, never the material or printer name', () => {
  const view = require('../ui/journal-labels.mjs')
  const core = require('../core/journal.mjs')
  const original = structuredClone(core.issues)
  setLanguage('en')
  try {
    A.equal(view.dimensions.device, 'Printer')
    A.equal(view.stages.first, 'First layer')
    A.equal(view.jobStates.failed, 'Failed')
    A.equal(view.ratings[5], 'Excellent')
    A.equal(
      view.groupLabel({ label: 'Kein zugeordnetes Profil', unclassified: true }, 'process'),
      'No assigned profile'
    )
    for (const dimension of ['material', 'device', 'process']) {
      A.equal(view.groupLabel({ label: 'Drucker', unclassified: false }, dimension), 'Drucker')
    }
    for (const key of Object.keys(core.issues)) {
      A.notEqual(view.issues[key], core.issues[key], key)
      A.notEqual(view.recommendations[key], core.recommendations[key], key)
    }
  } finally {
    setLanguage('de')
  }
  A.deepEqual(core.issues, original)
  for (const [key, value] of Object.entries(core.issues)) A.equal(view.issues[key], value)
})

test('all twelve calibration pieces keep their geometry, events and process when translated', () => {
  const { generateTrial, trials } = require('../core/calibration.mjs')
  const tools = Array.from({ length: 4 }, () => ({ material: 'Test PLA', overrides: {} }))
  const context = {
    meta: {
      engine: 'cp',
      proc: 'standard',
      processes: [{ name: 'standard' }],
      W: 220,
      D: 220,
      H: 250,
      nozzle: 0.4,
      nozzles: [0.4],
      firmware: 'Klipper',
      maxTemp: 300,
    },
    tool: tools[0],
    tools,
    material: { name: 'Test PLA', flow: 0.98, low: 190, high: 230, temp: 210 },
  }
  const mechanics = ({ parts, title, legend, ...other }) => ({
    ...other,
    parts: parts.map(({ name, ...part }) => part),
  })
  A.equal(trials.length, 12)
  setLanguage('en')
  const locale = { translate: lx, decimal: '.' }
  try {
    for (const trial of trials) {
      const de = generateTrial(trial.id, context)
      const en = generateTrial(trial.id, context, {}, locale)
      A.deepEqual(mechanics(de), mechanics(en), trial.id)
      A.equal(en.title, lx(trial.title))
      A.notEqual(de.legend, en.legend)
      A.notEqual(lx(trial.read), trial.read)
      A.notEqual(lx(trial.info), trial.info)
      A.doesNotMatch([en.title, en.legend, ...en.parts.map((x) => x.name)].join(' '), /[äöüß]|\d,\d/iu)
    }
    A.throws(() => generateTrial('fit', context, { step: 0 }, locale), /value between 0\.01 and 0\.3/)
  } finally {
    setLanguage('de')
  }
})

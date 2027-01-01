'use strict'
const fs = require('node:fs'),
  path = require('node:path')
const { chapters, makeBook, readerText } = require('../core/handbook.mjs')
const base = path.join(__dirname, '..', 'docs')
function load() {
  return Object.fromEntries(
    chapters.map((c) => [c.id, fs.readFileSync(path.join(base, c.id + '.md'), 'utf8')])
  )
}
if (require.main === module) {
  const dest = process.argv[2]
  const data = load(),
    book = makeBook(data)
  if (dest && dest !== '--check') {
    fs.mkdirSync(dest)
    for (const [id, body] of Object.entries(data))
      fs.writeFileSync(path.join(dest, id + '.md'), readerText(body), { flag: 'wx' })
  }
  console.log('Offline handbook', book.pages.length, 'chapters', book.sections.length, 'sections')
}
module.exports = { load }

'use strict'
// Optional, unmodified printer thumbnails from the same vendor profile bundles.
const fs = require('node:fs'),
  path = require('node:path')
function covers(dir, ...sources) {
  fs.mkdirSync(dir, { recursive: true })
  let index = {}
  for (let root of sources.filter(Boolean)) {
    if (!fs.existsSync(root)) continue
    for (let vendor of fs.readdirSync(root, { withFileTypes: true }).filter((x) => x.isDirectory())) {
      const folder = path.join(root, vendor.name)
      for (let file of fs.readdirSync(folder)) {
        if (!/_cover\.png$/i.test(file)) continue
        const name = vendor.name + '/' + file.replace(/_cover\.png$/i, '')
        if (index[name]) continue
        const id = Object.keys(index).length + 1
        index[name] = id
        fs.copyFileSync(path.join(folder, file), path.join(dir, id + '.png'))
      }
    }
  }
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(index))
  console.log(Object.keys(index).length, 'printer previews')
}
if (require.main === module) covers(...process.argv.slice(2))
module.exports = { covers }

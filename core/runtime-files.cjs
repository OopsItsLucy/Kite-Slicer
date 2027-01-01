'use strict'
// Only the pinned upstream archives selected by core/runtime-install.cjs reach
// this worker. The application never sends project or user files here.
const fs = require('node:fs')
const path = require('node:path')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const { parentPort, workerData } = require('node:worker_threads')
const run = promisify(execFile)

function child(root, relative) {
  const parts = relative.split('/')
  if (!parts.length || parts.some(p => !p || p === '.' || p === '..' || /[\\:\0<>"|?*]/.test(p) ||
      /[. ]$/.test(p) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(p))) throw Error('PATH')
  const target = path.resolve(root, ...parts)
  if (!target.startsWith(path.resolve(root) + path.sep)) throw Error('PATH')
  return target
}
function windowsEntry(key, name) {
  if (!name || name.endsWith('/')) return null
  const prefix = key === 'cp' ? 'lib/net45/' : ''
  if (!name.startsWith(prefix)) return null
  const rest = name.slice(prefix.length)
  const cover = /^resources\/profiles\/([^/]+\/[^/]+_cover\.png)$/i.exec(rest)
  if (cover) return 'art/' + cover[1]
  if (key === 'cp') {
    if (rest.includes('/') || !/^(?:CrealityPrint\.exe|LICENSE\.txt|[^/]+\.dll)$/i.test(rest)) return null
  } else if (key === 'orca') {
    if (rest.includes('/') && !rest.startsWith('python/')) return null
  } else throw Error('ENGINE')
  return rest
}
function extractWindows(key, archive, dest) {
  const { unzipSync } = require('../lib/libs/fflate.module.js')
  const seen = new Set()
  let expanded = 0
  const files = unzipSync(fs.readFileSync(archive), {
    filter(entry) {
      const out = windowsEntry(key, entry.name)
      if (!out) return false
      child(dest, out)
      const canonical = out.normalize('NFC').toLowerCase()
      expanded += entry.originalSize
      if (seen.has(canonical) || expanded > 850 * 1024 ** 2 || seen.size > 6000) throw Error('ARCHIVE')
      seen.add(canonical)
      return true
    }
  })
  for (const [name, content] of Object.entries(files)) {
    const target = child(dest, windowsEntry(key, name))
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, content, { flag: 'wx' })
  }
}
function copyPictures(root, dest) {
  const index = Object.create(null)
  if (fs.existsSync(root)) {
    for (const vendor of fs.readdirSync(root, { withFileTypes: true })) {
      if (!vendor.isDirectory()) continue
      const dir = path.join(root, vendor.name)
      for (const file of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!file.isFile() || !/_cover\.png$/i.test(file.name)) continue
        const src = path.join(dir, file.name)
        if (fs.statSync(src).size > 8 * 1024 ** 2) continue
        const id = Object.keys(index).length + 1
        const key = vendor.name + '/' + file.name.replace(/_cover\.png$/i, '')
        index[key.normalize('NFC')] = id
        fs.copyFileSync(src, path.join(dest, id + '.png'))
      }
    }
  }
  fs.writeFileSync(path.join(dest, 'index.json'), JSON.stringify(index))
}
async function extractMac(key, archive, dest) {
  const volume = path.join(path.dirname(archive), 'volume')
  fs.mkdirSync(volume)
  const hdi = '/usr/bin/hdiutil'
  await run(hdi, ['attach','-nobrowse','-noautoopen','-readonly','-mountpoint',volume,archive],
    { timeout: 180000, maxBuffer: 1024 ** 2 })
  try {
    const choices = key === 'cp' ? ['Creality Print.app','CrealityPrint.app'] : ['OrcaSlicer.app']
    const app = choices.map(s => path.join(volume, s)).find(f => fs.existsSync(f) && fs.lstatSync(f).isDirectory())
    if (!app) throw Error('MAC_BUNDLE')
    const name = key === 'cp' ? 'CrealityPrint.app' : 'OrcaSlicer.app'
    const target = path.join(dest, name)
    await run('/usr/bin/ditto', [app,target], { timeout: 360000 })
    return path.join(target, 'Contents', 'Resources', 'profiles')
  } finally {
    let last
    for (let n = 0; n < 3; n++) {
      try {
        await run(hdi, ['detach',volume], { timeout: 60000 })
        last = null
        break
      } catch (e) { last = e }
    }
    if (last) throw Error('DETACH')
  }
}
async function unpack({ platform, key, archive, dest }) {
  fs.mkdirSync(dest)
  let pictures
  if (platform === 'win32') {
    extractWindows(key, archive, dest)
    pictures = path.join(dest,'art')
  } else if (platform === 'darwin') pictures = await extractMac(key, archive, dest)
  else throw Error('PLATFORM')
  const covers = path.join(dest,'covers')
  fs.mkdirSync(covers)
  copyPictures(pictures, covers)
  if (platform === 'win32' && fs.existsSync(pictures)) fs.rmSync(pictures, {recursive:true,force:true})
}
if (parentPort && workerData?.type === 'unpack-runtime') {
  unpack(workerData).then(() => parentPort.postMessage({ok:true})).catch(e => {
    parentPort.postMessage({ error: ['MAC_BUNDLE','DETACH','PATH','ARCHIVE'].includes(e.message) ? e.message :
      e.code === 'ENOSPC' ? 'SPACE' : 'UNPACK' })
  })
}
module.exports = { windowsEntry, child, unpack }

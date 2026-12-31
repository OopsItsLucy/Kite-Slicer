'use strict'
// The renderer can only identify existing records and supply archive bytes.
// File locations come exclusively from the app's private directory or an
// explicit native open/save dialog. No filesystem path crosses into the UI.
const path = require('node:path')
const { Worker } = require('node:worker_threads')
const { randomUUID } = require('node:crypto')
const allowed = new Set([
  'list', 'entry', 'preview', 'read', 'capture', 'edit', 'restore', 'prune',
  'trash', 'recover', 'purge', 'usage', 'verify', 'export', 'inspect', 'import', 'cancelImport',
])
const filters = [{ name: 'Slicer-Bibliothek', extensions: ['slicerlib'] }]

class Library {
  constructor(home) {
    this.root = path.resolve(home, 'library')
    this.pending = new Map()
    this.worker = null
  }
  async request(payload, { dialog, window } = {}) {
    if (!payload || !allowed.has(payload.op)) throw Error('Unbekannte Bibliotheksaktion.')
    let file = null
    if (payload.op === 'export') {
      const result = await dialog.showSaveDialog(window, {
        title: 'Sammlung sichern', defaultPath: 'Bibliothek.slicerlib', filters,
        properties: ['showOverwriteConfirmation', 'createDirectory'],
      })
      if (result.canceled || !result.filePath) return null
      file = result.filePath
    } else if (payload.op === 'inspect') {
      const result = await dialog.showOpenDialog(window, {
        title: 'Sammlung prüfen', properties: ['openFile'], filters,
      })
      if (result.canceled || !result.filePaths?.length) return null
      file = result.filePaths[0]
    }
    if (file && (!path.isAbsolute(file) || path.extname(file).toLowerCase() !== '.slicerlib')) {
      throw Error('Bitte eine Datei mit der Endung .slicerlib wählen.')
    }
    const worker = this.worker || this.start()
    return new Promise((resolve, reject) => {
      const id = randomUUID()
      this.pending.set(id, { resolve, reject })
      worker.ref()
      try {
        worker.postMessage({ id, payload, file })
      } catch {
        this.pending.delete(id)
        if (!this.pending.size) worker.unref()
        reject(Error('Die Bibliotheksdaten konnten nicht übergeben werden.'))
      }
    })
  }
  start() {
    const worker = new Worker(path.join(__dirname, 'library-worker.cjs'), { workerData: { root: this.root } })
    this.worker = worker
    const disconnect = () => {
      if (this.worker !== worker) return
      this.worker = null
      for (const p of this.pending.values()) p.reject(Error('Die Bibliothek konnte nicht gelesen werden. Bitte erneut versuchen.'))
      this.pending.clear()
    }
    worker.on('error', disconnect)
    worker.on('exit', disconnect)
    worker.on('message', ({ id, result, error }) => {
      if (worker !== this.worker) return
      const p = this.pending.get(id)
      if (!p) return
      this.pending.delete(id)
      if (!this.pending.size) worker.unref()
      if (error) p.reject(Error(error))
      else p.resolve(result)
    })
    return worker
  }
  async close() {
    if (this.worker) await this.worker.terminate()
  }
}
module.exports = { Library }

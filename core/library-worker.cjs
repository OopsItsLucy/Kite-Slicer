'use strict'
const { parentPort, workerData } = require('node:worker_threads')
const { LibraryStore } = require('./library-store.cjs')
const store = new LibraryStore(workerData.root)

function friendly(error) {
 if (error?.code === 'ENOSPC') return 'Zu wenig freier Speicherplatz für die Bibliothek.'
 if (error?.code === 'ENOENT') return 'Datei oder Eintrag nicht mehr verfügbar.'
 if (error?.code === 'EACCES' || error?.code === 'EPERM') return 'Zugriff auf die ausgewählte Datei nicht möglich.'
 if (error?.code || error instanceof TypeError || error instanceof SyntaxError || error instanceof RangeError) return 'Die Bibliotheksdaten sind ungültig oder konnten nicht verarbeitet werden.'
 return String(error?.message || 'Bibliotheksaktion fehlgeschlagen.').slice(0, 420)
}
parentPort.on('message', ({ id, payload, file }) => {
 try {
  const result = store.request(payload, file)
  if (result instanceof Uint8Array) {
   const copy = new Uint8Array(result)
   parentPort.postMessage({ id, result: copy }, [copy.buffer])
  } else parentPort.postMessage({ id, result })
 } catch (error) {
  parentPort.postMessage({ id, error: friendly(error) })
 }
})

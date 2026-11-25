import type { Corpus, TranscriptWindow } from './transcript'
import type { Session } from '../types'
export async function fingerprint(file: File): Promise<string> {
  const chunk = 1024 * 1024
  const first = await file.slice(0, chunk).arrayBuffer()
  const last = await file.slice(Math.max(0, file.size - chunk)).arrayBuffer()
  const bytes = new Uint8Array(first.byteLength + last.byteLength)
  bytes.set(new Uint8Array(first))
  bytes.set(new Uint8Array(last), first.byteLength)
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return `${file.size}:${Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('')}`
}
let connection: Promise<IDBDatabase> | undefined
function database(): Promise<IDBDatabase> {
  if (!connection)
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('kinotingla', 3)
      request.onupgradeneeded = (event) => {
        if (event.oldVersion < 1)
          request.result.createObjectStore('sessions', { keyPath: 'fingerprint' })
        if (event.oldVersion < 2) request.result.createObjectStore('transcripts')
        if (event.oldVersion < 3) {
          request.result.createObjectStore('drafts')
          request.result.createObjectStore('transcriptWindows')
        }
      }
      request.onerror = () => {
        connection = undefined
        reject(request.error)
      }
      request.onblocked = () => {
        connection = undefined
        reject(new Error('Database upgrade blocked'))
      }
      request.onsuccess = () => {
        const db = request.result
        db.onversionchange = () => {
          db.close()
          connection = undefined
        }
        resolve(db)
      }
    })
  return connection
}
export async function loadSession(key: string): Promise<Session | undefined> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(['sessions', 'drafts'], 'readonly')
    const request = transaction.objectStore('sessions').get(key)
    const draft = transaction.objectStore('drafts').get(key)
    transaction.oncomplete = () => {
      const value = request.result as Session | undefined
      if (
        value &&
        (!Array.isArray(value.cues) ||
          !Array.isArray(value.attempts) ||
          !Number.isFinite(value.offset) ||
          !Number.isInteger(value.index) ||
          value.index < 0 ||
          (value.cues.length && value.index >= value.cues.length))
      ) {
        reject(new Error('Invalid saved session'))
        return
      }
      resolve(value && { ...value, ...(draft.result ? { work: draft.result } : {}) })
    }
    transaction.onerror = transaction.onabort = () => reject(transaction.error)
  })
}
export async function saveSession(session: Session): Promise<void> {
  const db = await database()
  return new Promise((resolve, reject) => {
    // Separate readwrite transactions are serialized by IndexedDB. Later saves
    // cannot be overwritten by an older request completing out of order.
    const transaction = db.transaction(['sessions', 'drafts'], 'readwrite')
    const { work, ...snapshot } = session
    transaction.objectStore('sessions').put(snapshot)
    writeDraft(transaction, session.fingerprint, work)
    transaction.oncomplete = () => resolve()
    transaction.onerror = transaction.onabort = () => reject(transaction.error)
  })
}

async function transcriptRequest<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await database()
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction('transcripts', mode)
    const request = run(transaction.objectStore('transcripts'))
    transaction.oncomplete = () => resolve(request.result)
    transaction.onerror = transaction.onabort = () => reject(transaction.error)
  })
}
export function loadTranscript(key: string): Promise<Corpus | undefined> {
  return transcriptRequest('readonly', (store) => store.get(key))
}
export async function saveTranscript(key: string, corpus: Corpus) {
  await transcriptRequest('readwrite', (store) => store.put(corpus, key))
}

function writeDraft(transaction: IDBTransaction, key: string, work?: Session['work']) {
  const store = transaction.objectStore('drafts')
  if (work) store.put(work, key)
  else store.delete(key)
}

export async function saveDraft(key: string, work?: Session['work']) {
  const db = await database()
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('drafts', 'readwrite')
    writeDraft(transaction, key, work)
    transaction.oncomplete = () => resolve()
    transaction.onerror = transaction.onabort = () => reject(transaction.error)
  })
}

function windowRange(key: string) {
  return IDBKeyRange.bound([key], [key, []])
}

export async function loadWindowedTranscript(key: string): Promise<Corpus | undefined> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['transcripts', 'transcriptWindows'], 'readonly')
    const header = tx.objectStore('transcripts').get(key)
    const windows = tx.objectStore('transcriptWindows').getAll(windowRange(key))
    tx.oncomplete = () => {
      const value = header.result as Corpus | undefined
      resolve(value && { ...value, windows: windows.result.length ? windows.result : value.windows })
    }
    tx.onerror = tx.onabort = () => reject(tx.error)
  })
}

export async function saveTranscriptWindow(key: string, corpus: Corpus, window: TranscriptWindow, reset: boolean) {
  const db = await database()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(['transcripts', 'transcriptWindows'], 'readwrite')
    const windows = tx.objectStore('transcriptWindows')
    if (reset) windows.delete(windowRange(key))
    windows.put(window, [key, window.start])
    tx.objectStore('transcripts').put({ duration: corpus.duration, settings: corpus.settings, windows: [] }, key)
    tx.oncomplete = () => resolve()
    tx.onerror = tx.onabort = () => reject(tx.error)
  })
}

export async function listSavedMovies() {
  const db = await database()
  return new Promise<{ key: string; name?: string; size?: number }[]>((resolve, reject) => {
    const tx = db.transaction('sessions', 'readonly')
    const movies: { key: string; name?: string; size?: number }[] = []
    const request = tx.objectStore('sessions').openCursor()
    request.onsuccess = () => {
      const cursor = request.result
      if (!cursor) return
      const session = cursor.value as Session
      const legacySize = /^(\d+):/.exec(session.fingerprint)?.[1]
      movies.push({ key: session.fingerprint, name: session.mediaName,
        size: session.mediaSize ?? (legacySize ? Number(legacySize) : undefined) })
      cursor.continue()
    }
    tx.oncomplete = () => resolve(movies)
    tx.onerror = tx.onabort = () => reject(tx.error)
  })
}

export async function deleteSavedMovies(key?: string) {
  const db = await database()
  const stores = ['sessions', 'drafts', 'transcripts', 'transcriptWindows']
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(stores, 'readwrite')
    for (const name of stores) {
      const store = tx.objectStore(name)
      if (key === undefined) store.clear()
      else store.delete(name === 'transcriptWindows' ? windowRange(key) : key)
    }
    tx.oncomplete = () => resolve()
    tx.onerror = tx.onabort = () => reject(tx.error)
  })
}

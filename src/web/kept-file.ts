// The game file this browser keeps for a game (#247), one per game, in IndexedDB. Black 2's page in
// Showdown's battle room uses it (live/room-kept.ts), and no other page. Emerald's room can take it
// later, so it knows no game: the caller names the game and checks the file as it checks a picked
// one. A file that fails the check is deleted.
//
// The store sits behind `FileBox`, so the specs run without a browser. A browser may refuse storage
// to a frame of another site or in a private window: the open rejects then, and the caller asks for
// the file each time. The browser stores the picked `File` itself; no code here reads it into
// memory. A write is one transaction, so a tab that closes halfway through it leaves no file.

import { KEPT_DATABASE, type KeptFile } from './kept-name.ts'

const STORE = 'files'

/** How long the page waits for the kept file before it asks for one. */
export const READ_MS = 10_000

/** The store's rows, one per game. */
export interface FileBox {
  get(game: string): Promise<unknown>
  put(game: string, file: File): Promise<void>
  remove(game: string): Promise<void>
}

/** Opens the store; rejects where the browser keeps none for this page. */
export type OpenBox = () => Promise<FileBox>

async function readChecked(
  open: OpenBox,
  game: string,
  passes: (file: File) => Promise<boolean>,
): Promise<File | undefined> {
  const box = await open()
  const found = await box.get(game)
  if (found === undefined) return undefined
  if (found instanceof File && (await passes(found).catch(() => false))) return found
  await box.remove(game)
  return undefined
}

/** `read`'s answer, or none after `READ_MS`. */
function inTime<T>(read: Promise<T>): Promise<T | undefined> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, READ_MS, undefined)
    const settle = (value: T | undefined) => {
      clearTimeout(timer)
      resolve(value)
    }
    read.then(settle, () => {
      settle(undefined)
    })
  })
}

export function keptFile(
  open: OpenBox,
  game: string,
  passes: (file: File) => Promise<boolean>,
): KeptFile {
  return {
    read: () => inTime(readChecked(open, game, passes)),
    write: async (file) => {
      let box: FileBox
      try {
        box = await open()
      } catch {
        return 'refused'
      }
      return box.put(game, file).then(
        () => 'kept' as const,
        () => 'failed' as const,
      )
    },
    forget: async () => {
      try {
        await (await open()).remove(game)
        return true
      } catch {
        return false
      }
    },
  }
}

const failure = (error: DOMException | null, what: string): Error =>
  error ?? new Error(`IndexedDB did not ${what}`)

function database(factory: () => IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    // A browser that blocks storage throws here or fails the request.
    const request = factory().open(KEPT_DATABASE, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE)
    }
    request.onsuccess = () => {
      resolve(request.result)
    }
    request.onerror = () => {
      reject(failure(request.error, 'open'))
    }
  })
}

/** Runs one request in a transaction of its own and closes the database after it. */
async function once(
  factory: () => IDBFactory,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest,
): Promise<unknown> {
  const db = await database(factory)
  try {
    return await new Promise((resolve, reject) => {
      const action = db.transaction(STORE, mode)
      const request = run(action.objectStore(STORE))
      action.oncomplete = () => {
        resolve(request.result)
      }
      action.onabort = () => {
        reject(failure(action.error, 'finish'))
      }
    })
  } finally {
    db.close()
  }
}

/** The browser's own store. The mere read of `indexedDB` may throw, so it waits for the open. */
export function indexedBox(factory: () => IDBFactory = () => indexedDB): OpenBox {
  return async () => {
    // An open and close, so a refusal shows here and not at the first write.
    ;(await database(factory)).close()
    return {
      get: (game) => once(factory, 'readonly', (store) => store.get(game)),
      put: async (game, file) => {
        await once(factory, 'readwrite', (store) => store.put(file, game))
      },
      remove: async (game) => {
        await once(factory, 'readwrite', (store) => store.delete(game))
      },
    }
  }
}

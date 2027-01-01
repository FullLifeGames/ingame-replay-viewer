// The game file this browser keeps for a game (#247, #248), one per game, in IndexedDB. Each game's
// page in Showdown's battle room uses it (live/room-kept.ts), and no other page. It knows no game:
// the caller names the game and checks the file. A file that fails the check is deleted.
//
// The store sits behind `FileBox`, so the specs run without a browser. A browser may refuse storage
// to a frame of another site or in a private window: the open rejects then, and the caller asks for
// the file each time. The browser stores the picked `File` itself; no code here reads it into
// memory. A write is one transaction, so a tab that closes halfway through it leaves no file.
//
// Beside a game's file stands one row with the pictures of its sceneries (#273). Every write and
// delete of the file's row deletes that row in the same transaction, so a file that goes takes its
// pictures along. Two cases are left where pictures stand beside another file than their own: a
// second tab that goes on with its old file after this one kept another, for the write of pictures
// asks only whether some file stands there; and a new file whose write fails while the row of an
// older one stands. Both files are then the same release of the same game, since each one passed the
// caller's check.

import { KEPT_DATABASE, type KeptFile, type KeptRow, picturesRow } from './kept-name.ts'

const STORE = 'files'

/** How long the page waits for the kept file before it asks for one. */
export const READ_MS = 10_000

/** The store's rows, one per game. */
export interface FileBox {
  get(game: string): Promise<unknown>
  put(game: string, file: File): Promise<void>
  remove(game: string): Promise<void>
}

/** The rows of the pictures; `put` and `remove` of a game's file delete its one. */
interface PictureBox {
  pictures(game: string): Promise<unknown>
  /** Writes nothing where the game has no file's row. */
  keepPictures(game: string, value: unknown): Promise<void>
}

/** Opens the store; rejects where the browser keeps none for this page. A store without the rows of
 * the pictures keeps none. */
export type OpenBox = () => Promise<FileBox & Partial<PictureBox>>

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

function keptPictures(open: OpenBox, game: string): KeptRow {
  return {
    read: async () => {
      try {
        return await (await open()).pictures?.(game)
      } catch {
        return undefined
      }
    },
    write: async (value) => {
      try {
        await (await open()).keepPictures?.(game, value)
      } catch {
        // Full or refused: the pictures last as long as the page.
      }
    },
  }
}

export function keptFile(
  open: OpenBox,
  game: string,
  passes: (file: File) => Promise<boolean>,
): KeptFile & { readonly pictures: KeptRow } {
  return {
    pictures: keptPictures(open, game),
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

/** Runs the requests of `run` in one transaction and closes the database after it. What `run`
 * returns is read once the transaction is done. */
async function transact<T>(
  factory: () => IDBFactory,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore, action: IDBTransaction) => () => T,
): Promise<T> {
  const db = await database(factory)
  try {
    return await new Promise((resolve, reject) => {
      const action = db.transaction(STORE, mode)
      const result = run(action.objectStore(STORE), action)
      action.oncomplete = () => {
        resolve(result())
      }
      action.onabort = () => {
        reject(failure(action.error, 'finish'))
      }
    })
  } finally {
    db.close()
  }
}

const readRow = (factory: () => IDBFactory, key: string): Promise<unknown> =>
  transact(factory, 'readonly', (store) => {
    const request = store.get(key)
    return () => request.result as unknown
  })

/** Writes the pictures' row, in the one transaction that finds the file's row. */
const writePictures = (factory: () => IDBFactory, game: string, value: unknown): Promise<void> =>
  transact(factory, 'readwrite', (store, action) => {
    const file = store.getKey(game)
    file.onsuccess = () => {
      if (file.result === undefined) return
      try {
        store.put(value, picturesRow(game))
      } catch {
        action.abort()
      }
    }
    return () => undefined
  })

/** Writes or deletes the file's row and deletes its pictures' row, both or neither. */
const changeFile = (
  factory: () => IDBFactory,
  game: string,
  change: (store: IDBObjectStore) => void,
): Promise<void> =>
  transact(factory, 'readwrite', (store) => {
    // The file first: a `put` that throws leaves nothing asked of the store.
    change(store)
    store.delete(picturesRow(game))
    return () => undefined
  })

/** The browser's own store. The mere read of `indexedDB` may throw, so it waits for the open. */
export function indexedBox(factory: () => IDBFactory = () => indexedDB): OpenBox {
  return async () => {
    // An open and close, so a refusal shows here and not at the first write.
    ;(await database(factory)).close()
    return {
      get: (game) => readRow(factory, game),
      put: (game, file) => changeFile(factory, game, (store) => store.put(file, game)),
      remove: (game) => changeFile(factory, game, (store) => store.delete(game)),
      pictures: (game) => readRow(factory, picturesRow(game)),
      keepPictures: (game, value) => writePictures(factory, game, value),
    }
  }
}

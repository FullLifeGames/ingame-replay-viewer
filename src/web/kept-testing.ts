// IndexedDB as far as kept-file.ts calls it, with a transaction that holds its writes until it is
// done and drops them all when it aborts, as the browser's does.

interface Request {
  result?: unknown
  onsuccess?: () => void
  onerror?: () => void
  onupgradeneeded?: () => void
}

interface Action {
  error: DOMException | null
  oncomplete?: () => void
  onabort?: () => void
  abort: () => void
  objectStore: () => unknown
}

/** Runs one transaction on `rows`. A write of a key that `full` names aborts it. */
function transaction(rows: Map<string, unknown>, full: (key: string) => boolean): Action {
  const draft = new Map(rows)
  const queue: (() => void)[] = []
  const ask = (work: () => unknown): Request => {
    const request: Request = {}
    queue.push(() => {
      request.result = work()
      request.onsuccess?.()
    })
    return request
  }
  const store = {
    get: (key: string) => ask(() => draft.get(key)),
    getKey: (key: string) => ask(() => (draft.has(key) ? key : undefined)),
    delete: (key: string) => ask(() => void draft.delete(key)),
    put: (value: unknown, key: string) =>
      ask(() => {
        if (full(key)) action.error = new DOMException('full', 'QuotaExceededError')
        else draft.set(key, value)
      }),
  }
  let aborted = false
  const action: Action = {
    error: null,
    abort: () => {
      aborted = true
    },
    objectStore: () => store,
  }
  const drain = () => {
    if (aborted || action.error !== null) {
      action.onabort?.()
      return
    }
    const next = queue.shift()
    if (next === undefined) {
      rows.clear()
      for (const [key, value] of draft) rows.set(key, value)
      action.oncomplete?.()
      return
    }
    next()
    queueMicrotask(drain)
  }
  queueMicrotask(drain)
  return action
}

/** A browser's store of one database, whose rows the spec reads and writes in `rows`. */
export function fakeIndexedDb(full: (key: string) => boolean = () => false) {
  const rows = new Map<string, unknown>()
  const db = { close: () => undefined, transaction: () => transaction(rows, full) }
  const idb = {
    open: () => {
      const request: Request = { result: db }
      queueMicrotask(() => request.onsuccess?.())
      return request
    },
  }
  return { rows, factory: () => idb as unknown as IDBFactory }
}

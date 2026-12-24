import { describe, expect, it, vi } from 'vitest'

import { type FileBox, indexedBox, keptFile, READ_MS } from './kept-file'
import { KEPT_DATABASE } from './kept-name'

const file = (text: string, name = 'game.bin') => new File([text], name)

/** A store in memory, one box for all games as the browser's is. */
function memory() {
  const held = new Map<string, unknown>()
  const box: FileBox = {
    get: (game) => Promise.resolve(held.get(game)),
    put: (game, kept) => {
      held.set(game, kept)
      return Promise.resolve()
    },
    remove: (game) => {
      held.delete(game)
      return Promise.resolve()
    },
  }
  return { held, box, open: () => Promise.resolve(box) }
}

/** The check of a game's file: here, one that begins with its word. */
const begins = (word: string) => async (kept: Blob) => (await kept.text()).startsWith(word)

const refused = () => Promise.reject(new DOMException('no storage here', 'SecurityError'))

describe('the game file the browser keeps', () => {
  it('is kept and found again, the same file and not a copy', async () => {
    const store = memory()
    const picked = file('black two')
    expect(await keptFile(store.open, 'black2', begins('black')).write(picked)).toBe('kept')
    expect(await keptFile(store.open, 'black2', begins('black')).read()).toBe(picked)
  })

  it('is none before the first write', async () => {
    expect(await keptFile(memory().open, 'black2', begins('')).read()).toBeUndefined()
  })

  it.each([
    ['its check refuses', file('emerald')],
    ['is no file', 'black two'],
  ])('deletes what %s', async (_, found) => {
    const store = memory()
    store.held.set('black2', found)
    expect(await keptFile(store.open, 'black2', begins('black')).read()).toBeUndefined()
    expect(store.held.size).toBe(0)
  })

  it('deletes a file that its check cannot read', async () => {
    const store = memory()
    store.held.set('black2', file('black two'))
    const unreadable = () => Promise.reject(new DOMException('gone', 'NotReadableError'))
    expect(await keptFile(store.open, 'black2', unreadable).read()).toBeUndefined()
    expect(store.held.size).toBe(0)
  })

  it('says that a write failed, such as on a full disk', async () => {
    const store = memory()
    store.box.put = () => Promise.reject(new DOMException('full', 'QuotaExceededError'))
    expect(await keptFile(store.open, 'black2', begins('')).write(file('a'))).toBe('failed')
  })

  it('tells a store the browser refuses from a failed write, and reads nothing there', async () => {
    const kept = keptFile(refused, 'black2', begins(''))
    expect(await kept.read()).toBeUndefined()
    expect(await kept.write(file('a'))).toBe('refused')
    expect(await kept.forget()).toBe(false)
  })

  it('reads nothing where the read fails, and keeps what is there', async () => {
    const store = memory()
    store.held.set('black2', file('black two'))
    store.box.get = () => Promise.reject(new Error('the read broke'))
    expect(await keptFile(store.open, 'black2', begins('')).read()).toBeUndefined()
    expect(store.held.size).toBe(1)
  })

  it('reads nothing when the store does not answer', async () => {
    vi.useFakeTimers()
    const silent = () => new Promise<FileBox>(() => undefined)
    const read = keptFile(silent, 'black2', begins('')).read()
    await vi.advanceTimersByTimeAsync(READ_MS)
    expect(await read).toBeUndefined()
    vi.useRealTimers()
  })

  it('is forgotten on demand', async () => {
    const store = memory()
    const kept = keptFile(store.open, 'black2', begins(''))
    await kept.write(file('a'))
    expect(await kept.forget()).toBe(true)
    expect(await kept.read()).toBeUndefined()
  })

  it('keeps one file for each game', async () => {
    const store = memory()
    const black = keptFile(store.open, 'black2', begins(''))
    const green = keptFile(store.open, 'emerald', begins(''))
    await black.write(file('black two'))
    expect(await green.read()).toBeUndefined()
    await green.write(file('emerald'))
    await black.forget()
    expect(await (await green.read())?.text()).toBe('emerald')
  })
})

interface Request {
  result?: unknown
  error?: unknown
  onsuccess?: () => void
  onerror?: () => void
  onupgradeneeded?: () => void
}

/** IndexedDB as far as `indexedBox` calls it. With `full` each write's transaction aborts. */
function factory(full = false) {
  const stores = new Map<string, Map<string, unknown>>()
  const names: string[] = []
  let closed = 0
  const db = {
    createObjectStore: (name: string) => stores.set(name, new Map()),
    close: () => {
      closed += 1
    },
    transaction: (name: string, mode: string) => {
      const rows = stores.get(name)
      if (rows === undefined) throw new Error('no such store')
      const request: Request = {}
      const action: {
        oncomplete?: () => void
        onabort?: () => void
        error?: unknown
        objectStore: () => unknown
      } = { objectStore: () => store }
      const done = (write: () => void) => {
        queueMicrotask(() => {
          if (full && mode === 'readwrite') {
            action.error = new DOMException('full', 'QuotaExceededError')
            action.onabort?.()
          } else {
            write()
            action.oncomplete?.()
          }
        })
        return request
      }
      const store = {
        get: (key: string) => done(() => (request.result = rows.get(key))),
        put: (value: unknown, key: string) => done(() => rows.set(key, value)),
        delete: (key: string) => done(() => rows.delete(key)),
      }
      return action
    },
  }
  const idb = {
    open: (name: string) => {
      names.push(name)
      const request: Request = { result: db }
      queueMicrotask(() => {
        if (stores.size === 0) request.onupgradeneeded?.()
        request.onsuccess?.()
      })
      return request
    },
  }
  return { idb: () => idb as unknown as IDBFactory, names, closed: () => closed }
}

describe('the browser’s store', () => {
  it('keeps, reads and removes in one database of ours, and closes it after each', async () => {
    const browser = factory()
    const box = await indexedBox(browser.idb)()
    const picked = file('black two')
    await box.put('black2', picked)
    expect(await (await indexedBox(browser.idb)()).get('black2')).toBe(picked)
    await (await indexedBox(browser.idb)()).remove('black2')
    expect(await (await indexedBox(browser.idb)()).get('black2')).toBeUndefined()
    expect(new Set(browser.names)).toEqual(new Set([KEPT_DATABASE]))
    expect(browser.closed()).toBe(browser.names.length)
  })

  it('fails a write whose transaction aborts, as on a full disk', async () => {
    const box = await indexedBox(factory(true).idb)()
    await expect(box.put('black2', file('a'))).rejects.toThrow('full')
  })

  it('rejects the open where the browser refuses storage', async () => {
    const thrown = () => {
      throw new DOMException('denied', 'SecurityError')
    }
    await expect(indexedBox(thrown)()).rejects.toThrow('denied')
  })
})

// The lock of a Showdown tab (#230): each tab holds a Web Lock of its own for its life. The browser
// frees it when the tab closes, reloads or crashes, whatever became of the tab's last write in the
// script manager's storage, so another tab of the same battle that waits for the lock knows that
// this one is gone, with no timer. A lock is the browser's own and carries no data; a page over
// plain http has none. The two halves of one tab draw an ID each, so each holds its own lock.

/** The part of the browser's lock manager (`navigator.locks`) that the add-on uses. */
export interface TabLocks {
  /** Calls `run` once the lock `name` is free, and holds it until what `run` returns settles. */
  request(name: string, run: () => unknown): Promise<unknown>
}

/** The page events that let a tab's lock go and take it again. */
interface LockPage {
  addEventListener(type: 'pagehide' | 'pageshow', listener: () => void): void
}

const lockName = (tab: string): string => `irv-tab-${tab}`

/** Asks for the lock of `tab`. A browser that refuses it changes nothing for the add-on. */
async function ask(locks: TabLocks, tab: string, run: () => unknown): Promise<void> {
  try {
    await locks.request(lockName(tab), run)
  } catch {
    // Without the lock the tab goes on as in a browser that has none.
  }
}

/**
 * Takes the lock of the tab itself and calls `onHeld` once it has it; the returned function lets it
 * go. An error of `onHeld` keeps the lock: a tab that lives must never look gone.
 */
function holdLock(locks: TabLocks, tab: string, onHeld: () => void): () => void {
  let letGo = (): void => undefined
  let over = false
  const life = new Promise<void>((resolve) => {
    letGo = resolve
  })
  void ask(locks, tab, () => {
    try {
      if (!over) onHeld()
    } catch {
      // The tab's next write says that it holds the lock.
    }
    return life
  })
  return () => {
    over = true
    letGo()
  }
}

/** Calls `gone` once the tab `tab` holds its lock no more. */
export function whenGone(locks: TabLocks, tab: string, gone: () => void): void {
  void ask(locks, tab, gone)
}

/**
 * Holds the tab's lock while its page lives, and tells `locked` when it has it and when it lets it
 * go. A page that goes lets the lock go, and one that comes back from the browser's cache takes it
 * again. A browser without locks tells nothing.
 */
export function keepLock(
  locks: TabLocks | undefined,
  tab: string,
  page: LockPage,
  locked: (held: boolean) => void,
): void {
  if (locks === undefined) return
  const hold = () =>
    holdLock(locks, tab, () => {
      locked(true)
    })
  let letGo: (() => void) | undefined = hold()
  page.addEventListener('pagehide', () => {
    locked(false)
    letGo?.()
    letGo = undefined
  })
  // The page's first `pageshow` comes while the tab holds its lock already.
  page.addEventListener('pageshow', () => {
    letGo ??= hold()
  })
}

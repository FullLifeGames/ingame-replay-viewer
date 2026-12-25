// The add-on's half in our live page. On a page with our mark it offers `window.irvAddon`, through
// which the page joins the battle, reads it, sends the player's choices and leaves at the end.

import { pressOf, RELAY_KEYS, RELAY_VERSION } from '../../live/relay'
import type { BattleValue, SentValue } from '../../live/relay'
import type { Store } from './gm'

/** Our live page carries this element; on any other page the half does nothing. */
export const LIVE_PAGE_MARK = 'meta[name="irv-live-page"]'

/** The event our page hears once `window.irvAddon` is there. */
export const ADDON_EVENT = 'irv-addon'

/** What the add-on offers our live page. */
export interface Addon {
  readonly version: typeof RELAY_VERSION
  /** "Join my battle": clears the last battle's values and lets the Showdown tab write. */
  join(): void
  battle(): BattleValue | undefined
  /** The Showdown tab's answer to the last choice. */
  sent(): SentValue | undefined
  /** Sends a choice with the request's ID, as `answerTo` gives it (`src/live/relay.ts` lists what passes); returns its press. */
  choose(choice: string): number
  /** Calls `listener` when the battle or the answer changes. */
  onChange(listener: () => void): void
  /** Deletes every value at the battle's end. */
  leave(): void
}

/** The document's `readyState`, named here so the specs in Node can build it without the DOM. */
export type ReadyState = 'loading' | 'interactive' | 'complete'

export interface PageWindow {
  readonly document: {
    readonly readyState: ReadyState
    querySelector(selectors: string): unknown
  }
  irvAddon?: Addon
  addEventListener(type: 'DOMContentLoaded', listener: () => void): void
  dispatchEvent(event: Event): boolean
}

/** A stored value of this version, or none. */
function current(store: Store, key: string): unknown {
  const value = store.get(key)
  const ofThisVersion =
    typeof value === 'object' &&
    value !== null &&
    (value as { version?: unknown }).version === RELAY_VERSION
  return ofThisVersion ? value : undefined
}

/** The page half's API over `store`; `now` gives the time of a press. */
export function addonOf(store: Store, now: () => number): Addon {
  let press = 0
  const battle = () => current(store, RELAY_KEYS.battle) as BattleValue | undefined
  return {
    version: RELAY_VERSION,
    join: () => {
      for (const key of [RELAY_KEYS.battle, RELAY_KEYS.choice, RELAY_KEYS.sent]) store.remove(key)
      store.set(RELAY_KEYS.wanted, { version: RELAY_VERSION, at: now() })
    },
    battle,
    sent: () => current(store, RELAY_KEYS.sent) as SentValue | undefined,
    choose: (choice) => {
      const stored = [RELAY_KEYS.choice, RELAY_KEYS.sent].map((key) => pressOf(store.get(key)))
      press = Math.max(press, ...stored) + 1
      store.set(RELAY_KEYS.choice, {
        version: RELAY_VERSION,
        room: battle()?.room ?? '',
        press,
        choice,
      })
      return press
    },
    onChange: (listener) => {
      store.listen(RELAY_KEYS.battle, () => {
        listener()
      })
      store.listen(RELAY_KEYS.sent, () => {
        listener()
      })
    },
    leave: () => {
      // `irv-wanted` goes first, so the Showdown tab stops writing before the rest goes.
      for (const key of Object.values(RELAY_KEYS)) store.remove(key)
    },
  }
}

/** Starts the page half once the document has loaded. */
export function startPageHalf(win: PageWindow, store: Store, now: () => number): void {
  const start = () => {
    if (win.document.querySelector(LIVE_PAGE_MARK) === null) return
    win.irvAddon = addonOf(store, now)
    win.dispatchEvent(new Event(ADDON_EVENT))
  }
  if (win.document.readyState === 'loading') win.addEventListener('DOMContentLoaded', start)
  else start()
}

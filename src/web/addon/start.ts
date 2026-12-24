// Which half of the add-on a page runs (#178, ADR 0011). The add-on loads on every page of
// Showdown's client and on our live page, so the address no longer tells: once the document has
// loaded, our mark gives the page half; a page of ours without the mark gets nothing; any other web
// page gets the Showdown half, twice: for the live page in a second tab, and for the battle room
// (`room-half.ts`). Any other document, such as an image, gets nothing.

import { LIVE_PAGE_PATH } from '../practice/live-names'
import type { ShowdownWindow } from './client'
import type { Store } from './gm'
import { LIVE_PAGE_MARK, startPageHalf } from './page'
import type { PageWindow } from './page'
import { startRoomHalf } from './room-half'
import type { RoomHalf } from './room-half'
import { startShowdownHalf } from './showdown'
import type { Clock } from './showdown'

/** The parts of the window the start reads, beside those of both halves. */
export type StartWindow = ShowdownWindow &
  PageWindow & {
    readonly location: { readonly pathname: string }
    readonly document: { readonly contentType: string }
  }

/** The Showdown half's clock, the page half's time of a press, and the battle room's view. */
export interface AddonParts {
  readonly showdown: Clock
  readonly page: () => number
  /** Starts the room's view (room-view.ts) on its half; none where our page has no address. */
  readonly room?: ((half: RoomHalf) => void) | undefined
}

/** The half a loaded document runs, or none. */
function halfOf(win: StartWindow): 'page' | 'showdown' | undefined {
  if (win.document.querySelector(LIVE_PAGE_MARK) !== null) return 'page'
  if (win.location.pathname.startsWith(LIVE_PAGE_PATH)) return undefined
  return win.document.contentType === 'text/html' ? 'showdown' : undefined
}

/** Starts the half the page runs, once its document has loaded. */
export function startAddon(win: StartWindow, store: Store, parts: AddonParts): void {
  const start = () => {
    const half = halfOf(win)
    if (half === 'page') startPageHalf(win, store, parts.page)
    if (half !== 'showdown') return
    startShowdownHalf(win, store, parts.showdown)
    parts.room?.(startRoomHalf(win, parts.showdown))
  }
  if (win.document.readyState === 'loading') win.addEventListener('DOMContentLoaded', start)
  else start()
}

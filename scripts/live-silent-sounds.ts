// The page errors of a browser that shows Showdown's own client (#194, #247). The client's source at
// the pin holds no `audio/` folder, and the client does not catch a play that fails, so each sound
// leaves an error on Showdown's page. A browser also holds a sound back until the player's first press
// in the tab, with an error of its own. This module holds the one rule for both: an error counts
// unless it came from a Showdown tab, the frames in it included, and says that the browser held a
// sound back, or that a sound has no file where one answered 404 in that tab. One error of the
// client's own tooltip is left out too (live-page-errors.ts).
// The run through the add-on in Emerald and the specs of the two windows of one PC use it.
import type { BrowserContext, Page } from '@playwright/test'

import { log } from './gen5-page.ts'
import { isClientTooltip, placed, placeOf } from './live-page-errors.ts'

/** The browsers' words for a play of a sound that has no file: Chromium's while the load fails and
 * after it, and Firefox's for both. One sound may leave several, since the client keeps its element
 * and plays it again: its music after a mute, and an effect twice before its load failed. */
const NO_SOUND: ReadonlySet<string> = new Set([
  'Failed to load because no supported source was found.',
  'The element has no supported sources.',
  'The media resource indicated by the src attribute or assigned media provider object was not suitable.',
])

/** The browsers' words for a sound held back before the first press in a tab: Chromium's, Firefox's. */
const HELD_BACK: ReadonlySet<string> = new Set([
  "play() failed because the user didn't interact with the document first. https://goo.gl/xX8pDD",
  'The play method is not allowed by the user agent or the platform in the current context, possibly because the user denied permission.',
])

/** A page error and the tab it came from, none when the browser names none. */
interface PageError<Tab> {
  readonly tab: Tab | undefined
  readonly showdown: boolean
  readonly message: string
}

/** Tells the errors of Showdown's silent sounds from every other one. A sound that answered 404 in a
 * tab excuses each error there that says so. */
export class SilentSounds<Tab> {
  /** The tabs in which a sound answered 404. */
  private readonly missing = new Set<Tab>()

  /** A 404 at `url`, asked for by `tab`. */
  answered404(tab: Tab, url: string): void {
    if (new URL(url).pathname.includes('/audio/')) this.missing.add(tab)
  }

  /** Whether the error is one of a silent sound. */
  excuses({ tab, showdown, message }: PageError<Tab>): boolean {
    if (tab === undefined || !showdown) return false
    return HELD_BACK.has(message) || (this.missing.has(tab) && NO_SOUND.has(message))
  }
}

/** Hands `fault` every page error in `context`, with the place it was thrown, but those of
 * Showdown's silent sounds and of its tooltip; `isShowdown` tells a Showdown tab by its address. */
export function watchPageErrors(
  context: BrowserContext,
  isShowdown: (url: string) => boolean,
  fault: (message: string) => void,
): void {
  const sounds = new SilentSounds<Page>()
  context.on('response', (response) => {
    const url = response.url()
    // A sound is never a navigation or a worker's request, so it has a frame.
    if (response.status() === 404 && url.includes('/audio/'))
      sounds.answered404(response.frame().page(), url)
  })
  context.on('weberror', (error) => {
    const { message, stack } = error.error()
    const tab = error.page() ?? undefined
    const showdown = tab !== undefined && isShowdown(tab.url())
    const place = placeOf(stack)
    if (sounds.excuses({ tab, showdown, message })) {
      log(`known: a sound of Showdown's client did not play: ${message}`)
    } else if (showdown && isClientTooltip(message, place)) {
      log(`known: a tooltip of Showdown's client failed: ${placed(message, place)}`)
    } else fault(placed(message, place))
  })
}

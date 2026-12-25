// The page errors of a browser that shows Showdown's own client (#194, #247). The client's source at
// the pin holds no `audio/` folder, and the client does not catch a play that fails, so each sound
// leaves an error on Showdown's page. This module holds the one rule for them: an error counts
// unless it says that a sound of a Showdown tab has no file, and a sound answered 404 in that tab.
// The run through the add-on in Emerald and the specs of the two windows of one PC use it.
import type { BrowserContext, Page } from '@playwright/test'

import { log } from './gen5-page.ts'

/** The browsers' words for a play of a sound that has no file: Chromium's while the load fails and
 * after it, and Firefox's for both. One sound may leave several, since the client keeps its element
 * and plays it again: its music after a mute, and an effect twice before its load failed. */
const NO_SOUND: ReadonlySet<string> = new Set([
  'Failed to load because no supported source was found.',
  'The element has no supported sources.',
  'The media resource indicated by the src attribute or assigned media provider object was not suitable.',
])

/** A page error and the tab it came from, none when the browser names none. */
interface PageError<Tab> {
  readonly tab: Tab | undefined
  readonly showdown: boolean
  readonly message: string
}

/** Tells the errors of sounds without a file from every other one. A sound that answered 404 in a tab
 * excuses each error there that says so. */
export class SilentSounds<Tab> {
  /** The tabs in which a sound answered 404. */
  private readonly missing = new Set<Tab>()

  /** A 404 at `url`, asked for by `tab`. */
  answered404(tab: Tab, url: string): void {
    if (new URL(url).pathname.includes('/audio/')) this.missing.add(tab)
  }

  /** Whether a 404 excuses the error. */
  excuses({ tab, showdown, message }: PageError<Tab>): boolean {
    return tab !== undefined && showdown && this.missing.has(tab) && NO_SOUND.has(message)
  }
}

/** Hands `fault` every page error in `context` but those of Showdown's sounds without a file;
 * `isShowdown` tells a Showdown tab by its address. */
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
    const { message } = error.error()
    const tab = error.page() ?? undefined
    const showdown = tab !== undefined && isShowdown(tab.url())
    if (sounds.excuses({ tab, showdown, message })) {
      log(`known: Showdown's client has no file for a sound: ${message}`)
    } else fault(message)
  })
}

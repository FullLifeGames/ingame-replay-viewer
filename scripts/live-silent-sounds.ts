// The page errors of a browser that shows Showdown's own client (#194, #247). The client's source at
// the pin holds no `audio/` folder, and the client does not catch a play that fails, so each sound
// leaves an error on Showdown's page. This module holds the one rule for them: an error counts
// unless it says that a sound of a Showdown tab has no file, and a sound answered 404 in that tab.
// The run through the add-on in Emerald and the specs of the two windows of one PC use it.
import type { BrowserContext, Page } from '@playwright/test'

import { log } from './gen5-page.ts'

/** Chromium's words for a sound that was just asked for and has no file. */
const NO_SOUND = 'Failed to load because no supported source was found.'

/** The words for a play of an element whose load failed before, which asks for no file: the client
 * keeps each sound's element, and its music goes on after a mute. Chromium has words of its own for
 * it; Firefox says the same at the first play. */
const AGAIN: ReadonlySet<string> = new Set([
  'The element has no supported sources.',
  'The media resource indicated by the src attribute or assigned media provider object was not suitable.',
])

/** A page error and the tab it came from, none when the browser names none. */
interface PageError<Tab> {
  readonly tab: Tab | undefined
  readonly showdown: boolean
  readonly message: string
}

/** Tells the errors of sounds without a file from every other one. Each sound that answered 404 in
 * a tab excuses one error of a first play there, and any number of plays again. */
export class SilentSounds<Tab> {
  /** Per tab with a 404, the first plays it still excuses. */
  private readonly missing = new Map<Tab, number>()

  /** A 404 at `url`, asked for by `tab`. */
  answered404(tab: Tab, url: string): void {
    if (new URL(url).pathname.includes('/audio/'))
      this.missing.set(tab, (this.missing.get(tab) ?? 0) + 1)
  }

  /** Whether a 404 excuses the error; a first play uses it up. */
  excuses({ tab, showdown, message }: PageError<Tab>): boolean {
    if (tab === undefined || !showdown) return false
    const left = this.missing.get(tab)
    if (left === undefined) return false
    if (AGAIN.has(message)) return true
    if (message !== NO_SOUND || left === 0) return false
    this.missing.set(tab, left - 1)
    return true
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

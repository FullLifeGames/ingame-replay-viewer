// Finds the add-on on our live page. The add-on's page half may start before the page's own script
// or after it: it sets `window.irvAddon` and then sends its event. Without it within 3 s, the page
// offers the add-on to install.

import { ADDON_EVENT } from '../addon/page'
import type { Addon } from '../addon/page'
import { ADDON_SCRIPT } from './live-names'

/** How long the page waits for the add-on before it offers it to install. */
export const ADDON_WAIT_MS = 3000

/** The parts of the page's window this module touches. */
export interface AddonWindow {
  readonly irvAddon?: Addon
  addEventListener(type: typeof ADDON_EVENT, listener: () => void): void
  removeEventListener(type: typeof ADDON_EVENT, listener: () => void): void
  setTimeout(handler: () => void, ms: number): number
  clearTimeout(timer: number): void
}

/** The add-on, or the link to install it: the script beside the live page. */
export type Found = { readonly addon: Addon } | { readonly install: string }

/** Resolves with the add-on once it is there, or with the link after `ms`. */
export function whenAddon(win: AddonWindow, ms = ADDON_WAIT_MS): Promise<Found> {
  const now = win.irvAddon
  if (now !== undefined) return Promise.resolve({ addon: now })
  return new Promise((resolve) => {
    const done = (found: Found) => {
      win.removeEventListener(ADDON_EVENT, onEvent)
      win.clearTimeout(timer)
      resolve(found)
    }
    const onEvent = () => {
      const addon = win.irvAddon
      if (addon !== undefined) done({ addon })
    }
    const timer = win.setTimeout(() => {
      done({ install: ADDON_SCRIPT })
    }, ms)
    win.addEventListener(ADDON_EVENT, onEvent)
  })
}

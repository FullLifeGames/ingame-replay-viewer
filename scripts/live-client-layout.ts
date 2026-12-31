// What a click that starts a run in Showdown's own client says when its button never came into sight
// (#270): the window's size, the address and how the client lays its rooms out. The names were read
// in both clients' sources at the pin.
import type { Page } from '@playwright/test'

interface Room {
  readonly id: string
}

/** What `layoutIn` reads of the window; the scripts compile without the DOM types. */
interface LayoutScope {
  readonly innerWidth: number
  readonly innerHeight: number
  readonly location: { readonly href: string }
  readonly app?: {
    readonly curRoom?: Room | null
    readonly curSideRoom?: Room | null
    readonly singlePanelMode?: boolean
  }
  readonly PS?: {
    readonly leftPanelWidth?: number | null
    readonly room?: Room | null
    readonly leftPanel?: Room | null
    readonly rightPanel?: Room | null
    readonly prefs?: { readonly onepanel?: boolean | string | null }
  }
}

/** Runs in Showdown's page. JSON leaves out what the client does not hold. */
function layoutIn(): string {
  const { innerWidth, innerHeight, location, app, PS } = globalThis as unknown as LayoutScope
  const old = app && {
    room: app.curRoom?.id,
    sideRoom: app.curSideRoom?.id,
    singlePanel: app.singlePanelMode,
  }
  const now = PS && {
    leftWidth: PS.leftPanelWidth,
    room: PS.room?.id,
    left: PS.leftPanel?.id,
    right: PS.rightPanel?.id,
    onePanel: PS.prefs?.onepanel,
  }
  return JSON.stringify({ window: [innerWidth, innerHeight], at: location.href, old, new: now })
}

/** Clicks `selector` within `timeout`; a click that fails throws its own error with one line more,
 * the client's layout. */
export async function clickOrTell(s: Page, selector: string, timeout: number): Promise<void> {
  try {
    await s.locator(selector).click({ timeout })
  } catch (error) {
    if (!(error instanceof Error)) throw error
    const layout = await s
      .evaluate(layoutIn)
      .catch((fault: unknown) => `not read: ${String(fault)}`)
    const { message, stack } = error
    error.message = `${message}\nthe client's layout: ${layout}`
    // Playwright's reporter prints the stack, which holds the message as it was.
    if (stack !== undefined) error.stack = stack.replace(message, () => error.message)
    throw error
  }
}

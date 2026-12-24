// A file or folder dragged onto a page from outside the browser, as DevTools plays it: the drop
// box of both games' pages (e2e/replay-file.spec.ts, e2e/gen5-drop.spec.ts, #242).
import type { CDPSession, Page } from '@playwright/test'

export interface Drag {
  /** Moves the file held from outside the browser over the middle of `selector`. */
  over: (selector: string) => Promise<void>
  drop: (selector: string) => Promise<void>
}

/** A drag of the file or folder at `path` from outside the browser. */
export async function dragOf(page: Page, path: string): Promise<Drag> {
  const cdp: CDPSession = await page.context().newCDPSession(page)
  const data = { items: [], files: [path], dragOperationsMask: 1 }
  let entered = false
  const send = async (type: 'dragEnter' | 'dragOver' | 'drop', selector: string) => {
    const at = await page.locator(selector).boundingBox()
    if (at === null) throw new Error(`${selector} is not on the page`)
    const point = { x: at.x + at.width / 2, y: at.y + at.height / 2 }
    await cdp.send('Input.dispatchDragEvent', { type, ...point, data })
  }
  return {
    over: async (selector) => {
      if (!entered) await send('dragEnter', selector)
      entered = true
      await send('dragOver', selector)
    },
    drop: (selector) => send('drop', selector),
  }
}

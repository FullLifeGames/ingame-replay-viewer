// The browser of a run with a real game in Showdown's battle room (#247, #248): how each one starts
// on the build machine and how its windows get their size.
//
// Firefox without a window has no WebGL there, so it runs with one under `xvfb-run`, with
// `LIBGL_ALWAYS_SOFTWARE=1` in the environment. Chromium runs without a window and draws through
// SwiftShader. The core counts a tap in the screen's own pixels, which Playwright's emulated
// `deviceScaleFactor` does not change: a ratio of 2 is Chromium's own flag, and then no viewport may
// be emulated either, so a window gets its size from the browser.
import {
  type Browser,
  type BrowserContextOptions,
  chromium,
  firefox,
  type Page,
} from '@playwright/test'

import type { SetSize } from '../e2e/live-room-windows.ts'
import type { Size } from '../src/web/addon/room-place.ts'
import { chromiumArgs, PAGE_HOST } from './gen5-shot-browser.ts'

/** Showdown's window in the run. */
export const DESKTOP: Size = { width: 1600, height: 900 }

export const ROOM_BROWSERS = ['firefox', 'chromium'] as const
export type RoomBrowser = (typeof ROOM_BROWSERS)[number]

export interface RoomBrowserStart {
  readonly browser: Browser
  readonly context: BrowserContextOptions
  readonly setSize: SetSize
}

/** The size of the page's area in its window. */
const innerSize = (page: Page): Promise<Size> =>
  page.evaluate(() => {
    const { innerWidth, innerHeight } = globalThis as unknown as {
      innerWidth: number
      innerHeight: number
    }
    return { width: innerWidth, height: innerHeight }
  })

/** Sizes the browser's own window so that the page gets `size`; no emulation. */
const setWindow: SetSize = async (page, size) => {
  // A window that a link has just opened stands at about:blank, and its move to the client ends a
  // script that runs in it.
  await page.waitForURL(/^https?:/)
  const session = await page.context().newCDPSession(page)
  try {
    const { windowId } = await session.send('Browser.getWindowForTarget')
    await session.send('Browser.setWindowBounds', { windowId, bounds: size })
    const inner = await innerSize(page)
    const bounds = {
      width: 2 * size.width - inner.width,
      height: 2 * size.height - inner.height,
    }
    if (inner.width !== size.width || inner.height !== size.height)
      await session.send('Browser.setWindowBounds', { windowId, bounds })
  } finally {
    await session.detach()
  }
}

/** Starts the browser of `options`; `gen5.localhost` leads to this machine in both. */
export async function startBrowser({
  browser,
  ratio,
}: {
  readonly browser: RoomBrowser
  readonly ratio: number
}): Promise<RoomBrowserStart> {
  const setSize: SetSize = (page, size) => page.setViewportSize(size)
  if (browser === 'firefox') {
    const firefoxUserPrefs = { 'gfx.webrender.software': true }
    const started = await firefox.launch({ headless: false, firefoxUserPrefs })
    return { browser: started, context: { viewport: DESKTOP }, setSize }
  }
  const window = `--window-size=${String(DESKTOP.width)},${String(DESKTOP.height)}`
  const args = [...chromiumArgs(PAGE_HOST), `--force-device-scale-factor=${String(ratio)}`, window]
  // EmulatorJS keeps the screen awake while a game runs; headless Chromium refuses that unasked.
  const permissions = ['screen-wake-lock']
  const started = await chromium.launch({ args })
  if (ratio === 1) return { browser: started, context: { viewport: DESKTOP, permissions }, setSize }
  return { browser: started, context: { viewport: null, permissions }, setSize: setWindow }
}

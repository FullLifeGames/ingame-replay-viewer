// The log of the page's asks for the pace gate (#201): on each animation frame the viewer reads the
// frame the game has reached, asks its tick clock and grants the game its frames
// (src/web/wasm/main.ts). An init script keeps the control words of the newest run's start message
// and notes each grant as the page writes it, with the frame the page read for it and the animation
// frame's time. A look from an animation frame of the test's own would come after the page's, when
// a game that catches up has played on. The page's code stays as it is, and only numbers leave it.
// The same script can hold the grants back from the game (holdGrants, #232): the page asks and is
// logged as before, and the game finds no new frames until the hold ends, as after a stall.
import type { Page } from '@playwright/test'

import type { Ask } from '../scripts/web-asks.ts'
import { CONTROL } from '../src/web/wasm/protocol.ts'

// The e2e's tsconfig knows no DOM, so the script is text. The test's callback asks for its next
// animation frame before the page's does, so it runs first in each and `drawn` is the page's `now`.
const LOG_ASKS = `(() => {
  const { load, store } = Atomics
  const post = Worker.prototype.postMessage
  let control, drawn = 0, frame = 0, heldUntil = 0
  globalThis.irvHoldGrants = (ms) => {
    heldUntil = performance.now() + ms
  }
  globalThis.irvAsks = []
  const tick = (now) => {
    requestAnimationFrame(tick)
    drawn = now
  }
  requestAnimationFrame(tick)
  Worker.prototype.postMessage = function (message, ...rest) {
    if (message?.buffers?.control !== undefined) {
      control = message.buffers.control
      globalThis.irvAsks = []
    }
    return post.call(this, message, ...rest)
  }
  Atomics.load = (words, index) => {
    const value = load(words, index)
    if (words.buffer === control && index === ${String(CONTROL.frame)}) frame = value
    return value
  }
  Atomics.store = (words, index, value) => {
    if (words.buffer === control && index === ${String(CONTROL.allowed)}) {
      globalThis.irvAsks.push({ at: drawn, granted: value, frame })
      if (performance.now() < heldUntil) return value
    }
    return store(words, index, value)
  }
})()`

/** Logs the page's asks from its next load on. */
export async function watchAsks(page: Page): Promise<void> {
  await page.addInitScript(LOG_ASKS)
}

type Logged = typeof globalThis & { irvAsks: Ask[]; irvHoldGrants(ms: number): void }

/** The asks since the last call, from the last one before it on, and the page's time now. */
export const takeAsks = (page: Page): Promise<{ asks: Ask[]; now: number }> =>
  page.evaluate(() => {
    const logged = globalThis as Logged
    const asks = logged.irvAsks
    logged.irvAsks = asks.slice(-1)
    return { asks, now: performance.now() }
  })

/** Holds the page's grants back from the game for `ms` from now. watchAsks must be on. */
export const holdGrants = (page: Page, ms: number): Promise<void> =>
  page.evaluate((time) => {
    ;(globalThis as Logged).irvHoldGrants(time)
  }, ms)

// The practice run's taps after the crash scene (#196, R48): before the first tap, a wait until
// the Gen 5 page can take it, with each thing waited for in the log, and a count of the presses
// that reached the game's canvas, which an init script keeps on the page. When taps give no
// choice, the pick's line names what the page had: the waits, the presses and the page's state.
import type { Page } from '@playwright/test'

import { waitFrames } from './gen5-live-page.ts'
import { log } from './gen5-page.ts'

/** The longest wait for the crashed tab's close and for the page to show with focus. */
const READY_MS = 30_000
/** Frames the game plays before the first tap. */
const READY_FRAMES = 120
const LOOK_MS = 100
/** Frames a tap is held (scripts/gen5-live-page.ts, TOUCH_FRAMES). */
export const HELD_FRAMES = 10

/** The page as a tap meets it: shown, focused, and the presses its canvas and others got. */
export interface PageTouch {
  readonly visible: boolean
  readonly focus: boolean
  readonly down: number
  readonly up: number
  readonly elsewhere: number
}

/** What the page's window offers the count; the scripts compile without the DOM types. */
interface PressTarget {
  tagName?: string
  closest?: (selector: string) => unknown
}
interface CountScope {
  irvCanvasPresses?: { down: number; up: number; elsewhere: number }
  addEventListener(type: string, on: (event: { isTrusted: boolean; target: unknown }) => void): void
  document: { visibilityState: string; hasFocus(): boolean }
}

/** The init script: counts trusted presses and releases on the game's canvas, and the presses
 * that met another element. Runs in the page, so it holds all it needs. */
export function countCanvasPresses(): void {
  const scope = globalThis as unknown as CountScope
  const presses = { down: 0, up: 0, elsewhere: 0 }
  scope.irvCanvasPresses = presses
  const onGame = (target: unknown) => {
    const element = target as PressTarget | null
    return element?.tagName === 'CANVAS' && (element.closest?.('#game') ?? null) !== null
  }
  for (const kind of ['down', 'up'] as const) {
    scope.addEventListener(`mouse${kind}`, (event) => {
      if (!event.isTrusted) return
      if (onGame(event.target)) presses[kind] += 1
      else if (kind === 'down') presses.elsewhere += 1
    })
  }
}

/** The page's state and its canvas count; none when the page holds no count. */
export async function pageTouch(p: Page): Promise<PageTouch | undefined> {
  return p.evaluate(() => {
    const scope = globalThis as unknown as CountScope
    const presses = scope.irvCanvasPresses
    if (presses === undefined) return undefined
    const visible = scope.document.visibilityState === 'visible'
    return { visible, focus: scope.document.hasFocus(), ...presses }
  })
}

const seconds = (since: number) => `${((Date.now() - since) / 1000).toFixed(1)} s`
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const shown = (touch: PageTouch | undefined) =>
  touch === undefined
    ? 'without a count'
    : `${touch.visible ? 'visible' : 'hidden'}, ${touch.focus ? 'with' : 'without'} focus`

/** Waits until `done` holds, at most `ms`; true once it held. */
async function until(done: () => Promise<boolean> | boolean, ms: number): Promise<boolean> {
  const end = Date.now() + ms
  for (;;) {
    if (await done()) return true
    if (Date.now() >= end) return false
    await pause(LOOK_MS)
  }
}

/** Waits until the Gen 5 page `p` can take a tap after the Showdown tab `s` crashed: the tab
 * closed, the page in front, shown with focus, then READY_FRAMES. Logs each wait and its end. */
export async function readyForTouch(
  { s, p }: { readonly s: Page; readonly p: Page },
  ms = READY_MS,
): Promise<void> {
  const start = Date.now()
  const closed = await until(() => s.isClosed(), ms)
  log(`touch wait: the crashed tab ${closed ? 'closed' : 'is still open'} after ${seconds(start)}`)
  await p.bringToFront()
  log('touch wait: the Gen 5 page is in front')
  const front = Date.now()
  let touch = await pageTouch(p)
  if (touch?.visible !== true || !touch.focus) {
    log(`touch wait: the page is ${shown(touch)}`)
    const ready = await until(async () => {
      touch = await pageTouch(p)
      return touch?.visible === true && touch.focus
    }, ms)
    log(`touch wait: the page is ${ready ? '' : 'still '}${shown(touch)} after ${seconds(front)}`)
  }
  await waitFrames(p, READY_FRAMES)
  log(`touch wait: ${String(READY_FRAMES)} frames played`)
}

/** The line for a pick of `taps` taps: how many presses reached the canvas, from the counts
 * before and after. */
export function pressLine(
  before: PageTouch | undefined,
  after: PageTouch | undefined,
  taps: number,
): string {
  if (before === undefined || after === undefined) return 'the page holds no canvas count'
  const down = after.down - before.down
  const up = after.up - before.up
  const parts = [
    `the canvas got ${String(down)} of ${String(taps)} presses and ${String(up)} releases, ${String(HELD_FRAMES)} frames held`,
  ]
  const elsewhere = after.elsewhere - before.elsewhere
  if (elsewhere > 0) parts.push(`${String(elsewhere)} went elsewhere`)
  if (!after.visible || !after.focus) parts.push(`the page was ${shown(after)}`)
  return parts.join('; ')
}

// What the run with the real Emerald in Showdown's battle room reads of the game (#248): the frame
// as the page the steps of the live runs press their keys on, the lines it shows, a time of
// listening, and how long Showdown's own page stood still.
import type { Frame, Page } from '@playwright/test'

import { look } from '../e2e/live-emerald-keys.ts'
import { pause } from './gen5-live-waits.ts'
import type { SoundSample, SoundStatus } from './live-emerald-room-checks.ts'

/** The frame's page to the steps of e2e/live-emerald-keys.ts, which take a `Page` and ask it for
 * these three alone. The keys are the window's: they go to what has the focus in it. */
export const keysPage = (window: Page, frame: Frame): Page =>
  ({
    evaluate: frame.evaluate.bind(frame),
    waitForFunction: frame.waitForFunction.bind(frame),
    keyboard: window.keyboard,
  }) as unknown as Page

interface LinesScope {
  document: {
    body: { innerText: string }
    querySelectorAll(selector: string): Iterable<{ title: string }>
  }
}

/** Runs in the frame: each line that shows, and each tooltip of a button. */
function linesIn(): string[] {
  const { document } = globalThis as unknown as LinesScope
  const titles = [...document.querySelectorAll('button[title], a[title]')].map(({ title }) => title)
  const lines = [...document.body.innerText.split('\n'), ...titles]
  return lines.map((line) => line.trim()).filter(Boolean)
}

export async function readLines(frame: Frame, into: Set<string>): Promise<void> {
  for (const line of await frame.evaluate(linesIn)) into.add(line)
}

const EVERY_MS = 1_000

/** Looks at the running game once a second for `ms`. */
export async function listenFor(game: Page, ms: number): Promise<SoundSample[]> {
  const samples: SoundSample[] = []
  const until = Date.now() + ms
  for (;;) {
    const { status } = await look(game)
    if (status === undefined) throw new Error('the game does not run')
    if (status.failure !== undefined) throw new Error(`the game failed: ${status.failure}`)
    const { audio } = status as unknown as { audio: SoundStatus }
    samples.push({ ms: Date.now(), frame: status.frame, audio })
    if (Date.now() >= until) return samples
    await pause(EVERY_MS)
  }
}

interface GapScope {
  irvGap?: number
  performance: { now(): number }
}

const TICK_MS = 20

/** Runs in Showdown's page: notes the longest a timer came late from now on. */
function watchGap(tick: number): void {
  const scope = globalThis as unknown as GapScope
  const first = scope.irvGap === undefined
  scope.irvGap = 0
  if (!first) return
  let last = scope.performance.now()
  setInterval(() => {
    const now = scope.performance.now()
    scope.irvGap = Math.max(scope.irvGap ?? 0, now - last - tick)
    last = now
  }, tick)
}

export const startGap = (page: Page): Promise<void> => page.evaluate(watchGap, TICK_MS)

export const longestGap = async (page: Page): Promise<number> =>
  Math.round(await page.evaluate(() => (globalThis as unknown as GapScope).irvGap ?? 0))

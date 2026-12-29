// The Emerald live page's game by its keyboard (#193, #194): where the page stands by its test hook,
// the frames it plays, and a menu's keys (scripts/wasm-run-choose-keys.ts) pressed at the pace of
// the module run. The browser tests (live-emerald-battle.ts) and the run through the add-on
// (scripts/live-emerald-practice.ts) press through this module; a fault is a plain error, since the
// run has no test around it.
import type { Page } from '@playwright/test'

import type { MenuKeys } from '../scripts/wasm-run-choose-keys.ts'
import { KEY_TABLE } from '../src/web/live/keys.ts'
import type { LiveParties } from '../src/web/wasm/live-channel.ts'
import type { Outcome } from '../src/web/wasm/reads.ts'

/** Where the player stands: `EmeraldProgress` of src/web/live/emerald-play.ts as the hook gives it. */
export interface PageProgress {
  readonly phase: string
  readonly menu?: number
  readonly rqid?: number
  /** The turn that the game goes to out of sight (#260). */
  readonly going?: number
  readonly stopped?: string
}

/** The run's status as far as the runs read it. */
export interface PageStatus {
  readonly frame: number
  readonly finished: boolean
  readonly finishedAt: number
  readonly paused: boolean
  /** The instructions the game played. */
  readonly done: number
  /** The instructions the game holds. */
  readonly total: number
  readonly failure?: string
}

/** `irvEmeraldLive`, which src/web/live/main.ts sets. */
interface EmeraldHook {
  progress(): PageProgress
  choices(): { press: number; choice: string }[]
  status(): PageStatus | undefined
  outcome(): Outcome
  parties(): LiveParties | undefined
}
interface HookScope {
  irvEmeraldLive: EmeraldHook
}

/** The page's live play as its hook shows it. */
export const look = (page: Page) =>
  page.evaluate(() => {
    const { irvEmeraldLive: live } = globalThis as unknown as HookScope
    const parties = live.parties()
    return {
      progress: live.progress(),
      choices: live.choices(),
      status: live.status(),
      outcome: live.outcome(),
      ...(parties === undefined ? {} : { parties }),
    }
  })

export type PageLook = Awaited<ReturnType<typeof look>>

const codeOf = (key: string): string => {
  const row = KEY_TABLE.find((each) => each.key === key)
  if (row === undefined) throw new Error(`the page has no key for ${key}`)
  return row.code
}

/** The frame the game stands at, 0 before it runs. Throws the line of a game that failed. */
async function frameOf(page: Page): Promise<number> {
  const { status } = await look(page)
  if (status?.failure !== undefined) throw new Error(`the game failed: ${status.failure}`)
  return status?.frame ?? 0
}

/** How long the frames between two keys may take. */
const PLAY_MS = 60_000

/** Waits until the game has played `frames` more frames, or failed. */
export async function playFrames(page: Page, frames: number): Promise<void> {
  const until = (await frameOf(page)) + frames
  await page.waitForFunction(
    (end) => {
      const status = (globalThis as unknown as HookScope).irvEmeraldLive.status()
      return status !== undefined && (status.failure !== undefined || status.frame >= end)
    },
    until,
    { polling: 'raf', timeout: PLAY_MS },
  )
  await frameOf(page)
}

/** Presses a menu's keys on the page; `shot` gets each frame the script names, before its key. */
export async function pressMenu(
  page: Page,
  { keys }: MenuKeys,
  shot: (name: string) => Promise<void>,
): Promise<void> {
  for (const entry of keys) {
    if (!('key' in entry)) throw new Error('the page closes a menu by itself')
    if (entry.shot !== undefined) await shot(entry.shot)
    // A tap: the page holds its bit for the frames the game needs. A key held from here would last
    // as long as the caller's own calls, and the game repeats a direction held for 40 frames.
    await page.keyboard.press(codeOf(entry.key))
    await playFrames(page, entry.gap)
  }
}

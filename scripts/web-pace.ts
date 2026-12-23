// The pace gate of the WebAssembly page's browser test (#130, #166, #201). It judges a window in
// two parts, and both must pass.
// 1. The page's own pace: the frames it granted over the frames it owed, summed over its asks
//    (scripts/web-asks.ts). Nothing excuses this part: a machine under load spreads the asks, and
//    the next ask still pays up to a second of them. So this part has a band of its own, PAGE_BAND,
//    one hundredth to each side (#232), and on a machine whose game keeps up with its grant a page
//    that grants 2 % too few fails. Behind a slow game such a page can pass.
// 2. The game's pace. A game that caught up with its grant is fast enough, and it lost only the
//    frames the page let go. A game that never caught up is judged by the frames it played. The
//    kernel's account of the game worker (scripts/web-sched.ts) excuses the time the worker waited
//    on a run queue for a core. A worker slow by its own code spends its time on a core or asleep,
//    never on a run queue, so it cannot excuse itself. A window excused for more than half its
//    length gets no pass. Without the account (no /proc) nothing is excused, and the line says so.
// Each line names both paces, the most frames the game was behind, the longest gap between two asks
// and the load per core. The sound follows the frames (judgeSound), and a Play after a pause plays
// from the ring's fill (judgeDrySpells).
import { availableParallelism, loadavg } from 'node:os'

import { type Ask, type AskSums, sumAsks } from './web-asks.ts'
import { type Account, isWorkerThread } from './web-sched.ts'

interface Band {
  readonly floor: number
  readonly ceiling: number
}

/** The bounds of the game's pace and of its sound, which the machine's load moves. */
export const PACE_BAND: Band = { floor: 0.95, ceiling: 1.05 }

/**
 * The bounds of the page's own pace (#232). The model's sound settings give 0.9986 to 1.0011, and
 * recorded windows 0.998 to 1.002. One late ask can still fail a sound page: about 1.1 s after the
 * one before, when the game stands about half a second behind.
 */
export const PAGE_BAND: Band = { floor: 0.99, ceiling: 1.01 }

/** The share of a window past which the machine held the worker back too long to judge it. */
const HELD_SHARE = 0.5

export interface PaceVerdict {
  readonly verdict: 'on pace' | 'excused' | 'slow' | 'fast'
  readonly passes: boolean
  readonly line: string
}

const inside = (ratio: number, { floor, ceiling }: Band) => ratio > floor && ratio < ceiling
const bounds = ({ floor, ceiling }: Band) => `${floor.toFixed(2)} to ${ceiling.toFixed(2)}`

/**
 * The milliseconds of the window that the worker waited on a run queue past the time it slept:
 * a worker that slept had caught up with its grant, so only the wait beyond its sleep cost frames.
 * A thread that is not the game worker excuses nothing.
 */
export function excusedWait({ thread, window, onCore, wait }: Account): number {
  if (!isWorkerThread(thread)) return 0
  const sleep = Math.max(0, window - onCore - wait)
  return Math.min(window, Math.max(0, wait - sleep))
}

const notWorker = (thread: string) => `no excuse from ${thread}, which is not the game worker`

/** The share of a window that a game must have spent caught up to count as fast enough. */
const CAUGHT_UP_SHARE = 0.05

/**
 * How long the page may go without an ask at the window's end, in milliseconds. No ask counts the
 * frames owed there, so a page that stopped asking would pass on the asks before it stopped.
 */
const SILENCE_MS = 1000

/** The frames a game that waits for its grant is past it: the one it holds ready. */
const HELD_READY = 1

/** What judges a window: the page's asks from the last one before it on, and who used the cores. */
export interface PaceWindow {
  readonly asks: readonly Ask[]
  /** The milliseconds from the first ask to the window's end. */
  readonly window: number
  /** The window's speed, 1 or 2 times the game's own. */
  readonly factor: number
  readonly loadPerCore: number
  readonly account: Account | undefined
}

/** One part of the verdict: a pace, or what it comes to once the excused wait is taken out. */
interface Part {
  readonly pace: number
  readonly fair: number
  readonly words: string
  readonly heldBack: boolean
}

/** The milliseconds the game had to spare: done with its grant, and its worker asleep. */
function spareTime({ caughtUp }: AskSums, account: Account | undefined): number {
  if (!account || !isWorkerThread(account.thread)) return caughtUp
  return Math.min(caughtUp, account.window - account.onCore - account.wait)
}

/** `pace` with `excused` ms of the account's window taken out, which the words name if it counts. */
function excuse(pace: number, account: Account | undefined, excused: number): Part {
  const strict = { pace, fair: pace, heldBack: false }
  if (!account) return { ...strict, words: 'no run-queue account' }
  if (!isWorkerThread(account.thread)) return { ...strict, words: notWorker(account.thread) }
  const ms = (value: number) => value.toFixed(0)
  const waited = `${ms(excused)} of ${ms(account.window)} ms that ${account.thread} waited on a run queue`
  if (excused > account.window * HELD_SHARE) {
    return { ...strict, words: `${waited}, more than half the window`, heldBack: true }
  }
  const fair = pace === 0 ? 0 : (pace * account.window) / (account.window - excused)
  const onPace = pace > PACE_BAND.floor
  const words = onPace
    ? `no excuse needed for ${waited}`
    : `${fair.toFixed(3)} corrected for ${waited}`
  return { pace, fair, words, heldBack: false }
}

/**
 * The game's part. With time to spare it was fast enough, and only the frames let go are lost: it
 * lost them in one stretch and slept in another, so the wait excuses them whatever the sleep, up to
 * the time the game was behind. With no time to spare a sound worker never slept, so only the wait
 * past its sleep excuses it.
 */
function judgeGame(sums: AskSums, { account, window }: PaceWindow): Part & { spare: number } {
  const spare = spareTime(sums, account) / window
  if (spare < CAUGHT_UP_SHARE) {
    const played = sums.owed > 0 ? sums.played / sums.owed : 0
    return { ...excuse(played, account, account ? excusedWait(account) : 0), spare }
  }
  const kept = (sums.owed - sums.letGo) / sums.owed
  const excused = Math.min(account?.wait ?? 0, sums.span - sums.caughtUp)
  return { ...excuse(kept, account, excused), spare }
}

/** Why a window fails whatever its paces, or undefined: a silent page or a game out of its hands. */
function outOfHand(sums: AskSums, window: number): string | undefined {
  const silent = window - sums.span
  if (silent > SILENCE_MS) {
    return `: the page asked for no frames in the last ${silent.toFixed(0)} of ${window.toFixed(0)} ms`
  }
  return sums.ahead > HELD_READY
    ? `: the game ran ${String(sums.ahead)} frames past its grant`
    : undefined
}

export interface PageVerdict {
  readonly pace: number
  readonly passes: boolean
  readonly line: string
}

/** The page's own part of a window: the frames it granted, with those it let go, over those it owed. */
export function judgePage({ granted, letGo, owed, behind }: AskSums): PageVerdict {
  const pace = owed > 0 ? (granted + letGo) / owed : 0
  const passes = inside(pace, PAGE_BAND)
  const where = passes ? 'inside' : 'outside'
  const line = `the page ${pace.toFixed(3)} of the game rate, ${String(behind)} frames behind at most, ${where} ${bounds(PAGE_BAND)}`
  return { pace, passes, line }
}

type Kind = PaceVerdict['verdict']

/** The verdict of both parts, and what their line ends on. */
function decide(page: PageVerdict, game: Part, broken: string | undefined): [Kind, string] {
  const outside = `, outside ${bounds(PACE_BAND)}`
  const off = page.pace < 1 ? 'slow' : 'fast'
  if (broken !== undefined) return [off, broken]
  if (!page.passes) return [off, `, outside ${bounds(PAGE_BAND)}: the page's own pace`]
  if (game.pace > PACE_BAND.floor) return ['on pace', '']
  if (game.heldBack) return ['slow', `${outside}: the machine held the worker back too long`]
  if (game.fair > PACE_BAND.floor) return ['excused', `, inside ${bounds(PACE_BAND)}`]
  return ['slow', `${outside}: the game's pace`]
}

/** The verdict on a window of the page's asks. */
export function judgePace(measured: PaceWindow): PaceVerdict {
  const sums = sumAsks(measured.asks, measured.factor)
  const page = judgePage(sums)
  const game = judgeGame(sums, measured)
  const broken = outOfHand(sums, measured.window)
  const [verdict, tail] = decide(page, game, broken)
  const parts = [
    `the page ${page.pace.toFixed(3)} of the game rate`,
    `the game ${game.pace.toFixed(3)}`,
    game.words,
    `${(game.spare * 100).toFixed(0)} % of the window to spare`,
    `${String(sums.behind)} frames behind at most`,
    `${sums.longestGap.toFixed(0)} ms between two asks at most`,
    `at load ${measured.loadPerCore.toFixed(2)} per core`,
  ]
  const passes = verdict === 'on pace' || verdict === 'excused'
  return { verdict, passes, line: `${verdict}: ${parts.join(', ')}${tail}` }
}

export interface SoundVerdict {
  readonly passes: boolean
  readonly line: string
}

/**
 * The verdict on the sound of a window whose pace is `ratio`: `written` is the left and right
 * pairs per second that went into the audio ring, over the mixer's rate. The worker writes the
 * sound of each frame it plays, so the sound follows the frames: it passes inside PACE_BAND of the
 * pace, and the pace's own verdict judges the load. A stalled game has no pace to follow.
 */
export function judgeSound({ written, ratio }: { written: number; ratio: number }): SoundVerdict {
  const share = ratio > 0 ? written / ratio : 0
  const passes = inside(share, PACE_BAND)
  const measured = `${written.toFixed(3)} of the mixer rate, ${share.toFixed(3)} of the pace ${ratio.toFixed(3)}`
  return {
    passes,
    line: `sound: ${measured}, ${passes ? 'inside' : 'outside'} ${bounds(PACE_BAND)}`,
  }
}

/**
 * The verdict on the dry spells the worklet counted from Play to the first read past the held
 * frame, `held` before and `played` after. The ring keeps its fill across the pause, so Play
 * plays at once. A spell counts against the page unless the game worker waited on a run queue
 * past its sleep in that stretch for as long as the ring's fill at Play plays, `fillMs`: then
 * the machine kept it from the core until the ring ran dry. Without the account every spell
 * counts.
 */
export function judgeDrySpells({
  held,
  played,
  account,
  fillMs,
}: {
  held: number
  played: number
  account: Account | undefined
  fillMs: number
}): SoundVerdict {
  const spells = played - held
  const counts = `dry spells after Play: ${String(spells)} (${String(held)} before, ${String(played)} after)`
  const excused = account ? excusedWait(account) : 0
  const against = `against the ring's fill of ${fillMs.toFixed(1)} ms at Play`
  const words = !account
    ? 'no run-queue account'
    : isWorkerThread(account.thread)
      ? `${account.thread} waited ${excused.toFixed(1)} ms on a run queue past its sleep, ${against}`
      : notWorker(account.thread)
  return {
    passes: spells === 0 || (account !== undefined && excused >= fillMs),
    line: `${counts}, ${words}`,
  }
}

/** The machine's load average over the last minute. */
export const readLoad = (): number => loadavg()[0] ?? 0

/** A window's load per core: the larger of its readings, taken at its start and at its end. */
export const windowLoad = (
  readings: readonly number[],
  cores: number = availableParallelism(),
): number => Math.max(...readings) / cores

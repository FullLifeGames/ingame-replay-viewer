// The pace gate of the WebAssembly page's browser test (#130, #166): the tick rule's paced frames
// over the game's rate at the window's speed, judged with the kernel's account of the game worker
// in the window (scripts/web-sched.ts). A page that keeps the pace passes inside PACE_BAND. On a
// loaded machine the worker waits on a run queue for a core, and the time it waited past its
// sleep is excused: the window passes when its pace over the time the worker could run clears
// the floor. A page slow by its own code spends its time on a core or asleep, never on a run
// queue, so it cannot excuse itself, and no wait excuses a pace above the ceiling. The limit: a
// page 10 % slow by its own pacing fails only while the excused wait stays under about 5 % of the
// window. Only the game worker's account excuses, and a window excused for more than half its
// length gets no pass. Without the account (no /proc) the window is judged on PACE_BAND alone,
// and its line says so. Each line names the load per core the machine carried. The sound follows
// the frames (judgeSound), and a Play after a pause plays from the ring's fill (judgeDrySpells).
import { availableParallelism, loadavg } from 'node:os'

import { type Account, isWorkerThread } from './web-sched.ts'

interface Band {
  readonly floor: number
  readonly ceiling: number
}

export const PACE_BAND: Band = { floor: 0.95, ceiling: 1.05 }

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

/** The pace over the time the worker could run: `ratio` with the excused wait taken out. */
const corrected = (ratio: number, account: Account, excused: number) =>
  ratio === 0 ? 0 : (ratio * account.window) / (account.window - excused)

interface Excuse {
  readonly fair: number
  readonly words: string
  readonly heldBack: boolean
}

const describeAccount = (ratio: number, account: Account | undefined): Excuse => {
  if (!account) return { fair: ratio, words: 'no run-queue account', heldBack: false }
  if (!isWorkerThread(account.thread)) {
    return { fair: ratio, words: notWorker(account.thread), heldBack: false }
  }
  const excused = excusedWait(account)
  const ms = (value: number) => value.toFixed(0)
  const waited = `${ms(excused)} of ${ms(account.window)} ms that ${account.thread} waited on a run queue`
  if (excused > account.window * HELD_SHARE) {
    return { fair: ratio, words: `${waited}, more than half the window`, heldBack: true }
  }
  const fair = corrected(ratio, account, excused)
  return { fair, words: `${fair.toFixed(3)} corrected for ${waited}`, heldBack: false }
}

/**
 * The verdict on a window whose pace is `ratio` of the game's rate at the window's speed, with
 * the game worker's account over it and the machine's load per core.
 */
export function judgePace({
  ratio,
  loadPerCore,
  account,
}: {
  ratio: number
  loadPerCore: number
  account: Account | undefined
}): PaceVerdict {
  const { fair, words, heldBack } = describeAccount(ratio, account)
  const measured = `${ratio.toFixed(3)} of the game rate, ${words}, at load ${loadPerCore.toFixed(2)} per core`
  const line = (kind: PaceVerdict['verdict'], passes: boolean, tail = '') => ({
    verdict: kind,
    passes,
    line: `${kind}: ${measured}${tail}`,
  })
  if (inside(ratio, PACE_BAND)) return line('on pace', true)
  const passes = !heldBack && fair > PACE_BAND.floor && ratio < PACE_BAND.ceiling
  if (passes) return line('excused', true, `, inside ${bounds(PACE_BAND)}`)
  const why = heldBack ? ': the machine held the worker back too long' : ''
  return line(ratio < 1 ? 'slow' : 'fast', false, `, outside ${bounds(PACE_BAND)}${why}`)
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

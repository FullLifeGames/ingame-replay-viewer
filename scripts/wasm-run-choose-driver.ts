// The key script's driver for a module run with a live stream (scripts/wasm-run-choose.ts, #192).
// It sees each frame's live block and progress and answers what the page does before the next
// frame: the keys held, a close word, the next part, the frames to keep. Menu n waits for the live
// block's menu n to open, presses its keys at their gaps, waits for ENDED, compares the pick with
// the script's, and then hands on the part that follows it. Each fault throws a ChooseError.
import { KEY } from '../src/web/wasm/keys.ts'
import type { LiveMirror } from '../src/web/wasm/live-channel.ts'
import type { Progress } from '../src/web/wasm/progress.ts'
import { KEY_TIMING, type MenuKeys, type Pick, samePick, sayPick } from './wasm-run-choose-keys.ts'

/** A menu of the run: its keys, its pick, and the part the page appends once it ended. */
export interface ChooseMenu extends MenuKeys {
  readonly next: Uint8Array | undefined
}

/** A live battle for the module: the stream the slot holds at the start, and its menus. */
export interface ChoosePlan {
  readonly stream: Uint8Array
  readonly menus: readonly ChooseMenu[]
}

/**
 * Frames: the whole run, the wait after a menu opens before its first key, the wait for ENDED
 * after the last key, and how long a key stays held.
 */
export interface ChooseLimits {
  readonly frames: number
  readonly settle: number
  readonly ended: number
  readonly hold: number
}

export const CHOOSE_LIMITS: ChooseLimits = {
  frames: 60_000,
  settle: 60,
  ended: 600,
  hold: KEY_TIMING.hold,
}

/** The frames a run keeps after the battle finished, before its last frame. */
const AFTER_END = 30
/** The frames after the first menu ended at which the near box is kept: it no longer bounces. */
const HP_SHOT_AFTER = 20
/** The name of that frame. */
export const HP_SHOT = '1-hp'

export class ChooseError extends Error {
  override name = 'ChooseError'
}

/** What the run sees after a frame. */
export interface FrameView {
  readonly frame: number
  readonly mirror: LiveMirror
  readonly progress: Progress
}

/** What the page does before the next frame. */
export interface Act {
  held: number
  close?: number
  append?: Uint8Array
  shots: string[]
  done: boolean
}

type Phase = 'open' | 'keys' | 'ended' | 'end'

export class ChooseDriver {
  readonly picks: Pick[] = []
  finishedAt: number | undefined
  private at = 0
  private phase: Phase
  private key = 0
  private nextAt = 0
  private releaseAt = 0
  private held = 0
  private since = 0
  private readonly pending: { name: string; frame: number }[] = []
  private readonly plan: ChoosePlan
  private readonly limits: ChooseLimits

  constructor(plan: ChoosePlan, limits: ChooseLimits) {
    this.plan = plan
    this.limits = limits
    this.phase = plan.menus.length === 0 ? 'end' : 'open'
  }

  step(view: FrameView): Act {
    const act: Act = { held: 0, shots: [], done: false }
    this.checkLimits(view)
    if (view.frame >= this.releaseAt) this.held = 0
    if (this.phase === 'open') this.whenOpen(view)
    else if (this.phase === 'keys') this.press(view.frame, act)
    else if (this.phase === 'ended') this.whenEnded(view, act)
    else this.whenFinished(view, act)
    this.takePending(view.frame, act)
    act.held = this.held
    return act
  }

  private get menu(): ChooseMenu {
    const menu = this.plan.menus[this.at]
    if (menu === undefined) throw new ChooseError(`the plan has no menu ${String(this.at + 1)}`)
    return menu
  }

  private checkLimits({ frame, progress }: FrameView): void {
    if (progress.error !== 0) {
      throw new ChooseError(
        `the interpreter refused the stream with error ${String(progress.error)}, after menu ${String(this.at)}`,
      )
    }
    if (progress.finished && this.phase !== 'end') {
      throw new ChooseError(`the battle finished before menu ${String(this.at + 1)} ended`)
    }
    if (frame > this.limits.frames) {
      throw new ChooseError(
        `no END within ${String(this.limits.frames)} frames, after menu ${String(this.at)} (${this.phase})`,
      )
    }
  }

  private whenOpen({ frame, mirror }: FrameView): void {
    if (mirror.menu !== this.at + 1 || mirror.state !== 'open') return
    this.phase = 'keys'
    this.key = 0
    this.nextAt = frame + this.limits.settle
  }

  private press(frame: number, act: Act): void {
    if (frame < this.nextAt) return
    const { keys } = this.menu
    const entry = keys[this.key]
    if (entry === undefined) throw new ChooseError(`menu ${String(this.at + 1)} has no keys`)
    if (entry.shot !== undefined) act.shots.push(`${String(this.at + 1)}-${entry.shot}`)
    if ('key' in entry) {
      this.held = KEY[entry.key]
      this.releaseAt = frame + this.limits.hold
    } else act.close = this.at + 1
    this.nextAt = frame + entry.gap
    this.key++
    if (this.key < keys.length) return
    this.phase = 'ended'
    this.since = frame
  }

  private whenEnded({ frame, mirror }: FrameView, act: Act): void {
    const number = this.at + 1
    if (mirror.menu !== number || mirror.state !== 'ended') {
      if (frame - this.since <= this.limits.ended) return
      throw new ChooseError(
        `menu ${String(number)} did not end within ${String(this.limits.ended)} frames of its last key`,
      )
    }
    const got = { end: mirror.end, slot: mirror.slot, tera: mirror.tera }
    const { want, next } = this.menu
    if (!samePick(got, want)) {
      throw new ChooseError(
        `menu ${String(number)}: the game picked ${sayPick(got)}, but the key script picks ${sayPick(want)}`,
      )
    }
    this.picks.push(got)
    if (number === 1) this.pending.push({ name: HP_SHOT, frame: frame + HP_SHOT_AFTER })
    if (next !== undefined) act.append = next
    this.at++
    this.phase = this.at < this.plan.menus.length ? 'open' : 'end'
  }

  private whenFinished({ frame, progress }: FrameView, act: Act): void {
    if (this.finishedAt === undefined) {
      if (!progress.finished) return
      if (progress.done !== progress.total) {
        throw new ChooseError(
          `the battle finished at instruction ${String(progress.done)} of ${String(progress.total)}`,
        )
      }
      this.finishedAt = frame
    }
    if (frame < this.finishedAt + AFTER_END) return
    act.shots.push('final')
    act.done = true
  }

  private takePending(frame: number, act: Act): void {
    const due = this.pending.filter((shot) => shot.frame <= frame)
    if (due.length === 0) return
    act.shots.push(...due.map(({ name }) => name))
    this.pending.splice(0, due.length)
  }
}

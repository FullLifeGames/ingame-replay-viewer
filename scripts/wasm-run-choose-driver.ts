// The key script's driver for a module run with a live stream (scripts/wasm-run-choose.ts, #192).
// It sees each frame's live block and progress and answers what the page does before the next
// frame. Menu n waits for the live block's menu n to open, its keys give their pick
// (wasm-run-press.ts), and then the driver hands on the part that follows it. Each fault throws a
// ChooseError.
import type { MenuKeys, Pick } from './wasm-run-choose-keys.ts'
import type { Act, FrameView } from './wasm-run-hook.ts'
import {
  checkAccepted,
  checkPlayedOut,
  ChooseError,
  frameLimit,
  MenuPress,
  PRESS_LIMITS,
  type PressLimits,
  StallWatch,
} from './wasm-run-press.ts'
import { STALL_FRAMES } from './wasm-run-watch.ts'

/** A menu of the run: its keys, its pick, and the part the page appends once it ended. */
export interface ChooseMenu extends MenuKeys {
  readonly next: Uint8Array | undefined
}

/** A live battle for the module: the stream the slot holds at the start, and its menus. */
export interface ChoosePlan {
  readonly stream: Uint8Array
  readonly menus: readonly ChooseMenu[]
}

/** Frames: the whole run, and how long the game may play nothing while no menu is open. */
export interface ChooseLimits extends PressLimits {
  readonly frames: number
  readonly stall: number
}

/** The limits of a run of `menus` menus. */
export const chooseLimits = (menus: number): ChooseLimits => ({
  frames: frameLimit(menus),
  stall: STALL_FRAMES,
  ...PRESS_LIMITS,
})

/** The frames a run keeps after the battle finished, before its last frame. */
export const AFTER_END = 30
/** The frames after the first menu ended at which the near box is kept: it no longer bounces. */
const HP_SHOT_AFTER = 20
/** The name of that frame. */
export const HP_SHOT = '1-hp'

type Phase = 'open' | 'keys' | 'end'

export class ChooseDriver {
  readonly picks: Pick[] = []
  finishedAt: number | undefined
  private at = 0
  private phase: Phase
  private readonly pending: { name: string; frame: number }[] = []
  private readonly plan: ChoosePlan
  private readonly limits: ChooseLimits
  private readonly press: MenuPress
  private readonly stall: StallWatch

  constructor(plan: ChoosePlan, limits: ChooseLimits) {
    this.plan = plan
    this.limits = limits
    this.press = new MenuPress(limits)
    this.stall = new StallWatch(limits.stall)
    this.phase = plan.menus.length === 0 ? 'end' : 'open'
  }

  step(view: FrameView): Act {
    const act: Act = { held: 0, shots: [], done: false }
    this.checkLimits(view)
    if (this.phase === 'open') this.whenOpen(view)
    const pick = this.press.step(view, act)
    if (pick !== undefined) this.whenEnded(pick, view.frame, act)
    else if (this.phase === 'end') this.whenFinished(view, act)
    this.takePending(view.frame, act)
    return act
  }

  private get menu(): ChooseMenu {
    const menu = this.plan.menus[this.at]
    if (menu === undefined) throw new ChooseError(`the plan has no menu ${String(this.at + 1)}`)
    return menu
  }

  private checkLimits(view: FrameView): void {
    checkAccepted(view)
    if (view.progress.finished && this.phase !== 'end') {
      throw new ChooseError(`the battle finished before menu ${String(this.at + 1)} ended`)
    }
    if (view.frame > this.limits.frames) {
      throw new ChooseError(
        `no END within ${String(this.limits.frames)} frames, after menu ${String(this.at)} (${this.phase})`,
      )
    }
    if (this.finishedAt === undefined) this.stall.note(view)
  }

  private whenOpen({ frame, mirror }: FrameView): void {
    if (mirror.menu !== this.at + 1 || mirror.state !== 'open') return
    this.phase = 'keys'
    this.press.begin(this.at + 1, this.menu, frame)
  }

  private whenEnded(pick: Pick, frame: number, act: Act): void {
    const { next } = this.menu
    this.picks.push(pick)
    if (this.picks.length === 1) this.pending.push({ name: HP_SHOT, frame: frame + HP_SHOT_AFTER })
    if (next !== undefined) act.append = next
    this.at++
    this.phase = this.at < this.plan.menus.length ? 'open' : 'end'
  }

  private whenFinished(view: FrameView, act: Act): void {
    const { frame, progress } = view
    if (this.finishedAt === undefined) {
      if (!progress.finished) return
      checkPlayedOut(view)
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

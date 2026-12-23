// What the player says while it plays (#111, #220): the progress that the page and the scripts read,
// and the block in hand on the status line, once a second and each block once. The hook, the
// status line, the timer and the panel come in as parameters.
import type { ReplayProgress, RunReport } from '../../gen5/hook.ts'
import type { Loaded } from './replay-play.ts'
import { playingLine } from './replay-words.ts'
import type { Play } from './turn-jumps.ts'

export interface FollowDeps {
  runReport: () => RunReport
  say: (text: string) => void
  /** Calls `tick` once a second until the returned function stops it. */
  repeat: (tick: () => void) => () => void
  /** Hears each change of the progress, for the panel beside the game (#220). */
  moved?: ((progress: ReplayProgress) => void) | undefined
}

export class Follow {
  progress: ReplayProgress | undefined
  /** The run in hand, once the play is queued. */
  play: Play | undefined
  private stopTicks: (() => void) | undefined
  /** The block the status line last named. */
  private said: number | undefined
  private readonly deps: FollowDeps
  private readonly loaded: () => Loaded | undefined

  constructor(deps: FollowDeps, loaded: () => Loaded | undefined) {
    this.deps = deps
    this.loaded = loaded
  }

  report(progress: ReplayProgress): void {
    this.progress = progress
    this.deps.moved?.(progress)
  }

  update(change: Partial<ReplayProgress>): void {
    if (this.progress !== undefined) this.report({ ...this.progress, ...change })
  }

  /** Says no block until `follows`. */
  quiet(): void {
    this.stopTicks?.()
  }

  /** The line just said stays until the next block. */
  keepLine(): void {
    this.said = this.play?.begunAt[this.deps.runReport().step] ?? 0
  }

  /** Says the block in hand once a second, each block once. */
  follows(): void {
    this.stopTicks?.()
    this.said = undefined
    this.stopTicks = this.deps.repeat(() => {
      this.tick()
    })
  }

  /** Says the block in hand, from the step the play is at. A block said once is not said again,
   * so that another line, such as a turn past the end, stays until the next block. */
  private tick(): void {
    const block = this.play?.begunAt[this.deps.runReport().step] ?? 0
    this.setPhase('play', block)
    const loaded = this.loaded()
    const { progress, play } = this
    if (!loaded || !progress || this.said === block) return
    this.said = block
    const { label } = loaded.choice
    this.deps.say(playingLine(label, block, progress.blocks, play?.jumpTurn))
  }

  /** The play's block in hand, with its turn: turn 1 while it waits for the first block, and the
   * jump's turn until a block of its own begins. */
  setPhase(phase: ReplayProgress['phase'], block: number): void {
    const play = this.play
    const arriving = play?.jumpTurn !== undefined && block <= play.base
    const turn = arriving ? play.jumpTurn : this.loaded()?.turns[Math.max(block - 1, 0)]
    this.update({ phase, block, turn: turn ?? 1 })
  }
}

// The watch over the Emerald page in the run through the add-on (scripts/live-emerald-practice.ts,
// #194): each look at the page's hook gives the next menu or the end, or ends the run by name. It
// tells a page that stopped, a game that failed, one whose frames stand still and one that runs on
// and plays nothing (the module run's rule, wasm-run-press.ts).
import type { PageLook, PageProgress, PageStatus } from '../e2e/live-emerald-keys.ts'
import { StallWatch } from './wasm-run-press.ts'

/** How long the frames may stand still, on a machine that other work may load. */
export const FROZEN_MS = 120_000

/** A menu the game opened, and the request it stands for. */
export interface PageMenu {
  readonly number: number
  readonly rqid: number
}

/** Throws when the page stopped following the battle, or its game failed. */
function checkAlive({ phase, stopped = '' }: PageProgress, status: PageStatus | undefined): void {
  if (phase === 'stopped') throw new Error(`the page stopped: ${stopped}`)
  if (status?.failure !== undefined) throw new Error(`the game failed: ${status.failure}`)
}

export class EmeraldWatch {
  private readonly stall = new StallWatch()
  private menu = 0
  private frame: number | undefined
  private since = 0

  /** One look at `ms`: a menu not seen before, the end, or nothing new. */
  look({ progress, status }: PageLook, ms: number): PageMenu | 'ended' | undefined {
    checkAlive(progress, status)
    if (progress.phase === 'ended') return 'ended'
    this.noteFrame(status?.frame, ms)
    const { menu = this.menu, rqid } = progress
    if (status !== undefined) this.noteOps(status, menu, progress.phase === 'menu')
    if (rqid === undefined || menu === this.menu) return undefined
    this.menu = menu
    return { number: menu, rqid }
  }

  private noteOps({ frame, done }: PageStatus, menu: number, open: boolean): void {
    this.stall.note({ frame, mirror: { menu, state: open ? 'open' : 'idle' }, progress: { done } })
  }

  private noteFrame(frame: number | undefined, ms: number): void {
    if (this.since === 0 || frame !== this.frame) {
      this.frame = frame
      this.since = Math.max(ms, 1)
      return
    }
    if (ms - this.since < FROZEN_MS - 1) return
    const where =
      frame === undefined ? 'the game has not started' : `it stands at frame ${String(frame)}`
    throw new Error(`the game hangs: ${where} for ${String(FROZEN_MS / 1000)} s`)
  }
}

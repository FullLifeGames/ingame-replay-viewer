// One menu of a module run with a live stream, played by keys (#192, #194): it presses the menu's
// keys at their gaps, waits for the live block's ENDED and compares the pick with the script's. And
// the two limits of such a run: its frames by its menus, and a stall. Each fault is a ChooseError.
import { HOLD_FRAMES } from '../src/web/live/keys.ts'
import { KEY } from '../src/web/wasm/keys.ts'
import type { LiveMirror } from '../src/web/wasm/live-channel.ts'
import { type MenuKeys, type Pick, samePick, sayPick } from './wasm-run-choose-keys.ts'
import type { Act, FrameView } from './wasm-run-hook.ts'
import { STALL_FRAMES } from './wasm-run-watch.ts'

export class ChooseError extends Error {
  override name = 'ChooseError'
}

/** Frames: the wait after a menu opens before its first key, and for ENDED after the last key. */
export interface PressLimits {
  readonly settle: number
  readonly ended: number
}

export const PRESS_LIMITS: PressLimits = { settle: 60, ended: 600 }

/** The frames of a run before its first menu and after its last one, and of one menu's turn. The
 * Ogerpon Tera replay took about 1,245 frames a menu over 52 menus (#192). */
const RUN_FRAMES = { fixed: 4_000, menu: 2_000 } as const

/** The most frames a run of `menus` menus may take. */
export const frameLimit = (menus: number): number => RUN_FRAMES.fixed + RUN_FRAMES.menu * menus

/** What the stall watch reads of a frame. */
interface StallView {
  readonly frame: number
  readonly mirror: { readonly menu: number; readonly state: LiveMirror['state'] }
  readonly progress: { readonly done: number }
}

/** The frames since the game last played something: an op, a menu's state, or a menu open. */
export class StallWatch {
  private seen = ''
  private since = 0
  private readonly limit: number

  constructor(limit: number = STALL_FRAMES) {
    this.limit = limit
  }

  /** Throws once nothing new came for the limit while no menu stood open. */
  note({ frame, mirror, progress }: StallView): void {
    const { menu, state } = mirror
    const now = `${String(progress.done)} ${String(menu)} ${state}`
    if (now !== this.seen || state === 'open') {
      this.seen = now
      this.since = frame
    }
    if (frame - this.since < this.limit) return
    throw new ChooseError(
      `a stall: the game played nothing for ${String(this.limit)} frames at op ` +
        `${String(progress.done)}, after menu ${String(menu)}`,
    )
  }
}

interface OpenMenu extends MenuKeys {
  readonly number: number
}

/** The keys of one menu after the other. */
export class MenuPress {
  private menu: OpenMenu | undefined
  private key = 0
  private nextAt = 0
  private releaseAt = 0
  private held = 0
  private readonly limits: PressLimits

  constructor(limits: PressLimits = PRESS_LIMITS) {
    this.limits = limits
  }

  /** Menu `number` opened on `frame`: its keys start once it settled. */
  begin(number: number, { keys, want }: MenuKeys, frame: number): void {
    if (keys.length === 0) throw new ChooseError(`menu ${String(number)} has no keys`)
    this.menu = { number, keys, want }
    this.key = 0
    this.nextAt = frame + this.limits.settle
  }

  /** The pick the open menu waits for once each of its keys is pressed. */
  get pressed(): Pick | undefined {
    return this.key === this.menu?.keys.length ? this.menu.want : undefined
  }

  /** Writes the keys held before the next frame into `act`, and returns the pick once the menu
   * ended with it. */
  step(view: FrameView, act: Act): Pick | undefined {
    if (view.frame >= this.releaseAt) this.held = 0
    let pick: Pick | undefined
    if (this.menu !== undefined) {
      if (this.key < this.menu.keys.length) this.press(this.menu, view.frame, act)
      else pick = this.whenEnded(this.menu, view)
    }
    act.held = this.held
    return pick
  }

  private press({ number, keys }: OpenMenu, frame: number, act: Act): void {
    const entry = keys[this.key]
    if (entry === undefined || frame < this.nextAt) return
    if (entry.shot !== undefined) act.shots.push(`${String(number)}-${entry.shot}`)
    if ('key' in entry) {
      this.held = KEY[entry.key]
      this.releaseAt = frame + HOLD_FRAMES
    } else act.close = number
    this.nextAt = frame + entry.gap
    this.key++
    if (this.key === keys.length) this.nextAt = frame + this.limits.ended
  }

  private whenEnded({ number, want }: OpenMenu, { frame, mirror }: FrameView): Pick | undefined {
    if (mirror.menu !== number || mirror.state !== 'ended') {
      if (frame <= this.nextAt) return undefined
      throw new ChooseError(
        `menu ${String(number)} did not end within ${String(this.limits.ended)} frames of its last key`,
      )
    }
    const { end, slot, gimmick: tera, target } = mirror
    // The live block holds a target for every move; a pick names one only where the script aimed.
    const got = { end, slot, tera, ...(want.target === undefined ? {} : { target }) }
    if (!samePick(got, want)) {
      throw new ChooseError(
        `menu ${String(number)}: the game picked ${sayPick(got)}, but the key script picks ${sayPick(want)}`,
      )
    }
    this.menu = undefined
    return got
  }
}

/** Throws when the interpreter refused the stream. */
export function checkAccepted({ progress, mirror }: FrameView): void {
  if (progress.error === 0) return
  throw new ChooseError(
    `the interpreter refused the stream with error ${String(progress.error)}, after menu ${String(mirror.menu)}`,
  )
}

/** Throws when the battle finished with instructions of the stream unplayed. */
export function checkPlayedOut({ progress: { done, total } }: FrameView): void {
  if (done === total) return
  throw new ChooseError(`the battle finished at instruction ${String(done)} of ${String(total)}`)
}

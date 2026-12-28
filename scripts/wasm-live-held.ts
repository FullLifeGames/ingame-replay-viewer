// The held moments of the module's live run (scripts/wasm-live.ts, #265): the other side picks alone,
// after its Pokémon fainted or left by a move, and the game has the lines up to there with a
// PART_END behind them. The run keeps the foe's pick back until the game played every instruction
// it holds and HELD_FRAMES more. It fails when an op plays or a menu opens meanwhile, when the
// stream has no PART_END at its end, or when the lines empty fewer of the foe's places than the
// request has fallen Pokémon.
import type { Protocol } from '@pkmn/protocol'

import type { Instruction } from '../src/gen3/stream/instructions.ts'
import { asksRevival } from '../src/live/revival.ts'
import { ChooseError } from './wasm-run-press.ts'
import type { FrameView } from './wasm-run-hook.ts'

/** The frames the game stands still after its last op, before the run looks at it. */
export const HELD_FRAMES = 120

/** What the other side picks for: one or two fallen Pokémon, or one that left by a move or an item,
 * or the one that Revival Blessing revives. */
export type Moment = 'ko' | 'twoKos' | 'pivot' | 'revival'

/** The scenes a run can require: a moment, `oneKo` for a KO in a double, and `startKo` for a KO
 * that the game stands at before its first menu, after a late start. */
export type HeldScene = Moment | 'oneKo' | 'startKo'

/** A moment the run stood at. */
export interface Stood {
  readonly turn: number
  readonly moment: HeldScene
}

const fainted = ({ condition }: { condition: string }): boolean => condition.endsWith(' fnt')

/** What the request of the side that picks alone is asked for. */
export function momentOf(request: Protocol.SwitchRequest): Moment {
  if (asksRevival(request)) return 'revival'
  const places = request.forceSwitch.flatMap((forced, place) => (forced ? [place] : []))
  const down = places.filter((place) => {
    const mon = request.side.pokemon[place]
    return mon !== undefined && fainted(mon)
  })
  if (down.length === 0) return 'pivot'
  return down.length === 1 ? 'ko' : 'twoKos'
}

const KOS: Partial<Record<Moment, number>> = { ko: 1, twoKos: 2 }

/** The foe's places that the lines leave empty: a faint with no switch-in after it. */
function farEmpty(instructions: readonly Instruction[]): number {
  const empty = new Set<string>()
  for (const one of instructions) {
    if (one.op !== 'faint' && one.op !== 'switchIn' && one.op !== 'sendOut') continue
    if (one.side !== 'far' && one.side !== 'farRight') continue
    if (one.op === 'faint') empty.add(one.side)
    else empty.delete(one.side)
  }
  return empty.size
}

/** The battle as the watch reads it. */
export interface Waiting {
  /** What the other side is asked for, while the run keeps its pick back. */
  readonly waiting: Protocol.SwitchRequest | undefined
  readonly turn: number
  /** Every instruction the page wrote. */
  instructions(): readonly Instruction[]
}

export class HeldWatch {
  /** How often the run stood at each scene; the required ones stand at 0 until then. */
  readonly scenes: Partial<Record<HeldScene, number>>
  readonly stood: Stood[] = []
  private readonly doubles: boolean
  private since: { frame: number; menu: number } | undefined

  constructor(required: readonly HeldScene[], doubles: boolean) {
    this.scenes = Object.fromEntries(required.map((scene) => [scene, 0]))
    this.doubles = doubles
  }

  /** The moment, once the game has stood at it for HELD_FRAMES: the run compares it with the battle
   * and lets the other side pick. `menus` is the count of menus so far. */
  look(view: FrameView, battle: Waiting, menus: number): Stood | undefined {
    const { waiting } = battle
    if (waiting === undefined) return undefined
    const instructions = battle.instructions()
    if (this.since === undefined) this.begin(view, waiting, instructions)
    else this.check(view, this.since, instructions.length)
    if (this.since === undefined || view.frame < this.since.frame + HELD_FRAMES) return undefined
    this.since = undefined
    return this.note(momentOf(waiting), battle.turn, menus)
  }

  /** Starts the wait once the game played everything, which must end a part with no menu. */
  private begin(
    { frame, mirror, progress }: FrameView,
    waiting: Protocol.SwitchRequest,
    instructions: readonly Instruction[],
  ): void {
    if (instructions.at(-1)?.op !== 'partEnd') {
      throw new ChooseError('the page gave no part at the other side’s pick')
    }
    if (progress.done < instructions.length) return
    const moment = momentOf(waiting)
    const [want, got] = [KOS[moment] ?? 0, farEmpty(instructions)]
    if (got < want) {
      throw new ChooseError(
        `at a ${moment}, the lines leave ${String(got)} of the foe’s places empty`,
      )
    }
    this.since = { frame, menu: mirror.menu }
  }

  private check({ mirror, progress }: FrameView, { menu }: { menu: number }, holds: number): void {
    if (progress.done !== holds) {
      throw new ChooseError(`an op played while the game stood at a wait, ${String(progress.done)}`)
    }
    if (mirror.state === 'open' || mirror.menu !== menu) {
      throw new ChooseError('a menu opened while the game stood at a wait')
    }
  }

  private note(moment: Moment, turn: number, menus: number): Stood {
    const single: HeldScene = moment === 'ko' && this.doubles ? 'oneKo' : moment
    const scenes: HeldScene[] = [single]
    if (menus === 0 && (moment === 'ko' || moment === 'twoKos')) scenes.push('startKo')
    for (const scene of scenes) this.scenes[scene] = (this.scenes[scene] ?? 0) + 1
    const stood = { turn, moment: single }
    this.stood.push(stood)
    return stood
  }
}

// The module's live battle frame by frame (scripts/wasm-live.ts, #194): after each frame the page
// looks at the live block, and the keys of the open menu go on. As a menu opens, both parties of the
// game and the Pokémon at each position are compared with Showdown's requests; once the battle
// finished, the game's outcome with the simulator's winner. Any difference, a stall and a run past
// its frames end it by name.
import type { Player } from '../src/script/types.ts'
import type { readOutcome } from '../src/web/wasm/reads.ts'
import { LiveDuel, type MenuAct, type NearSide, type Setup } from './wasm-live-battle.ts'
import { HeldWatch, type Stood } from './wasm-live-held.ts'
import { isDoubles } from './wasm-live-near.ts'
import { compareParty, type MonRead } from './wasm-live-parties.ts'
import type { Pick } from './wasm-run-choose-keys.ts'
import type { Act, FrameView } from './wasm-run-hook.ts'
import {
  checkAccepted,
  checkPlayedOut,
  ChooseError,
  frameLimit,
  MenuPress,
  StallWatch,
} from './wasm-run-press.ts'

export type Outcome = ReturnType<typeof readOutcome>

/** The game's own state, which the live block does not hold. */
export interface GameReads {
  mon(side: 'near' | 'far', slot: number): MonRead
  /** The party slot at a position (`POSITION`), undefined where no Pokémon stands. */
  onField(position: number): number | undefined
  outcome(): Outcome
}

/** TypeScript's Pick, whose name a menu's pick has here. */
type Picked<T, K extends keyof T> = { [key in K]: T[key] }

const SIDES = ['near', 'far'] as const
const SLOTS = [0, 1, 2, 3, 4, 5] as const

/** The outcome each end of the simulator's battle has in the game, and its winner's name. */
const ENDS = {
  p1: { outcome: 'nearWon', name: 'Alice' },
  p2: { outcome: 'farWon', name: 'Bob' },
  tie: { outcome: 'tie', name: 'nobody' },
} as const satisfies Record<Player | 'tie', { outcome: Outcome; name: string }>

/** The frames after a pick at which the run keeps one: a refusal's line, a gimmick, and the lines
 * of a revival. */
const SHOTS = {
  line: [60, 110, 160],
  gimmick: [150, 300, 450, 600, 750, 900],
  revived: [60, 150, 300],
} as const

/** The frames after END at which the run keeps its last one: the outro takes about 350 at most, with
 * a fade to black where it has one (rom/gen3/src/replay_outro.c, #271). */
const AFTER_END = 600
/** The name of that frame. */
export const LAST_FRAME = 'final'

/** What the checks at the menus compared, and what they left out. */
interface Parties {
  menus: number
  compared: number
  faintedStatuses: number
  /** The positions where a Pokémon stands. */
  positions: number
  /** What a random battle's check left out (#258), where it did: slots that hold a disguise's
   * numbers. */
  stale?: number
}

interface End {
  readonly winner: Player | 'tie'
  readonly outcome: Outcome
  readonly finishedAt: number
}

export interface LiveResult extends End {
  readonly menus: number
  readonly choices: readonly string[]
  readonly scenes: NearSide['scenes']
  readonly when?: NearSide['when']
  readonly turns: number
  readonly parties: Parties
  /** The moments the run stood at, in a run that holds the other side's pick (#265). */
  readonly stood?: readonly Stood[]
}

export class LiveRun {
  readonly stream: Uint8Array
  private readonly duel: LiveDuel
  private readonly keys = new MenuPress()
  private readonly stall = new StallWatch()
  private readonly limit: number
  private readonly parties: Parties = { menus: 0, compared: 0, faintedStatuses: 0, positions: 0 }
  private readonly due: { name: string; frame: number }[] = []
  private kind: MenuAct['kind'] | undefined
  private end: End | undefined
  private readonly held: HeldWatch | undefined

  /** A run of at most `menus` menus' frames. */
  constructor(seed: number, menus: number, setup?: Setup) {
    this.duel = new LiveDuel(seed, setup)
    this.stream = this.duel.stream
    this.limit = frameLimit(menus)
    this.held = setup?.held && new HeldWatch(setup.held, isDoubles(setup.format ?? 'gen9ou'))
  }

  /** The pick the open menu waits for, its keys pressed. */
  get pressed(): Pick | undefined {
    return this.keys.pressed
  }

  get result(): LiveResult {
    if (this.end === undefined) throw new Error('the battle has not ended')
    const { choices, turn } = this.duel
    const { parties, end } = this
    const scenes = this.sceneCounts()
    return { menus: parties.menus, choices, ...scenes, turns: turn, parties, ...end }
  }

  /** The scenes of a run: its held moments where it has them, else the near side's picks. */
  private sceneCounts(): Picked<LiveResult, 'scenes' | 'when' | 'stood'> {
    if (this.held) return { scenes: this.held.scenes, stood: this.held.stood }
    const { scenes, when } = this.duel
    return { scenes, ...(when === undefined ? {} : { when }) }
  }

  step(view: FrameView, reads: GameReads): Act {
    const act: Act = { held: 0, shots: [], done: false }
    this.checkLimits(view)
    this.atHeld(view, reads, act)
    const { refusals } = this.duel
    const { menu, append, close } = this.duel.look(view.mirror, view.progress.done)
    if (append !== undefined) act.append = append
    if (menu !== undefined) {
      this.parties.menus += 1
      this.compareParties(`menu ${String(menu.number)}`, reads)
      this.kind = menu.kind
      this.keys.begin(menu.number, menu.keys, view.frame)
    }
    const pick = this.keys.step(view, act)
    if (close !== undefined) act.close = close
    if (pick !== undefined) this.keepShots(pick, this.duel.refusals > refusals, view.frame)
    if (view.progress.finished) this.finish(view, reads, act)
    this.takeShots(view.frame, act)
    return act
  }

  private checkLimits(view: FrameView): void {
    checkAccepted(view)
    if (this.end !== undefined) return
    this.stall.note(view)
    if (view.frame <= this.limit) return
    throw new ChooseError(
      `no END within ${String(this.limit)} frames, after menu ${String(this.parties.menus)}`,
    )
  }

  /** At a moment the game has stood at: compares it as at a menu, keeps its frame and lets the
   * other side pick. */
  private atHeld(view: FrameView, reads: GameReads, act: Act): void {
    const stood = this.held?.look(view, this.duel, this.parties.menus)
    if (stood === undefined) return
    const name = `held-${String(this.held?.stood.length ?? 0)}-${stood.moment}`
    const empty = this.duel.emptied().flatMap((position) => {
      const slot = reads.onField(position)
      if (slot === undefined) return []
      return [
        `position ${String(position)}: slot ${String(slot)} in the game, fainted in Showdown’s`,
      ]
    })
    this.compareParties(name, reads, empty)
    act.shots.push(name)
    this.duel.release()
  }

  private compareParties(at: string, reads: GameReads, found: readonly string[] = []): void {
    const differences: string[] = [...found]
    for (const side of SIDES) {
      const game = SLOTS.map((slot) => reads.mon(side, slot))
      const report = compareParty(side, game, this.duel.party(side))
      differences.push(...report.differences)
      this.parties.compared += report.compared
      this.parties.faintedStatuses += report.faintedStatuses
      if (report.stale !== undefined) {
        this.parties.stale = (this.parties.stale ?? 0) + report.stale
      }
    }
    differences.push(...this.fieldDifferences(reads))
    if (differences.length > 0) throw new ChooseError(`${at}: ${differences.join('; ')}`)
  }

  /** Each standing position whose party slot in the game is another than the request's. */
  private fieldDifferences(reads: GameReads): string[] {
    const field = this.duel.field()
    this.parties.positions += field.length
    return field.flatMap(({ position, slot }) => {
      const game = reads.onField(position)
      if (game === slot) return []
      const found = game === undefined ? 'no Pokémon' : `slot ${String(game)}`
      return [
        `position ${String(position)}: ${found} in the game, slot ${String(slot)} in Showdown’s request`,
      ]
    })
  }

  /** The frames after a pick with no answer, whose line the game prints, and after a gimmick. */
  private keepShots({ gimmick }: Pick, refused: boolean, frame: number): void {
    const menu = String(this.parties.menus)
    const keep = (name: string, frames: readonly number[]) => {
      for (const after of frames) {
        this.due.push({ name: `${menu}-${name}-${String(after)}`, frame: frame + after })
      }
    }
    if (gimmick) keep('gimmick', SHOTS.gimmick)
    if (refused) keep('refused', SHOTS.line)
    else if (this.kind === 'bag' || this.kind === 'locked') keep(this.kind, SHOTS.line)
    else if (this.kind === 'revive') keep('revived', SHOTS.revived)
  }

  private takeShots(frame: number, act: Act): void {
    const due = this.due.filter((shot) => shot.frame <= frame)
    for (const shot of due) {
      act.shots.push(shot.name)
      this.due.splice(this.due.indexOf(shot), 1)
    }
  }

  private finish(view: FrameView, reads: GameReads, act: Act): void {
    const { frame } = view
    if (this.end === undefined) {
      checkPlayedOut(view)
      this.end = { ...this.endOf(reads.outcome()), finishedAt: frame }
    }
    if (frame < this.end.finishedAt + AFTER_END) return
    act.shots.push(LAST_FRAME)
    act.done = true
  }

  private endOf(outcome: Outcome): Omit<End, 'finishedAt'> {
    const { winner } = this.duel
    if (winner === undefined) throw new ChooseError('the game ended before the simulator’s battle')
    const want = ENDS[winner]
    if (outcome === want.outcome) return { winner, outcome }
    throw new ChooseError(
      `the game’s outcome is ${outcome}, but the simulator’s winner is ${want.name} (${want.outcome})`,
    )
  }
}

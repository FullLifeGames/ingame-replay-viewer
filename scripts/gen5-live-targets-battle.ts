// The simulated battle of the live run of the targets (#230, `--targets`): a short double of
// @pkmn/sim's Gen 5 custom game, whose two players play the steps of gen5-live-targets-acts.ts.
// gen5-live-targets-dry.ts plays it without the emulator. Pure: no DOM; scripts/gen5-live.ts loads
// it through Vite's module runner, as src/script/ needs it.
import type { PokemonSet } from '@pkmn/sim'

import { LIVE_TEAMS, setOf } from '../src/gen5/backend/live-testing.ts'
import type { ReplayNumbers } from '../src/gen5/backend/replay.ts'
import { menuOf } from '../src/gen5/live-round.ts'
import type { Player } from '../src/script/types.ts'
import type { HeldMove } from './gen5-live-page.ts'
import { RunBase } from './gen5-live-run.ts'
import { movesOf } from './gen5-live-transform-battle.ts'
import type { ClientWant } from './gen5-live-transform-verdict.ts'
import {
  STEPS,
  type TargetsAct,
  targetsAct,
  type TargetsScene,
  TARGETS_SCENES,
} from './gen5-live-targets-acts.ts'

export { type TargetsAct, type TargetsScene, TARGETS_SCENES }

/** The scenes the run must show, under the name the shared plays read. */
export const SCENES = TARGETS_SCENES

/** The seed of the live run, which the dry mode's spec checks. */
export const TARGETS_SEED = 3

/** The room the live run's battle plays in. */
export const LIVE_ROOM = 'battle-gen5doublescustomgame-2'

const NONE = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }
const held = (ability: string) => ({
  nature: 'Impish',
  ability,
  item: 'Leftovers',
  evs: { ...NONE, hp: 252, def: 252 },
})

/** Two teams of six: the first of `front` in front, and of the specs' team behind them. */
const behind = (player: Player, front: PokemonSet[]) => [
  ...front,
  ...LIVE_TEAMS[player]
    .filter((set) => !front.some(({ species }) => species === set.species))
    .slice(0, 6 - front.length),
]

/** The Mew outspeeds both foes, as Me First needs, and later uses Transform; the Dusclops is a
 * Ghost, whose Curse aims. */
const NEAR = behind('p1', [
  setOf('Mew', ['Me First', 'Protect', 'Soft-Boiled', 'Transform'], held('Synchronize')),
  setOf('Dusclops', ['Curse', 'Night Shade', 'Protect', 'Pain Split'], held('Pressure')),
])

/** Two bulky foes with one move each that Me First copies and a Ghost does not feel, and behind
 * them the Ditto with Imposter and the Chansey that the Mew turns into. */
const FAR = behind('p2', [
  setOf('Snorlax', ['Strength'], held('Thick Fat')),
  setOf('Blissey', ['Seismic Toss'], held('Natural Cure')),
  setOf('Ditto', ['Transform'], held('Imposter')),
  setOf('Chansey', ['Seismic Toss', 'Soft-Boiled'], held('Natural Cure')),
])

export const TEAMS: Readonly<Record<Player, PokemonSet[]>> = { p1: NEAR, p2: FAR }

/** What the open menu must show. */
export interface AtMenu {
  /** The Mew's mon ID, and its moves by Showdown's request. */
  readonly front: { readonly monId: number; readonly moves: readonly HeldMove[] }
  /** What the clients' copies of the two near and the two far Pokémon in front must be. */
  readonly clients: readonly (ClientWant & { readonly monId: number })[]
}

export class TargetsRun extends RunBase<TargetsScene> {
  private acted: number | undefined
  /** The step of the turn in hand. */
  private at = 0

  constructor(seed: number) {
    super({ teams: TEAMS, format: 'gen5doublescustomgame', seed, lead: 'default' }, LIVE_ROOM)
  }

  /** The near player's next act, after the far player's pick; undefined once every step played. */
  next(): TargetsAct | undefined {
    const step = STEPS[this.at]
    if (step === undefined) return undefined
    this.farChoose(step.far)
    const request = this.request()
    if (request === undefined || menuOf(request) === undefined) return undefined
    if (request.requestType !== 'move')
      throw new Error(`request ${String(request.rqid)} is no turn`)
    if (request.rqid === this.acted) throw new Error(`request ${String(request.rqid)} got its act`)
    this.acted = request.rqid
    return targetsAct(request, step)
  }

  /** What the open menu must show. */
  menu(numbers: ReplayNumbers): AtMenu {
    const request = this.request()
    if (request?.requestType !== 'move') throw new Error('the battle holds no turn to show')
    const { near, far } = this.orders(numbers)
    const sides = this.game.battle.sides.slice(0, 2)
    const clients = sides.flatMap(({ active }, side) =>
      active.map((mon, place) => ({
        monId: (side === 0 ? near : far)[place] ?? NaN,
        species: `the ${side === 0 ? 'near' : 'far'} ${mon.set.species}`,
        transformed: mon.transformed,
      })),
    )
    const moves = movesOf(request, sides[0]?.active[0]?.moveSlots ?? [])
    return { front: { monId: near[0] ?? NaN, moves }, clients }
  }

  /** Hands the near player's `choice` to the simulator, which ends the step; false when it
   * refused. */
  send(choice: string): boolean {
    const taken = this.game.battle.choose('p1', choice)
    this.game.battle.sendUpdates()
    if (taken) this.at += 1
    return taken
  }

  /** The far player's pick when its open request has none yet. */
  private farChoose(pick: string): void {
    if (this.game.battle.sides[1].isChoiceDone() || this.over()) return
    if (!this.game.battle.choose('p2', pick)) {
      throw new Error(`the far player's ${pick} at turn ${String(this.turn())} was refused`)
    }
    this.game.battle.sendUpdates()
  }

  /** The scenes the whole log shows: none, each scene is met at its step. */
  shown(): readonly TargetsScene[] {
    return []
  }

  /** The scenes are those of the steps: the whole log adds none. */
  endScenes(): void {
    // Each scene is met at its step.
  }
}

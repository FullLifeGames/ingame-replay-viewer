// The simulated battle of the live run of the condition counts (#202, `--conditions`): a single of
// @pkmn/sim in the Gen 5 custom game, a near Blissey against a foe that Taunts it on turn 1,
// Encores it on turn 5 and, from Tentacruel, which comes in on turn 6, Wraps it on turn 7. The far
// player's picks are those of FAR_BY_TURN and else its attack; the near player's acts are those of
// gen5-live-conditions-acts.ts, steered by what holds Blissey. The dry mode plays the same battle
// without the emulator and names the scenes it held and what the simulator says to each refused
// pick, so a spec checks the seed of the live run. Pure: no DOM; scripts/gen5-live.ts loads it
// through Vite's module runner, as src/script/ needs it.
import type { Protocol } from '@pkmn/protocol'
import type { PokemonSet } from '@pkmn/sim'

import { LIVE_TEAMS, setOf } from '../src/gen5/backend/live-testing.ts'
import type { ReplayNumbers } from '../src/gen5/backend/replay.ts'
import { menuOf } from '../src/gen5/live-round.ts'
import { answerTo, type PlayerPick } from '../src/live/answer.ts'
import type { Player } from '../src/script/types.ts'
import {
  CONDITIONS_SCENES,
  type ConditionsAct,
  conditionsAct,
  type ConditionsScene,
  type Held,
} from './gen5-live-conditions-acts.ts'
import { RunBase } from './gen5-live-run.ts'

export { CONDITIONS_SCENES, type ConditionsAct, type ConditionsScene }

/** The scenes the run must show, under the name the shared plays read. */
export const SCENES = CONDITIONS_SCENES

/** The seed of the live run, which the dry mode's spec checks for every scene. */
export const CONDITIONS_SEED = 33

/** The room the live run's battle plays in. */
export const LIVE_ROOM = 'battle-gen5customgame-1'

const NONE = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }
const bulky = { ...NONE, hp: 252, def: 4 }

/** The near team: Blissey in front with the move that Taunt allows and those it blocks, the rest
 * of the specs' team behind it. */
const NEAR: PokemonSet[] = [
  setOf('Blissey', ['Calm Mind', 'Seismic Toss', 'Soft-Boiled', 'Thunder Wave'], {
    item: 'Leftovers',
    ability: 'Natural Cure',
    evs: bulky,
  }),
  ...LIVE_TEAMS.p1.filter((set) => set.species !== 'Blissey'),
]

/** The far team: Whimsicott in front with Taunt and Encore, Tentacruel behind it with Wrap, then
 * the specs' team. */
const FAR: PokemonSet[] = [
  setOf('Whimsicott', ['Taunt', 'Encore', 'Energy Ball', 'Protect'], {
    item: 'Leftovers',
    ability: 'Prankster',
    evs: bulky,
  }),
  setOf('Tentacruel', ['Wrap', 'Surf', 'Toxic Spikes', 'Protect'], {
    item: 'Leftovers',
    ability: 'Clear Body',
    evs: bulky,
  }),
  ...LIVE_TEAMS.p2.slice(0, 4),
]

const TEAMS: Readonly<Record<Player, PokemonSet[]>> = { p1: NEAR, p2: FAR }

/** What the far player picks on a turn: Taunt on 1, Encore on 5, Tentacruel in on 6, Wrap on 7. */
const FAR_BY_TURN: ReadonlyMap<number, string> = new Map([
  [1, 'move 1'],
  [5, 'move 2'],
  [6, 'switch 2'],
  [7, 'move 1'],
])

/** The far player's attack: Whimsicott's Energy Ball, Tentacruel's Surf. */
const farAttack = (request: Protocol.Request): string =>
  request.side?.pokemon[0]?.details.startsWith('Tentacruel') === true ? 'move 2' : 'move 3'

/** What the simulator says to a pick that the game refuses. */
export type Refused = 'disabled' | 'trapped'

export class ConditionsRun extends RunBase<ConditionsScene> {
  private acted: number | undefined
  /** Whether the act that shows the last scene has been handed out. */
  private closing = false
  private ended = false

  constructor(seed: number) {
    super({ teams: TEAMS, seed, lead: 'team 1' }, LIVE_ROOM)
  }

  /** Which of the conditions hold the near front now, as @pkmn/sim keeps them. */
  private held(): Held {
    const { volatiles } = this.game.battle.sides[0].active[0] ?? { volatiles: {} }
    return {
      taunt: 'taunt' in volatiles,
      encore: 'encore' in volatiles,
      wrap: 'partiallytrapped' in volatiles,
    }
  }

  /** The near player's open request for a turn, or undefined at the end. */
  private open(): Protocol.MoveRequest | undefined {
    const request = this.request()
    if (request === undefined || menuOf(request) === undefined || this.ended) return undefined
    if (request.requestType !== 'move')
      throw new Error(`request ${String(request.rqid)} is no turn`)
    if (request.rqid === this.acted) throw new Error(`request ${String(request.rqid)} got its act`)
    this.acted = request.rqid
    return request
  }

  /** The near player's next act, after the far player's pick; undefined at the end: the act that
   * shows the last scene is followed by one more, so that the page plays its turn. */
  next(): ConditionsAct | undefined {
    while (this.farChoose()) this.game.battle.sendUpdates()
    const request = this.open()
    if (request === undefined) return undefined
    if (this.closing) this.ended = true
    const act = conditionsAct(request, this.held(), this.scenes)
    for (const scene of [act.refuse?.scene, act.scene]) if (scene) this.scenes.add(scene)
    if (this.scenes.has('wrapEnd')) this.closing = true
    return act
  }

  /** What the simulator says to `pick` at the open request, or undefined where it takes it. */
  refusedBy(pick: PlayerPick): Refused | undefined {
    const { request } = this.game.live.p1
    if (request === undefined) return undefined
    const answer = answerTo(request, pick)
    return 'reason' in answer ? (answer.reason as Refused) : undefined
  }

  /** Hands the near player's `choice` to the simulator; false when it refused. */
  send(choice: string): boolean {
    const taken = this.game.battle.choose('p1', choice)
    this.game.battle.sendUpdates()
    return taken
  }

  /** The far player's pick when its open request has none yet. */
  private farChoose(): boolean {
    const { request } = this.game.live.p2
    const side = this.game.battle.sides[1]
    if (request === undefined || menuOf(request) === undefined) return false
    if (side.isChoiceDone() || this.over()) return false
    const choice = FAR_BY_TURN.get(this.turn()) ?? farAttack(request)
    if (!this.game.battle.choose('p2', choice)) {
      throw new Error(
        `the far player's pick "${choice}" at turn ${String(this.turn())} was refused`,
      )
    }
    return true
  }

  /** The scenes the whole log shows: none, each scene is met at its pick. */
  shown(): readonly ConditionsScene[] {
    return []
  }

  /** The scenes are those of the acts: the whole log adds none. */
  endScenes(): void {
    // Each scene is met at its pick.
  }
}

/** What the dry mode met: the scenes, the turns, the log, how many acts it took, what the
 * simulator said to each refused pick, and the picks that were to go out but were refused. */
export interface DryRun {
  readonly scenes: ReadonlySet<ConditionsScene>
  readonly turns: number
  readonly log: string
  readonly acts: number
  readonly refusals: Partial<Record<ConditionsScene, Refused>>
  readonly refusedPicks: string[]
}

/** Acts after which a battle counts as stuck. */
const ACT_LIMIT = 40

/** The battle of `seed` played without the emulator: each refused pick is put to the simulator's
 * request, which says why it refuses, and each pick that goes out is the act's. */
export function dryRun(_numbers: ReplayNumbers, seed: number): DryRun {
  const run = new ConditionsRun(seed)
  const refusals: DryRun['refusals'] = {}
  const refusedPicks: string[] = []
  let acts = 0
  for (let act = run.next(); act !== undefined && acts < ACT_LIMIT; act = run.next()) {
    acts += 1
    const reason = act.refuse && run.refusedBy(act.refuse.pick)
    if (act.refuse && reason) refusals[act.refuse.scene] = reason
    if (!run.send(act.option.choice)) refusedPicks.push(act.option.choice)
  }
  return {
    scenes: run.scenes,
    turns: run.turn(),
    log: run.game.live.p1.log,
    acts,
    refusals,
    refusedPicks,
  }
}

/** The dry run of `seed`, or undefined where its battle breaks a rule of the run: a pick that must
 * go out and is refused, as when Wrap misses. */
function attempt(numbers: ReplayNumbers, seed: number): DryRun | undefined {
  try {
    return dryRun(numbers, seed)
  } catch {
    return undefined
  }
}

/** The first seed from `from` whose battle holds every scene within `turns`. */
export function seedWithEveryScene(
  numbers: ReplayNumbers,
  from: number,
  turns: number,
  { tries = 500 } = {},
): number | undefined {
  for (let seed = from; seed < from + tries; seed += 1) {
    const run = attempt(numbers, seed)
    if (run && run.turns <= turns && CONDITIONS_SCENES.every((scene) => run.scenes.has(scene))) {
      return seed
    }
  }
  return undefined
}

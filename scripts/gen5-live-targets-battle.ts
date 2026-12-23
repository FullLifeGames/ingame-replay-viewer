// The simulated battle of the live run of the targets (#230, `--targets`): a short double of
// @pkmn/sim's Gen 5 custom game, whose two players play the steps of gen5-live-targets-acts.ts, and
// its dry mode, which plays it without the emulator so that a spec checks every scene. Pure: no
// DOM; scripts/gen5-live.ts loads it through Vite's module runner, as src/script/ needs it.
import type { PokemonSet } from '@pkmn/sim'

import { LIVE_TEAMS, setOf } from '../src/gen5/backend/live-testing.ts'
import type { ReplayNumbers } from '../src/gen5/backend/replay.ts'
import { menuOf } from '../src/gen5/live-round.ts'
import type { Player } from '../src/script/types.ts'
import { RunBase } from './gen5-live-run.ts'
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

/** Two teams of six: the two in front, and four of the specs' team behind them. */
const behind = (player: Player, front: PokemonSet[]) => [
  ...front,
  ...LIVE_TEAMS[player]
    .filter((set) => !front.some(({ species }) => species === set.species))
    .slice(0, 4),
]

/** The Mew outspeeds both foes, as Me First needs; the Dusclops is a Ghost, whose Curse aims. */
const NEAR = behind('p1', [
  setOf('Mew', ['Me First', 'Protect', 'Soft-Boiled', 'Splash'], held('Synchronize')),
  setOf('Dusclops', ['Curse', 'Night Shade', 'Protect', 'Pain Split'], held('Pressure')),
])

/** Two bulky foes with one move each that Me First copies and a Ghost does not feel. */
const FAR = behind('p2', [
  setOf('Snorlax', ['Strength'], held('Thick Fat')),
  setOf('Blissey', ['Seismic Toss'], held('Natural Cure')),
])

const TEAMS: Readonly<Record<Player, PokemonSet[]>> = { p1: NEAR, p2: FAR }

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

/** What the dry mode met. */
export interface DryTargets {
  readonly scenes: ReadonlySet<TargetsScene>
  readonly acts: readonly TargetsAct[]
  readonly log: string
  /** The target plates each of the two moves' screens offers, and those its picks press. */
  readonly offered: Readonly<Record<'meFirst' | 'curse', readonly number[]>>
  readonly aimed: Readonly<Record<'meFirst' | 'curse', readonly number[]>>
  /** Choices that the simulator refused. */
  readonly refused: string[]
}

/** The places of the two moves' users. */
const MOVES = [
  ['meFirst', 0],
  ['curse', 1],
] as const

/** The offered and the pressed plates of the moves of `act` into `into`. */
function addPlates(act: TargetsAct, into: Pick<DryTargets, 'offered' | 'aimed'>): void {
  for (const [scene, at] of MOVES) {
    const place = act.option.game.places[at]
    if (place?.kind !== 'move' || !act.scenes.includes(scene)) continue
    const add = (list: readonly number[], more: readonly number[]) =>
      [...new Set([...list, ...more])].sort()
    const offered = into.offered as Record<string, readonly number[]>
    const aimed = into.aimed as Record<string, readonly number[]>
    offered[scene] = add(offered[scene] ?? [], place.offered)
    const pick = act.option.picks[at]
    if (pick?.kind === 'move') aimed[scene] = add(aimed[scene] ?? [], [pick.target ?? 0])
  }
}

/** The battle of `seed` played without the emulator; the question behind RUN counts where a step
 * asks it, since the game alone shows it. */
export function dryTargets(numbers: ReplayNumbers, seed: number): DryTargets {
  const run = new TargetsRun(seed)
  const scenes = new Set<TargetsScene>()
  const acts: TargetsAct[] = []
  const plates = { offered: { meFirst: [], curse: [] }, aimed: { meFirst: [], curse: [] } }
  const refused: string[] = []
  for (let act = run.next(); act !== undefined; act = run.next()) {
    run.orders(numbers)
    acts.push(act)
    addPlates(act, plates)
    if (act.askRun) scenes.add('runQuestion')
    if (!run.send(act.option.choice)) {
      refused.push(act.option.choice)
      break
    }
    for (const scene of act.scenes) scenes.add(scene)
  }
  return { scenes, acts, log: run.game.live.p1.log, refused, ...plates }
}

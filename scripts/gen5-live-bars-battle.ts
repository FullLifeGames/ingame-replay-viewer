// The simulated battle of the live run of the barred moves (#226, `--bars`): a single of @pkmn/sim
// in the Gen 5 custom game, whose two players play the steps of gen5-live-bars-acts.ts, one a turn.
// gen5-live-bars-dry.ts plays it without the emulator, so that a spec checks the seed of the live
// run. Pure: no DOM; scripts/gen5-live.ts loads it through Vite's module runner, as src/script/
// needs it.
import type { Protocol } from '@pkmn/protocol'
import type { PokemonSet } from '@pkmn/sim'

import { LIVE_TEAMS, setOf } from '../src/gen5/backend/live-testing.ts'
import type { ReplayNumbers } from '../src/gen5/backend/replay.ts'
import { gen5Move } from '../src/gen5/backend/names.ts'
import { menuOf, moveNum } from '../src/gen5/live-round.ts'
import type { Player } from '../src/script/types.ts'
import { type BarsAct, barsAct, type BarsScene, BARS_SCENES, STEPS } from './gen5-live-bars-acts.ts'
import { dryRun } from './gen5-live-bars-dry.ts'
import { RunBase } from './gen5-live-run.ts'

export { type BarsAct, type BarsScene, BARS_SCENES }

/** The scenes the run must show, under the name the shared plays read. */
export const SCENES = BARS_SCENES

/** The seed of the live run, which the dry mode's spec checks for every scene. */
export const BARS_SEED = 7

/** The room the live run's battle plays in. */
export const LIVE_ROOM = 'battle-gen5customgame-1'

const NONE = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }
const bulky = { ...NONE, hp: 252, def: 4 }
const held = (ability: string) => ({ item: 'Leftovers', ability, evs: bulky })

/** The near team: the Blissey that meets the bars, a Clefable with one move, a Dragonite whose
 * Outrage locks it in, and three of the specs' team behind them. */
const NEAR: PokemonSet[] = [
  setOf('Blissey', ['Seismic Toss', 'Soft-Boiled', 'Splash', 'Calm Mind'], held('Natural Cure')),
  setOf('Clefable', ['Seismic Toss'], held('Cute Charm')),
  setOf('Dragonite', ['Outrage', 'Roost', 'Earthquake', 'Extreme Speed'], held('Inner Focus')),
  ...LIVE_TEAMS.p1
    .filter((set) => !['Blissey', 'Clefable', 'Dragonite'].includes(set.species))
    .slice(0, 3),
]

/** The far team: the Blissey of the four bars, the Snorlax that seals, and the specs' team. */
const FAR: PokemonSet[] = [
  setOf('Blissey', ['Gravity', 'Heal Block', 'Disable', 'Torment'], held('Prankster')),
  setOf('Snorlax', ['Imprison', 'Seismic Toss', 'Soft-Boiled', 'Torment'], held('Prankster')),
  ...LIVE_TEAMS.p2.filter((set) => !['Blissey', 'Snorlax'].includes(set.species)).slice(0, 4),
]

const TEAMS: Readonly<Record<Player, PokemonSet[]>> = { p1: NEAR, p2: FAR }

export class BarsRun extends RunBase<BarsScene> {
  private acted: number | undefined
  /** The step of the turn in hand. */
  private at = 0

  constructor(seed: number) {
    super({ teams: TEAMS, seed, lead: 'team 1' }, LIVE_ROOM)
  }

  /** The near player's next act, after the far player's pick; undefined once every step played. */
  next(): BarsAct | undefined {
    this.pass()
    const step = STEPS[this.at]
    if (step === undefined) return undefined
    while (this.farChoose(step.far)) this.game.battle.sendUpdates()
    const request = this.request()
    if (request === undefined || menuOf(request) === undefined) return undefined
    if (request.requestType !== 'move')
      throw new Error(`request ${String(request.rqid)} is no turn`)
    if (request.rqid === this.acted) throw new Error(`request ${String(request.rqid)} got its act`)
    this.acted = request.rqid
    return barsAct(request, step)
  }

  /** Passes over a step that waits once what it waits for is gone. */
  private pass(): void {
    for (let step = STEPS[this.at]; step?.while !== undefined; step = STEPS[this.at]) {
      const { volatiles } = this.game.battle.sides[0].active[0] ?? { volatiles: {} }
      if (step.while({ disable: 'disable' in volatiles })) return
      this.at += 1
    }
  }

  /** Hands the near player's `choice` to the simulator; false when it refused. A choice it takes
   * ends the step, unless the step waits. */
  send(choice: string): boolean {
    const taken = this.game.battle.choose('p1', choice)
    this.game.battle.sendUpdates()
    if (taken && STEPS[this.at]?.while === undefined) this.at += 1
    return taken
  }

  /** The far player's pick when its open request has none yet: a switch, or a move by name. */
  private farChoose(pick: string): boolean {
    const { request } = this.game.live.p2
    const side = this.game.battle.sides[1]
    if (request?.requestType !== 'move' || side.isChoiceDone() || this.over()) return false
    const choice = pick.startsWith('switch') ? pick : moveChoice(request, pick)
    if (!this.game.battle.choose('p2', choice)) {
      throw new Error(`the far player's ${pick} at turn ${String(this.turn())} was refused`)
    }
    return true
  }

  /** The scenes the whole log shows: none, each scene is met at its step. */
  shown(): readonly BarsScene[] {
    return []
  }

  /** The scenes are those of the steps: the whole log adds none. */
  endScenes(): void {
    // Each scene is met at its step.
  }
}

/** The far player's choice of its front's move `name`. */
export function moveChoice(request: Protocol.MoveRequest, name: string): string {
  const slot = request.active[0]?.moves.findIndex(({ id }) => moveNum(id) === gen5Move(name)) ?? -1
  if (slot === -1) throw new Error(`the far front holds no ${name}`)
  return `move ${String(slot + 1)}`
}

/** The first seed from `from` whose battle holds every scene within `turns`. */
export function seedWithEveryScene(
  numbers: ReplayNumbers,
  from: number,
  turns: number,
  { tries = 500 } = {},
): number | undefined {
  for (let seed = from; seed < from + tries; seed += 1) {
    try {
      const run = dryRun(numbers, seed)
      const clean = run.mismatches.length === 0 && run.refusedPicks.length === 0
      const every = BARS_SCENES.every((scene) => run.scenes.has(scene))
      if (clean && every && run.turns <= turns) return seed
    } catch {
      // A battle that breaks a step, as when a confused Pokémon hits itself, is no seed.
    }
  }
  return undefined
}

// The simulated battle of the live run (#177): two teams of Gen 5 OU sets at level 100 with Team
// Preview in @pkmn/sim, Showdown's simulator, inside the process. The near player acts by
// gen5-live-acts.ts, the far player picks by the seed. The dry mode plays the same battle without
// the emulator and names the scenes it held, so a spec checks the seed of the live run. Pure: no
// DOM; scripts/gen5-live.ts loads it through Vite's module runner, as src/script/ needs it.
import { PRNG } from '@pkmn/sim'

import { LIVE_TEAMS, setOf } from '../src/gen5/backend/live-testing.ts'
import type { ReplayNumbers } from '../src/gen5/backend/replay.ts'
import { menuOf } from '../src/gen5/live-round.ts'
import type { Player } from '../src/script/types.ts'
import {
  type Act,
  actFor,
  ALIKE_SCENES,
  optionsOf,
  type Scene,
  SCENES,
  sceneOf,
} from './gen5-live-acts.ts'
import { RunBase, seedOf } from './gen5-live-run.ts'

export { type Act, ALIKE_SCENES, SCENES, type Scene, sceneOf }

/** The seed of the live run, which the dry mode's spec checks for every scene. */
export const LIVE_SEED = 23

/** The seed of the run with two alike and a Zoroark (`--alike`), which the dry mode's spec checks
 * for every scene of ALIKE_SCENES. */
export const ALIKE_SEED = 12

/** The room the live run's battle plays in. */
export const LIVE_ROOM = 'battle-gen5customgame-1'

const NONE = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }

/** The specs' teams, with Garchomp's Outrage for a locked move in the near team and Gothitelle's
 * Shadow Tag in the far one, which traps a Pokémon that tries to switch. */
const TEAMS: Readonly<Record<Player, ReturnType<typeof setOf>[]>> = {
  p1: LIVE_TEAMS.p1.map((set) =>
    set.species === 'Blissey'
      ? setOf('Garchomp', ['Outrage', 'Earthquake', 'Stone Edge', 'Swords Dance'], {
          item: 'Leftovers',
          ability: 'Rough Skin',
          nature: 'Jolly',
          evs: { ...NONE, hp: 4, atk: 252, spe: 252 },
        })
      : set,
  ),
  p2: LIVE_TEAMS.p2.map((set) =>
    set.species === 'Volcarona'
      ? setOf('Gothitelle', ['Psychic', 'Thunderbolt', 'Grass Knot', 'Calm Mind'], {
          item: 'Leftovers',
          ability: 'Shadow Tag',
          nature: 'Calm',
          evs: { ...NONE, hp: 252, def: 4, spd: 252 },
        })
      : set,
  ),
}

/** The near team of the run with two alike and a Zoroark (#199): a second Garchomp in the fourth
 * place, which the game's Species Clause would refuse, and Zoroark in the fifth with a member
 * behind it, as the game disguises it as the last able one. The custom game keeps no clause. */
const ALIKE_P1 = TEAMS.p1.map((set, at) => {
  if (at === 3) {
    return setOf('Garchomp', ['Earthquake', 'Dragon Claw', 'Stone Edge', 'Swords Dance'], {
      item: 'Life Orb',
      ability: 'Sand Veil',
      nature: 'Adamant',
      evs: { ...NONE, hp: 4, atk: 252, spe: 252 },
    })
  }
  if (at === 5) return TEAMS.p1[4] ?? set
  if (at === 4) {
    return setOf('Zoroark', ['Night Daze', 'Flamethrower', 'Nasty Plot', 'Sucker Punch'], {
      item: 'Life Orb',
      ability: 'Illusion',
      nature: 'Timid',
      evs: { ...NONE, hp: 4, spa: 252, spe: 252 },
    })
  }
  return set
})

export class LiveRun extends RunBase<Scene> {
  private readonly prng: PRNG
  private acted: number | undefined
  private last: Act | undefined

  /** Whether the player's team holds two alike and a Zoroark. */
  private readonly alike: boolean

  constructor(seed: number, alike = false) {
    super({ teams: alike ? { ...TEAMS, p1: ALIKE_P1 } : TEAMS, seed, lead: 'team 1' }, LIVE_ROOM)
    this.alike = alike
    this.prng = new PRNG(seedOf(seed + 4))
  }

  /** The near player's next act, after the far player's picks; undefined at the end. */
  next(): Act | undefined {
    while (this.farChoose()) this.game.battle.sendUpdates()
    const request = this.request()
    const menu = request && menuOf(request)
    if (request === undefined || menu === undefined) return undefined
    if (request.rqid === this.acted) throw new Error(`request ${String(request.rqid)} got its act`)
    this.acted = request.rqid
    const state = { planned: this.scenes, turn: this.turn(), prng: this.prng, alike: this.alike }
    this.last = actFor(request, menu, state)
    return this.last
  }

  /** Hands the near player's `choice` to the simulator; false when it refused. */
  send(choice: string): boolean {
    const taken = this.game.battle.choose('p1', choice)
    if (!taken && this.last?.kind === 'showdown') this.scenes.add('showdown')
    this.game.battle.sendUpdates()
    return taken
  }

  /** The far player's pick when its open request has none yet. */
  private farChoose(): boolean {
    const { request } = this.game.live.p2
    const side = this.game.battle.sides[1]
    if (request === undefined || menuOf(request) === undefined) return false
    if (side.isChoiceDone() || this.over()) return false
    const options = optionsOf(request)
    const moves = options.filter(({ game }) => game.kind === 'move')
    const pool = moves.length > 0 && this.prng.randomChance(4, 5) ? moves : options
    for (const option of [this.prng.sample(pool), ...options]) {
      if (this.game.battle.choose('p2', option.choice)) return true
    }
    throw new Error(`the far player's request ${String(request.rqid)} took no answer`)
  }

  /** The scenes the whole log shows, which the plays cannot see one by one. */
  shown(): readonly Scene[] {
    const logged = ['farNoMove', 'alike', 'disguise', 'disguiseEnd'] as const
    return logged.filter((scene) => this.scenes.has(scene))
  }

  /** The scenes the whole log shows: the winner, and a far member that moves with no move
   * written, as every one but the far lead holds. The disguise and its end count by what the
   * backend returns for the battle (`disguises`), not by the plan that steered to them. */
  endScenes(numbers: ReplayNumbers): void {
    const { log } = this.game.live.p1
    if (log.includes('\n|win|')) this.scenes.add('winner')
    const lead = /\n\|switch\|p2a: ([^|]*)\|/.exec(log)?.[1]
    const movers = [...log.matchAll(/\n\|move\|p2a: ([^|]*)\|/g)].map((match) => match[1])
    if (movers.some((name) => name !== lead)) this.scenes.add('farNoMove')
    const { shown, ended } = this.disguises(numbers)
    this.scenes.delete('disguise')
    this.scenes.delete('disguiseEnd')
    if (shown) this.scenes.add('disguise')
    if (ended) this.scenes.add('disguiseEnd')
    const sent = this.game.battle.sides[0].pokemon.filter((mon) => mon.isStarted)
    const names = sent.map((mon) => mon.species.name)
    if (new Set(names).size < names.length) this.scenes.add('alike')
  }
}

/** What the dry mode met: the scenes, the turns, the log and how many acts it took. */
export interface DryRun {
  readonly scenes: ReadonlySet<Scene>
  readonly turns: number
  readonly log: string
  readonly acts: number
}

/** Acts after which a battle counts as stuck. */
const ACT_LIMIT = 200

/** The battle of `seed` played without the emulator: every pick of the game's menu is the one the
 * act holds, a late answer sends the other choice, and a close lets the Showdown tab choose. */
export function dryRun(numbers: ReplayNumbers, seed: number, alike = false): DryRun {
  const run = new LiveRun(seed, alike)
  let acts = 0
  for (let act = run.next(); act !== undefined && acts < ACT_LIMIT; act = run.next()) {
    acts += 1
    run.send(act.kind === 'late' ? act.instead.choice : act.option.choice)
  }
  run.endScenes(numbers)
  return { scenes: run.scenes, turns: run.turn(), log: run.game.live.p1.log, acts }
}

/** The first seed from `from` whose battle holds every scene within `turns`; with `alike`, the
 * battle of the team with two alike and a Zoroark and its longer list of scenes. */
export function seedWithEveryScene(
  numbers: ReplayNumbers,
  from: number,
  turns: number,
  { tries = 500, alike = false } = {},
): number | undefined {
  const wanted = alike ? ALIKE_SCENES : SCENES
  for (let seed = from; seed < from + tries; seed += 1) {
    const run = dryRun(numbers, seed, alike)
    if (run.turns <= turns && wanted.every((scene) => run.scenes.has(scene))) return seed
  }
  return undefined
}

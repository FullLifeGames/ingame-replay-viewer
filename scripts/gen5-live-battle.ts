// The simulated battle of the live run (#177): two teams of Gen 5 OU sets at level 100 with Team
// Preview in @pkmn/sim, Showdown's simulator, inside the process. The near player acts by
// gen5-live-acts.ts, the far player picks by the seed. The dry mode plays the same battle without
// the emulator and names the scenes it held, so a spec checks the seed of the live run. Pure: no
// DOM; scripts/gen5-live.ts loads it through Vite's module runner, as src/script/ needs it.
import { PRNG } from '@pkmn/sim'

import { LIVE_TEAMS, setOf } from '../src/gen5/backend/live-testing.ts'
import { menuOf } from '../src/gen5/live-round.ts'
import type { Player } from '../src/script/types.ts'
import { type Act, actFor, optionsOf, type Scene, SCENES, sceneOf } from './gen5-live-acts.ts'
import { RunBase, seedOf } from './gen5-live-run.ts'

export { type Act, SCENES, type Scene, sceneOf }

/** The seed of the live run, which the dry mode's spec checks for every scene. */
export const LIVE_SEED = 23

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

export class LiveRun extends RunBase<Scene> {
  private readonly prng: PRNG
  private acted: number | undefined
  private last: Act | undefined

  constructor(seed: number) {
    super({ teams: TEAMS, seed, lead: 'team 1' }, LIVE_ROOM)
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
    const state = { planned: this.scenes, turn: this.turn(), prng: this.prng }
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
    return this.scenes.has('farNoMove') ? ['farNoMove'] : []
  }

  /** The scenes the whole log shows: the winner, and a far member that moves with no move
   * written, as every one but the far lead holds. */
  endScenes(): void {
    const { log } = this.game.live.p1
    if (log.includes('\n|win|')) this.scenes.add('winner')
    const lead = /\n\|switch\|p2a: ([^|]*)\|/.exec(log)?.[1]
    const movers = [...log.matchAll(/\n\|move\|p2a: ([^|]*)\|/g)].map((match) => match[1])
    if (movers.some((name) => name !== lead)) this.scenes.add('farNoMove')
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
export function dryRun(seed: number): DryRun {
  const run = new LiveRun(seed)
  let acts = 0
  for (let act = run.next(); act !== undefined && acts < ACT_LIMIT; act = run.next()) {
    acts += 1
    run.send(act.kind === 'late' ? act.instead.choice : act.option.choice)
  }
  run.endScenes()
  return { scenes: run.scenes, turns: run.turn(), log: run.game.live.p1.log, acts }
}

/** The first seed from `from` whose battle holds every scene within `turns`. */
export function seedWithEveryScene(from: number, turns: number, tries = 500): number | undefined {
  for (let seed = from; seed < from + tries; seed += 1) {
    const run = dryRun(seed)
    if (run.turns <= turns && SCENES.every((scene) => run.scenes.has(scene))) return seed
  }
  return undefined
}

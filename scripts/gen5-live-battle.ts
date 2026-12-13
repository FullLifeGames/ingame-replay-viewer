// The simulated battle of the live run (#177): two teams of Gen 5 OU sets at level 100 with Team
// Preview in @pkmn/sim, Showdown's simulator, inside the process. The near player acts by
// gen5-live-acts.ts, the far player picks by the seed. The dry mode plays the same battle without
// the emulator and names the scenes it held, so a spec checks the seed of the live run. Pure: no
// DOM; scripts/gen5-live.ts loads it through Vite's module runner, as src/script/ needs it.
import type { Protocol } from '@pkmn/protocol'
import { PRNG } from '@pkmn/sim'

import { liveStart, type LiveStart, partiesAt } from '../src/gen5/backend/live-replay.ts'
import { LIVE_TEAMS, LiveGame, setOf } from '../src/gen5/backend/live-testing.ts'
import { writeScript } from '../src/gen5/backend/moves.ts'
import { baseSpecie } from '../src/gen5/backend/names.ts'
import type { ReplayNumbers } from '../src/gen5/backend/replay.ts'
import { menuOf } from '../src/gen5/live-round.ts'
import { hasEnded, type LiveBattle } from '../src/live/battle.ts'
import { trueLog } from '../src/live/true-log.ts'
import { truthOf, truthOver } from '../src/live/truth.ts'
import type { Player } from '../src/script/types.ts'
import { buildBattleScript } from '../src/script/build.ts'
import type { BattleScript } from '../src/script/events.ts'
import { type Act, actFor, optionsOf, type Scene, SCENES, sceneOf } from './gen5-live-acts.ts'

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

/** Four numbers of a seed in the simulator's form. */
const seedOf = (n: number) =>
  [n, n + 1, n + 2, n + 3].join(',') as `${number},${number},${number},${number}`

export class LiveRun {
  readonly game: LiveGame
  /** The scenes the acts planned, and Showdown's refusal once the simulator refused. */
  readonly scenes = new Set<Scene>()
  private readonly prng: PRNG
  private readonly first: LiveBattle & { request: Protocol.MoveRequest }
  /** How many messages the near player had by the first request for a move. */
  private readonly heard: number
  private start: LiveStart | undefined
  private acted: number | undefined
  private last: Act | undefined

  constructor(seed: number) {
    this.game = new LiveGame(TEAMS, undefined, seedOf(seed))
    this.prng = new PRNG(seedOf(seed + 4))
    for (const player of ['p1', 'p2'] as const) this.game.battle.choose(player, 'team 1')
    this.game.battle.sendUpdates()
    const { request } = this.game.live.p1
    if (request?.requestType !== 'move') throw new Error('the battle asks p1 for no move')
    this.first = { ...this.game.live.p1, request }
    this.heard = this.game.seen.p1.length
  }

  /** The turn the log stands at. */
  turn(): number {
    const turns = [...this.game.live.p1.log.matchAll(/\n\|turn\|(\d+)\n/g)]
    return Number(turns.at(-1)?.[1] ?? 0)
  }

  over(): boolean {
    return hasEnded(this.game.live.p1.log)
  }

  /** The near player's open request, while one waits for an answer. */
  request(): Protocol.Request | undefined {
    const { request } = this.game.live.p1
    return request && menuOf(request) && !this.over() ? request : undefined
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

  /** The scenes the whole log shows: the winner, and a far member that moves with no move
   * written, as every one but the far lead holds. */
  endScenes(): void {
    const { log } = this.game.live.p1
    if (log.includes('\n|win|')) this.scenes.add('winner')
    const lead = /\n\|switch\|p2a: ([^|]*)\|/.exec(log)?.[1]
    const movers = [...log.matchAll(/\n\|move\|p2a: ([^|]*)\|/g)].map((match) => match[1])
    if (movers.some((name) => name !== lead)) this.scenes.add('farNoMove')
  }

  /** The battle script of `log` as the page builds it, by the real names of the near side. */
  private scriptOf(log: string): BattleScript {
    const truth = truthOver(truthOf(this.first), this.game.seen.p1.slice(this.heard))
    return buildBattleScript(trueLog(truth, log).log, 'p1')
  }

  /** The battle's start as the page fixes it. */
  private startOf(numbers: ReplayNumbers): LiveStart {
    const { log, request } = this.first
    this.start ??= liveStart(this.scriptOf(log), request, numbers, LIVE_ROOM)
    return this.start
  }

  /** The near party's species in the request's order, and both parties' mon IDs in the order
   * the backend's battle state holds after the log's last line. */
  orders(numbers: ReplayNumbers): { request: string[]; near: number[]; far: number[] } {
    const script = this.scriptOf(this.game.live.p1.log)
    const { orders } = writeScript(script, numbers, partiesAt(script, this.startOf(numbers)))
    const last = orders.at(-1)
    const pokemon = this.game.live.p1.request?.side?.pokemon ?? []
    const request = pokemon.map((mon) => baseSpecie(mon.speciesForme).name)
    return { request, near: [...(last?.near ?? [])], far: [...(last?.far ?? [])] }
  }

  /** A whole battle once more, as a reload sends it, with an earlier line changed: the first
   * damage to the far side shows one point more or less of its scale, which Showdown
   * gives the foe in 48ths without its HP percentage rule. */
  doctored(): string {
    const { log } = this.game.live.p1
    const changed = log.replace(
      /\n(\|-damage\|p2a: [^|]*\|)(\d+)(\/\d+)/,
      (_, head: string, hp: string, tail: string) =>
        `\n${head}${String(Number(hp) > 1 ? Number(hp) - 1 : Number(hp) + 1)}${tail}`,
    )
    if (changed === log) throw new Error('the log holds no damage to the far side to change')
    return `|init|battle\n${changed}`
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

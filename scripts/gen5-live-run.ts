// What the live runs share of a simulated battle (#177, #199): the battle of @pkmn/sim with what the
// near player's connection heard, the turn the log stands at, the near player's open request, the
// battle script and start as the page builds them, both parties' orders as the backend's state
// holds them, and the doctored message that must stop the page. gen5-live-battle.ts plays a
// single with it, gen5-live-double-battle.ts a double. Pure: no DOM; Vite's module runner loads it
// with them, as src/script/ needs it.
import type { Protocol } from '@pkmn/protocol'
import type { PokemonSet } from '@pkmn/sim'

import { meetFoes, wholeNear } from '../src/gen5/backend/live-random.ts'
import { type LiveStart, ownDisguises, partiesAt } from '../src/gen5/backend/live-replay.ts'
import { LiveGame } from '../src/gen5/backend/live-testing.ts'
import { writeScript } from '../src/gen5/backend/moves.ts'
import { baseSpecie } from '../src/gen5/backend/names.ts'
import type { ReplayNumbers } from '../src/gen5/backend/replay.ts'
import { menuOf } from '../src/gen5/live-round.ts'
import { hasEnded, type LiveBattle } from '../src/live/battle.ts'
import { trueLog } from '../src/live/true-log.ts'
import { truthOf, truthOver } from '../src/live/truth.ts'
import type { Player } from '../src/script/types.ts'
import { buildBattleScript } from '../src/script/build.ts'
import { scaleHp } from '../src/script/hp-scale.ts'
import type { BattleScript } from '../src/script/events.ts'
import { startIn } from '../src/web/gen5/live-joins.ts'
import { heldBySim, type SimIllusion, watchIllusion } from './gen5-live-illusion.ts'

/** Four numbers of a seed in the simulator's form. */
export const seedOf = (n: number) =>
  [n, n + 1, n + 2, n + 3].join(',') as `${number},${number},${number},${number}`

/** Both players' teams, the battle's format (the simulator's default when none) and its seed. */
export interface Setup {
  readonly teams: Readonly<Record<Player, readonly PokemonSet[]>>
  readonly format?: string | undefined
  readonly seed: number
  /** What each player answers at Team Preview. */
  readonly lead: string
}

/** The battle of `setup`, played by a subclass: the near player is p1. */
export class RunBase<Scene extends string> {
  readonly game: LiveGame
  /** The scenes the acts planned, and what the log shows. */
  readonly scenes = new Set<Scene>()
  protected readonly first: LiveBattle & { request: Protocol.MoveRequest }
  /** How many messages the near player had by the first request for a move. */
  private readonly heard: number
  private readonly room: string
  private readonly illusions: SimIllusion
  private start: LiveStart | undefined

  constructor({ teams, format, seed, lead }: Setup, room: string) {
    this.room = room
    this.game = new LiveGame({ p1: [...teams.p1], p2: [...teams.p2] }, format, seedOf(seed))
    this.illusions = watchIllusion(this.game.battle)
    for (const player of ['p1', 'p2'] as const) this.game.battle.choose(player, lead)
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

  /** The true log of `log` as the page builds it: the real names of the near side. */
  private trued(log: string): ReturnType<typeof trueLog> {
    const truth = truthOver(truthOf(this.first), this.game.seen.p1.slice(this.heard))
    return trueLog(truth, log)
  }

  /** The battle script of `log` as the page builds it, with the whole near team. */
  private scriptOf(log: string): BattleScript {
    const script = buildBattleScript(this.trued(log).log, 'p1')
    return wholeNear(script, truthOf(this.first).members)
  }

  /** What the backend says of the near Zoroark's disguise in the battle so far: whether the game
   * disguises a send-in as the log shows it (`shown`) and plays the end of a disguise it holds
   * (`ended`). A send-in or an end the game shows another way has a row, and counts for neither
   * (`ownDisguises`), so the rule stands in the backend alone. Each claim is held to the
   * simulator's Illusion, and one it does not back fails the run (`heldBySim`). */
  disguises(numbers: ReplayNumbers): { shown: boolean; ended: boolean } {
    const { log } = this.game.live.p1
    const trued = this.trued(log)
    const claim = ownDisguises(this.scriptOf(log), this.startOf(numbers), trued.poses)
    return heldBySim(trued.log, { ...claim, poses: trued.poses }, this.illusions)
  }

  /** The battle's start as the page fixes it. */
  private startOf(numbers: ReplayNumbers): LiveStart {
    const { log, request } = this.first
    this.start ??= startIn(this.room, this.scriptOf(log), request, numbers)
    return this.start
  }

  /** The near party's species in the request's order, and both parties' mon IDs in the order
   * the backend's battle state holds after the log's last line. */
  orders(numbers: ReplayNumbers): { request: string[]; near: number[]; far: number[] } {
    const script = this.scriptOf(this.game.live.p1.log)
    const { start } = meetFoes(script, this.startOf(numbers), numbers)
    const { orders } = writeScript(script, numbers, partiesAt(script, start))
    const last = orders.at(-1)
    const pokemon = this.game.live.p1.request?.side?.pokemon ?? []
    const request = pokemon.map((mon) => baseSpecie(mon.speciesForme).name)
    return { request, near: [...(last?.near ?? [])], far: [...(last?.far ?? [])] }
  }

  /** A whole battle once more, as a reload sends it, with an earlier line changed: the first
   * damage to the far side shows another HP, one that the backend's whole percent
   * (`scaleHp`) tells from the first, so a played block changes. */
  doctored(): string {
    const { log } = this.game.live.p1
    const changed = log.replace(
      /\n(\|-damage\|p2[ab]: [^|]*\|)(\d+)\/(\d+)/,
      (_, head: string, hp: string, max: string) =>
        `\n${head}${String(otherHp(Number(hp), Number(max)))}/${max}`,
    )
    if (changed === log) throw new Error('the log holds no damage to the far side to change')
    return `|init|battle\n${changed}`
  }
}

/** The nearest HP of `max` whose whole percent differs from `hp`'s, by the backend's own rule. */
function otherHp(hp: number, max: number): number {
  const percent = scaleHp({ hp, max })
  for (let step = 1; step <= max; step += 1) {
    for (const other of [hp - step, hp + step]) {
      if (other > 0 && other < max && scaleHp({ hp: other, max }) !== percent) return other
    }
  }
  throw new Error('no other HP of the far Pokémon has another percent')
}

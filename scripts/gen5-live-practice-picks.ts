// The practice run's pure part (#178): the scenes it plays with the Showdown tab, each from its
// turn on, the near player's seeded pick at each menu, and the battle as the game holds it, from
// the add-on's stored messages, for the parties' check at each menu. No DOM and no browser:
// scripts/gen5-live-practice.ts loads it through Vite's module runner, as src/script/ needs it.
import type { Protocol } from '@pkmn/protocol'
import { PRNG } from '@pkmn/sim'

import { meetFoes, wholeNear } from '../src/gen5/backend/live-random.ts'
import { type LiveStart, partiesAt } from '../src/gen5/backend/live-replay.ts'
import { writeScript } from '../src/gen5/backend/moves.ts'
import { baseSpecie } from '../src/gen5/backend/names.ts'
import type { ReplayNumbers } from '../src/gen5/backend/replay.ts'
import { liveReady, menuOf } from '../src/gen5/live-round.ts'
import type { Menu } from '../src/gen5/menu.ts'
import { hasEnded, type LiveBattle, NO_BATTLE, receive } from '../src/live/battle.ts'
import { drawPick, isDouble } from '../src/live/draw.ts'
import { goesOn, RELAY_KEYS, storedBattle, tailAfter } from '../src/live/relay.ts'
import { trueLog } from '../src/live/true-log.ts'
import { type Truth, truthAfter, truthOf } from '../src/live/truth.ts'
import type { Player } from '../src/script/types.ts'
import { buildBattleScript } from '../src/script/build.ts'
import { startIn } from '../src/web/gen5/live-joins.ts'
import { type Option as SingleOption, optionsOf } from './gen5-live-acts.ts'
import type { DoubleGame } from './gen5-live-double.ts'
import { gameOfDouble } from './gen5-live-double-game.ts'

export { menuOf }

/** One answer the run picks: the choice, and what the game's menus press to give it. A double's
 * answer holds the presses of both Pokémon in `double`, and in `game` the first one's kind. */
export interface Option extends SingleOption {
  readonly double?: DoubleGame
}

export type Request = Protocol.Request

/** The battle's messages the add-on's store holds, none when it holds no battle. */
export const storedMessages = (store: ReadonlyMap<string, unknown>): readonly string[] =>
  storedBattle(store.get(RELAY_KEYS.battle))?.messages ?? []

/** The relay's keys the store still holds. */
export const keysLeft = (store: ReadonlyMap<string, unknown>): string[] =>
  Object.values(RELAY_KEYS).filter((key) => store.has(key))

/** The Showdown tab's scenes at a turn's menu, each from its turn on, in this order: a reload, a
 * close with a pick it misses, an end with no warning as Android may give, and its own answer
 * before the game's. */
export const PRACTICE_SCENES = [
  { scene: 'reload', turn: 2 },
  { scene: 'closed', turn: 4 },
  { scene: 'crashed', turn: 6 },
  { scene: 'showdownFirst', turn: 8 },
] as const

/** A double's first menu answered by the Showdown tab before the player: the page closes it
 * (#199). */
const FIRST_CLOSE = { scene: 'firstClose', turn: 1 } as const

export type PracticeScene = (typeof PRACTICE_SCENES)[number]['scene'] | 'firstClose'

/** The scene due at a menu: the first one not played yet whose turn came, at a turn's menu
 * alone; a double's `request` adds the first close. */
export function sceneDue(
  menu: Menu,
  turn: number,
  played: ReadonlySet<PracticeScene>,
  request?: Request,
): PracticeScene | undefined {
  if (menu !== 'turn') return undefined
  const scenes =
    request !== undefined && isDouble(request) ? [FIRST_CLOSE, ...PRACTICE_SCENES] : PRACTICE_SCENES
  return scenes.find((each) => !played.has(each.scene) && turn >= each.turn)?.scene
}

/** The run's chance from its seed, in the simulator's form. */
export const practicePrng = (seed: number) =>
  new PRNG(
    [seed, seed + 1, seed + 2, seed + 3].join(',') as `${number},${number},${number},${number}`,
  )

/** How often a double's draw tries again where it sends in a Pokémon that a foe may trap. */
const REDRAWS = 20

/** A double's answer by the seed: a draw that `answerAll` takes, with no switch at a place whose
 * Pokémon may be trapped, which Showdown would refuse. */
function doublePick(request: Protocol.Request, prng: PRNG): Option {
  const maybeTrapped = (place: number) =>
    request.requestType === 'move' && request.active[place]?.maybeTrapped === true
  for (let tries = 0; tries <= REDRAWS; tries += 1) {
    const drawn = drawPick(request, (list) => prng.sample(list))
    if (drawn === undefined) break
    const trapped = drawn.picks.some((pick, at) => pick.kind === 'switch' && maybeTrapped(at))
    if (trapped && tries < REDRAWS) continue
    const double = gameOfDouble(request, drawn.picks)
    const first = double.places[0]
    const kind = first?.kind ?? 'move'
    return { choice: drawn.choice, game: { kind, place: 0 }, double }
  }
  throw new Error(`request ${String(request.rqid)} takes no answer`)
}

/** A pick by the seed among the answers `request` takes: a move four times in five, else a
 * switch, and no switch while a foe may trap the front. A double's request gets an answer for
 * both places. */
export function practicePick(request: Protocol.Request, prng: PRNG): Option {
  if (isDouble(request)) return doublePick(request, prng)
  const options = optionsOf(request)
  if (options.length === 0) throw new Error(`request ${String(request.rqid)} takes no answer`)
  const moves = options.filter(({ game }) => game.kind === 'move')
  const trap = request.requestType === 'move' && request.active[0]?.maybeTrapped === true
  const switches = trap ? [] : options.filter(({ game }) => game.kind === 'switch')
  const pool =
    moves.length > 0 && (switches.length === 0 || prng.randomChance(4, 5)) ? moves : switches
  return prng.sample(pool.length > 0 ? pool : options)
}

/** The battle a list of messages makes. */
export const battleOf = (messages: readonly string[]): LiveBattle =>
  messages.reduce(receive, NO_BATTLE)

/** The battle as the game holds it: its start, fixed at the first menu as the page fixes it, and
 * the log played since, which a reloaded list only lengthens, as the page's link does. */
export class PracticeBattle {
  private readonly first: LiveBattle & { readonly player: Player }
  private readonly room: string
  private log: string
  private start: LiveStart | undefined
  private truth: Truth
  private now: LiveBattle

  private constructor(first: LiveBattle & { readonly player: Player }, room: string) {
    this.first = first
    this.room = room
    this.log = first.log
    this.truth = truthOf(first)
    this.now = first
  }

  /** The battle once a list of messages makes it ready for its first menu; none before. */
  static ready(messages: readonly string[], room: string): PracticeBattle | undefined {
    let battle = NO_BATTLE
    for (const text of messages) {
      battle = receive(battle, text)
      const { player } = battle
      if (liveReady(battle) && player !== undefined)
        return new PracticeBattle({ ...battle, player }, room)
    }
    return undefined
  }

  /** Follows the stored list of messages, one at a time as the page hears them; gives the battle
   * it makes. */
  update(messages: readonly string[]): LiveBattle {
    this.now = messages.reduce((before, text) => {
      const battle = receive(before, text)
      if (goesOn(this.log, battle.log)) {
        this.log += tailAfter(this.log, battle.log)
        this.truth = truthAfter(this.truth, { ...battle, log: this.log }) ?? this.truth
      }
      return battle
    }, NO_BATTLE)
    return this.now
  }

  /** The log the game holds. */
  played(): string {
    return this.log
  }

  /** The turn the log stands at. */
  turn(): number {
    const turns = [...this.log.matchAll(/(?:^|\n)\|turn\|(\d+)\n/g)]
    return Number(turns.at(-1)?.[1] ?? 0)
  }

  ended(): boolean {
    return hasEnded(this.log)
  }

  /** The near party's species in the open request's order, and both parties' mon IDs in the
   * order the backend's battle state holds after the log's last line. */
  orders(numbers: ReplayNumbers): { request: string[]; near: number[]; far: number[] } {
    const { player } = this.first
    const firstRequest = this.first.request as Protocol.MoveRequest
    // A Random Battle's script has the near members that came in alone, and grows the foe's team.
    const members = truthOf(this.first).members
    const scriptOf = (log: string) =>
      wholeNear(buildBattleScript(trueLog(this.truth, log).log, player), members)
    this.start ??= startIn(this.room, scriptOf(this.first.log), firstRequest, numbers)
    const script = scriptOf(this.log)
    const { start } = meetFoes(script, this.start, numbers)
    const { orders } = writeScript(script, numbers, partiesAt(script, start))
    const last = orders.at(-1)
    const pokemon = (this.now.request ?? firstRequest).side?.pokemon ?? []
    const request = pokemon.map((mon) => baseSpecie(mon.speciesForme).name)
    return { request, near: [...(last?.near ?? [])], far: [...(last?.far ?? [])] }
  }
}

// A random battle of @pkmn/sim played to its end with random picks, for the specs of live play with
// no Team Preview (#258). At every request the near side of the stream stands against Showdown's:
// the list's order, and each member's HP and maximum HP as the game holds them. A change of what the
// game holds already throws in `nextPart`.
import type { Protocol } from '@pkmn/protocol'
import type { PokemonSet } from '@pkmn/sim'

import { offerOf, type PlacePick, placesOf } from '../live/answer'
import type { LiveBattle } from '../live/battle'
import { choiceOf, movePicks, placePicks } from '../live/draw'
import { asksRevival } from '../live/revival'
import { trueLog } from '../live/true-log'
import { type Truth, truthAfter, truthOf } from '../live/truth'
import { buildBattleScript } from '../script/build'
import { HP_SCALE } from '../script/hp-scale'
import type { Player } from '../script/types'
import { type BattleState, freshState } from './jump/battle-state'
import { apply } from './jump/state'
import { beginLive, type LivePart, type LiveStream, nextPart } from './live'
import { Gen9Game } from './live-sim-testing'
import type { Instruction } from './stream/instructions'

type RequestMon = Protocol.Request.Pokemon

/** What a battle gave. */
export interface RandomRun {
  readonly game: Gen9Game
  readonly stream: LiveStream | undefined
  /** The requests of the player at which the stream was compared. */
  readonly requests: number
  /** The members compared over all requests. */
  readonly compared: number
  /** What differed, by the turn and the member. */
  readonly differences: readonly string[]
  /** The members that Regenerator or Natural Cure healed on the bench: Showdown writes no line for
   * it, so the game shows their old HP until they come in (#261). */
  readonly benchHeals: number
}

/** A generator of numbers below 1 that `seed` fixes (mulberry32). */
function seeded(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32
  }
}

type Random = () => number

const oneOf = <T>(list: readonly T[], random: Random): T =>
  list[Math.floor(random() * list.length)] as T

/** How often a pick stays with the moves, how often a move takes the Tera on offer, and how often a
 * draw tries before it takes the default. A side Terastallizes once, so a small share leaves it to
 * a later member in some battles. */
const MOVE_SHARE = 0.8
const TERA_SHARE = 0.15
const TRIES = 60

/** The place of a double whose Pokémon has fainted, or -1. */
const emptyPlace = ({ side }: Protocol.SwitchRequest): number =>
  side.pokemon.findIndex(({ active, fainted }) => active && fainted)

/** A random pick for `place`, now and then with the Tera on offer. Revival Blessing takes the
 * partner where it can: Showdown sends that one in where it fainted, which chance rarely gives. */
function pickFor(request: Protocol.Request, place: number, random: Random): PlacePick {
  if (request.requestType === 'switch' && asksRevival(request) && emptyPlace(request) !== -1) {
    return { kind: 'switch', slot: emptyPlace(request) }
  }
  const picks = placePicks(request, place)
  const moves = picks.filter(({ kind }) => kind === 'move')
  const pick = oneOf(moves.length > 0 && random() < MOVE_SHARE ? moves : picks, random)
  const gimmick = offerOf(request, place, [])
  if (request.requestType !== 'move' || pick.kind !== 'move') return pick
  if (gimmick === undefined || random() >= TERA_SHARE) return pick
  return oneOf(movePicks(request, place, pick.slot, gimmick), random)
}

/** A random choice that `request` takes, or the server's own. */
function drawn(request: Protocol.Request, random: Random): string {
  const places = Array.from({ length: placesOf(request) }, (_, place) => place)
  for (let tries = 0; tries < TRIES; tries += 1) {
    const choice = choiceOf(
      request,
      places.map((place) => pickFor(request, place, random)),
    )
    if (choice !== undefined) return choice
  }
  return 'default'
}

const HEALS_ON_THE_BENCH: ReadonlySet<string> = new Set(['regenerator', 'naturalcure'])

/** `stream` with the foe's first Pokémon in the empty slots of its table. The table holds the foes
 * that are in at the start alone, and the encoder refuses an entry by an empty slot. */
function withFoes(stream: LiveStream): LiveStream {
  const { tables } = stream.start
  const far = stream.far.map((mon) => mon ?? stream.far[0] ?? null)
  const parties = { near: tables.parties.near, far }
  return { ...stream, far, start: { ...stream.start, tables: { ...tables, parties } } }
}

/** The player's side: the truth, the stream, and the battle that the stream leaves. */
class Near {
  stream: LiveStream | undefined
  requests = 0
  compared = 0
  benchHeals = 0
  readonly differences: string[] = []
  private truth: Truth | undefined
  private state: BattleState | undefined
  private readonly game: Gen9Game

  constructor(game: Gen9Game) {
    this.game = game
  }

  /** Takes the battle as it stands: the next part, and its party against the request. */
  look(): void {
    const { p1 } = this.game.live
    const truth = this.truthNow(p1)
    if (truth === undefined) return
    this.truth = truth
    const part = this.partOf(truth, p1)
    if (part === undefined) return
    this.play(part)
    const last = part.stream.whole.at(-1)
    const asked = p1.request?.side?.pokemon
    if (last?.op === 'choose' && asked !== undefined) this.compare(last.order, truth, asked)
  }

  private truthNow(battle: LiveBattle): Truth | undefined {
    if (this.truth !== undefined) return truthAfter(this.truth, battle)
    return battle.request?.requestType === 'move' ? truthOf(battle) : undefined
  }

  private partOf(truth: Truth, { log, request }: LiveBattle): LivePart | undefined {
    const script = buildBattleScript(trueLog(truth, log).log, 'p1')
    if (this.stream !== undefined) return nextPart(this.stream, script, request)
    return request?.requestType === 'move' ? beginLive(script, request) : undefined
  }

  /** Plays the part's new instructions on the battle's state. */
  private play({ stream }: LivePart): void {
    const foe = { species: 0, maxHp: HP_SCALE }
    const { near } = stream.start.tables.parties
    this.state ??= freshState({ near, far: Array.from({ length: near.length }, () => foe) })
    for (const instruction of stream.whole.slice(this.stream?.whole.length ?? 0)) {
      apply<Instruction['op']>(this.state, instruction)
    }
    this.stream = this.stream === undefined ? withFoes(stream) : stream
  }

  private compare(order: readonly number[], { members }: Truth, asked: readonly RequestMon[]) {
    this.requests += 1
    const names = order.slice(0, asked.length).map((slot) => members[slot]?.name)
    const theirs = asked.map(({ name }) => name)
    if (names.join() !== theirs.join()) this.differ(`order ${names.join()} for ${theirs.join()}`)
    asked.forEach((mon, row) => {
      this.compareHp(mon, order[row] ?? -1)
    })
  }

  private compareHp(mon: RequestMon, slot: number): void {
    const held = this.state?.parties.near[slot]
    if (!held) throw new Error(`the game holds no Pokémon in slot ${String(slot)}`)
    const { hp, maxhp, fainted, active, baseAbility, speciesForme } = mon
    this.compared += 1
    // Showdown writes no maximum for a fainted one.
    const sameMax = fainted ? true : held.maxHp === maxhp
    if (held.hp === hp && sameMax) return
    if (sameMax && !active && HEALS_ON_THE_BENCH.has(baseAbility)) {
      this.benchHeals += 1
      return
    }
    const game = `${String(held.hp)}/${String(held.maxHp)}`
    this.differ(`${speciesForme} ${game} in the game, ${mon.condition} in the request`)
  }

  private differ(what: string): void {
    const turn = this.game.live.p1.log.split('|turn|').length - 1
    this.differences.push(`turn ${String(turn)}: ${what}`)
  }
}

/** A battle of `format` between `teams`, both sides at random by `seed`, until it has a winner. */
export function playRandom(
  format: string,
  teams: Readonly<Record<Player, PokemonSet[]>>,
  seed: number,
): RandomRun {
  const game = new Gen9Game(teams, format, `${String(seed) as `${number}`},2,3,4`)
  const near = new Near(game)
  const random = { p1: seeded(seed), p2: seeded(seed + 100_003) }
  while (game.winner === undefined) {
    near.look()
    const waiting = (['p1', 'p2'] as const).filter((player) => game.waitsFor(player))
    if (waiting.length === 0) throw new Error('the battle waits for nobody')
    for (const player of waiting) {
      const { request } = game.live[player]
      if (request === undefined) continue
      // A trap that the request does not tell of refuses a switch.
      if (!game.offer(player, drawn(request, random[player]))) game.offer(player, 'default')
    }
  }
  near.look()
  const { stream, requests, compared, differences, benchHeals } = near
  return { game, stream, requests, compared, differences, benchHeals }
}

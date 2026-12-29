// A random battle of @pkmn/sim played to its end with random picks, for the specs of live play with
// no Team Preview (#258). At every request the near side of the stream stands against Showdown's:
// the list's order, each member's HP, maximum HP and status as the game holds them, and whom a
// disguised Pokémon in place shows as. A change of what the game holds already throws in `nextPart`.
import type { Protocol } from '@pkmn/protocol'
import type { PokemonSet } from '@pkmn/sim'

import { offerOf, type PlacePick, placesOf } from '../live/answer'
import { type LiveBattle, NO_BATTLE, receive } from '../live/battle'
import { choiceOf, movePicks, placePicks } from '../live/draw'
import { asksRevival } from '../live/revival'
import { HP_SCALE } from '../script/hp-scale'
import type { Player } from '../script/types'
import { type BattleState, freshState, type SlotState } from './jump/battle-state'
import { apply } from './jump/state'
import { beginLive, type LivePart, type LiveStream, nextPart } from './live'
import { healthOf } from './live-bench'
import { type PosedScript, LiveScripts } from './live-script'
import { Gen9Game } from './live-sim-testing'
import { sideOf } from './stream/format'
import type { Instruction } from './stream/instructions'

type RequestMon = Protocol.Request.Pokemon

/** A Pokémon's values, as the game holds them or as Showdown's request gives them. */
export interface Health {
  readonly hp: number
  readonly maxHp: number
  /** The status's ID, `none` for none. */
  readonly status: string
}

/** What a battle gave. */
export interface RandomRun {
  readonly game: Gen9Game
  readonly stream: LiveStream | undefined
  /** The requests of the player at which the stream was compared. */
  readonly requests: number
  /** The members compared over all requests. */
  readonly compared: number
  /** How many times a Pokémon of the player's stood under a disguise at a request. */
  readonly disguised: number
  /** What differed, by the turn and the member. */
  readonly differences: readonly string[]
  /** The HP and statuses that the page wrote for benched members, whose heal no log line tells
   * (#261). */
  readonly corrections: number
  /** How many times the Showdown tab reloaded, in the second turn of a Dynamax of the player's
   * (#259). */
  readonly rejoins: number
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

/** Whether the game holds these values. Showdown writes no maximum for a fainted one. */
function holdsAs(held: SlotState, wanted: Health): boolean {
  if (wanted.status === 'fnt') return held.hp === 0
  return held.hp === wanted.hp && held.maxHp === wanted.maxHp && held.status === wanted.status
}

type Correction = Extract<Instruction, { op: 'maxHp' | 'status' }>

/** A MAX_HP or a STATUS that the page wrote beside the translation's `held` ones. */
const isCorrection = (one: Instruction, held: readonly Instruction[]): one is Correction =>
  (one.op === 'maxHp' || one.op === 'status') && !held.includes(one)

/**
 * Whether `correction` is what a member of `ability` heals on the bench, from what the game `held`:
 * Regenerator's third, to the HP, with the same maximum, or a status that Natural Cure ends. Anything
 * else the page corrects is a fault of the translation that the correction would hide.
 */
export function isBenchHeal(held: Health, correction: Correction, ability: string): boolean {
  if (correction.op === 'status') {
    return ability === 'naturalcure' && held.status !== 'none' && correction.status === 'none'
  }
  const third = Math.min(held.maxHp, held.hp + Math.floor(held.maxHp / 3))
  return ability === 'regenerator' && correction.maxHp === held.maxHp && correction.hp === third
}

/** Whether the player's Pokémon stands in the second turn of its Dynamax. */
function secondDynamaxTurn(log: string): boolean {
  const start = [...log.matchAll(/^\|-start\|p1a: [^|]*\|Dynamax/gm)].at(-1)
  if (start === undefined) return false
  const since = log.slice(start.index)
  return (
    !/^\|(-end\|p1a: [^|]*\|Dynamax|faint\|p1a)/m.test(since) && since.split('|turn|').length === 2
  )
}

/** The state that the whole of `stream` leaves. */
function stateOf({ start, whole }: LiveStream): BattleState {
  const foe = { species: 0, maxHp: HP_SCALE }
  const { near } = start.tables.parties
  const state = freshState({ near, far: Array.from({ length: near.length }, () => foe) })
  for (const instruction of whole) apply<Instruction['op']>(state, instruction)
  return state
}

/** The player's side: the script, the stream, and the battle that the stream leaves. */
class Near {
  stream: LiveStream | undefined
  requests = 0
  compared = 0
  corrections = 0
  rejoins = 0
  disguised = 0
  readonly differences: string[] = []
  private readonly scripts = new LiveScripts()
  /** The names by party slot: a slot is the member's row in the first request for a move. */
  private names: readonly string[] | undefined
  /** The slot that each disguised Pokémon in place shows as, by its own. */
  private readonly disguises = new Map<number, number>()
  private worn: number | undefined
  private state: BattleState | undefined
  private readonly game: Gen9Game

  constructor(game: Gen9Game) {
    this.game = game
  }

  /** Takes the battle as it stands: the next part, and its party against the request. */
  look(): void {
    const { p1 } = this.game.live
    const script = this.scripts.at(p1)
    if (script === undefined) return
    const asked = p1.request?.side?.pokemon
    this.names ??= asked?.map(({ name }) => name)
    const part = this.partOf(script, p1)
    if (part === undefined) return
    this.play(part)
    const last = part.stream.whole.at(-1)
    if (last?.op !== 'choose' || asked === undefined) return
    this.compare(last.order, asked)
    this.rejoin()
  }

  /** In the second turn of a Dynamax of the player's, a reload of the Showdown tab, which sends the
   * log and the request again, leaves the game the same party and the same Pokémon in place. The page
   * stays, and with it who came in since the first request. */
  private rejoin(): void {
    const battle = this.game.messages.p1.reduce(receive, NO_BATTLE)
    const script = this.scripts.at(battle)
    if (!secondDynamaxTurn(battle.log) || script === undefined || this.stream === undefined) return
    const part = nextPart(this.stream, script, battle.request)
    this.rejoins += 1
    const shown = (stream: LiveStream) => {
      const { parties, places } = stateOf(stream)
      return JSON.stringify([parties.near, places.near])
    }
    if (part === undefined || shown(part.stream) === shown(this.stream)) return
    this.differ('another party after a rejoin')
  }

  private partOf(script: PosedScript, { request }: LiveBattle): LivePart | undefined {
    if (this.stream !== undefined) return nextPart(this.stream, script, request)
    return request?.requestType === 'move' ? beginLive(script, request) : undefined
  }

  /** Plays the part's new instructions on the battle's state. */
  private play({ stream }: LivePart): void {
    const foe = { species: 0, maxHp: HP_SCALE }
    const { near } = stream.start.tables.parties
    this.state ??= freshState({ near, far: Array.from({ length: near.length }, () => foe) })
    for (const instruction of stream.whole.slice(this.stream?.whole.length ?? 0)) {
      if (isCorrection(instruction, stream.held)) this.judge(instruction)
      apply<Instruction['op']>(this.state, instruction)
      this.dress(instruction)
    }
    this.stream = stream
  }

  private judge(correction: Correction): void {
    const held = this.state?.parties.near[correction.slot]
    if (!held) throw new Error(`the game holds no Pokémon in slot ${String(correction.slot)}`)
    this.corrections += 1
    const name = this.names?.[correction.slot]
    const asked = this.game.live.p1.request?.side?.pokemon ?? []
    const ability = asked.find((one) => one.name === name)?.baseAbility ?? ''
    if (isBenchHeal(held, correction, ability)) return
    const was = `${String(held.hp)}/${String(held.maxHp)} ${held.status}`
    this.differ(`${String(name)} held ${was}, corrected by ${JSON.stringify(correction)}`)
  }

  /** A DISGUISE holds for the entry right behind it, until ILLUSION_OFF or the next entry. */
  private dress(instruction: Instruction): void {
    const { op } = instruction
    if (op === 'disguise') this.worn = instruction.slot
    if (op !== 'sendOut' && op !== 'switchIn' && op !== 'illusionOff') return
    if (sideOf(instruction.side) !== 'near') return
    if (this.worn === undefined) this.disguises.delete(instruction.slot)
    else this.disguises.set(instruction.slot, this.worn)
    this.worn = undefined
  }

  private compare(order: readonly number[], asked: readonly RequestMon[]) {
    this.requests += 1
    const nameOf = (slot: number | undefined) => this.names?.[slot ?? -1]
    const names = order.slice(0, asked.length).map(nameOf)
    const theirs = asked.map(({ name }) => name)
    if (names.join() !== theirs.join()) this.differ(`order ${names.join()} for ${theirs.join()}`)
    asked.forEach((mon, row) => {
      this.compareMon(mon, order[row] ?? -1)
    })
    this.game.posesOf('p1').forEach((shown, place) => {
      if (asked[place]?.fainted === true) return
      if (shown !== undefined) this.disguised += 1
      const game = nameOf(this.disguises.get(order[place] ?? -1))
      if (game === shown) return
      this.differ(`${names[place] ?? ''} as ${String(game)}, as ${String(shown)} in Showdown`)
    })
  }

  private compareMon(mon: RequestMon, slot: number): void {
    const held = this.state?.parties.near[slot]
    if (!held) throw new Error(`the game holds no Pokémon in slot ${String(slot)}`)
    const { speciesForme, condition } = mon
    this.compared += 1
    if (holdsAs(held, healthOf(mon))) return
    const game = `${String(held.hp)}/${String(held.maxHp)} ${held.status}`
    this.differ(`${speciesForme} ${game} in the game, ${condition} in the request`)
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
  const { stream, requests, compared, disguised, differences, corrections, rejoins } = near
  return { game, stream, requests, compared, disguised, differences, corrections, rejoins }
}

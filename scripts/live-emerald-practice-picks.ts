// The near side's picks in the run through the add-on (scripts/live-emerald-practice.ts, #194): the
// module run's actor (wasm-live-acts.ts) with a wish that brings the scenes early, since the
// server's rolls have no fixed seed. It terastallizes at the first menu that offers it and sends in
// the holder of the Choice Band, whose first move locks the others; the actor then presses a locked
// one. Beyond that the seed picks. And what the run reads of the battle: the add-on's stored
// messages as the page gets them. The script loads this module through Vite's module runner, since
// src/live/ and src/gen3/ import without extensions.
import { Dex } from '@pkmn/dex'
import { Protocol } from '@pkmn/protocol'
import type { PokemonSet } from '@pkmn/sim'

import { startOrder } from '../src/gen3/live-pick.ts'
import { answerTo, offerOf, type PlayerPick } from '../src/live/answer.ts'
import { hasEnded } from '../src/live/battle.ts'
import { playsRandom } from '../src/live/random-formats.ts'
import { catchingUpLine } from '../src/web/live/late-words.ts'
import { roomWords } from '../src/web/live/room-words.ts'
import { HELD_LINE, wayLines } from '../src/web/practice/live-said.ts'
import { battleOf, keysLeft, storedMessages } from './gen5-live-practice-picks.ts'
import { doubleActor } from './live-emerald-practice-double.ts'
import { gimmickWish } from './live-emerald-practice-gimmick.ts'
import { PartiesJudge } from './live-emerald-room-parties.ts'
import { allowedPick, pickChoice, seededRandom } from './live-opponent.ts'
import { type PackedTeam, packedTeams, PRACTICE_TEAMS, randomTeam } from './live-teams.ts'
import { actOfPick, type NearAct, NearActor, type Wish } from './wasm-live-acts.ts'
import { gimmickOf } from './wasm-run-choose-keys.ts'
import { turnOf } from './wasm-live-battle.ts'
import { runFormat, type RunFormat } from './live-emerald-practice-options.ts'

/** The battle's end rule, for the steps that plain Node loads: they take it from this module. */
export { hasEnded }
/** The run's seeded random numbers, for the same reason. */
export const runRandom = (seed: number): (() => number) => seededRandom(seed)

/** What the status line says in the battle room while the game goes to a battle's turn (#260). */
export const catchingWords = roomWords(catchingUpLine('Emerald'))
/** The room's lines of a pick that stands after a reload: on the way, and at a menu (#270). */
export const heldWords = {
  way: roomWords(wayLines('Emerald').unknown.catching),
  menu: roomWords(HELD_LINE),
} as const

/** The battle as the add-on's store holds it: its open request, its turn, and each message in which
 * Showdown refused a pick. */
export function storedIn(store: ReadonlyMap<string, unknown>) {
  const messages = storedMessages(store)
  const { request, log } = battleOf(messages)
  const refusals = messages.filter((text) => /(?:^|\n)\|error\|\[/.test(text))
  return { request, log, turn: turnOf(log), refusals, keys: keysLeft(store) }
}

/** The sample team of `format` that the run plays, the first one: the foe takes the other. A random
 * format takes none. */
export function teamOf(format: string): PackedTeam {
  if (playsRandom(format)) return randomTeam(format)
  const team = packedTeams().find((each) => each.format === format)
  if (team === undefined) throw new Error(`no sample team of ${format}`)
  return team
}

/** The team of the friend in the battle room: the same one in a single, the format's other one in a
 * double, where the first moves of the near team would flinch and redirect. */
export function foeTeamOf(format: string): PackedTeam {
  if (playsRandom(format)) return randomTeam(format)
  const [first, second] = packedTeams().filter((team) => team.format === format)
  const own = !runFormat(format as RunFormat).doubles
  const team = own ? first : second
  if (team === undefined) throw new Error(`no second sample team of ${format}`)
  return team
}

/** The species of the run's team of `format`, in the order of Team Preview. */
export const speciesIn = (format: string): string[] =>
  PRACTICE_TEAMS.find((team) => team.format === format)?.sets.map(({ species }) => species) ?? []

/**
 * The species of the near party's slots in one battle of `format`, asked at each menu: a sample
 * team's in Team Preview's order, and a random battle's by the rows of its first request, which is
 * the game's order (#258).
 */
export function partyOf(format: string): (request: Protocol.Request) => readonly string[] {
  let first: readonly string[] | undefined = playsRandom(format) ? undefined : speciesIn(format)
  return (request) => (first ??= request.side?.pokemon.map((mon) => mon.speciesForme) ?? [])
}

export * from './live-emerald-practice-double.ts'

/** The judge of both parties of a whole battle of `format` (#261): a random one has no teams of
 * the run's own, and a run with another team of Blue's hands its `far` sets. */
export function partiesJudge(format: string, far?: readonly PokemonSet[]): PartiesJudge {
  if (playsRandom(format)) return new PartiesJudge()
  const setsOf = ({ name }: PackedTeam) =>
    PRACTICE_TEAMS.find((team) => team.format === format && team.name === name)?.sets ?? []
  return new PartiesJudge({ near: setsOf(teamOf(format)), far: far ?? setsOf(foeTeamOf(format)) })
}

/** The single's format without `--format`. */
const SINGLE = 'gen9ou'

/** An act in a menu, and the choice the page must hand out for it: none for the Bag and for a locked
 * move, which have no answer. */
export interface RunAct extends NearAct {
  readonly choice: string | undefined
}

const holdsChoice = ({ item }: { readonly item: string }): boolean =>
  Dex.items.get(item).isChoice === true

type Shown = Protocol.Request.ActivePokemon['moves'][number]

const isUsable = (move: Shown): boolean => !('disabled' in move && move.disabled)
const staysIn = ({ id }: Shown): boolean => !Dex.moves.get(id).selfSwitch

/** The places of the moves that may be picked and keep their user in. */
const stayingPlaces = (moves: readonly Shown[]): number[] =>
  moves.flatMap((move, at) => (isUsable(move) && staysIn(move) ? [at] : []))

/** A turn's wish: a Mega Evolution, a Z-Move, a Dynamax or a Tera as soon as one is on offer, then
 * the holder of a Choice item. */
function turnWish(
  request: Protocol.MoveRequest,
  locked: boolean,
  random: () => number,
): PlayerPick | undefined {
  const {
    active: [front],
    side,
  } = request
  const places = stayingPlaces(front?.moves ?? [])
  const slot = places[Math.floor(random() * places.length)]
  const tera = front?.canTerastallize !== undefined
  if (tera && slot !== undefined) return { kind: 'move', slot, gimmick: 'terastallize' }
  if (locked) return undefined
  const holder = side.pokemon.findIndex((mon) => holdsChoice(mon) && !mon.fainted)
  if (holder < 0) return undefined
  if (holder > 0) return { kind: 'switch', slot: holder }
  // Its first move, Grassy Glide in the sample team, goes first on Grassy Terrain: the lock needs the
  // holder to last the turn.
  const [first] = places
  return first === undefined ? undefined : { kind: 'move', slot: first }
}

/** The turn's move with the Mega Evolution, Z-Move or Dynamax on offer, if any. */
function gimmickTurn(request: Protocol.Request): PlayerPick | undefined {
  const pick = gimmickWish({ request, place: 0, picks: [] })
  return pick?.kind === 'move' ? pick : undefined
}

/** The wish of a whole battle; a wish that Showdown's request does not allow is left to chance. */
function steered(random: () => number): Wish {
  let locked = false
  return (request) => {
    if (request.requestType !== 'move') return undefined
    locked ||= request.active[0]?.moves.some((move) => !isUsable(move)) === true
    const pick = gimmickTurn(request) ?? turnWish(request, locked, random)
    return pick !== undefined && 'choice' in answerTo(request, pick) ? pick : undefined
  }
}

/** The choice Showdown gets for the act's keys, with the request's ID. */
function choiceOf(
  request: Protocol.Request,
  { kind, keys }: NearAct,
  species: readonly string[],
): string | undefined {
  if (kind === 'bag' || kind === 'locked') return undefined
  const { slot } = keys.want
  const gimmick = gimmickOf(keys)
  const team = species.map((name) => ({ species: name }))
  const pick: PlayerPick =
    kind === 'move'
      ? { kind: 'move', slot, ...(gimmick === undefined ? {} : { gimmick }) }
      : { kind: 'switch', slot: startOrder(team, request).indexOf(slot) }
  const answer = answerTo(request, pick)
  if ('reason' in answer) throw new Error(`the act ${kind} has no answer: ${answer.reason}`)
  return answer.choice
}

/** The rows of the request's party that may be sent in. */
const benchRows = ({ side }: Protocol.MoveRequest): number[] =>
  side.pokemon.flatMap((mon, row) => (row > 0 && !mon.fainted ? [row] : []))

/** The pick of the wanted kind that the request allows, if any: a move that keeps its user in,
 * with a Mega Evolution, a Z-Move or a Dynamax where one is on offer and without Tera, or a switch. */
function roomWish(
  request: Protocol.Request,
  want: 'move' | 'switch',
  random: () => number,
): PlayerPick | undefined {
  if (request.requestType !== 'move') return undefined
  const gimmick = want === 'move' ? gimmickTurn(request) : undefined
  if (gimmick !== undefined) return gimmick
  const places =
    want === 'switch' ? benchRows(request) : stayingPlaces(request.active[0]?.moves ?? [])
  const slot = places[Math.floor(random() * places.length)]
  if (slot === undefined) return undefined
  const pick: PlayerPick = want === 'move' ? { kind: 'move', slot } : { kind: 'switch', slot }
  return 'choice' in answerTo(request, pick) ? pick : undefined
}

/** The act of the run in Showdown's battle room (#248): the pick it wants, else one by `random`,
 * with no Bag and no locked move. A forced switch is a pick by `random`. */
export function roomAct(
  request: Protocol.Request,
  want: 'move' | 'switch',
  random: () => number,
  species: readonly string[] = speciesIn(SINGLE),
): RunAct {
  const pick = roomWish(request, want, random) ?? allowedPick(request, random)
  if (pick === undefined) throw new Error(`no pick for the request ${JSON.stringify(request)}`)
  const team = species.map((name) => ({ species: name }))
  const act = actOfPick(request, pick, team)
  return { ...act, choice: choiceOf(request, act, species) }
}

/** `pick` with the Dynamax on offer: a whole battle of Gen 8 must hold one (#259). */
function dynamaxed(request: Protocol.Request, pick: PlayerPick): PlayerPick {
  if (pick.kind !== 'move' || offerOf(request, 0, []) !== 'max') return pick
  const max: PlayerPick = { ...pick, gimmick: 'max' }
  return 'choice' in answerTo(request, max) ? max : pick
}

/** A random pick that the request allows, with its keys, for a whole battle (#258): no Bag, no
 * locked move, a Tera by chance and the Dynamax with the first move. `species` of the party's
 * slots. */
export function wholeAct(
  request: Protocol.Request,
  random: () => number,
  species: readonly string[],
): RunAct {
  const pick = allowedPick(request, random)
  if (pick === undefined) throw new Error(`no pick for the request ${JSON.stringify(request)}`)
  const team = species.map((name) => ({ species: name }))
  const act = actOfPick(request, dynamaxed(request, pick), team)
  return { ...act, choice: choiceOf(request, act, species) }
}

/** The friend's random answer to the request as Showdown's client holds it, in its own words; none
 * for a wait, and Showdown's own `default` where the request cannot be read. */
export function friendChoice(json: string, random: () => number): string | undefined {
  try {
    const request = Protocol.parseRequest(json as Protocol.RequestJSON)
    return pickChoice(request, random)
  } catch {
    return 'default'
  }
}

/** The near side's act for each request, by `seed`. */
export function practiceActor(
  seed: number,
  format: string = SINGLE,
): (request: Protocol.Request) => RunAct {
  const random = seededRandom(seed)
  const party = partyOf(format)
  let actor: NearActor | undefined
  return (request) => {
    const species = party(request)
    actor ??= new NearActor(species, random, steered(random))
    const act = actor.act(request)
    return { ...act, choice: choiceOf(request, act, species) }
  }
}

/** The near side's act for each menu of a double of `format`, by `seed`. */
export function doubleActorOf(format: string, seed: number): ReturnType<typeof doubleActor> {
  const party = partyOf(format)
  let act: ReturnType<typeof doubleActor> | undefined
  return (request, log) => (act ??= doubleActor(party(request), seed))(request, log)
}

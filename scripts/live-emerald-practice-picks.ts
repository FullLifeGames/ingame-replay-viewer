// The near side's picks in the run through the add-on (scripts/live-emerald-practice.ts, #194): the
// module run's actor (wasm-live-acts.ts) with a wish that brings the scenes early, since the
// server's rolls have no fixed seed. It terastallizes at the first menu that offers it and sends in
// the holder of the Choice Band, whose first move locks the others; the actor then presses a locked
// one. Beyond that the seed picks. And what the run reads of the battle: the add-on's stored
// messages as the page gets them. The script loads this module through Vite's module runner, since
// src/live/ and src/gen3/ import without extensions.
import { Dex } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

import { startOrder } from '../src/gen3/live-pick.ts'
import { answerTo, offerOf, type PlayerPick } from '../src/live/answer.ts'
import { hasEnded } from '../src/live/battle.ts'
import { battleOf, keysLeft, storedMessages } from './gen5-live-practice-picks.ts'
import { seededRandom } from './live-opponent.ts'
import { type PackedTeam, packedTeams, PRACTICE_TEAMS } from './live-teams.ts'
import { type NearAct, NearActor, type Wish } from './wasm-live-acts.ts'
import { turnOf } from './wasm-live-battle.ts'
import { runFormat, type RunFormat } from './live-emerald-practice-options.ts'

/** The battle's end rule, for the steps that plain Node loads: they take it from this module. */
export { hasEnded }
/** The run's seeded random numbers, for the same reason. */
export const runRandom = (seed: number): (() => number) => seededRandom(seed)

/** The battle as the add-on's store holds it: its open request, its turn, and each message in which
 * Showdown refused a pick. */
export function storedIn(store: ReadonlyMap<string, unknown>) {
  const messages = storedMessages(store)
  const { request, log } = battleOf(messages)
  const refusals = messages.filter((text) => /(?:^|\n)\|error\|\[/.test(text))
  return { request, log, turn: turnOf(log), refusals, keys: keysLeft(store) }
}

/** The sample team of `format` that the run plays, the first one: the foe takes the other. */
export function teamOf(format: string): PackedTeam {
  const team = packedTeams().find((each) => each.format === format)
  if (team === undefined) throw new Error(`no sample team of ${format}`)
  return team
}

/** The team of the friend in the battle room: the same one in a single, the format's other one in a
 * double, where the first moves of the near team would flinch and redirect. */
export function foeTeamOf(format: string): PackedTeam {
  const [first, second] = packedTeams().filter((team) => team.format === format)
  const own = !runFormat(format as RunFormat).doubles
  const team = own ? first : second
  if (team === undefined) throw new Error(`no second sample team of ${format}`)
  return team
}

/** The species of the run's team of `format`, in the order of Team Preview. */
export const speciesIn = (format: string): string[] =>
  PRACTICE_TEAMS.find((team) => team.format === format)?.sets.map(({ species }) => species) ?? []

/** The species of each party slot in a single, which the team order gives. */
const SPECIES = speciesIn('gen9ou')

export * from './live-emerald-practice-double.ts'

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

/** A turn's wish: a Tera as soon as one is on offer, then the holder of a Choice item. */
function turnWish(
  { active: [front], side }: Protocol.MoveRequest,
  locked: boolean,
  random: () => number,
): PlayerPick | undefined {
  const moves = front?.moves ?? []
  const places = moves.flatMap((move, at) => (isUsable(move) && staysIn(move) ? [at] : []))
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

/** The wish of a whole battle; a wish that Showdown's request does not allow is left to chance. */
function steered(random: () => number): Wish {
  let locked = false
  return (request) => {
    if (request.requestType !== 'move') return undefined
    locked ||= request.active[0]?.moves.some((move) => !isUsable(move)) === true
    const pick = turnWish(request, locked, random)
    return pick !== undefined && 'choice' in answerTo(request, pick) ? pick : undefined
  }
}

/** The choice Showdown gets for the act's keys, with the request's ID. */
function choiceOf(request: Protocol.Request, { kind, keys }: NearAct): string | undefined {
  if (kind === 'bag' || kind === 'locked') return undefined
  const { slot, gimmick: started } = keys.want
  const gimmick = started ? offerOf(request, 0, []) : undefined
  const team = SPECIES.map((species) => ({ species }))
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

/** The pick of the wanted kind that the request allows, if any: a move without Tera that keeps its
 * user in, or a switch. */
function roomWish(
  request: Protocol.Request,
  want: 'move' | 'switch',
  random: () => number,
): PlayerPick | undefined {
  if (request.requestType !== 'move') return undefined
  const moves = request.active[0]?.moves ?? []
  const places =
    want === 'switch'
      ? benchRows(request)
      : moves.flatMap((move, at) => (isUsable(move) && staysIn(move) ? [at] : []))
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
): RunAct {
  const wish = () => roomWish(request, want, random)
  // A new actor opens no Bag: that comes with its second turn alone.
  const act = new NearActor(SPECIES, random, wish).act(request)
  return { ...act, choice: choiceOf(request, act) }
}

/** The near side's act for each request, by `seed`. */
export function practiceActor(seed: number): (request: Protocol.Request) => RunAct {
  const random = seededRandom(seed)
  const actor = new NearActor(SPECIES, random, steered(random))
  return (request) => {
    const act = actor.act(request)
    return { ...act, choice: choiceOf(request, act) }
  }
}

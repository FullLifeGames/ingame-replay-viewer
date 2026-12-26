// What a whole battle of the run in Showdown's battle room is judged by (#258), both sides picking at
// random until the server's log has a winner: at each menu Showdown's request against its first one,
// and at the end each pick of the game against the log, turn by turn. The browser page
// gives no read of the game's party, so the party is the one the game got: a slot is a member's row
// in the first request (#258, D4). The module's runs compare the game's own parties
// (wasm-live-parties.ts); here a switch by the keys names its slot, and the page stops where the
// member at that row is another. Pure.
import type { Protocol } from '@pkmn/protocol'

import { pickVerdict } from './live-emerald-room-checks.ts'
import { type By, type Made, madeOf, shownIn } from './live-room-log.ts'

/** Whether the player's party holds a Pokémon with Illusion, which the log names by another. */
const hides = ({ side }: Protocol.Request): boolean =>
  side?.pokemon.some(({ baseAbility }) => baseAbility === 'illusion') === true

/** Whose lines show a double's pick at `place`: a switch by its place, a move by the Pokémon's
 * name, since Ally Switch moves it to the other place. With Illusion in the party a name may stand
 * for two, so the place tells them apart. */
export function byOf(request: Protocol.Request, place: number, { kind }: Made): By {
  if (kind === 'switch' || hides(request)) return { side: `p1${place === 0 ? 'a' : 'b'}` }
  return { side: 'p1', name: request.side?.pokemon[place]?.name }
}

const identsOf = (request: Protocol.Request): string[] =>
  (request.side?.pokemon ?? []).map(({ ident }) => ident)

/** What the request of a menu holds that the game's party of `first` does not. */
export function requestFaults(first: Protocol.Request, request: Protocol.Request): string[] {
  const [party, asked] = [identsOf(first), identsOf(request)]
  const unknown = asked.filter((ident) => !party.includes(ident))
  const missing = party.filter((ident) => !asked.includes(ident))
  const twice = asked.filter((ident, at) => asked.indexOf(ident) !== at)
  return [
    ...unknown.map((ident) => `the request holds ${ident}, the game’s party does not`),
    ...missing.map((ident) => `the game’s party holds ${ident}, the request does not`),
    ...twice.map((ident) => `the request holds ${ident} twice`),
  ]
}

/** One place's pick of the game that went to Showdown. */
export interface Booked {
  readonly turn: number
  /** The request's ID, apart for each decision. */
  readonly rqid: number
  readonly place: number
  /** A switch that a faint or a move asked for, apart from the turn's own pick. */
  readonly forced: boolean
  readonly by: string | By
  /** None for a revival, which no switch line shows. */
  readonly made: Made | undefined
  /** The lines of the log before the pick. */
  readonly from: number
  /** For a switch of a Pokémon with Illusion: the species it may show as. */
  readonly shows?: readonly string[]
}

export interface Sent {
  readonly request: Protocol.Request
  readonly turn: number
  /** The choice the page handed out, with its request's ID. */
  readonly choice: string
  readonly from: number
  readonly doubles: boolean
}

/** Whether `word` sends a fainted Pokémon back to the team, as Revival Blessing does. */
function revives(request: Protocol.Request, word: string): boolean {
  const [kind, at] = word.split(' ')
  const member = request.side?.pokemon[Number(at) - 1]
  return kind === 'switch' && member?.condition.endsWith(' fnt') === true
}

/** The species that the member `word` sends in may show as, where it has Illusion. */
function showsAs(request: Protocol.Request, word: string): readonly string[] | undefined {
  const [kind, at] = word.split(' ')
  const members = request.side?.pokemon ?? []
  if (kind !== 'switch' || members[Number(at) - 1]?.baseAbility !== 'illusion') return undefined
  return members.map(({ speciesForme }) => speciesForme)
}

/** The picks that a choice holds, one for each place that does not pass. */
export function bookedOf({ request, turn, choice, from, doubles }: Sent): Booked[] {
  const words = choice.replace(/\|\d+$/, '').split(', ')
  const forced = request.requestType !== 'move'
  return words.flatMap((word, place): Booked[] => {
    if (word === 'pass') return []
    const made = revives(request, word) ? undefined : madeOf(request, word, place)
    const by = doubles && made !== undefined ? byOf(request, place, made) : 'p1'
    const shows = showsAs(request, word)
    const booked = { turn, rqid: request.rqid, place, forced, by, made, from }
    return [shows === undefined ? booked : { ...booked, shows }]
  })
}

/** The last pick of each decision: one that Showdown refused is made again. */
function lastOfEach(booked: readonly Booked[]): Booked[] {
  const by = new Map<string, Booked>()
  for (const each of booked) {
    const { forced, rqid, turn, place } = each
    by.set(`${forced ? `forced ${String(rqid)}` : `turn ${String(turn)}`} ${String(place)}`, each)
  }
  return [...by.values()]
}

/** The last turn that the log came to. */
const turnsOf = (lines: readonly string[]): number =>
  Math.max(0, ...lines.map((line) => Number(/^\|turn\|(\d+)$/.exec(line)?.[1] ?? 0)))

export interface Judged {
  /** Turns of the log without a pick of the game. */
  readonly missing: string[]
  /** Picks that the log does not show as made. */
  readonly faults: string[]
  readonly picks: number
  readonly turns: number
  /** Picks that no line can show, such as that of a Pokémon that fainted first, revivals, and a
   * switch that Illusion disguises. */
  readonly unseen: number
}

/** A move that an ability makes a Pokémon use, as Magic Bounce and Dancer do, is no pick. */
const CALLED = /^\|move\|.*\|\[from\] ?ability: /

/** The verdict on one pick; none for a revival. A Pokémon that shows as another of its party is
 * one that no line can tell. */
function verdictOn(lines: readonly string[], pick: Booked) {
  const { made, shows } = pick
  if (made === undefined) return undefined
  const shown = shownFor(lines, pick)
  const disguised = shown?.kind === 'switch' && shows?.includes(shown.name) === true
  const verdict = pickVerdict(made, shown)
  return disguised && verdict.verdict === 'fault' ? undefined : verdict
}

function shownFor(lines: readonly string[], { forced, from, turn, by }: Booked) {
  return forced ? shownIn(['|turn|0', ...lines.slice(from)], 0, by) : shownIn(lines, turn, by)
}

/** The game's picks against the server's log of the whole battle. */
export function judgeBattle(lines: readonly string[], booked: readonly Booked[]): Judged {
  const picks = lastOfEach(booked)
  const turns = turnsOf(lines)
  const chosen = new Set(picks.filter(({ forced }) => !forced).map(({ turn }) => turn))
  const missing = Array.from({ length: turns }, (_, at) => at + 1)
    .filter((turn) => !chosen.has(turn))
    .map((turn) => `turn ${String(turn)}: no pick of the game`)
  if (turns === 0) missing.push('the log holds no turn')
  const faults: string[] = []
  let unseen = 0
  const own = lines.map((line) => (CALLED.test(line) ? '' : line))
  for (const pick of picks) {
    const verdict = verdictOn(own, pick)
    if (verdict === undefined || verdict.verdict === 'unseen') unseen += 1
    else if (verdict.verdict === 'fault') faults.push(`turn ${String(pick.turn)}: ${verdict.saw}`)
  }
  if (unseen * 2 > picks.length) {
    const many = `${String(unseen)} of the ${String(picks.length)} picks`
    faults.push(`no line can show ${many}, more than half`)
  }
  return { missing, faults, picks: picks.length, turns, unseen }
}

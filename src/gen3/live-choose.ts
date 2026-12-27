// CHOOSE from Showdown's request (#192, D11): the menu the player's request opens in Emerald, with
// the moves in the order of the request's active list, so a move place is the request's move
// index, their PP, the gimmick on offer (#252), whether the mon is trapped, and the list's rows. A
// double's request opens one menu for each place that is asked, the left one first (#251).
import type { Protocol } from '@pkmn/protocol'

import { asksPlace, mayStayEmpty, offerOf, type PlacePick, placesOf } from '../live/answer'
import { asksRevival } from '../live/revival'
import { Gen3Error } from './errors'
import { crystalOf, gimmickKind } from './live-gimmick'
import { requestMoveOf } from './live-move'
import { lastPp, NO_PP_SEEN, type PpSeen } from './live-pp'
import { type ChooseMove, type ChooseOperands, NO_GIMMICK, NO_SLOT } from './stream/choose'
import { CHOOSE, STREAM } from './stream/format'
import { typeOf } from './tables/lookup'

const EMPTY: ChooseMove = { move: 0, pp: 0, maxPp: 0 }

/** A move with no PP in the request and none seen before, as Struggle has, holds one, as the
 * game's list shows a PP for every place. */
const NO_PP = { pp: 1, maxPp: 1 }

type Shown = Protocol.Request.ActivePokemon['moves'][number]

/** The Pokémon a turn's menu asks: its party slot, its first move, and the PP the requests showed
 * before. */
interface Front {
  readonly slot: number
  readonly first: string | undefined
  readonly seen: PpSeen
}

/** The PP of a move the request names without them: the ones last seen, less the one that the lock
 * has used since. A recharge turn uses none. */
function unshownPp(move: number, { slot, seen }: Front, recharge: boolean) {
  const last = lastPp(seen, slot, move)
  if (last === undefined) return NO_PP
  return recharge ? last : { pp: Math.max(last.pp - 1, 0), maxPp: last.maxPp }
}

/** A move place as the list shows it. Recharge is the one entry that names no move: the front's
 * first move stands in, since the player's pick answers `move 1` either way. */
function placeOf(shown: Shown, front: Front): ChooseMove {
  const recharge = shown.id === 'recharge'
  const name = recharge ? front.first : shown.name
  if (name === undefined) throw new Gen3Error('the request holds a move with no name')
  const move = requestMoveOf(name).number
  if ('maxpp' in shown) return { move, pp: shown.pp, maxPp: shown.maxpp }
  return { move, ...unshownPp(move, front, recharge) }
}

/** The six party slots in the follower's order, then the ones it left out. */
const rowsOf = (order: readonly number[]): number[] => {
  const rest = Array.from({ length: STREAM.partySize }, (_, slot) => slot)
  return [...order, ...rest.filter((slot) => !order.includes(slot))]
}

/** Where the menu being built stands: the request, the picks of the places before it, the party
 * slot at each row of the list, and the PP seen. */
interface Asked {
  readonly place: number
  readonly order: readonly number[]
  readonly picks: readonly PlacePick[]
  readonly seen: PpSeen
}

/** The first place from `from` on that `request` asks the player about, or undefined. After a left
 * place that the player's `picks` leave empty, that is the right one (`asksPlace`). */
export function askedPlace(
  request: Protocol.Request,
  from = 0,
  picks: readonly PlacePick[] = [],
): number | undefined {
  for (let place = from; place < placesOf(request); place += 1) {
    if (asksPlace(request, place, picks)) return place
  }
  return undefined
}

/** What CHOOSE says of its place beside the others: the position, the party slot that an earlier
 * switch took, and whether B leads to another place: back to an earlier one's menu, or on to a later
 * one with this place left empty. */
function beside(request: Protocol.Request, { place, order, picks }: Asked) {
  const [row] = picks.flatMap((pick) => (pick.kind === 'switch' ? [pick.slot] : []))
  const taken = row === undefined ? NO_SLOT : (order[row] ?? NO_SLOT)
  const back = (askedPlace(request) ?? place) < place || mayStayEmpty(request, place)
  return { position: place === 0 ? 'near' : 'nearRight', taken, back } as const
}

/** What CHOOSE says of the gimmick of `place`'s menu: the one that the request offers and the
 * earlier places leave, none for a Z-Move whose crystal the expansion lacks. A Gigantamax is said
 * with any of them, and with none while the Pokémon is Dynamaxed, as its menu names the G-Max
 * Move. */
function gimmickOf(request: Protocol.MoveRequest, { place, picks }: Asked) {
  const active = request.active[place]
  // @pkmn/protocol types `canGigantamax` as a boolean and fills in the G-Max Move's name.
  const none = { ...NO_GIMMICK, gigantamax: Boolean(active?.canGigantamax) }
  const gimmick = gimmickKind(offerOf(request, place, picks))
  if (gimmick === 'tera') {
    const tera = active?.canTerastallize ?? ''
    const gimmickValue = typeOf(tera)
    if (gimmickValue === undefined) throw new Gen3Error(`the game has no type ${tera}`)
    return { ...none, gimmick, gimmickValue }
  }
  if (gimmick === 'zMove') {
    const gimmickValue = crystalOf(request.side.pokemon[place]?.item ?? '')
    return gimmickValue === undefined ? none : { ...none, gimmick, gimmickValue }
  }
  return { ...none, gimmick }
}

function turnOf(request: Protocol.MoveRequest, asked: Asked): ChooseOperands {
  const { place, order, seen } = asked
  const active = request.active[place]
  const front = {
    slot: order[place] ?? 0,
    first: request.side.pokemon[place]?.moves[0],
    seen,
  }
  const moves = (active?.moves ?? [])
    .slice(0, CHOOSE.moveCount)
    .map((shown) => placeOf(shown, front))
  return {
    menu: 'turn',
    moves: [...moves, ...Array.from({ length: CHOOSE.moveCount - moves.length }, () => EMPTY)],
    ...gimmickOf(request, asked),
    trapped: active?.trapped === true,
    order: rowsOf(order),
    ...beside(request, asked),
  }
}

function listOf(request: Protocol.SwitchRequest, asked: Asked): ChooseOperands {
  const moves = Array.from({ length: CHOOSE.moveCount }, () => EMPTY)
  const menu = asksRevival(request) ? 'revive' : 'switch'
  const order = rowsOf(asked.order)
  return { menu, moves, ...NO_GIMMICK, trapped: false, order, ...beside(request, asked) }
}

/** What a CHOOSE reads beside the request and the list's order. */
export interface ChooseFrom {
  /** The PP the requests showed before. */
  readonly seen?: PpSeen
  /** The picks of the places before the one asked, the left one first; a place that is not asked
   * holds a pass. */
  readonly picks?: readonly PlacePick[]
}

/**
 * The CHOOSE that `request` opens for the first place past `picks` that it asks about, or undefined
 * when it opens no menu: a wait, Team Preview, a switch request that asks no switch, and a request
 * whose places all have their pick. A request for the Pokémon that Revival Blessing revives opens
 * the list for reviving, which takes a fainted one alone. `order` is the party slot at each row of
 * the list now. A request's `maybeTrapped` leaves the list open: Showdown's refusal of the switch
 * comes back through the page.
 */
export function chooseOf(
  request: Protocol.Request,
  order: readonly number[],
  { seen = NO_PP_SEEN, picks = [] }: ChooseFrom = {},
): ChooseOperands | undefined {
  if (request.requestType !== 'move' && request.requestType !== 'switch') return undefined
  const place = askedPlace(request, picks.length, picks)
  if (place === undefined) return undefined
  const asked = { place, order, picks, seen }
  return request.requestType === 'move' ? turnOf(request, asked) : listOf(request, asked)
}

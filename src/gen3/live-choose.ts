// CHOOSE from Showdown's request (#192, D11): the menu the player's request opens in Emerald, with
// the moves in the order of the request's active list, so a move place is the request's move
// index, their PP, the Tera type on offer, whether the mon is trapped, and the list's rows.
import type { Protocol } from '@pkmn/protocol'

import { asksRevival } from '../live/revival'
import { Gen3Error } from './errors'
import { lastPp, NO_PP_SEEN, type PpSeen } from './live-pp'
import { type ChooseMove, type ChooseOperands, NO_SLOT, NO_TYPE } from './stream/choose'
import { CHOOSE, STREAM } from './stream/format'
import { moveOf, typeOf } from './tables/lookup'

const EMPTY: ChooseMove = { move: 0, pp: 0, maxPp: 0 }

/** A move with no PP in the request and none seen before, as Struggle has, holds one, as the
 * game's list shows a PP for every place. */
const NO_PP = { pp: 1, maxPp: 1 }

/** What a single's CHOOSE says of its place: the left one, with no other place that took a slot or
 * that B could go back to. */
const ALONE = { position: 'near', taken: NO_SLOT, back: false } as const

type Shown = Protocol.Request.ActivePokemon['moves'][number]

/** The front of a request: its team index, and the PP its requests showed before. */
interface Front {
  readonly index: number
  readonly seen: PpSeen
}

/** The PP of a move the request names without them: the ones last seen, less the one that the lock
 * has used since. A recharge turn uses none. */
function unshownPp(move: number, { index, seen }: Front, recharge: boolean) {
  const last = lastPp(seen, index, move)
  if (last === undefined) return NO_PP
  return recharge ? last : { pp: Math.max(last.pp - 1, 0), maxPp: last.maxPp }
}

/** A move place as the list shows it. Recharge is the one entry that names no move: the front's
 * first move stands in, since the player's pick answers `move 1` either way. */
function placeOf(shown: Shown, request: Protocol.MoveRequest, front: Front): ChooseMove {
  const recharge = shown.id === 'recharge'
  const name = recharge ? request.side.pokemon[0]?.moves[0] : shown.name
  if (name === undefined) throw new Gen3Error('the request holds a move with no name')
  const move = moveOf(name).number
  if ('maxpp' in shown) return { move, pp: shown.pp, maxPp: shown.maxpp }
  return { move, ...unshownPp(move, front, recharge) }
}

/** The six party slots in the follower's order, then the ones it left out. */
const rowsOf = (order: readonly number[]): number[] => {
  const rest = Array.from({ length: STREAM.partySize }, (_, slot) => slot)
  return [...order, ...rest.filter((slot) => !order.includes(slot))]
}

function turnOf(
  request: Protocol.MoveRequest,
  order: readonly number[],
  seen: PpSeen,
): ChooseOperands {
  const [front] = request.active
  const places = (front?.moves ?? []).slice(0, CHOOSE.moveCount)
  const index = order[0] ?? 0
  const moves = places.map((shown) => placeOf(shown, request, { index, seen }))
  const tera = front?.canTerastallize
  const teraType = tera === undefined ? NO_TYPE : typeOf(tera)
  if (teraType === undefined) throw new Gen3Error(`the game has no type ${String(tera)}`)
  return {
    menu: 'turn',
    moves: [...moves, ...Array.from({ length: CHOOSE.moveCount - moves.length }, () => EMPTY)],
    teraType,
    trapped: front?.trapped === true,
    order: rowsOf(order),
    ...ALONE,
  }
}

/**
 * The CHOOSE that `request` opens, or undefined when it opens no menu: a wait, Team Preview, a
 * switch request that asks no switch. A request for the Pokémon that Revival Blessing revives
 * opens the list for reviving, which takes a fainted one alone. `order` is the team index at each row
 * of the list now (`followOrder`), and `seen` the PP the requests showed before. A request's
 * `maybeTrapped` leaves the list open: Showdown's refusal of the switch comes back through the
 * page.
 */
export function chooseOf(
  request: Protocol.Request,
  order: readonly number[],
  seen: PpSeen = NO_PP_SEEN,
): ChooseOperands | undefined {
  if (request.requestType === 'move') return turnOf(request, order, seen)
  if (request.requestType !== 'switch' || request.forceSwitch[0] !== true) return undefined
  const moves = Array.from({ length: CHOOSE.moveCount }, () => EMPTY)
  const menu = asksRevival(request) ? 'revive' : 'switch'
  return { menu, moves, teraType: NO_TYPE, trapped: false, order: rowsOf(order), ...ALONE }
}

// The gimmicks of a turn (#252): Mega Evolution, Ultra Burst, a Z-Move, Dynamax and
// Terastallization, what a request of Showdown's offers at a place, and which kinds a side's earlier
// places took.
import type { Protocol } from '@pkmn/protocol'

import type { PlacePick } from './answer.ts'

/** The word that goes out behind a move and its target. */
export type Gimmick = 'mega' | 'ultra' | 'zmove' | 'max' | 'terastallize'

type Shown = Protocol.Request.ActivePokemon

/** How the request offers each kind, in the order a menu takes one where a place has two. */
const OFFERS: readonly (readonly [Gimmick, (shown: Shown) => boolean])[] = [
  ['ultra', (shown) => shown.canUltraBurst === true],
  ['mega', (shown) => shown.canMegaEvo === true],
  ['zmove', (shown) => shown.zMoves !== undefined],
  ['max', (shown) => shown.canDynamax === true],
  ['terastallize', (shown) => shown.canTerastallize !== undefined],
]

/** Every gimmick that the request offers at `place`. */
function offeredAt(request: Protocol.Request, place: number): Gimmick[] {
  const shown = request.requestType === 'move' ? request.active[place] : undefined
  if (!shown) return []
  return OFFERS.filter(([, offers]) => offers(shown)).map(([kind]) => kind)
}

/** Whether the request offers `kind` at `place`. */
export const offers = (request: Protocol.Request, place: number, kind: Gimmick): boolean =>
  offeredAt(request, place).includes(kind)

/** Whether a pick before `place` takes `kind`, which a side uses once a battle. */
export const gimmickTaken = (picks: readonly PlacePick[], place: number, kind: Gimmick): boolean =>
  picks.slice(0, place).some((pick) => pick.kind === 'move' && pick.gimmick === kind)

/** The one gimmick that the menu of `place` may offer beside the picks for the places before it. */
export const offerOf = (
  request: Protocol.Request,
  place: number,
  picks: readonly PlacePick[],
): Gimmick | undefined =>
  offeredAt(request, place).find((kind) => !gimmickTaken(picks, place, kind))

/** The Max Move in `slot` where the pick makes one: it Dynamaxes, or the Pokémon is Dynamaxed, so
 * the request lists Max Moves and offers no Dynamax. */
function maxMoveAt(shown: Shown, slot: number, gimmick: Gimmick | undefined) {
  const runs = gimmick === 'max' || shown.canDynamax !== true
  return runs ? shown.maxMoves?.[slot] : undefined
}

/** The request's word for where the move in `slot` aims, with the gimmick that the pick takes: a
 * Z-Move and a Max Move have targets of their own. */
export function targetKind(shown: Shown, slot: number, gimmick?: Gimmick): string | undefined {
  const own = gimmick === 'zmove' ? shown.zMoves?.[slot] : maxMoveAt(shown, slot, gimmick)
  const move = own ?? shown.moves[slot]
  return move !== undefined && 'target' in move ? move.target : undefined
}

/** Why the request does not take the move in `slot` with the gimmick that the pick takes. A Z-Move
 * needs an entry of its own and passes a disabled move; a Max Move goes by its own `disabled`. */
export function ruledOut(shown: Shown, slot: number, gimmick?: Gimmick) {
  if (gimmick === 'zmove') return shown.zMoves?.[slot] ? undefined : 'gimmick'
  const move = maxMoveAt(shown, slot, gimmick) ?? shown.moves[slot]
  return move !== undefined && 'disabled' in move && move.disabled ? 'disabled' : undefined
}

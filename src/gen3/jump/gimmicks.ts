// The gimmick of a party slot in the jump's model (#217, #240): a Mega Evolution, a Dynamax or a
// Terastallization, whose it is where two Pokémon share the slot, and its end at a faint (#271).
import { type BattlerPosition, sideOf } from '../stream/format'
import { RIGHT_OF } from '../stream/order'
import { type BattleState, placeAt, type PlaceState, slotAt, type Taken } from './battle-state'

/** The other position of the same side. */
export const partnerOf = (at: BattlerPosition): BattlerPosition => {
  const side = sideOf(at)
  return at === side ? RIGHT_OF[side] : side
}

/** The partner that stands at its position with `side`'s party slot: a disguise beside its model. */
export function partnerInSlot(
  { places }: BattleState,
  side: BattlerPosition,
): PlaceState | undefined {
  const partner = places[partnerOf(side)]
  return partner?.slot === places[side]?.slot ? partner : undefined
}

/** Replay_GiveGimmick: the party slot gets it, and the position is noted as the one that took it. */
export function giveGimmick(
  state: BattleState,
  side: BattlerPosition,
  gimmick: Taken | undefined,
): void {
  const place = placeAt(state, side)
  const slot = slotAt(state, side, place.slot)
  if (gimmick === undefined) {
    delete slot.gimmick
    delete place.took
  } else {
    slot.gimmick = place.took = gimmick
  }
}

/**
 * EndGimmickOfFainted: the party slot's gimmick ends, unless the partner that stays on the slot has
 * it.
 */
export function endGimmick(state: BattleState, side: BattlerPosition): void {
  const place = placeAt(state, side)
  const partner = partnerInSlot(state, side)
  const stays = partner !== undefined && partner.left === undefined && partner.hp > 0
  if (place.took === undefined && stays) return
  giveGimmick(state, side, undefined)
  delete slotAt(state, side, place.slot).teraType
}

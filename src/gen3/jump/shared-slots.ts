// The numbers of a position whose party slot may hold others (#160, #218): in a double a disguised
// Zoroark plays by the slot of the Pokémon it copies, and the slot holds the numbers of whichever
// changed last. The entries copy one maximum to every position of a slot, so the catch-up states
// each position's own and then gives the slot its own again.
import { sideOf } from '../stream/format'
import type { Instruction } from '../stream/instructions'
import { RIGHT_OF } from '../stream/order'
import type { BattleState } from './battle-state'
import { partnerInSlot } from './effects'
import { isOut, type Placed, SIDES } from './visits'

/** The position out beside this one of the same party slot, if any. */
const partnerOut = (state: BattleState, { side }: Placed) => {
  const partner = partnerInSlot(state, side)
  return partner?.left === undefined ? partner : undefined
}

const ownMaximum = ({ place, slot }: Placed) => place.maxHp === slot.maxHp

/** Whether two positions share the slot and have a maximum each. */
const apart = (state: BattleState, one: Placed) => {
  const partner = partnerOut(state, one)
  return partner !== undefined && partner.maxHp !== one.place.maxHp
}

/** How much of the slot's numbers are this position's: the one with most writes them last. */
const claim = ({ place, slot }: Placed) =>
  2 * Number(place.maxHp === slot.maxHp) +
  Number(place.hp === slot.hp && place.status === slot.status)

/** MAX_HP with the position's own numbers, for the party slot it holds. */
const maxHpOf = ({ side, place: { slot, maxHp, hp } }: Placed): Instruction => ({
  op: 'maxHp',
  side,
  slot,
  maxHp,
  hp,
})

const statusOf = ({ side, place: { slot, status } }: Placed): Instruction => ({
  op: 'status',
  side,
  slot,
  status,
})

const hpOf = ({ side, place: { hp } }: Placed): Instruction => ({ op: 'hp', side, hp })

/** Each position of a shared slot states its status and HP, after its maximum where they differ. */
const own = (state: BattleState, shared: readonly Placed[]): Instruction[] =>
  shared.flatMap((one) => [...(apart(state, one) ? [maxHpOf(one)] : []), statusOf(one), hpOf(one)])

/**
 * The slot's status again, where the position that wrote the slot's maximum last has another: a
 * STATUS writes the status alone.
 */
const statusBack = (state: BattleState, shared: readonly Placed[]): Instruction[] =>
  SIDES.flatMap((side) => {
    const pair = shared.filter((one) => sideOf(one.side) === side && apart(state, one))
    const holds = ({ place, slot }: Placed) => place.status === slot.status
    const last = pair.at(-1)
    const other = pair.find(holds)
    return last === undefined || holds(last) || other === undefined ? [] : [statusOf(other)]
  })

/**
 * A position with another maximum than its slot's and no partner out, after the Pokémon it shared
 * with left or took a slot of its own. The second MAX_HP names the side's other position, which is
 * not out with the slot, so it gives the party slot its numbers back and shows nothing.
 */
const alone = (state: BattleState, out: readonly Placed[]): Instruction[] =>
  out
    .filter((one) => partnerOut(state, one) === undefined && !ownMaximum(one))
    .flatMap((one) => {
      const { side, place, slot } = one
      const other = side === sideOf(side) ? RIGHT_OF[sideOf(side)] : sideOf(side)
      const { maxHp, hp } = slot
      return [
        maxHpOf(one),
        hpOf(one),
        { op: 'maxHp', side: other, slot: place.slot, maxHp, hp } as const,
      ]
    })

/** What gives each position out its own numbers, and each party slot its own again. */
export function sharedSlots(state: BattleState, placed: readonly Placed[]): Instruction[] {
  const out = placed.filter(isOut)
  const shared = out
    .filter((one) => partnerInSlot(state, one.side) !== undefined)
    .toSorted((a, b) => claim(a) - claim(b))
  return [...own(state, shared), ...statusBack(state, shared), ...alone(state, out)]
}

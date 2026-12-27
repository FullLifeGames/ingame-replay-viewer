// Who enters during the catch-up, and with what (#217). Each position has the visits of the
// benched Pokémon that need the field for the marks their party slot keeps, then the visit that
// stays: the Pokémon of the turn, or the one that left its place empty. That one plays its marks at
// its own place, where it enters anyway: a party slot never stands at two positions for them.
import type { Side } from '../../script/types'
import { type BattlerPosition, SIDE, sideOf } from '../stream/format'
import type { Instruction } from '../stream/instructions'
import {
  type BattleState,
  type Form,
  type OpOf,
  type PlaceState,
  slotAt,
  type SlotState,
} from './battle-state'

export const SIDES = Object.keys(SIDE) as Side[]

/** The far side comes out first, and of each side the right position (order rule 2). */
const ENTRY_ORDER: readonly BattlerPosition[] = ['farRight', 'far', 'nearRight', 'near']

/** A party slot by its side and its number, as `returning` names it. */
export const slotKey = (side: Side, slot: number) => `${side} ${String(slot)}`

/** The party slots that enter the field in `rest`, each as its side and its number. */
export const returning = (rest: readonly Instruction[]): ReadonlySet<string> =>
  new Set(
    rest.flatMap((one) =>
      one.op === 'sendOut' || one.op === 'switchIn' || one.op === 'illusionOff'
        ? [slotKey(sideOf(one.side), one.slot)]
        : [],
    ),
  )

/** What may still come after the catch-up: the party slots that enter again, by `slotKey`, and the
 * sides where a disguise may end. */
export interface Ahead {
  readonly again: ReadonlySet<string>
  readonly ends: ReadonlySet<Side>
}

/** What comes in `rest`, a replay from a TURN on. */
export const aheadIn = (rest: readonly Instruction[]): Ahead => ({
  again: returning(rest),
  ends: new Set(rest.flatMap((one) => (one.op === 'illusionOff' ? [sideOf(one.side)] : []))),
})

/** What may come in a live battle, whose rest nobody knows (#260): everything. */
export const anythingAhead = ({ parties }: Pick<BattleState, 'parties'>): Ahead => ({
  again: new Set(SIDES.flatMap((side) => parties[side].map((_, slot) => slotKey(side, slot)))),
  ends: new Set(SIDES),
})

/** A position that has had a Pokémon, with its party slot. */
export interface Placed {
  readonly side: BattlerPosition
  readonly place: PlaceState
  readonly slot: SlotState
}

export const placedIn = (state: BattleState): Placed[] =>
  ENTRY_ORDER.flatMap((side) => {
    const place = state.places[side]
    return place === undefined ? [] : [{ side, place, slot: slotAt(state, side, place.slot) }]
  })

export const isOut = ({ place }: Placed) => place.left === undefined

/** Whether a position names the party slot, its Pokémon out or gone. */
const names = (placed: readonly Placed[], side: Side, slot: number) =>
  placed.some((one) => sideOf(one.side) === side && one.place.slot === slot)

/** Whether the Pokémon of a party slot stands on the field. */
export const standsOut = (placed: readonly Placed[], side: Side, slot: number) =>
  placed.some((one) => isOut(one) && sideOf(one.side) === side && one.place.slot === slot)

/**
 * Whether the Pokémon that left `place` empty plays its marks there: it enters again, as from a
 * revival, and stands nowhere else. Of two places that it left, the first plays them.
 */
const marksWhereItLeft = (
  { side, place }: Placed,
  placed: readonly Placed[],
  again: ReadonlySet<string>,
) => {
  const party = sideOf(side)
  const first = placed.find((one) => sideOf(one.side) === party && one.place.slot === place.slot)
  return (
    first?.side === side &&
    !standsOut(placed, party, place.slot) &&
    again.has(slotKey(party, place.slot))
  )
}

/** A Pokémon's time at a position: its entry, then what its party slot and its looks play. */
export interface Visit {
  readonly entry: Pick<OpOf<'switchIn'>, 'slot' | 'hp' | 'status'>
  readonly marks: readonly Instruction[]
  /** The party slot that the Pokémon shows as (DISGUISE). */
  readonly disguise?: number | undefined
}

/** How the catch-up shows a form: at once on the Pokémon that stays, not at all on a visit. */
type Show = 'disguise' | 'none'

/**
 * A form by FORM_CHANGE. A Primal Reversion keeps its look, which loads the mark that the health
 * box shows in place of "Lv" (LoadIndicatorSpritesGfx).
 */
const formOp = (
  side: BattlerPosition,
  { species, look }: Form,
  show: Show,
  lasting: boolean,
): Instruction => ({
  op: 'formChange',
  side,
  species,
  look: look === 'primal' ? look : show,
  lasting,
})

/** What a party slot keeps, played while its Pokémon stands at `side`. */
function slotMarks(side: BattlerPosition, slot: SlotState, show: Show): Instruction[] {
  const { lasting, gimmick, species, teraType } = slot
  const marks: Instruction[] = []
  if (lasting !== undefined) marks.push(formOp(side, lasting, show, true))
  if (gimmick === 'mega') marks.push({ op: 'megaEvolve', side, species })
  if (gimmick === 'dynamax') marks.push({ op: 'dynamax', side })
  if (teraType !== undefined) marks.push({ op: 'tera', side, teraType })
  return marks
}

/** The species a Pokémon has once it entered and played the marks of its slot. */
const settledSpecies = ({ gimmick, species, lasting, base }: SlotState) =>
  gimmick === 'mega' ? species : (lasting?.species ?? base)

const isTaken = ({ op }: Instruction) => op === 'tera' || op === 'dynamax'

/**
 * The visits that leave a position as it is at the turn. Where a disguise on the side ends later, a
 * Tera or a Dynamax that the Pokémon there did not take itself goes on an earlier visit: played on
 * the visit that stays, it would count as its own and leave its slot with it (TakeOffDisguise).
 */
function takenApart(place: PlaceState, stays: Visit, ends: boolean): Visit[] {
  if (!ends || place.took !== undefined || !stays.marks.some(isTaken)) return [stays]
  const earlier = { entry: stays.entry, marks: stays.marks.filter(isTaken) }
  return [earlier, { ...stays, marks: stays.marks.filter((one) => !isTaken(one)) }]
}

/**
 * The visit that stays. The Pokémon that left a place empty enters at full HP: at its last HP a
 * near one would start the low-HP beep, which FAINT leaves on.
 */
function lastVisit(one: Placed, placed: readonly Placed[], again: ReadonlySet<string>): Visit {
  const { side, place, slot } = one
  if (!isOut(one)) {
    const marks = marksWhereItLeft(one, placed, again) ? slotMarks(side, slot, 'none') : []
    return { entry: { slot: place.slot, hp: slot.maxHp, status: slot.status }, marks }
  }
  const { species, look = 'change', hp, status } = place
  const marks = slotMarks(side, slot, 'disguise')
  if (species !== settledSpecies(slot)) {
    marks.push(formOp(side, { species, look }, 'disguise', false))
  }
  return { entry: { slot: place.slot, hp, status }, marks, disguise: place.disguise }
}

/** The slots of `side` that no position names and that enter again in the rest of the replay. */
const benched = (
  { parties }: BattleState,
  placed: readonly Placed[],
  side: Side,
  again: ReadonlySet<string>,
) =>
  parties[side].flatMap((slot, index) =>
    slot === null || names(placed, side, index) || !again.has(slotKey(side, index))
      ? []
      : [{ slot, index }],
  )

/** The visits of each position, the one that stays last. A side's benched Pokémon take turns. */
export function visitsOf(
  state: BattleState,
  placed: readonly Placed[],
  { again, ends }: Ahead,
): ReadonlyMap<BattlerPosition, readonly Visit[]> {
  const visits = new Map(placed.map(({ side }) => [side, [] as Visit[]]))
  for (const party of SIDES) {
    const own = placed.map(({ side }) => side).filter((side) => sideOf(side) === party)
    for (const { slot, index } of benched(state, placed, party, again)) {
      const side = own[0]
      if (side === undefined) break
      const marks = slotMarks(side, slot, 'none')
      if (marks.length === 0) continue
      const entry = { slot: index, hp: slot.hp || slot.maxHp, status: slot.status }
      visits.get(side)?.push({ entry, marks })
      own.push(...own.splice(0, 1))
    }
  }
  for (const one of placed) {
    const stays = lastVisit(one, placed, again)
    const ending = isOut(one) && ends.has(sideOf(one.side))
    visits.get(one.side)?.push(...takenApart(one.place, stays, ending))
  }
  return visits
}

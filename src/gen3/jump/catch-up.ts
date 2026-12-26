// The catch-up (#217): the instructions that open a battle in the state of a turn, played out of
// sight before the turn itself. The order of the ops matters to the ROM:
//
// - ITEM comes before the entries: an entry copies the item into the battle, and the Primal
//   Reversion's picture follows the orb.
// - MAX_HP, for the slots whose maximum is no longer the table's, comes before the entries too: an
//   entry copies the maximum and cuts its HP at it.
// - A benched Pokémon's Mega, Tera and lasting form need the field, so it enters for them and goes
//   back (`visits.ts`), unless it never enters again. One that left a place empty and comes back
//   from a revival plays them there before it leaves.
// - Every position has its first Pokémon out before the first FAINT. A faint plays the KO animation
//   of the Pokémon on the other side, which never ends for one that no SEND_OUT has shown.
// - The status of a benched Pokémon comes after the entries, once the ROM knows who is benched.
// - The copy comes after every form, since it reads its target's.
// - The doll comes after everything that draws its Pokémon and so keeps its own colours. In a whole
//   replay a Pokémon that Terastallizes behind its doll leaves the doll white until its next move;
//   that is a fault of the replay, which the jump does not repeat.
// - A charge that hides its user comes last: the ops before it would play on a hidden sprite.
// - Then the catch-up waits, and prints the last line. An entry or a faint is done before its cry
//   is, and a cry of the opening would sound into the turn.
//
// What it leaves out, since nothing shows it: the HP of a benched Pokémon, whose next entry brings
// its own (../live-late.ts writes it for a live battle), and the marks of one that never enters
// again. A copy whose target has left takes its own colours and gender in place of the target's.
import { sideOf } from '../stream/format'
import type { Instruction } from '../stream/instructions'
import { CHARGE_TURN } from '../translate/anim-turn'
import type { BattleState, PlaceState } from './battle-state'
import { MOVES } from './effects'
import { sharedSlots } from './shared-slots'
import {
  type Ahead,
  isOut,
  type Placed,
  placedIn,
  SIDES,
  standsOut,
  type Visit,
  visitsOf,
} from './visits'

const still = (user: Placed['side'], target: Placed['side'], move: number): Instruction => ({
  op: 'move',
  user,
  target,
  move,
  animTurn: CHARGE_TURN,
})

const items = ({ parties }: BattleState): Instruction[] =>
  SIDES.flatMap((side) =>
    parties[side].flatMap((mon, slot) =>
      mon === null || mon.item === 0 ? [] : [{ op: 'item', side, slot, item: mon.item } as const],
    ),
  )

const maxima = ({ parties }: BattleState): Instruction[] =>
  SIDES.flatMap((side) =>
    parties[side].flatMap((mon, slot) =>
      mon === null || mon.maxHp === mon.tableMaxHp
        ? []
        : [{ op: 'maxHp', side, slot, maxHp: mon.maxHp, hp: mon.hp } as const],
    ),
  )

/** The entry of a visit, right behind the DISGUISE of a Pokémon that shows as another. */
const enters = (
  op: 'sendOut' | 'switchIn',
  side: Placed['side'],
  { entry, disguise }: Visit,
): readonly Instruction[] => [
  ...(disguise === undefined ? [] : [{ op: 'disguise', side, slot: disguise } as const]),
  { op, side, ...entry },
]

/** The entries: every position's first one, then the marks and the later visits of each. */
function entries(state: BattleState, placed: readonly Placed[], ahead: Ahead): Instruction[] {
  const visits = [...visitsOf(state, placed, ahead)]
  const first = visits.flatMap(([side, all]) =>
    all.slice(0, 1).flatMap((visit) => enters('sendOut', side, visit)),
  )
  const later = visits.flatMap(([side, all]) =>
    all.flatMap((visit, at): readonly Instruction[] =>
      at === 0
        ? visit.marks
        : [{ op: 'withdraw', side }, ...enters('switchIn', side, visit), ...visit.marks],
    ),
  )
  return [...first, ...later]
}

/**
 * The places that stand empty. The faints come first: they set the HP to 0, and a Pokémon that
 * left with HP would start a KO animation on its freed sprite.
 */
const leaving = (placed: readonly Placed[]): Instruction[] =>
  (['faint', 'withdraw'] as const).flatMap((op) =>
    placed.filter(({ place }) => place.left === op).map(({ side }) => ({ op, side })),
  )

const benchStatuses = ({ parties }: BattleState, placed: readonly Placed[]): Instruction[] =>
  SIDES.flatMap((side) =>
    parties[side].flatMap((mon, slot) =>
      mon === null || mon.status === 'none' || standsOut(placed, side, slot)
        ? []
        : [{ op: 'status', side, slot, status: mon.status } as const],
    ),
  )

const terrain = ({ terrain: now }: BattleState): Instruction[] =>
  now === 'none'
    ? []
    : [
        { op: 'terrain', terrain: now },
        { op: 'anim', side: 'near', anim: 'restoreBg' },
      ]

function abilityAndStages({ side, place }: Placed): Instruction[] {
  const { ability, popUp, stages } = place
  const changed = (Object.keys(stages) as (keyof PlaceState['stages'])[]).flatMap((stat) =>
    stages[stat] ? [{ op: 'stat', side, stat, stages: stages[stat], arrows: 'none' } as const] : [],
  )
  if (ability === undefined) return changed
  return [{ op: 'ability', side, ability, show: popUp }, ...changed]
}

/**
 * A copy by Transform at its target, or, once the target has left or changed, at the user itself in
 * the copied species for the length of the MOVE: Transform reads its target's party species.
 */
const copy =
  (placed: readonly Placed[]) =>
  ({ side, place }: Placed): Instruction[] => {
    const { copy: copied, species } = place
    if (copied === undefined) return []
    const target = placed.find(
      (one) =>
        isOut(one) &&
        sideOf(one.side) === copied.side &&
        one.place.slot === copied.slot &&
        one.slot.species === copied.species,
    )
    if (target !== undefined) return [still(side, target.side, MOVES.transform)]
    const as = (to: number) =>
      ({ op: 'formChange', side, species: to, look: 'none', lasting: false }) as const
    return [as(copied.species), still(side, side, MOVES.transform), as(species)]
  }

/** The doll, which its MOVE raises, and the substitute that VOLATILE sets. */
const substitute = ({ side, place }: Placed): Instruction[] => [
  ...(place.doll ? [still(side, side, MOVES.substitute)] : []),
  ...(place.substitute
    ? [{ op: 'volatile', side, volatile: 'substitute', on: true } as const]
    : []),
]

/** The charge of the user that hid itself, and with Sky Drop its target. */
const hiding = ({ side, place: { hidden } }: Placed): Instruction[] =>
  hidden?.user === side ? [still(side, hidden.target, hidden.move)] : []

/** The frames that let the last cry end, 128 by two waits of B_WAIT_TIME_LONG. */
const SILENCE: readonly Instruction[] = [
  { op: 'pause', wait: 'long', lead: 0 },
  { op: 'pause', wait: 'long', lead: 0 },
]

/** The line that stands in the text box, with no wait after it. */
const lastLine = ({ text }: BattleState): Instruction[] =>
  text === ''
    ? []
    : [
        { op: 'printWait', wait: 'none' },
        { op: 'print', text },
      ]

/** The instructions that set `state`, with what may come `ahead` of it. */
export function catchUp(state: BattleState, ahead: Ahead): Instruction[] {
  const placed = placedIn(state)
  const out = placed.filter(isOut)
  return [
    { op: 'intro' },
    ...items(state),
    ...maxima(state),
    ...(state.weather === 'none' ? [] : [{ op: 'weather', weather: state.weather } as const]),
    ...entries(state, placed, ahead),
    ...leaving(placed),
    ...sharedSlots(state, placed),
    ...benchStatuses(state, placed),
    ...terrain(state),
    ...out.flatMap(abilityAndStages),
    ...out.flatMap(copy(placed)),
    ...out.flatMap(substitute),
    ...out.flatMap(hiding),
    ...SILENCE,
    ...lastLine(state),
  ]
}

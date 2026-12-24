// Spec helpers for the jump to a turn (#217): what a viewer or a later instruction can tell of a
// state, and the comparison of a jump with the whole replay.
import type { Side } from '../../script/types'
import { decodeStream } from '../stream/decode'
import { encodeStream } from '../stream/encode'
import { type BattlerPosition, sideOf } from '../stream/format'
import type { Instruction, Stream } from '../stream/instructions'
import { checkOrder, RIGHT_OF } from '../stream/order'
import { type BattleState, freshState, type PlaceState, type SlotState } from './battle-state'
import { returning, slotKey } from './visits'
import { openAt } from './index'
import { apply, readState } from './state'

/** An empty place shows nothing but itself; an entry sets everything else again. */
function placeShows(place: PlaceState, disguiseEnds: boolean) {
  if (place.left !== undefined) return { slot: place.slot, left: place.left }
  const moved = Object.entries(place.stages).filter(([, sum]) => sum !== 0)
  const shown = { ...place, copy: place.copy?.species, stages: Object.fromEntries(moved) }
  delete shown.look
  // Who took a gimmick shows only when a disguise on that side ends.
  if (!disguiseEnds) delete shown.took
  return shown
}

/** What an entry keeps of a slot's marks. The party's own species counts for a Mega alone. */
const marksOf = ({ lasting, gimmick, teraType, species }: SlotState) => ({
  lasting: lasting?.species,
  gimmick,
  teraType,
  species: gimmick === 'mega' ? species : undefined,
})

/**
 * What the state shows, now or once `rest` plays. Five things are left out, since nothing shows
 * them: the HP of a benched Pokémon, whose next entry brings its own; the form and the gimmick of a
 * benched Pokémon that never enters again; the slot a copy came from; the look that brought a form;
 * who took a gimmick, where no disguise of the side ends.
 */
export function whatShows(
  { parties, places, ...field }: BattleState,
  rest: readonly Instruction[],
) {
  const again = returning(rest)
  const ends = new Set(rest.flatMap((one) => (one.op === 'illusionOff' ? [sideOf(one.side)] : [])))
  const isOut = (side: Side, slot: number) =>
    Object.entries(places).some(
      ([at, place]) =>
        sideOf(at as BattlerPosition) === side && place.slot === slot && place.left === undefined,
    )
  const slotShows = (side: Side) => (slot: SlotState | null, index: number) =>
    slot && {
      base: slot.base,
      maxHp: slot.maxHp,
      item: slot.item,
      status: slot.status,
      ...(isOut(side, index) || again.has(slotKey(side, index)) ? marksOf(slot) : {}),
    }
  return {
    ...field,
    places: Object.fromEntries(
      Object.entries(places).map(([at, place]) => [
        at,
        placeShows(place, ends.has(sideOf(at as BattlerPosition))),
      ]),
    ),
    near: parties.near.map(slotShows('near')),
    far: parties.far.map(slotShows('far')),
  }
}

/** The numbers of the TURNs of `stream`, in their order. */
export const turnsIn = ({ instructions }: Pick<Stream, 'instructions'>): number[] =>
  instructions.flatMap((one) => (one.op === 'turn' ? [one.number] : []))

type Places = BattleState['places']

/** The pairs of positions that hold one party slot, a Pokémon out at both. */
const sharedOut = (places: Places) =>
  (['near', 'far'] as const).flatMap((side) => {
    const [left, right] = [places[side], places[RIGHT_OF[side]]]
    if (left === undefined || right === undefined) return []
    const out = left.left === undefined && right.left === undefined
    return out && left.slot === right.slot ? [side] : []
  })

/**
 * Where a catch-up has one party slot out at two positions, as `op 9: far`. The game has one
 * Pokémon there, so only a side whose two positions name one slot at the turn itself may: a
 * disguise beside its model, or a Pokémon revived into the place beside the one it left.
 */
function sharedDuring(jump: Stream, opening: number, { places }: BattleState): string[] {
  const may = (side: Side) => places[side]?.slot === places[RIGHT_OF[side]]?.slot
  const state = freshState(jump.parties)
  return jump.instructions.slice(0, opening).flatMap((instruction, at) => {
    apply(state, instruction)
    const shared = sharedOut(state.places).filter((side) => !may(side))
    return shared.map((side) => `op ${String(at)}: ${side}`)
  })
}

/** The bytes of the catch-up and its TURN, read back: a jump whose battle ends there. */
const readBack = (jump: Stream, opening: number): Stream =>
  decodeStream(
    encodeStream({
      ...jump,
      instructions: [...jump.instructions.slice(0, opening + 1), { op: 'end', outcome: 'unknown' }],
    }),
  )

/**
 * A jump to `turn` beside the whole replay: what each shows once TURN has played, and whether the
 * jump goes on with the replay's own instructions from TURN on, past the order rules. The
 * catch-up goes through its bytes; the rest is the replay's, whose bytes other specs read. `shared`
 * names where the catch-up has one party slot out twice.
 */
export function compareAt(stream: Stream, turn: number) {
  const { instructions } = stream
  const at = instructions.findIndex((one) => one.op === 'turn' && one.number === turn)
  const rest = instructions.slice(at)
  const { stream: jump, opening } = openAt(stream, turn)
  checkOrder(jump)
  return {
    whole: whatShows(readState(stream, at + 1), rest),
    jump: whatShows(readState(readBack(jump, opening), opening + 1), rest),
    shared: sharedDuring(jump, opening, readState(stream, at)),
    goesOn:
      jump.instructions.length === opening + rest.length &&
      rest.every((one, after) => jump.instructions[opening + after] === one),
  }
}

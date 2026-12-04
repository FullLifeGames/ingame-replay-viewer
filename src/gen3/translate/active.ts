// Which team members are out, and at which position each stands (#160). A single's Pokémon stand
// at the left positions. Illusion can show one team member at both positions of a side, so a
// Pokémon is looked for at the position its event names first.
import type { PlacedRef, PokemonRef, Position, Side } from '../../script/types'
import type { BattlerPosition } from '../stream/format'

const POSITIONS = {
  near: { left: 'near', right: 'nearRight' },
  far: { left: 'far', right: 'farRight' },
} as const satisfies Record<Side, Record<Position, BattlerPosition>>

const SIDES: readonly Side[] = ['near', 'far']
const LEFT_FIRST: readonly Position[] = ['left', 'right']

/** The position `ref` names; a Pokémon without one counts for its side's left position. */
export const namedPosition = ({ side, position = 'left' }: PlacedRef): BattlerPosition =>
  POSITIONS[side][position]

export class Active {
  private readonly members = new Map<BattlerPosition, number>()

  enter(ref: PlacedRef): void {
    this.members.set(namedPosition(ref), ref.index)
  }

  leave(position: BattlerPosition): void {
    this.members.delete(position)
  }

  /** `a` and `b`, which both are out, change places. */
  swap(a: PlacedRef, b: PlacedRef): void {
    this.members.set(namedPosition(a), b.index)
    this.members.set(namedPosition(b), a.index)
  }

  /** Where `ref` stands now, or undefined off the field. */
  find(ref: PlacedRef): BattlerPosition | undefined {
    const positions = LEFT_FIRST.map((position) => POSITIONS[ref.side][position])
    return [namedPosition(ref), ...positions].find((at) => this.members.get(at) === ref.index)
  }

  /** The Pokémon out on `side`, the left one first. */
  on(side: Side): PlacedRef[] {
    return LEFT_FIRST.flatMap((position) => {
      const index = this.members.get(POSITIONS[side][position])
      return index === undefined ? [] : [{ side, index, position }]
    })
  }

  /** The Pokémon out across from `who`, the left one first, if one is. */
  across({ side }: PokemonRef): PlacedRef | undefined {
    return this.on(side === 'near' ? 'far' : 'near')[0]
  }

  /** Whether `ref` stands at both positions of its side: a disguise beside the one it copies. */
  isTwice({ side, index }: PokemonRef): boolean {
    return this.on(side).filter((one) => one.index === index).length > 1
  }

  /** Where an animation of the whole field plays: at the first Pokémon out, the near side's first. */
  fieldPosition(): BattlerPosition {
    const [first] = SIDES.flatMap((side) => this.on(side))
    return first === undefined ? 'near' : namedPosition(first)
  }
}

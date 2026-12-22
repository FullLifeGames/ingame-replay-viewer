// The HP numbers the ROM holds while the translation writes the stream (#218): each party slot's
// and each position's maximum and HP, kept by the rules the jump reads a stream with
// (`jump/effects.ts`). Where a log carries real HP, `max-hp.ts` asks here whether a line changes a
// maximum.
import { exactSides, firstMaxHp } from '../../script/exact-hp'
import type { BattleScript } from '../../script/events'
import { HP_SCALE } from '../../script/hp-scale'
import type { PokemonRef, Side } from '../../script/types'
import { type BattleState, freshState, type PlaceState, slotAt } from '../jump/battle-state'
import { applyHp } from '../jump/state'
import { type BattlerPosition, sideOf } from '../stream/format'
import type { Instruction } from '../stream/instructions'
import { RIGHT_OF } from '../stream/order'
import { speciesOf } from '../tables/lookup'

/** A maximum HP and the HP left of it. */
interface Numbers {
  readonly maxHp: number
  readonly hp: number
}

/** A Pokémon out, by its position and party slot, with its own numbers. */
type Astray = Numbers & { readonly side: BattlerPosition; readonly slot: number }

export class HeldHp {
  /** Which sides play on the log's real HP; a live battle's start fixes its scale itself. */
  readonly exact: Readonly<Record<Side, boolean>>
  private readonly state: BattleState
  /** The maximum of before its Dynamax, by the Pokémon as it stands. */
  private readonly usual = new WeakMap<PlaceState, number>()

  constructor(script: BattleScript, live: boolean) {
    this.exact = live ? { near: false, far: false } : exactSides(script)
    const first = firstMaxHp(script)
    const party = (side: Side) =>
      script.teams[side].map(({ species }, index) => ({
        species: speciesOf(species).number,
        maxHp: (this.exact[side] ? first[side].get(index) : undefined) ?? HP_SCALE,
      }))
    this.state = freshState({ near: party('near'), far: party('far') })
  }

  /** The maximum HP of the party table. */
  tableMaxHp({ side, index }: PokemonRef): number {
    return slotAt(this.state, side, index).tableMaxHp
  }

  /** Follows an instruction the translation writes. */
  play(instruction: Instruction): void {
    // ILLUSION_OFF puts the real Pokémon at the disguise's position, on the same battle mon.
    const off = instruction.op === 'illusionOff' ? this.usualAt(instruction.side) : undefined
    applyHp(this.state, instruction)
    if (instruction.op !== 'illusionOff' || off === undefined) return
    const place = this.state.places[instruction.side]
    if (place !== undefined) this.usual.set(place, off)
  }

  /** What `position` holds of party slot `slot`: the battle's numbers while it stands there. */
  numbersAt(position: BattlerPosition, slot: number): Numbers {
    const place = this.state.places[position]
    const stands = place?.slot === slot && place.left === undefined
    return stands ? place : slotAt(this.state, position, slot)
  }

  /** A Dynamax starts at `position`: the maximum it has now is the usual one. */
  keepUsual(position: BattlerPosition): void {
    const place = this.state.places[position]
    if (place !== undefined) this.usual.set(place, place.maxHp)
  }

  /** The maximum that a Dynamax at `position` started from. */
  usualAt(position: BattlerPosition): number | undefined {
    const place = this.state.places[position]
    return place && this.usual.get(place)
  }

  /**
   * The Pokémon beside `position` whose party slot holds other numbers than its own on a side
   * with real HP, after the one it shared the slot with left or took a slot of its own.
   */
  astrayBeside(position: BattlerPosition): Astray | undefined {
    const team = sideOf(position)
    const side = position === team ? RIGHT_OF[team] : team
    const place = this.state.places[side]
    if (!this.exact[team] || place === undefined || place.left !== undefined) return undefined
    const { slot, maxHp, hp } = place
    const held = slotAt(this.state, side, slot)
    return held.maxHp === maxHp && held.hp === hp ? undefined : { side, slot, maxHp, hp }
  }
}

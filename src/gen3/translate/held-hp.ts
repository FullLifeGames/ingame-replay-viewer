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
import type { BattlerPosition } from '../stream/format'
import type { Instruction } from '../stream/instructions'
import { speciesOf } from '../tables/lookup'

/** A maximum HP and the HP left of it. */
interface Numbers {
  readonly maxHp: number
  readonly hp: number
}

/** How a translation differs for a live battle (#192). */
export interface TranslateOptions {
  /**
   * The maximum HP of each near team member at the start, by team index: the near side's HP then
   * plays on it, and on each new one the log brings (#258), and the foe's on `HP_SCALE`, as in
   * Black 2 (#177).
   */
  readonly nearMaxHp?: readonly number[]
  /** The battle goes on: a log with no result ends the translation where it is, with no END. */
  readonly live?: boolean
  /** The near entries that Illusion disguises, by their log line: the team index of the member that
   * each shows as (#258). */
  readonly poses?: ReadonlyMap<number, number>
}

/** The first maximum that a replay's log gives each member of its `exact` sides, by team index. */
function firstMaxima(script: BattleScript, exact: Readonly<Record<Side, boolean>>) {
  const first = firstMaxHp(script)
  const of = (side: Side) =>
    script.teams[side].map((_, index) => (exact[side] ? first[side].get(index) : undefined))
  return { near: of('near'), far: of('far') }
}

export class HeldHp {
  /** Which sides play on the log's real HP. In a live battle that is the near side alone, on the
   * maxima its first request gave: the log has the foe's as percentages. */
  readonly exact: Readonly<Record<Side, boolean>>
  private readonly state: BattleState
  /** The maximum of before its Dynamax, by the Pokémon as it stands. */
  private readonly usual = new WeakMap<PlaceState, number>()

  constructor(script: BattleScript, { live, nearMaxHp }: TranslateOptions) {
    const started = live === true || nearMaxHp !== undefined
    this.exact = started ? { near: nearMaxHp !== undefined, far: false } : exactSides(script)
    const first = started ? { near: nearMaxHp ?? [], far: [] } : firstMaxima(script, this.exact)
    const party = (side: Side) =>
      script.teams[side].map(({ species }, index) => ({
        species: speciesOf(species).number,
        maxHp: first[side][index] ?? HP_SCALE,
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
}

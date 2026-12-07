// The values SC_OP_SET_CONDITION carries for the conditions that Perish Song and Mean Look add
// (#162), from pokebw2 at its pin: Perish Song's from its move data, which
// BtlCalc_MakeMoveCondition turns into a condition of turns (at the most turns, as sleep's and
// confusion's in gen5-bw2-effects.ts), and Mean Look's, which HandlerSpiderWeb builds with
// BtlCalc_MakePokeCondition from the trapper's mon ID: the type's value plus the mon ID in the
// turns of `common`. The errors name the function or the data and the shape the reader expected,
// never a number of pokebw2.
import type { EffectNumbers } from '../src/gen5/bw2-flow-numbers.ts'
import { bw2Error } from './gen5-bw2-error.ts'
import { conditionOf, conditionType } from './gen5-bw2-effects.ts'
import { bodyText } from './gen5-bw2-flow.ts'

/** The files the reader parses beside three the generator reads already, by role. */
export const MOVE_CONDITION_SOURCES = {
  perishSongData: 'res/moves/perish_song/data.json',
}

/** The texts of MOVE_CONDITION_SOURCES by role, with the condition header (`pokeparamH`),
 * btl_calc.c (`calcC`) and the move handlers (`movesC`) under the generator's roles. */
export type MoveConditionInput = Record<
  keyof typeof MOVE_CONDITION_SOURCES | 'pokeparamH' | 'calcC' | 'movesC',
  string
>

/** What a move's data says of the condition it inflicts. */
interface Inflicts {
  readonly condition?: unknown
  readonly duration?: unknown
  readonly max_turns?: unknown
}

/** Perish Song's condition at its most turns; throws where its data inflicts another condition or
 * one that lasts no number of turns. */
function perishSong(input: MoveConditionInput): number {
  const data = JSON.parse(input.perishSongData) as { inflicts?: Inflicts }
  const { condition, duration, max_turns: turns } = data.inflicts ?? {}
  if (condition !== 'CONDITION_PERISH_SONG') {
    throw bw2Error("Perish Song's data: no CONDITION_PERISH_SONG")
  }
  const type = conditionType(input.pokeparamH)('TURNS')
  if (duration !== type || typeof turns !== 'number') {
    throw bw2Error("Perish Song's data: its condition lasts no number of turns")
  }
  return conditionOf(input.pokeparamH)(type, turns, "Perish Song's turns")
}

const MAKER = 'BtlCalc_MakePokeCondition'

/** Mean Look's value as base + perMon × the trapper's mon ID: HandlerSpiderWeb's value comes from
 * BtlCalc_MakePokeCondition, which sets the type and puts the mon ID in the turns of `common`. */
function trapper(input: MoveConditionInput): { base: number; perMon: number } {
  if (!bodyText(input.movesC, 'HandlerSpiderWeb').includes(`value = ${MAKER}(monId);`)) {
    throw bw2Error(`HandlerSpiderWeb: no value ${MAKER}(monId)`)
  }
  const body = bodyText(input.calcC, MAKER)
  const type = /\bcondition\.common\.type = BTL_CONDITION_TYPE_(\w+);/.exec(body)?.[1]
  if (type === undefined || !body.includes('condition.common.turns = monId;')) {
    throw bw2Error(`${MAKER}: no type and mon ID in common`)
  }
  const value = conditionType(input.pokeparamH)(type)
  const condition = conditionOf(input.pokeparamH)
  const base = condition(value, 0, "Mean Look's trapper")
  return { base, perMon: condition(value, 1, "Mean Look's trapper") - base }
}

/** The values of the conditions that Perish Song and Mean Look add. */
export const moveConditions = (input: MoveConditionInput): EffectNumbers['moveConditions'] => ({
  perishSong: perishSong(input),
  trapper: trapper(input),
})

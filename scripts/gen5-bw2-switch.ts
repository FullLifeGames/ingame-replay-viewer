// The numbers of a switch that a move makes (#142), from the move handlers of pokebw2 at its pin:
// HandlerUturn's effect at the user after U-turn's and Volt Switch's switch, HandlerCircleThrow's
// effect for Dragon Tail's and Circle Throw's drag, and the condition flag HandlerBatonPass sets
// before Baton Pass's switch. Each handler picks its effect by one ternary on one of its moves;
// the other move is the one sMoveEventAddTable gives the same handler, so the reader names both
// by their constants and throws when the handler serves another count of moves. pokebw2 has no
// name for these literals, so the reader takes each by shape and throws on any other. The errors
// name the function, the role and the shape the reader expected, never the C they met, so they
// show no number of pokebw2.
import type { SwitchNumbers } from '../src/gen5/bw2-flow-numbers.ts'
import { defineValue, literal, stripComments } from './gen5-bw2-c.ts'
import { oneLiteral } from './gen5-bw2-effects.ts'
import { bw2Error } from './gen5-bw2-error.ts'
import { bodyText, literalOf } from './gen5-bw2-flow.ts'

/** The texts the reader parses: the move handlers (`movesC`) and btl_pospoke.h (`posH`), under the
 * generator's roles. */
export interface SwitchInput {
  movesC: string
  posH: string
}

const MOVE_TABLE = 'sMoveEventAddTable'

/** The entries `{ first, second }` of the array `name` in `code`, or none without the array. */
function pairsOf(code: string, name: string): [string, string][] | undefined {
  const table = new RegExp(`\\b${name}\\[\\]\\s*=\\s*\\{([^;]*)\\};`).exec(code)
  if (table === null) return undefined
  return [...(table[1] ?? '').matchAll(/\{\s*(\w+)\s*,\s*(\w+)\s*\}/g)].map(
    ([, first = '', second = '']) => [first, second],
  )
}

const ADDER = /\*(\w+)\(u32 \*priority\)\s*\{\s*\*priority = [^;]+;\s*return (\w+);\s*\}/g

/** The moves of sMoveEventAddTable whose adder returns a handler table that holds `handler`. */
function movesServed(code: string, handler: string): string[] {
  const tables = [...code.matchAll(/\bBattleEventHandlerEntry\s+(\w+)\[\]\s*=/g)]
    .map(([, table = '']) => table)
    .filter((table) => pairsOf(code, table)?.some(([, held]) => held === handler) === true)
  const adders = [...code.matchAll(ADDER)]
    .filter(([, , table = '']) => tables.includes(table))
    .map(([, adder = '']) => adder)
  const moves = pairsOf(code, MOVE_TABLE)
  if (moves === undefined) throw bw2Error(`no table ${MOVE_TABLE}[] = { ... } in the source`)
  return moves.filter(([, adder]) => adders.includes(adder)).map(([move]) => move)
}

const BY_MOVE =
  /\b\w+->effect = BattleEventItem_GetSubID\(item\) == (MOVE_\w+) \? ([^:;]+) : ([^;]+);/g

/** The effects `handler` picks by its ternary on one move, by the constants of both moves it
 * serves. */
function effectsByMove(movesC: string, handler: string): Record<string, number> {
  const code = stripComments(movesC)
  const picks = [...bodyText(code, handler).matchAll(BY_MOVE)]
  if (picks.length !== 1) {
    throw bw2Error(`${handler}: no one effect by BattleEventItem_GetSubID(item) == MOVE_* ? … : …`)
  }
  const [, named = '', when = '', otherwise = ''] = picks[0] ?? []
  const served = movesServed(code, handler)
  if (served.length !== 2) throw bw2Error(`${handler} serves not two moves of ${MOVE_TABLE}`)
  const other = served.find((move) => move !== named)
  if (other === undefined || !served.includes(named)) {
    throw bw2Error(`${handler}'s effect names ${named}, no move it serves`)
  }
  return {
    [named]: literalOf(when, handler, 'effect'),
    [other]: literalOf(otherwise, handler, 'effect'),
  }
}

const UTURN = 'HandlerUturn'

/** U-turn's and Volt Switch's effects at the user's position after the switch (HandlerUturn's
 * BTL_HANDLER_EFFECT_AT_POS), whose second position must be BTL_POS_NONE. */
export function selfSwitchEffects(movesC: string, posH: string): Record<string, number> {
  const seconds = [...bodyText(movesC, UTURN).matchAll(/->pos2 = ([^;]+);/g)]
  if (seconds.length !== 1) {
    throw bw2Error(`${UTURN} sets the second position (->pos2 = …;) not exactly once`)
  }
  const second = seconds[0]?.[1]?.trim() ?? ''
  if (second !== 'BTL_POS_NONE' && literal(second) !== defineValue(posH, 'BTL_POS_NONE')) {
    throw bw2Error(`${UTURN}: the effect names a second position`)
  }
  return effectsByMove(movesC, UTURN)
}

/** Dragon Tail's and Circle Throw's effects as they drag (HandlerCircleThrow's
 * BTL_HANDLER_FORCE_SWITCH). */
export const dragEffects = (movesC: string): Record<string, number> =>
  effectsByMove(movesC, 'HandlerCircleThrow')

/** The condition flag HandlerBatonPass sets on the user before its switch
 * (BTL_HANDLER_SET_CONTINUE_FLAG). */
export const batonPassFlag = (movesC: string): number =>
  oneLiteral(movesC, 'HandlerBatonPass', /\bflag->flag = ([^;]+);/g, 'flag')

/** The three, under the flow's key. */
export const switchNumbers = (input: SwitchInput): SwitchNumbers => ({
  selfSwitchEffects: selfSwitchEffects(input.movesC, input.posH),
  dragEffects: dragEffects(input.movesC),
  batonPassFlag: batonPassFlag(input.movesC),
})

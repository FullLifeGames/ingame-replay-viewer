// The numbers of a switch that a move makes (#142), from the move handlers of pokebw2 at its pin:
// HandlerUturn's effect at the user after U-turn's and Volt Switch's switch, HandlerCircleThrow's
// effect for Dragon Tail's and Circle Throw's drag, and the condition flag HandlerBatonPass sets
// before Baton Pass's switch. Each handler picks its effect by one ternary on one of its moves;
// the other move is the one sMoveEventAddTable gives the same handler, so the reader names both
// by their constants and throws when the handler serves another count of moves. pokebw2 has no
// name for these literals, so the reader takes each by shape and throws on any other. The errors
// name the function, the role and the shape the reader expected, never the C they met, so they
// show no number of pokebw2.
import { RED_CARD_DRAG } from '../src/gen5/backend/switches.ts'
import type { SwitchNumbers } from '../src/gen5/bw2-flow-numbers.ts'
import { defineValue, literal, stripComments } from './gen5-bw2-c.ts'
import { oneLiteral } from './gen5-bw2-effects.ts'
import { bw2Error } from './gen5-bw2-error.ts'
import { bodyText, literalOf } from './gen5-bw2-flow.ts'
import { MOVE_TABLE, servedBy } from './gen5-bw2-handler-moves.ts'

/** The texts the reader parses: the item and the move handlers (`itemsC`, `movesC`) and
 * btl_pospoke.h (`posH`), under the generator's roles. */
export interface SwitchInput {
  itemsC: string
  movesC: string
  posH: string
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
  const served = servedBy(code, MOVE_TABLE, handler)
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

/** Throws unless HandlerRedCard drags with the effect of the move the backend plays it by (#159). */
function checkRedCard(itemsC: string, effects: Record<string, number>): void {
  const effect = oneLiteral(itemsC, 'HandlerRedCard', /->effect = ([^;]+);/g, 'effect')
  if (effect !== effects[RED_CARD_DRAG]) {
    throw bw2Error(`HandlerRedCard's effect is not the drag effect of ${RED_CARD_DRAG}`)
  }
}

/** The three, under the flow's key, with Red Card's drag held to Dragon Tail's. */
export function switchNumbers(input: SwitchInput): SwitchNumbers {
  const drags = dragEffects(input.movesC)
  checkRedCard(input.itemsC, drags)
  return {
    selfSwitchEffects: selfSwitchEffects(input.movesC, input.posH),
    dragEffects: drags,
    batonPassFlag: batonPassFlag(input.movesC),
  }
}

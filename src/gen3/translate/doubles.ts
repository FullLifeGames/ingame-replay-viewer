// The events of the lines that only a double logs (#160).
import { mechanicGap } from '../fallbacks'
import { switchedPlaces } from '../text/phrases-turn'
import { namedPosition } from './active'
import type { Context, EventOf } from './context'

/**
 * Ally Switch: the MOVE before it changes the two battlers' places in the game
 * (`AnimTask_AllySwitchDataSwap`, src/battle_anim_effects_1.c), so the ops after it name the new
 * ones, and the line says it (`BattleScript_EffectAllySwitch`).
 */
export function swap({ who, ally, line }: EventOf<'swap'>, ctx: Context): void {
  ctx.active.swap(who, ally)
  ctx.held.swap(namedPosition(who), namedPosition(ally))
  ctx.print(line, switchedPlaces(ctx.mon(who), ctx.mon(ally)))
}

/** A Pledge move that waits for the ally's, and the two that combine: listed until they play. */
export function waiting({ line }: EventOf<'waiting'>, ctx: Context): void {
  ctx.note(line, mechanicGap('a Pledge move', 'pledgeWaits'))
}

export function combine({ line }: EventOf<'combine'>, ctx: Context): void {
  ctx.note(line, mechanicGap('a Pledge move', 'pledgeCombines'))
}

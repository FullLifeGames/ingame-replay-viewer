// Synchronize from Gen 5 on (#224). The log names the ability on a line of its own, and the status
// that it gives back has no cause. The expansion opens the pop-up and sets the status inside it
// (`BattleScript_SynchronizeActivates`); where the status cannot be set, the pop-up shows alone
// (`SYNCH_STATE_SHOW_ABILITY_POPUP`, src/battle_script_commands.c). Up to Gen 4 the status line
// names the ability, and `abilities.ts` puts the pop-up around it.
import type { ScriptEvent } from '../../script/events'
import { isActivation, isBareFailure, isGivenBack, stillMoveTarget } from '../../script/synchronize'
import { hidePopUp, showPopUp } from './abilities'
import type { Context, EventOf } from './context'
import { status } from './status'

/**
 * Synchronize's activation: its pop-up, around the status that the log puts next, if there is one.
 * The expansion says nothing where the Pokémon that Synchronize answers has another status, so the
 * bare failure plays nothing; any other refusal keeps its own line, after the pop-up.
 */
export function synchronizes(event: EventOf<'effectActivate'>, ctx: Context): boolean {
  if (!isActivation(event)) return false
  const up = showPopUp(ctx, event, event.who, event.effect.name)
  const next = ctx.near(1)
  if (isGivenBack(event, next)) {
    status(next, ctx)
    ctx.playedWhole.add(next)
  }
  if (next !== undefined && isBareFailure(event, next)) ctx.playedWhole.add(next)
  if (up !== undefined) hidePopUp(ctx, up)
  return true
}

/**
 * The move as the game showed it, among its `events`: before Synchronize's bare failure Showdown
 * marks the move's line `[still]`, and the move plays at the Pokémon it was used on.
 */
export function asShown(move: EventOf<'move'>, events: readonly ScriptEvent[]): EventOf<'move'> {
  const { still, ...shown } = move
  const target = stillMoveTarget(move, events)
  return still === undefined || target === undefined ? move : { ...shown, target }
}

// Synchronize from Gen 5 on (#224). The log names the ability on a line of its own, and the status
// that it gives back has no cause. The expansion opens the pop-up and sets the status inside it
// (`BattleScript_SynchronizeActivates`); where the status cannot be set, the pop-up shows alone
// (`SYNCH_STATE_SHOW_ABILITY_POPUP`, src/battle_script_commands.c). Up to Gen 4 the status line
// names the ability, and `abilities.ts` puts the pop-up around it.
import { toID } from '@pkmn/dex'

import type { ScriptEvent } from '../../script/events'
import { hidePopUp, showPopUp } from './abilities'
import { type Context, type EventOf, sameMon } from './context'
import { status } from './status'

const SYNCHRONIZE = 'synchronize'

const isActivation = (event: ScriptEvent | undefined): event is EventOf<'effectActivate'> =>
  event?.kind === 'effectActivate' &&
  event.effect.kind === 'ability' &&
  toID(event.effect.name) === SYNCHRONIZE

/**
 * Whether `next` is Showdown's bare failure of the status that `activation` gives back: the source
 * has another status. It names the holder and no effect.
 */
const isBareFailure = (
  activation: EventOf<'effectActivate'>,
  next: ScriptEvent | undefined,
): next is EventOf<'fail'> =>
  next?.kind === 'fail' &&
  next.effect === undefined &&
  activation.who !== undefined &&
  sameMon(next.who, activation.who)

/**
 * Synchronize's activation: its pop-up, around the status that the log puts next, if there is one.
 * The expansion says nothing over a source with another status, so the bare failure plays nothing;
 * any other refusal keeps its own line, after the pop-up.
 */
export function synchronizes(event: EventOf<'effectActivate'>, ctx: Context): boolean {
  const { who, effect } = event
  if (!isActivation(event) || who === undefined) return false
  const up = showPopUp(ctx, event, who, effect.name)
  const next = ctx.near(1)
  if (next?.kind === 'status' && next.cause === undefined) {
    status(next, ctx)
    ctx.playedWhole.add(next)
  }
  if (isBareFailure(event, next)) ctx.playedWhole.add(next)
  if (up !== undefined) hidePopUp(ctx, up)
  return true
}

/**
 * The move as the game showed it, among its `events`. Before Synchronize's bare failure Showdown
 * marks the move's line `[still]` and drops its target, although the move had run by then: it was
 * at Synchronize's holder.
 */
export function asShown(move: EventOf<'move'>, events: readonly ScriptEvent[]): EventOf<'move'> {
  const activation = events.find(
    (event, at): event is EventOf<'effectActivate'> =>
      isActivation(event) && isBareFailure(event, events[at + 1]),
  )
  const { still, ...shown } = move
  if (still === undefined || activation?.who === undefined) return move
  return { ...shown, target: activation.who }
}

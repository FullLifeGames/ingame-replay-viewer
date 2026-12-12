// Protean and Libero (#88, #197). The game runs the ability before the move's animation
// (`CANCELER_PROTEAN` comes before `CANCELER_MOVE_ANIMATION`, `src/battle_move_resolution.c`):
// the ability's pop-up, "transformed into the X type!", the pop-up down, then the move. The log
// puts the change after the move line. It plays before a miss, a still move and a move that did
// nothing too, since the canceler runs before all of them.
import { toID } from '@pkmn/dex'

import type { ScriptEvent } from '../../script/events'
import { inCausePopUp } from './abilities'
import { type Context, type EventOf, sameMon } from './context'
import { effectStart } from './effects'
import { PROTEAN_ABILITIES } from './pop-up-wait'

const TYPE_CHANGE = 'typechange'
const ABILITIES: ReadonlySet<string> = new Set(PROTEAN_ABILITIES)

/** Whether `event` is the type change that Protean or Libero make on `user`. */
const isChange = (
  event: ScriptEvent | undefined,
  user: EventOf<'move'>['user'],
): event is EventOf<'effectStart'> =>
  event?.kind === 'effectStart' &&
  toID(event.effect.name) === TYPE_CHANGE &&
  event.cause?.kind === 'ability' &&
  ABILITIES.has(toID(event.cause.name)) &&
  sameMon(event.who, user)

/**
 * Plays the change that follows the move's line at `offset` events on, if it is a Protean or Libero
 * change of the move's user; the translation then skips that event.
 */
export function proteanBeforeMove(event: EventOf<'move'>, offset: number, ctx: Context): void {
  const change = ctx.near(offset)
  if (!isChange(change, event.user)) return
  inCausePopUp(change, ctx, () => {
    effectStart(change, ctx)
  })
  ctx.playedAhead.add(change)
  ctx.playedWhole.add(change)
}

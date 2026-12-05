// A future attack's hit (Future Sight, Doom Desire), two turns after its move. After its line the
// game plays the animation of the battler at the position the attack was used from
// (`HandleEndTurnFutureSight`, src/battle_end_turn.c; `BattleScript_MonTookFutureAttack`), whoever
// stands there now. The damage after it plays the hit.
import { toID } from '@pkmn/dex'

import type { ScriptEvent } from '../../script/events'
import type { PlacedRef } from '../../script/types'
import { mechanicGap } from '../fallbacks'
import { namedPosition } from './active'
import { HIT_TURN } from './anim-turn'
import type { Context, EventOf } from './context'
import { playMove } from './moves'

type EndEvent = EventOf<'effectEnd'>

/** Whether `event` is the move whose hit `end` brings: at the same position, from the other side. */
const startsHit = (event: ScriptEvent, { who, effect }: EndEvent): event is EventOf<'move'> =>
  event.kind === 'move' &&
  toID(event.move) === toID(effect.name) &&
  event.user.side !== who.side &&
  event.target !== undefined &&
  namedPosition(event.target) === namedPosition(who)

/** The Pokémon out where the attack was used, or else the one left out on that side. */
function userOf(end: EndEvent, ctx: Context): PlacedRef | undefined {
  const foes = ctx.active.on(end.who.side === 'near' ? 'far' : 'near')
  const before = ctx.script.events.slice(0, ctx.at)
  const move = before.findLast((event) => startsHit(event, end))
  const at = move && namedPosition(move.user)
  return foes.find((foe) => namedPosition(foe) === at) ?? foes[0]
}

/**
 * The animation of the hit. While no Pokémon is out on the user's side, the game still plays it
 * from the empty position, before the replacement comes in; the stream has no MOVE without a user,
 * so the hit plays none and notes it.
 */
export function futureHit(end: EndEvent, ctx: Context): void {
  const { who, effect, line } = end
  const user = userOf(end, ctx)
  ctx.mover = user
  if (user === undefined) {
    ctx.note(line, mechanicGap(effect.name, 'hitting from a side with no Pokémon out'))
    return
  }
  playMove({ line, user, move: effect.name }, who, HIT_TURN, ctx)
}

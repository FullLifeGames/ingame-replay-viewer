// Gravity grounds every Pokémon in the air (BattleScript_MoveEffectGravity): each one gets
// STRINGID_GRAVITYGROUNDING, and move end then shows it if a charge hid it
// (`MoveEndTargetVisible`). The simulator logs `-activate|X|move: Gravity` for a Fly or Bounce
// user, the user of a Sky Drop, and a Pokémon that Magnet Rise or Telekinesis holds up; the
// target of a Sky Drop gets `-end|X|Sky Drop|[interrupt]` just before its user's activation.
// The stream keeps the log's order, which the game's battler order changes only in a double where
// a far-left user lifts the near-right Pokémon. A Sky Drop that ends that way after its hit turn
// failed or its user fainted says nothing: move end or the faint has shown its target already.
import { toID } from '@pkmn/dex'

import { gravityGrounded } from '../text/phrases-rooms'
import type { Context, EventOf } from './context'
import { showIfHidden } from './hidden'

const GRAVITY = 'gravity'
const SKY_DROP = 'skydrop'

/** Whether Gravity started after the last move line, by its move or by G-Max Gravitas. */
function gravityInHand(ctx: Context): boolean {
  const told = ctx.script.events.slice(0, ctx.at)
  const started = told.findLastIndex(
    (event) => event.kind === 'fieldStart' && toID(event.condition.name) === GRAVITY,
  )
  return started !== -1 && started > told.findLastIndex((event) => event.kind === 'move')
}

/** Gravity's activation on a Pokémon in the air: its line, then its show. */
export function gravityGrounds(event: EventOf<'effectActivate'>, ctx: Context): boolean {
  const { who, effect, line } = event
  if (toID(effect.name) !== GRAVITY || who === undefined) return false
  ctx.print(line, gravityGrounded(ctx.mon(who)))
  showIfHidden(who, line, ctx)
  return true
}

/** A Sky Drop that ends before its hit: Gravity grounds its target, any other end shows it. */
export function skyDropInterrupted(event: EventOf<'effectEnd'>, ctx: Context): boolean {
  const { who, effect, line } = event
  if (event.interrupt !== true || toID(effect.name) !== SKY_DROP) return false
  if (gravityInHand(ctx)) ctx.print(line, gravityGrounded(ctx.mon(who)))
  showIfHidden(who, line, ctx)
  return true
}

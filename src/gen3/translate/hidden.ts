// A Pokémon that its charge turn hid (#65): Fly, Dig, Dive and Bounce, the charge moves whose
// table entry is `semiInvulnerable`. Their charge animation hides the user's sprite; the pinned
// expansion shows it again in one of three ways, and the engine tests of
// rom/gen3/test/replay_hidden.c ("Replay: engine: …") pin each:
//
// - The hit lands: the hit's own animation shows the user (MOVE on animation turn 1). No op.
// - The hit turn hits nothing, or the user cannot take it: `MoveEndAttackerVisible`
//   (src/battle_move_resolution.c) shows the user in move end, after the result line (a miss,
//   Protect, an immunity, an absorbing ability, no target), after a `cant` line and its status
//   animation, or after the HP of a confusion self-hit that leaves it standing. The stream plays
//   SHOW_MON there.
// - A move that hits the hidden Pokémon (Thunder or Gust on Fly, Earthquake on Dig) plays no hit
//   animation on an invisible sprite and leaves it hidden.
//
// A hidden Pokémon that faints (from a confusion self-hit too), or whose side sends in another,
// needs no show; neither does one at the end of the battle. A future attack's hit by a hidden
// Pokémon (`futureHit` in effects.ts) plays from the hidden sprite and changes nothing here.
//
// Two cases differ from the game:
// - Yawn's sleep on a hidden Pokémon: the game shows it at "fell asleep!" (`makevisible` in
//   BattleScript_YawnMakesAsleep); this module shows it at the next turn's `cant` line.
// - Gen 1 keeps a Fly or Dig user out of reach after a full paralysis or Disable stopped its hit;
//   the Gen 3 game has no such state, so the stream shows it at the `cant` and notes the gap.
//
// Sky Drop (#146), whose table entry has `liftsTarget`, hides its target with its user
// (SkyDropSetup):
// - The hit lands: the hit's animation shows both (SkyDropUnleash shows the target, and its
//   landing sprite, Bounce's `AnimBounceBallLand` in src/battle_anim_flying.c, the user). No op.
// - The hit turn hits nothing: move end shows the user, then the target (`MoveEndTargetVisible`).
// - The user faints in the sky: the target shows after the faint's line
//   (`tryconfusionafterskydrop` in BattleScript_FaintBattler).
// - The target's own turn (`cant` with Sky Drop) keeps it hidden (CancelerSkyDrop).
// Two cases differ from the game. A full paralysis on the hit turn leaves the game's target in the
// sky for good, since `CancelMultiTurnMoves` keeps STATE_SKY_DROP_TARGET; the stream shows it after
// its user, as the log goes on with it. A user that leaves the field another way drops its target
// in the stream as a faint does.
//
// Gravity grounds a Fly or Bounce user and both Pokémon of a Sky Drop, and move end shows each
// after its line (BattleScript_MoveEffectGravity, `gravity.ts`). A Sky Drop that ends before its
// hit another way (`[interrupt]` after a failed hit turn or its user's faint) has shown its target
// by then.
//
// The game cannot let a hidden Pokémon play any MOVE but its hit. Should a log do so, this module
// shows it first: a missing show would leave it hidden for the rest of the battle.
import { toID } from '@pkmn/dex'

import type { ScriptEvent } from '../../script/events'
import type { PlacedRef, PokemonRef } from '../../script/types'
import { mechanicGap } from '../fallbacks'
import type { Instruction } from '../stream/instructions'
import { chargeTurnOf } from '../tables/charge'
import { HIT_TURN } from './anim-turn'
import { type Context, type EventOf, type Hidden, sameMon } from './context'

/** The `cant` reasons after which Gen 1 keeps the user out of reach. */
const KEEPS_OUT_OF_REACH_IN_GEN_1: ReadonlySet<string> = new Set(['par', 'disable'])

/** A move by its user, as `move`, `prepare` and `anim` events name it. */
interface ByUser {
  readonly line: number
  readonly user: PlacedRef
  readonly move: string
}

/** Takes `one` off the hidden Pokémon: its hit's animation, its faint or its switch ended it. */
function forget(one: Hidden, ctx: Context): void {
  ctx.hidden = ctx.hidden.filter((hidden) => hidden !== one)
}

/** The Pokémon that the Sky Drop of `lifter` holds in the sky. */
const liftedBy = (lifter: PokemonRef, ctx: Context): readonly Hidden[] =>
  ctx.hidden.filter(({ liftedBy: by }) => by !== undefined && sameMon(by, lifter))

/** Shows `hidden`, then the Pokémon it lifted, as move end does. */
function show(hidden: Hidden, line: number, ctx: Context): void {
  ctx.emit(line, { op: 'showMon', side: ctx.positionOf(hidden.who) })
  forget(hidden, ctx)
  for (const lifted of liftedBy(hidden.who, ctx)) show(lifted, line, ctx)
}

/** Takes off `hidden`, which left the field, and drops the Pokémon it lifted. */
function leave(hidden: Hidden, line: number, ctx: Context): void {
  forget(hidden, ctx)
  for (const lifted of liftedBy(hidden.who, ctx)) show(lifted, line, ctx)
}

/** The hidden Pokémon that `user` is, if it is one. */
const hiddenAs = (user: PlacedRef, ctx: Context): Hidden | undefined =>
  ctx.hidden.find(({ who }) => sameMon(who, user))

/** Shows `who` if a charge hid it, then the Pokémon it lifted, as move end does. */
export function showIfHidden(who: PlacedRef, line: number, ctx: Context): void {
  const hidden = hiddenAs(who, ctx)
  if (hidden !== undefined) show(hidden, line, ctx)
}

/**
 * After a charge turn: a charge that hides its user keeps it hidden until its hit turn, and one
 * that lifts its target keeps the target hidden with it.
 */
export function hide({ user, move, target }: EventOf<'prepare'>, ctx: Context): void {
  const charge = chargeTurnOf(move)
  if (charge?.semiInvulnerable !== true) return
  const lifted = charge.liftsTarget && target !== undefined ? [target] : []
  const hiding = [user, ...lifted]
  ctx.hidden = [
    ...ctx.hidden.filter(({ who }) => !hiding.some((one) => sameMon(who, one))),
    { who: user, move },
    ...lifted.map((who) => ({ who, move, liftedBy: user })),
  ]
}

/** Before a MOVE by `user`: a hidden user shows first, unless the MOVE is its hit. */
export function showBeforeMove({ line, user, move }: ByUser, animTurn: number, ctx: Context): void {
  const hidden = hiddenAs(user, ctx)
  if (hidden === undefined) return
  const hit = hidden.liftedBy === undefined && toID(hidden.move) === toID(move)
  if (!hit || animTurn !== HIT_TURN) show(hidden, line, ctx)
}

/** A played hit: its animation shows its user and the Pokémon the user lifted. */
function land(hidden: Hidden, ctx: Context): void {
  for (const lifted of liftedBy(hidden.who, ctx)) forget(lifted, ctx)
  forget(hidden, ctx)
}

/**
 * After a move line of a hidden user: a played hit has shown it and its lifted target; a hit turn
 * without a MOVE shows it after the move's result line, its first event (`events`), or after the
 * move line when the move has none.
 */
export function afterHitTurn(
  { user }: EventOf<'move'>,
  played: Instruction | undefined,
  events: readonly ScriptEvent[],
  ctx: Context,
): void {
  const hidden = hiddenAs(user, ctx)
  if (hidden === undefined) return
  if (played === undefined) hidden.pendingAt = events.length > 0 ? ctx.at + 1 : ctx.at
  else land(hidden, ctx)
}

/**
 * Whether `event` is the last of a hit turn that hit nothing. A confusion self-hit that knocks the
 * user out is not: the game's faint slide plays on the hidden sprite.
 */
function endsHitTurn(event: ScriptEvent, hidden: Hidden, ctx: Context): boolean {
  if (hidden.liftedBy !== undefined) return false
  if (hidden.pendingAt === ctx.at) return true
  if (event.kind === 'cant') return sameMon(event.who, hidden.who)
  return (
    event.kind === 'damage' &&
    sameMon(event.who, hidden.who) &&
    event.hp.hp > 0 &&
    event.cause !== undefined &&
    toID(event.cause.name) === 'confusion'
  )
}

/** Gen 1's `cant` that keeps the user out of reach, which the stream shows anyway. */
function noteGen1(event: ScriptEvent, { move }: Hidden, ctx: Context): void {
  if (ctx.script.gen !== 1 || event.kind !== 'cant') return
  if (!KEEPS_OUT_OF_REACH_IN_GEN_1.has(toID(event.reason.name))) return
  ctx.note(event.line, mechanicGap(move, 'outOfReach'))
}

/**
 * After each event's handler: shows a hidden Pokémon whose hit turn ended without a hit, and drops
 * the target of a lift whose user left.
 */
export function showHidden(event: ScriptEvent, ctx: Context): void {
  for (const hidden of ctx.hidden) {
    // Shown or dropped already, with the Pokémon that lifted it.
    if (!ctx.hidden.includes(hidden)) continue
    // A faint or a switch took it off the field, which needs no show.
    if (ctx.active.find(hidden.who) === undefined) {
      leave(hidden, event.line, ctx)
    } else if (endsHitTurn(event, hidden, ctx)) {
      noteGen1(event, hidden, ctx)
      show(hidden, event.line, ctx)
    }
  }
}

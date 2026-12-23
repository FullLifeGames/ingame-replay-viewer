// The confusion animation (#198): `volatileanimation` with VOLATILE_CONFUSION plays
// B_ANIM_STATUS_CONFUSION on the confused Pokémon in two scripts that have a line of their own.
// A rampage's end plays it before "became confused due to fatigue!"
// (`BattleScript_ConfusionAfterRampage`), each turn of the confusion after "is confused!" and its
// `waitmessage B_WAIT_TIME_LONG` (`BattleScript_MoveUsedIsConfused`), before the self-hit or the
// move. "became confused!" plays it too, before its line
// (`BattleScript_MoveEffectConfusion`, #228).
// `scripts/gen3-confusion-anim.test.ts` holds both orders to the pinned tree.
import { toID } from '@pkmn/dex'

import type { PokemonRef } from '../../script/types'
import { fatigueConfused } from '../text/phrases-status'
import { type Context, type EventOf, sameMon } from './context'
import { hearts, isAttract } from './infatuation'

const isConfusion = ({ effect }: { readonly effect: { readonly name: string } }) =>
  toID(effect.name) === 'confusion'

/** The animation on the confused Pokémon. */
function duck(who: PokemonRef, line: number, ctx: Context): void {
  ctx.emit(line, { op: 'anim', side: ctx.positionOf(who), anim: 'confusion' })
}

/**
 * Whether `who` faints later in the move in hand, as of a rampage's recoil. The move's turn part
 * ends at the empty line `|` that Showdown writes before the residual damage, so a faint after it
 * is the turn's end and the game's script ran while the Pokémon was alive.
 */
function faintsInMove(who: PokemonRef, line: number, ctx: Context): boolean {
  const turnEnd = ctx.script.dropped.find((each) => each.line > line && each.text === '|')?.line
  for (const later of ctx.script.events.slice(ctx.at + 1)) {
    if (later.kind === 'move' || later.kind === 'turn') return false
    if (turnEnd !== undefined && later.line > turnEnd) return false
    if (later.kind === 'faint' && sameMon(later.who, who)) return true
  }
  return false
}

/**
 * The fatigue line of a rampage's end, after its animation: a Pokémon that faints of the move's
 * recoil is gone when the game would play it, and plays none.
 */
export function fatigued(event: EventOf<'effectStart'>, ctx: Context) {
  const { who, line } = event
  if (!faintsInMove(who, line, ctx)) duck(who, line, ctx)
  return { text: fatigueConfused(ctx.mon(who)) }
}

/** Before "became confused!" the animation on a Pokémon that is still there for it (#228). */
export function confused({ who, effect, line }: EventOf<'effectStart'>, ctx: Context): void {
  if (isConfusion({ effect }) && !faintsInMove(who, line, ctx)) duck(who, line, ctx)
}

/**
 * What follows the line of an activation: Attract's hearts each turn and the confusion's animation
 * each turn of it, both on the Pokémon the line names.
 */
export function afterLine(event: EventOf<'effectActivate'>, who: PokemonRef, ctx: Context): void {
  if (isAttract(event)) hearts(who, event.line, ctx)
  else if (isConfusion(event)) duck(who, event.line, ctx)
}
